import Phaser from 'phaser';
import { addPanelFrame, addPlankButton, BACKDROP } from './themeObjects';
import { buttonKind, buttonText, drawBar, drawWoodFrame, FILL, INK, PARCHMENT } from './uiTheme';
import { TEXTURE_KEYS } from '../assets/textures';
import { BUILDING_ORDER, BUILDINGS } from '../data/buildings';
import { REGISTRY_KEYS } from '../scenes/keys';
import { CONSTRUCTION_FAILURE_TR, type BuildQuote, type ConstructionSystem } from '../systems/ConstructionSystem';
import type { EconomySystem } from '../systems/EconomySystem';
import { HARBOR_EVENTS, type ScreenHitTest } from '../systems/harborEvents';
import { unlocksAt, type HarborProgress } from '../systems/HarborProgress';
import { PLACEMENT_FAILURE_TR } from '../systems/BuildingPlacement';
import type { PlacementSession } from '../systems/placementSession';
import type { ReputationSystem } from '../systems/ReputationSystem';
import type { Rect } from './depotLayout';
import { coins, formatDuration } from './fleetText';
import { formatCoins } from './format';
import { harborScreenLayout, placementBarLayout, type HarborScreenLayout } from './harborScreenLayout';
import { buildingCard, nextLevelLine, reputationLine, type BuildingCard } from './harborText';

const FONT = '"Trebuchet MS", system-ui, sans-serif';
const DEPTH_BASE = 125;
const TAP_COOLDOWN_MS = 400;
const ARM_MS = 4000;
const LIVE_REDRAW_MS = 250;

const COLOURS = {
  panel: PARCHMENT.base,
  card: PARCHMENT.card,
  cardLocked: PARCHMENT.cardLocked,
  cardBuilding: PARCHMENT.cardDone,
  border: FILL.armed,
  edge: PARCHMENT.edge,
  text: INK.text,
  soft: INK.soft,
  dim: INK.dim,
  gold: INK.gold,
  good: INK.good,
  bad: INK.bad,
  confirm: FILL.confirm,
  armed: FILL.armed,
  disabled: FILL.disabled,
  bar: FILL.bar,
  site: 0x2f7f86,
  barBack: FILL.barBack,
} as const;

interface Notice {
  readonly text: string;
  readonly good: boolean;
}

/**
 * The harbor screen ("Liman Yönetimi", GDD 12, 17, 19.1): harbor level, reputation and the next
 * threshold with a progress bar, every building with its cost, unlock level, effect, state and
 * construction progress. Buildings that stand on a plot go to placement mode, where a bottom bar
 * steps through the plots and confirms. It only shows what the systems report and passes the
 * player's choices to them; every rule lives in ConstructionSystem.
 *
 * Mouse, touch and keyboard: H opens or closes, Esc closes or cancels, ←/→ plot, Enter confirm.
 */
export class HarborView {
  private mode: 'none' | 'screen' | 'placement' = 'none';
  private dirty = true;
  private notice: Notice | null = null;
  private armed: { quote: BuildQuote; at: number } | null = null;
  private lastTap = -Infinity;
  private lastDraw = 0;
  private objects: Phaser.GameObjects.GameObject[] = [];
  private drawn = { w: 0, h: 0, construction: -1, session: -1 };
  private readonly keys: Record<'h' | 'esc' | 'left' | 'right' | 'enter', Phaser.Input.Keyboard.Key> | null;
  private readonly badge: HudBadge;
  private barRect: Rect | null = null;
  private readonly offs: Array<() => void> = [];

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly reputation: ReputationSystem,
    private readonly construction: ConstructionSystem,
    private readonly progress: HarborProgress,
    private readonly economy: EconomySystem,
  ) {
    const kb = scene.input.keyboard;
    const K = Phaser.Input.Keyboard.KeyCodes;
    this.keys = kb
      ? { h: kb.addKey(K.H), esc: kb.addKey(K.ESC), left: kb.addKey(K.LEFT), right: kb.addKey(K.RIGHT), enter: kb.addKey(K.ENTER) }
      : null;
    this.badge = new HudBadge(scene, reputation, () => this.request());
    this.offs.push(economy.onChange(() => (this.dirty = true)));
    this.offs.push(reputation.onChange(() => (this.dirty = true)));

    const hit: ScreenHitTest = {
      contains: (x, y) => {
        const r = this.barRect;
        return r !== null && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
      },
    };
    scene.registry.set(REGISTRY_KEYS.placementBar, hit);

    const events = scene.game.events;
    events.on(HARBOR_EVENTS.open, this.onOpen, this);
    events.on(HARBOR_EVENTS.close, this.onClose, this);
    events.on(HARBOR_EVENTS.placeStart, this.onPlaceStart, this);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      events.off(HARBOR_EVENTS.open, this.onOpen, this);
      events.off(HARBOR_EVENTS.close, this.onClose, this);
      events.off(HARBOR_EVENTS.placeStart, this.onPlaceStart, this);
      for (const off of this.offs) off();
    });
  }

  /** Called every frame. */
  update(): void {
    this.badge.update(this.mode === 'none');
    this.readKeys();
    if (this.mode === 'none') {
      return;
    }
    const now = this.scene.time.now;
    if (this.armed && now - this.armed.at > ARM_MS) {
      this.armed = null;
      this.dirty = true;
    }
    const session = this.session();
    session?.refresh();
    const { width, height } = this.scene.scale;
    const live = this.mode === 'screen' && this.construction.site !== null && now - this.lastDraw >= LIVE_REDRAW_MS;
    if (
      this.dirty ||
      live ||
      width !== this.drawn.w ||
      height !== this.drawn.h ||
      this.construction.version !== this.drawn.construction ||
      (session?.version ?? -1) !== this.drawn.session
    ) {
      this.draw();
    }
  }

  private session(): PlacementSession | null {
    return (this.scene.registry.get(REGISTRY_KEYS.placement) as PlacementSession | null) ?? null;
  }

  private request(): void {
    if (this.takeTap()) {
      this.scene.game.events.emit(HARBOR_EVENTS.request);
    }
  }

  private readKeys(): void {
    const k = this.keys;
    if (!k) return;
    const pressed = (key: Phaser.Input.Keyboard.Key): boolean => Phaser.Input.Keyboard.JustDown(key);
    if (this.mode === 'placement') {
      if (pressed(k.esc)) this.cancelPlacement();
      if (pressed(k.left)) this.session()?.cycle(-1);
      if (pressed(k.right)) this.session()?.cycle(1);
      if (pressed(k.enter)) this.confirmPlacement();
      pressed(k.h);
      return;
    }
    if (pressed(k.h)) {
      this.scene.game.events.emit(HARBOR_EVENTS.request);
    } else if (this.mode === 'screen' && pressed(k.esc)) {
      this.requestClose();
    }
  }

  private onOpen(): void {
    this.mode = 'screen';
    this.armed = null;
    this.dirty = true;
    this.draw();
  }

  private onClose(): void {
    if (this.mode === 'screen') {
      this.mode = 'none';
      this.armed = null;
      this.notice = null;
      this.clear();
    }
  }

  private onPlaceStart(): void {
    this.mode = 'placement';
    this.armed = null;
    this.notice = null;
    this.dirty = true;
  }

  private requestClose(): void {
    this.scene.game.events.emit(HARBOR_EVENTS.close);
  }

  private takeTap(): boolean {
    const now = this.scene.time.now;
    if (now - this.lastTap < TAP_COOLDOWN_MS) return false;
    this.lastTap = now;
    return true;
  }

  // ── Actions ────────────────────────────────────────────────────────────────

  private cardTap(card: BuildingCard): void {
    if (!this.takeTap()) return;
    if (card.action === 'place') {
      this.scene.game.events.emit(HARBOR_EVENTS.placeRequest, card.id);
      return;
    }
    if (card.action !== 'confirm') {
      this.notice = { text: this.reasonText(card), good: false };
      this.dirty = true;
      return;
    }
    // First tap arms the button, a second deliberate tap pays and starts the work.
    if (!this.armed || this.armed.quote.buildingId !== card.id) {
      this.armed = { quote: card.quote, at: this.scene.time.now };
      this.notice = {
        text: `${card.title}: ${coins(card.quote.price)} · ${formatDuration(card.quote.seconds * 1000)}. Onaylamak için yeniden dokun.`,
        good: true,
      };
      this.dirty = true;
      return;
    }
    const quote = this.armed.quote;
    this.armed = null;
    const result = this.construction.start(quote, this.economy);
    this.notice = result.ok
      ? { text: `İnşaat başladı · −${coins(quote.price)} · ${formatDuration(quote.seconds * 1000)} sürecek.`, good: true }
      : { text: CONSTRUCTION_FAILURE_TR[result.reason], good: false };
    this.dirty = true;
  }

  private reasonText(card: BuildingCard): string {
    if (card.quote.reason === 'harbor-level') {
      return `${BUILDINGS[card.id].nameTr}: Liman Sv.${card.quote.unlockHarborLevel} gerekli. Tezgâhta satış ve inşaatlar itibar (★) kazandırır.`;
    }
    return card.quote.reason ? CONSTRUCTION_FAILURE_TR[card.quote.reason] : '';
  }

  private confirmPlacement(): void {
    const session = this.session();
    if (!session || !this.takeTap()) return;
    const quote = session.quote(this.economy.balance);
    if (!quote.ok) {
      this.notice = { text: CONSTRUCTION_FAILURE_TR[quote.reason ?? 'needs-plot'], good: false };
      this.dirty = true;
      return;
    }
    const result = this.construction.start(quote, this.economy);
    if (!result.ok) {
      this.notice = { text: CONSTRUCTION_FAILURE_TR[result.reason], good: false };
      this.dirty = true;
      return;
    }
    this.mode = 'none';
    this.clear();
    this.scene.game.events.emit(HARBOR_EVENTS.placeEnd, { built: true });
    this.scene.events.emit(
      'message',
      `🏗 ${BUILDINGS[quote.buildingId].nameTr} inşaatı başladı · −${coins(quote.price)} · ${formatDuration(quote.seconds * 1000)}`,
    );
  }

  private cancelPlacement(): void {
    this.mode = 'screen';
    this.notice = null;
    this.clear();
    this.scene.game.events.emit(HARBOR_EVENTS.placeEnd, { built: false });
  }

  // ── Drawing ────────────────────────────────────────────────────────────────

  private draw(): void {
    this.clear();
    this.dirty = false;
    const { width, height } = this.scene.scale;
    const session = this.session();
    this.drawn = { w: width, h: height, construction: this.construction.version, session: session?.version ?? -1 };
    this.lastDraw = this.scene.time.now;
    if (this.mode === 'screen') {
      this.drawScreen(width, height);
    } else if (this.mode === 'placement' && session) {
      this.drawPlacement(width, height, session);
    }
  }

  private drawScreen(width: number, height: number): void {
    const scene = this.scene;
    const L = harborScreenLayout(width, height, BUILDING_ORDER.length);
    const backdrop = this.keep(scene.add.rectangle(0, 0, width, height, BACKDROP.color, BACKDROP.alpha).setOrigin(0, 0));
    backdrop.setDepth(DEPTH_BASE).setInteractive();
    backdrop.on(Phaser.Input.Events.POINTER_DOWN, () => this.requestClose());

    const p = L.panel;
    // Wooden frame, parchment inside (P13.9 UI style, GDD 19.3).
    for (const o of addPanelFrame(scene, p, DEPTH_BASE + 1)) this.keep(o);
    this.text(L.title.x, L.title.y, 'Liman Yönetimi', 18, COLOURS.gold);
    const bal = this.text(L.balance.x, L.balance.y, formatCoins(this.economy.balance), 16, COLOURS.gold).setOrigin(1, 0.5);
    this.keep(scene.add.image(L.balance.x - bal.width - 10, L.balance.y, TEXTURE_KEYS.coin).setScale(2).setDepth(DEPTH_BASE + 3));
    this.button(L.closeButton, '✕', () => this.requestClose(), { size: 20 });

    this.drawLevel(L);
    const effects = this.progress.effects;
    BUILDING_ORDER.forEach((id, i) => {
      const card = buildingCard(id, this.construction, this.economy.balance, effects);
      this.drawCard(L.cards[i], L.buttons[i], card, L.compact);
    });

    const { x, y, w } = L.status;
    const line = this.notice
      ? this.notice
      : { text: 'Yeni yapılar boş arsalara kurulur. Aynı anda bir inşaat. Tamamlanan inşaat 20 ₵ başına 1 ★ verir.', good: true };
    const status = this.text(x, y - 3, line.text, 11, this.notice ? (line.good ? COLOURS.good : COLOURS.bad) : COLOURS.dim)
      .setOrigin(0, 1)
      .setWordWrapWidth(w);
    // Two lines at 11 px ran into the frame on a 512 px wide screen (play test).
    if (status.height > 18) status.setFontSize(10);
  }

  private drawLevel(L: HarborScreenLayout): void {
    const p = this.reputation.progress;
    const b = L.levelBadge;
    this.box(b, COLOURS.cardLocked, COLOURS.border, 2);
    this.text(b.x + b.w / 2, b.y + b.h / 2 - (L.compact ? 6 : 8), 'Liman', 10, COLOURS.dim).setOrigin(0.5, 0.5);
    this.text(b.x + b.w / 2, b.y + b.h / 2 + (L.compact ? 6 : 7), `Sv.${p.level}`, L.compact ? 15 : 17, COLOURS.gold).setOrigin(0.5, 0.5);

    this.text(L.levelText.x, L.levelText.y, reputationLine(p), 14, COLOURS.text);
    const bar = L.bar;
    this.keep(this.scene.add.rectangle(bar.x, bar.y, bar.w, bar.h, COLOURS.barBack, 1).setOrigin(0, 0).setDepth(DEPTH_BASE + 3));
    this.keep(
      this.scene.add
        .rectangle(bar.x, bar.y, Math.max(1, Math.round(bar.w * p.fraction)), bar.h, COLOURS.bar, 1)
        .setOrigin(0, 0)
        .setDepth(DEPTH_BASE + 4),
    );
    this.text(bar.x + bar.w + 10, bar.y + bar.h / 2, nextLevelLine(p), 12, COLOURS.soft).setOrigin(0, 0.5);
    const next = p.nextAt === null ? [] : unlocksAt(p.level + 1).filter((u) => u.inGame);
    if (next.length > 0) {
      const list = next.map((u) => u.text).join(', ');
      this.text(L.levelInfo.x, L.levelInfo.y, `Sv.${p.level + 1} açar: ${list}`, 10, COLOURS.dim)
        .setWordWrapWidth(L.levelInfo.w)
        .setMaxLines(1);
    }
  }

  private drawCard(r: Rect, button: Rect, card: BuildingCard, compact: boolean): void {
    const locked = card.quote.reason === 'harbor-level' || card.quote.reason === 'via-quest';
    const fill = card.progress !== null ? COLOURS.cardBuilding : locked ? COLOURS.cardLocked : COLOURS.card;
    this.box(r, fill, card.progress !== null ? COLOURS.border : COLOURS.edge, card.progress !== null ? 2 : 1);
    const x = r.x + 7;
    let y = r.y + (compact ? 4 : 6);
    this.text(x, y, card.title, compact ? 12 : 13, locked ? COLOURS.dim : COLOURS.text).setWordWrapWidth(r.w - 12).setMaxLines(1);
    y += compact ? 15 : 18;
    const stateColour = card.progress !== null ? COLOURS.gold : card.state === 'Harabe' ? COLOURS.bad : COLOURS.good;
    this.text(x, y, card.state, 10, stateColour).setWordWrapWidth(r.w - 12).setMaxLines(1);
    y += 13;
    const room = button.y - y - 2;
    if (room >= 12) {
      this.text(x, y, card.effect, 10, COLOURS.soft)
        .setWordWrapWidth(r.w - 12)
        .setMaxLines(Math.max(1, Math.floor(room / 12)));
    }
    if (card.progress !== null) {
      const barY = r.y + (compact ? 9 : 11);
      const barW = Math.min(60, Math.floor(r.w * 0.3));
      const bx = r.x + r.w - barW - 7;
      this.keep(this.scene.add.rectangle(bx, barY, barW, 6, COLOURS.barBack, 1).setOrigin(0, 0.5).setDepth(DEPTH_BASE + 3));
      this.keep(
        this.scene.add
          .rectangle(bx, barY, Math.max(1, barW * card.progress), 6, COLOURS.site, 1)
          .setOrigin(0, 0.5)
          .setDepth(DEPTH_BASE + 4),
      );
    }
    const armed = this.armed?.quote.buildingId === card.id;
    const label = armed ? `Onayla · ${coins(card.quote.price)}` : card.button;
    this.button(button, label, () => this.cardTap(card), {
      enabled: card.action !== 'none',
      size: label.length > 18 ? 11 : 12,
      fill: armed ? COLOURS.armed : COLOURS.confirm,
      tapWhenDisabled: () => this.cardTap(card),
    });
  }

  private drawPlacement(width: number, height: number, session: PlacementSession): void {
    const L = placementBarLayout(width, height);
    this.barRect = L.bar;
    const b = L.bar;
    for (const o of addPanelFrame(this.scene, b, DEPTH_BASE + 1, 4)) this.keep(o);
    const def = BUILDINGS[session.buildingId];
    const quote = session.quote(this.economy.balance);
    this.text(b.x + 10, b.y + 5, `${def.nameTr} · ${coins(quote.price)} · Arsaya dokun ya da ◀ ▶ ile seç`, 12, COLOURS.gold)
      .setWordWrapWidth(b.w - 20)
      .setMaxLines(1);

    const current = session.current;
    const valid = current !== null && current.failure === null;
    const many = session.options.length > 1;
    this.button(L.prev, '◀', () => this.takeTap() && session.cycle(-1), { enabled: many, size: 18 });
    this.button(L.next, '▶', () => this.takeTap() && session.cycle(1), { enabled: many, size: 18 });
    const name = current ? current.plot.nameTr : 'Arsa yok';
    const reason = this.notice
      ? this.notice.text
      : current?.failure
        ? PLACEMENT_FAILURE_TR[current.failure]
        : !quote.ok && quote.reason
          ? CONSTRUCTION_FAILURE_TR[quote.reason]
          : 'Uygun ✓';
    const good = this.notice ? this.notice.good : valid && quote.ok;
    const i = L.info;
    this.text(i.x, i.y + 4, name, 13, COLOURS.text).setWordWrapWidth(i.w).setMaxLines(1);
    this.text(i.x, i.y + 24, reason, 11, good ? COLOURS.good : COLOURS.bad).setWordWrapWidth(i.w).setMaxLines(1);
    this.button(L.cancel, 'İptal', () => this.takeTap() && this.cancelPlacement(), { size: 13 });
    this.button(L.confirm, `Onayla · ${coins(quote.price)}`, () => this.confirmPlacement(), {
      enabled: quote.ok,
      size: 12,
      fill: COLOURS.confirm,
      tapWhenDisabled: () => {
        this.notice = { text: reason, good: false };
        this.dirty = true;
      },
    });
  }

  // ── Helpers ────────────────────────────────────────────────────────────────

  private box(r: Rect, fill: number, stroke: number, strokeW: number): Phaser.GameObjects.Rectangle {
    return this.keep(
      this.scene.add
        .rectangle(r.x, r.y, r.w, r.h, fill, 1)
        .setOrigin(0, 0)
        .setStrokeStyle(strokeW, stroke)
        .setDepth(DEPTH_BASE + 2),
    );
  }

  private button(
    r: Rect,
    label: string,
    onTap: () => void,
    opts: { enabled?: boolean; size?: number; fill?: number; tapWhenDisabled?: () => void } = {},
  ): void {
    const enabled = opts.enabled ?? true;
    const kind = buttonKind(enabled, opts.fill);
    for (const o of addPlankButton(this.scene, r, DEPTH_BASE + 2, kind, onTap, opts.tapWhenDisabled)) this.keep(o);
    this.text(r.x + r.w / 2, r.y + r.h / 2 - 1, label, opts.size ?? 14, buttonText(kind))
      .setOrigin(0.5, 0.5)
      .setWordWrapWidth(r.w - 6)
      .setAlign('center');
  }

  private text(x: number, y: number, value: string, size: number, color: string): Phaser.GameObjects.Text {
    return this.keep(this.scene.add.text(x, y, value, { fontFamily: FONT, fontSize: `${size}px`, color }).setDepth(DEPTH_BASE + 3));
  }

  private keep<T extends Phaser.GameObjects.GameObject>(obj: T): T {
    this.objects.push(obj);
    return obj;
  }

  private clear(): void {
    for (const o of this.objects) o.destroy();
    this.objects = [];
    this.barRect = null;
  }
}

/**
 * HUD badge, top right under the coins (GDD 12: "★ Sv.3 ▓▓░ 820/1500"). A 44 px tap target
 * that opens the harbor screen; it pulses when reputation grows.
 */
class HudBadge {
  private readonly bg: Phaser.GameObjects.Graphics;
  private readonly hit: Phaser.GameObjects.Zone;
  private readonly label: Phaser.GameObjects.Text;
  private shownStars = -1;
  private drawnKey = '';

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly reputation: ReputationSystem,
    onTap: () => void,
  ) {
    this.bg = scene.add.graphics().setDepth(100);
    this.hit = scene.add.zone(0, 0, 150, 44).setOrigin(1, 0).setDepth(103);
    this.hit.setInteractive({ useHandCursor: true });
    this.hit.on(Phaser.Input.Events.POINTER_DOWN, onTap);
    this.label = scene.add.text(0, 0, '', { fontFamily: FONT, fontSize: '13px', color: INK.text, fontStyle: 'bold' }).setOrigin(1, 0).setDepth(101);
    reputation.onChange(() => {
      this.scene.tweens.add({ targets: this.label, scale: { from: 1.15, to: 1 }, duration: 250, ease: 'Back.easeOut' });
    });
  }

  update(visible: boolean): void {
    const { width } = this.scene.scale;
    const right = width - 12;
    const top = 58;
    const p = this.reputation.progress;
    if (p.stars !== this.shownStars) {
      this.shownStars = p.stars;
      const goal = p.nextAt === null ? 'MAX' : `${formatCoins(p.stars)}/${formatCoins(p.nextAt)}`;
      this.label.setText(`★ Liman Sv.${p.level} · ${goal}`);
    }
    const w = Math.max(150, Math.ceil(this.label.width) + 20);
    const key = `${right}|${w}|${p.fraction}|${visible}`;
    if (key !== this.drawnKey) {
      this.drawnKey = key;
      const x = right - w;
      const barW = w - 20;
      this.bg.clear();
      if (visible) {
        // HUD plate (P13.9 UI style): thin wooden frame, parchment, an ink bar.
        drawWoodFrame(this.bg, { x, y: top, w, h: 44 }, 2);
        drawBar(this.bg, { x: x + 10, y: top + 28, w: barW, h: 6 }, p.fraction, p.nextAt === null);
      }
      this.hit.setPosition(right, top).setSize(w, 44);
      if (this.hit.input) {
        this.hit.input.hitArea.setTo(0, 0, w, 44);
        this.hit.input.enabled = visible;
      }
    }
    this.label.setPosition(right - 10, top + 7).setVisible(visible);
  }
}
