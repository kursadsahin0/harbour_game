import Phaser from 'phaser';
import { TEXTURE_KEYS } from '../assets/textures';
import { t } from '../i18n';
import type { Expansion } from '../systems/ext/Expansion';
import { EXT_EVENTS, type ExtRequest, type ExtScreenId } from '../systems/harborEvents';
import { extLayout, rowsPerPage, type ExtLayout } from './extLayout';
import { buildScreen, type Act, type RowModel, type ScreenDeps, type ScreenModel, type Tone } from './extScreens';
import { KIT, ScreenKit } from './screenKit';
import type { Rect } from './depotLayout';

const DEPTH_BASE = 126;
const TAP_COOLDOWN_MS = 250;

const TONE_COLOR: Readonly<Record<Tone, string>> = { normal: KIT.text, good: KIT.good, bad: KIT.bad, dim: KIT.dim, gold: KIT.gold };

/** Room left of the dialogue text for the speaker's portrait. */
const PORTRAIT_W = 50;
const SPEECH_MAX_ROWS = 4;

/**
 * One view for every P15 screen (GDD 21): dialogue, the captain's journal (quests, encyclopedia,
 * achievements, daily report, items, exploration, settings), Ferro's shipyard, trade posts, the
 * harbor office, the craft workshop and the processing plant. The content comes from
 * extScreens.ts; this view only draws rows and passes taps on. The harbor scene owns the mode:
 * the view asks to close with EXT_EVENTS.close.
 *
 * Mouse, touch and keyboard: Esc closes, ←/→ page, J toggles the journal (from the scene), and
 * on the encyclopedia tab letters search (🔍 opens a text prompt on touch devices).
 */
export class ExtView {
  private shown = false;
  private dirty = true;
  private drawn = { w: 0, h: 0, version: -1, sec: -1 };
  private lastTap = -Infinity;
  private screen: ExtScreenId = 'journal';
  private arg: string | null = null;
  private tab = 0;
  private chip = 0;
  private page = 0;
  private query = '';
  private node = 'root';
  private reportOpen = false;
  private readonly kit: ScreenKit;
  private readonly keys: { esc: Phaser.Input.Keyboard.Key; left: Phaser.Input.Keyboard.Key; right: Phaser.Input.Keyboard.Key } | null;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly deps: ScreenDeps,
    private readonly notify: (text: string) => void,
    /** D-P15-11: the one natural break for an interstitial is closing the Daily Report. */
    private readonly onReportClosed?: () => void,
  ) {
    this.kit = new ScreenKit(scene, DEPTH_BASE);
    const kb = scene.input.keyboard;
    this.keys = kb
      ? { esc: kb.addKey(Phaser.Input.Keyboard.KeyCodes.ESC), left: kb.addKey(Phaser.Input.Keyboard.KeyCodes.LEFT), right: kb.addKey(Phaser.Input.Keyboard.KeyCodes.RIGHT) }
      : null;
    kb?.on('keydown', this.onKey, this);
    const events = scene.game.events;
    events.on(EXT_EVENTS.open, this.onOpen, this);
    events.on(EXT_EVENTS.close, this.onClose, this);
    const offSettings = deps.settings.onChange(() => (this.dirty = true));
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      events.off(EXT_EVENTS.open, this.onOpen, this);
      events.off(EXT_EVENTS.close, this.onClose, this);
      kb?.off('keydown', this.onKey, this);
      offSettings();
    });
  }

  get isShown(): boolean {
    return this.shown;
  }

  private get ext(): Expansion {
    return this.deps.ext;
  }

  update(): void {
    if (!this.shown) return;
    if (this.keys) {
      if (Phaser.Input.Keyboard.JustDown(this.keys.esc)) {
        this.requestClose();
        return;
      }
      if (Phaser.Input.Keyboard.JustDown(this.keys.left)) this.turn(-1);
      if (Phaser.Input.Keyboard.JustDown(this.keys.right)) this.turn(1);
    }
    const { width, height } = this.scene.scale;
    // Jobs show a countdown, so the workshop and plant redraw once a second while open.
    const sec = this.screen === 'workshop' || this.screen === 'plant' ? Math.floor(this.scene.time.now / 1000) : -1;
    if (this.dirty || width !== this.drawn.w || height !== this.drawn.h || this.ext.version !== this.drawn.version || sec !== this.drawn.sec) this.draw(sec);
  }

  private onOpen(req: ExtRequest): void {
    const same = this.shown && req.screen === this.screen && req.arg === this.arg;
    this.shown = true;
    if (!same) {
      this.screen = req.screen;
      this.arg = req.arg ?? null;
      this.tab = 0;
      this.chip = 0;
      this.page = 0;
      this.node = 'root';
      if (req.screen === 'journal' && req.arg === 'report') {
        // The night's Daily Report: yesterday's closed day (GDD 21 §21.11).
        this.tab = 3;
        this.chip = 1;
        this.reportOpen = true;
      }
      if (req.screen === 'journal' && req.arg === 'settings') this.tab = 6;
    }
    this.dirty = true;
  }

  private onClose(): void {
    this.shown = false;
    this.kit.clear();
    if (this.reportOpen) {
      this.reportOpen = false;
      this.onReportClosed?.();
    }
  }

  private requestClose(): void {
    this.scene.game.events.emit(EXT_EVENTS.close);
  }

  private onKey(e: KeyboardEvent): void {
    if (!this.shown || this.screen !== 'journal' || this.tab !== 1) return;
    if (e.key === 'Backspace') this.setQuery(this.query.slice(0, -1));
    else if (e.key.length === 1 && /[\p{L}\p{N} ]/u.test(e.key) && this.query.length < 20) this.setQuery(this.query + e.key);
  }

  private setQuery(q: string): void {
    this.query = q;
    this.page = 0;
    this.dirty = true;
  }

  private takeTap(): boolean {
    const now = this.scene.time.now;
    if (now - this.lastTap < TAP_COOLDOWN_MS) return false;
    this.lastTap = now;
    return true;
  }

  private turn(delta: number): void {
    this.page = Math.max(0, this.page + delta);
    this.dirty = true;
  }

  private run(a: Act): void {
    if (!a.enabled || !this.takeTap()) return;
    const err = a.run();
    if (typeof err === 'string' && err) this.notify(err);
    this.dirty = true;
  }

  private onNode(node: string | null): void {
    if (node === null) {
      // A choice may have opened another screen already (screen:X); close only if it did not.
      if (this.screen === 'dialogue') this.requestClose();
      return;
    }
    this.node = node;
    this.dirty = true;
  }

  private draw(sec: number): void {
    const kit = this.kit;
    kit.clear();
    this.dirty = false;
    const { width, height } = this.scene.scale;
    this.drawn = { w: width, h: height, version: this.ext.version, sec };
    const m: ScreenModel = buildScreen(this.deps, { screen: this.screen, arg: this.arg, tab: this.tab, chip: this.chip, query: this.query, node: this.node }, (n) => this.onNode(n));
    const isSearch = this.screen === 'journal' && this.tab === 1;
    // A spoken line wraps on narrow screens: give it as many info rows as it needs, so the line
    // under it and the choices move down instead of being drawn over.
    const speechRows = m.portrait ? this.speechRows(m.info[0] ?? '', width, height, m) : 1;
    const infoRows = m.info.length + speechRows - 1;
    const L = extLayout(width, height, m.tabs.length, m.chips.length, infoRows, isSearch ? 48 : 0);

    kit.backdrop(() => this.requestClose());
    kit.panel(L.panel);
    kit.button(L.close, '✕', () => this.requestClose(), { size: 20 });
    kit.text(L.title.x, L.title.y, m.title, L.compact ? 15 : 18, KIT.gold).setWordWrapWidth(L.title.w).setMaxLines(1);

    m.tabs.forEach((label, i) => {
      kit.button(
        L.tabs[i],
        label,
        () => {
          if (this.tab === i || !this.takeTap()) return;
          this.tab = i;
          this.chip = 0;
          this.page = 0;
          this.dirty = true;
        },
        { fill: i === this.tab ? KIT.confirm : KIT.card, size: L.compact ? 11 : 13 },
      );
    });
    m.chips.forEach((label, i) => {
      kit.button(
        L.chips[i],
        label,
        () => {
          if (this.chip === i || !this.takeTap()) return;
          this.chip = i;
          this.page = 0;
          this.dirty = true;
        },
        { fill: i === this.chip ? KIT.armed : KIT.card, size: 11 },
      );
    });

    // Info lines; the dialogue has the speaker's portrait to the left of its line.
    let infoX = L.info.x;
    if (m.portrait) {
      const key = m.portrait === 'tobias' ? TEXTURE_KEYS.tobias(1) : TEXTURE_KEYS.villager(m.portrait, 0);
      const scale = L.compact ? 2 : 3;
      kit.image(L.info.x + 22, L.info.y + L.info.h, key, scale).setOrigin(0.5, 1);
      infoX += PORTRAIT_W;
    }
    m.info.forEach((line, i) => {
      const lineH = L.info.h / Math.max(1, infoRows);
      const rowsAbove = i === 0 ? 0 : i + speechRows - 1;
      kit
        .text(infoX, L.info.y + rowsAbove * lineH, line, L.compact ? 11 : 12, i === 0 && m.portrait ? KIT.soft : KIT.dim)
        .setWordWrapWidth(L.info.w - (infoX - L.info.x))
        .setMaxLines(m.portrait && i === 0 ? SPEECH_MAX_ROWS : 1);
    });
    if (isSearch && m.chips.length > 0) {
      const r = L.search;
      // Touch devices have no keyboard here: the browser's own text prompt.
      kit.button(r, '🔍', () => {
        if (!this.takeTap()) return;
        const q = typeof window !== 'undefined' && typeof window.prompt === 'function' ? window.prompt(t('Tür ara'), this.query) : null;
        if (q !== null) this.setQuery(q.slice(0, 20));
      });
    }

    // Dialogue lines can be long: rows start under the actual text.
    this.drawRows(L, m);
  }

  /** How many rows the speaker's line takes at this screen size. */
  private speechRows(line: string, width: number, height: number, m: ScreenModel): number {
    const L = extLayout(width, height, m.tabs.length, m.chips.length, m.info.length);
    const probe = this.kit.text(0, 0, line, L.compact ? 11 : 12, KIT.soft).setWordWrapWidth(L.info.w - PORTRAIT_W).setVisible(false);
    return Math.max(1, Math.min(SPEECH_MAX_ROWS, probe.getWrappedText().length));
  }

  private drawRows(L: ExtLayout, m: ScreenModel): void {
    const kit = this.kit;
    const total = m.rows.length;
    if (total === 0) {
      if (m.empty) kit.text(L.panel.x + L.panel.w / 2, (L.rows[0]?.y ?? L.info.y) + 20, m.empty, 13, KIT.dim).setOrigin(0.5, 0).setAlign('center').setWordWrapWidth(L.panel.w - 40);
      return;
    }
    const per = rowsPerPage(L, total);
    const pages = Math.max(1, Math.ceil(total / per));
    this.page = Math.min(this.page, pages - 1);
    const start = this.page * per;
    m.rows.slice(start, start + per).forEach((row, i) => this.drawRow(L.rows[i], L.actions[i], row, L.compact));
    if (pages > 1) {
      kit.button(L.prev, '‹', () => this.turn(-1), { enabled: this.page > 0, size: 20 });
      kit.button(L.next, '›', () => this.turn(1), { enabled: this.page < pages - 1, size: 20 });
      kit.text(L.page.x, L.page.y, `${this.page + 1} / ${pages}`, 12, KIT.soft).setOrigin(0.5, 0.5);
    }
  }

  private drawRow(r: Rect, a: Rect, row: RowModel, compact: boolean): void {
    const kit = this.kit;
    if (row.full) {
      const act = row.full;
      kit.button(r, row.title, () => this.run(act), { fill: KIT.card, size: compact ? 12 : 13 });
      return;
    }
    kit.box(r, row.tone === 'dim' ? KIT.cardDone : KIT.card);
    let actionLeft = r.x + r.w - 6;
    if (row.action) {
      const both = row.alt !== undefined;
      const w = both ? Math.floor(a.w * 0.62) : a.w;
      const main = { x: a.x + a.w - w, y: a.y, w, h: a.h };
      const act = row.action;
      kit.button(main, act.label, () => this.run(act), { enabled: act.enabled, fill: act.enabled ? KIT.confirm : undefined, size: act.label.length > 12 ? 10 : 12 });
      actionLeft = main.x - 4;
      if (row.alt) {
        const alt = row.alt;
        const altR = { x: main.x - w - 4, y: a.y, w, h: a.h };
        kit.button(altR, alt.label, () => this.run(alt), { enabled: alt.enabled, fill: alt.enabled ? KIT.armed : undefined, size: alt.label.length > 12 ? 10 : 12 });
        actionLeft = altR.x - 4;
      }
    }
    const textW = Math.max(60, actionLeft - r.x - 10 - (row.right ? 60 : 0));
    const color = TONE_COLOR[row.tone ?? 'normal'];
    const hasSub = row.sub !== undefined && row.sub !== '';
    const titleY = hasSub || row.bar !== undefined ? r.y + 4 : r.y + r.h / 2 - 8;
    kit.text(r.x + 8, titleY, row.title, compact ? 12 : 13, color).setWordWrapWidth(textW).setMaxLines(1);
    if (hasSub) kit.text(r.x + 8, r.y + (compact ? 19 : 21), row.sub as string, compact ? 9 : 10, KIT.dim).setWordWrapWidth(textW).setMaxLines(compact ? 2 : 2);
    if (row.right) kit.text(actionLeft - 2, r.y + 6, row.right, 11, color).setOrigin(1, 0);
    if (row.bar !== undefined) kit.bar({ x: r.x + 8, y: r.y + r.h - 8, w: Math.max(40, actionLeft - r.x - 16), h: 4 }, Math.max(0, Math.min(1, row.bar)), row.bar >= 1);
  }
}
