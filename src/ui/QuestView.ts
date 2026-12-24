import Phaser from 'phaser';
import { DAILY_MIN_LEVEL, QUEST_STATUS_TR, STORY_QUESTS } from '../data/quests';
import { QUEST_EVENTS } from '../systems/harborEvents';
import type { QuestHub } from '../systems/QuestHub';
import { rewardTxId, type AdService } from '../platform/AdService';
import type { Rect } from './depotLayout';
import { formatCoins } from './format';
import { questPanelLayout, trackerLayout } from './questLayout';
import { howToLine, dailyRow, objectiveLine, rewardText, trackerLines } from './questText';
import { KIT, ScreenKit } from './screenKit';
import { drawBar, drawButton, drawWoodFrame, INK } from './uiTheme';

const DEPTH_BASE = 125;
const TAP_COOLDOWN_MS = 400;

/**
 * The quest panel (GDD 16.5): the story quest with its objectives and reward, today's three
 * dailies with progress bars and their "Topla" buttons, the bonus chest, and the story so far.
 * Rewards are never automatic. Opened with Q or the HUD tracker; the harbor scene owns the mode.
 * Esc, Q or ✕ closes.
 */
export class QuestView {
  private shown = false;
  private dirty = true;
  private drawn = { w: 0, h: 0, version: -1 };
  private lastTap = -Infinity;
  private notice: { text: string; good: boolean } | null = null;
  private readonly kit: ScreenKit;
  private readonly keys: { q: Phaser.Input.Keyboard.Key; esc: Phaser.Input.Keyboard.Key } | null;
  readonly tracker: QuestTracker;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly hub: QuestHub,
    private readonly notify: (text: string) => void,
    private readonly ads: AdService | null = null,
  ) {
    this.kit = new ScreenKit(scene, DEPTH_BASE);
    const kb = scene.input.keyboard;
    this.keys = kb ? { q: kb.addKey(Phaser.Input.Keyboard.KeyCodes.Q), esc: kb.addKey(Phaser.Input.Keyboard.KeyCodes.ESC) } : null;
    this.tracker = new QuestTracker(scene, hub, () => this.request());
    const events = scene.game.events;
    events.on(QUEST_EVENTS.open, this.onOpen, this);
    events.on(QUEST_EVENTS.close, this.onClose, this);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      events.off(QUEST_EVENTS.open, this.onOpen, this);
      events.off(QUEST_EVENTS.close, this.onClose, this);
    });
  }

  get isShown(): boolean {
    return this.shown;
  }

  update(): void {
    this.tracker.update();
    if (this.keys && Phaser.Input.Keyboard.JustDown(this.keys.q)) {
      this.scene.game.events.emit(QUEST_EVENTS.request);
    }
    if (!this.shown) return;
    if (this.keys && Phaser.Input.Keyboard.JustDown(this.keys.esc)) {
      this.requestClose();
      return;
    }
    const { width, height } = this.scene.scale;
    if (this.dirty || width !== this.drawn.w || height !== this.drawn.h || this.hub.version !== this.drawn.version) {
      this.draw();
    }
  }

  private request(): void {
    if (this.takeTap()) this.scene.game.events.emit(QUEST_EVENTS.request);
  }

  private onOpen(): void {
    this.shown = true;
    this.notice = null;
    this.draw();
  }

  private onClose(): void {
    this.shown = false;
    this.kit.clear();
  }

  private requestClose(): void {
    this.scene.game.events.emit(QUEST_EVENTS.close);
  }

  private takeTap(): boolean {
    const now = this.scene.time.now;
    if (now - this.lastTap < TAP_COOLDOWN_MS) return false;
    this.lastTap = now;
    return true;
  }

  private claimDaily(index: number): void {
    if (!this.takeTap()) return;
    const q = this.hub.daily.quests[index];
    const r = this.hub.daily.claim(index);
    if (r.ok && q) {
      const text = `${q.def.objective.labelTr} · +${formatCoins(r.coins)} ₵ +${formatCoins(r.stars)} ★`;
      this.notice = { text: `Toplandı: ${text}`, good: true };
      this.notify(`✓ Günlük: ${text}`);
    } else if (!r.ok) {
      this.notice = { text: r.reason === 'already-claimed' ? 'Bu ödül zaten alındı.' : 'Görev henüz bitmedi.', good: false };
    }
    this.dirty = true;
  }

  private claimBonus(): void {
    if (!this.takeTap()) return;
    const r = this.hub.daily.claimBonus();
    if (r.ok) {
      const text = `Bonus sandık · +${formatCoins(r.coins)} ₵ +${formatCoins(r.stars)} ★`;
      this.notice = { text, good: true };
      this.notify(`🎁 ${text}`);
    }
    this.dirty = true;
  }

  /**
   * The player chose to watch an ad for the chest ×2. The reward is paid once, through the quest
   * reward service with a per-day id, and only when the ad was completed (AdService). The GamePix
   * SDK pauses and resumes the game around the ad itself.
   */
  private async watchChestAd(): Promise<void> {
    const ads = this.ads;
    const day = this.hub.daily.currentDay;
    const reward = this.hub.daily.openedBonus;
    if (!this.takeTap() || !ads || day === null || !reward) return;
    this.dirty = true;
    const result = await ads.playRewarded('dailyChestX2', day, () => this.hub.rewards.grant(rewardTxId('dailyChestX2', day), reward).ok);
    if (result.ok) {
      const text = `Sandık ×2 · +${formatCoins(reward.coins)} ₵ +${formatCoins(reward.stars)} ★`;
      this.notice = { text, good: true };
      this.notify(`🎁 ${text}`);
    } else {
      this.notice = {
        text: result.reason === 'not-completed' || result.reason === 'error' ? 'Reklam tamamlanmadı — ödül verilmedi.' : 'Reklam şu an kullanılamıyor.',
        good: false,
      };
    }
    this.dirty = true;
  }

  private draw(): void {
    const kit = this.kit;
    kit.clear();
    this.dirty = false;
    const { width, height } = this.scene.scale;
    this.drawn = { w: width, h: height, version: this.hub.version };
    const L = questPanelLayout(width, height);

    kit.backdrop(() => this.requestClose());
    kit.panel(L.panel);
    kit.text(L.title.x, L.title.y, 'Görevler', 18, KIT.gold);
    kit.text(L.day.x, L.day.y, `Gün ${this.hub.day.day}`, 12, KIT.dim);
    kit.button(L.close, '✕', () => this.requestClose(), { size: 20 });

    this.drawStory(L.story);
    this.drawDailies(L);

    const claimed = STORY_QUESTS.filter((d) => this.hub.story.get(d.id)?.status === 'claimed');
    const last = claimed.slice(-2).map((d) => d.titleTr).join(', ');
    const footer = this.notice?.text ?? `Hikâye: ${claimed.length}/${STORY_QUESTS.length} tamamlandı${last ? ` · Son: ${last}` : ''}`;
    kit.text(L.footer.x, L.footer.y, footer, 11, this.notice ? (this.notice.good ? KIT.good : KIT.bad) : KIT.dim).setWordWrapWidth(L.panel.w - 24);
  }

  private drawStory(r: Rect): void {
    const kit = this.kit;
    kit.box(r, KIT.card, KIT.edge);
    const x = r.x + 8;
    const w = r.w - 16;
    kit.text(x, r.y + 6, 'Hikâye · Feneri Yeniden Yak', 11, KIT.dim);
    const view = this.hub.story.current;
    if (!view) {
      kit.text(x, r.y + 26, 'Fener yanıyor. Hikâye tamamlandı.', 13, KIT.good).setWordWrapWidth(w);
      return;
    }
    const def = view.def;
    kit.text(x, r.y + 24, `${def.step}. ${def.titleTr}`, 14, KIT.text);
    const done = view.status === 'completed';
    kit.text(r.x + r.w - 8, r.y + 26, QUEST_STATUS_TR[view.status], 11, done ? KIT.good : KIT.soft).setOrigin(1, 0);
    kit.text(x, r.y + 44, def.descTr, 11, KIT.dim).setWordWrapWidth(w);
    def.objectives.forEach((o, i) => {
      const line = objectiveLine(o, view.progress[i] ?? 0);
      const y = r.y + 78 + i * 26;
      kit.text(x, y, line.text, 11, line.done ? KIT.good : KIT.text);
      kit.text(x + w, y, line.count, 11, line.done ? KIT.good : KIT.soft).setOrigin(1, 0);
      kit.bar({ x, y: y + 15, w, h: 5 }, view.status === 'available' || view.status === 'locked' ? 0 : line.fraction, line.done);
    });
    const howTo = howToLine(view);
    if (howTo) kit.text(x, r.y + 104, howTo, 11, KIT.text).setWordWrapWidth(w);
    kit.text(x, r.y + r.h - 46, `Ödül: ${rewardText(def.reward)}`, 12, KIT.gold);
    const where =
      view.status === 'available'
        ? "Tobias'la konuş (iskelede, !) ve görevi al."
        : view.status === 'completed'
          ? "Ödül için Tobias'a dön (?)."
          : view.status === 'locked'
            ? (view.lockReason ?? 'Kilitli')
            : 'Görev sürüyor.';
    kit.text(x, r.y + r.h - 26, where, 11, done ? KIT.good : KIT.soft).setWordWrapWidth(w);
  }

  private drawDailies(L: ReturnType<typeof questPanelLayout>): void {
    const kit = this.kit;
    const quests = this.hub.daily.quests;
    if (quests.length === 0) {
      const r = { x: L.dailyRows[0].x, y: L.dailyRows[0].y, w: L.dailyRows[0].w, h: L.bonus.y + L.bonus.h - L.dailyRows[0].y };
      kit.box(r, KIT.panel, KIT.edge);
      const text =
        this.hub.harborLevel < DAILY_MIN_LEVEL ? `Günlük görevler Liman Sv.${DAILY_MIN_LEVEL}'de açılır.` : 'Bugünün görevleri yarın sabah yenilenir.';
      kit.text(r.x + r.w / 2, r.y + r.h / 2, text, 12, KIT.soft).setOrigin(0.5, 0.5).setAlign('center').setWordWrapWidth(r.w - 16);
      return;
    }
    L.dailyRows.forEach((r, i) => {
      const q = quests[i];
      if (!q) return;
      const row = dailyRow(q);
      kit.box(r, q.status === 'claimed' ? KIT.cardDone : KIT.card, KIT.edge);
      const b = L.dailyButtons[i];
      const tw = b.x - r.x - 12;
      kit.text(r.x + 6, r.y + 4, `${row.tier} · ${row.text}`, 11, KIT.text).setWordWrapWidth(tw);
      kit.text(r.x + 6, r.y + 20, `${row.count} · ${row.reward}`, 10, KIT.gold);
      kit.bar({ x: r.x + 6, y: r.y + r.h - 10, w: tw, h: 5 }, row.fraction, q.status !== 'in-progress');
      kit.button(b, row.button, () => this.claimDaily(i), { enabled: row.canClaim, fill: KIT.confirm, size: 13 });
    });
    const bonus = this.hub.daily.bonus;
    const opened = this.hub.daily.openedBonus;
    const day = this.hub.daily.currentDay;
    // GDD 15 §25.2 "Günlük Sandık ×2": once the chest is open, a clearly marked, optional rewarded
    // ad pays the chest once more. Shown only with a platform SDK (AdService) and while today's use is left.
    if (opened && day !== null && this.ads?.canOffer('dailyChestX2', day)) {
      // Ad button rules shared by all portals (P14.1 R8, Poki): a clear 🎬 video icon and never
      // green. The ad is an extra on a chest already paid; closing the panel is the plain way on.
      const label = this.ads.isBusy ? 'Reklam açılıyor…' : `🎬 Reklam izle: sandık ×2 · +${rewardText(opened)}`;
      kit.button(L.bonus, label, () => void this.watchChestAd(), { enabled: !this.ads.isBusy, fill: KIT.wood, size: 12 });
      return;
    }
    const label = bonus
      ? `Bonus sandık · ${rewardText(bonus)}`
      : this.hub.daily.isBonusClaimed
        ? 'Bonus sandık açıldı'
        : 'Bonus sandık: 3 görevi topla (+%50)';
    kit.button(L.bonus, label, () => this.claimBonus(), { enabled: bonus !== null, fill: KIT.armed, size: 12 });
  }
}

/** Shortens a one-line text with "…" until it fits. */
function fitText(t: Phaser.GameObjects.Text, maxW: number): void {
  let value = t.text;
  while (t.width > maxW && value.length > 4) {
    value = value.slice(0, -2);
    t.setText(`${value}…`);
  }
}

/**
 * HUD quest tracker, top left (GDD 16.5: collapsible; the story quest and the dailies with
 * progress). A tap opens the quest panel; the ▾/▸ button folds it. Event-driven: redraws only
 * when the quest version changes.
 */
class QuestTracker {
  private expanded = true;
  private readonly bg: Phaser.GameObjects.Graphics;
  private readonly hit: Phaser.GameObjects.Zone;
  private readonly toggleHit: Phaser.GameObjects.Zone;
  private readonly title: Phaser.GameObjects.Text;
  private readonly story: Phaser.GameObjects.Text;
  private readonly daily: Phaser.GameObjects.Text;
  private readonly toggleLabel: Phaser.GameObjects.Text;
  private drawnKey = '';

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly hub: QuestHub,
    onTap: () => void,
  ) {
    this.bg = scene.add.graphics().setDepth(100);
    this.hit = scene.add.zone(0, 0, 10, 10).setOrigin(0, 0).setDepth(103).setInteractive({ useHandCursor: true });
    this.hit.on(Phaser.Input.Events.POINTER_DOWN, onTap);
    this.toggleHit = scene.add.zone(0, 0, 44, 44).setOrigin(0, 0).setDepth(103).setInteractive({ useHandCursor: true });
    this.toggleHit.on(Phaser.Input.Events.POINTER_DOWN, () => {
      this.expanded = !this.expanded;
      this.drawnKey = '';
    });
    const style = { fontFamily: KIT.font, color: KIT.soft };
    this.title = scene.add.text(0, 0, '', { ...style, fontSize: '13px', color: KIT.text, fontStyle: 'bold' }).setDepth(101);
    this.story = scene.add.text(0, 0, '', { ...style, fontSize: '11px' }).setDepth(101);
    this.daily = scene.add.text(0, 0, '', { ...style, fontSize: '11px' }).setDepth(101);
    this.toggleLabel = scene.add.text(0, 0, '', { ...style, fontSize: '16px', color: INK.onWood }).setOrigin(0.5, 0.5).setDepth(101);
  }

  /** Bottom of the tracker, so other HUD text can sit below it. */
  get bottom(): number {
    const b = trackerLayout(10, this.expanded, this.scene.scale.width).box;
    return b.y + b.h;
  }

  /** Right end of the tracker and its toggle (the clock HUD starts after it). */
  get right(): number {
    const t = trackerLayout(10, this.expanded, this.scene.scale.width).toggle;
    return t.x + t.w;
  }

  update(): void {
    const width = this.scene.scale.width;
    const key = `${this.hub.version}|${this.expanded}|${width}`;
    if (key === this.drawnKey) return;
    this.drawnKey = key;
    const L = trackerLayout(10, this.expanded, width);
    const lines = trackerLines(this.hub.story.current, this.hub.daily.quests);
    const b = L.box;
    const t = L.toggle;
    this.bg.clear();
    // HUD plate (P13.9 UI style): a thin wooden frame with parchment; the fold toggle is a plank button.
    drawWoodFrame(this.bg, b, 2);
    drawButton(this.bg, t, 'wood');
    const attention = this.hub.story.current?.status === 'completed' || this.hub.story.current?.status === 'available' || this.hub.daily.quests.some((q) => q.status === 'completed');
    this.title.setText(`📜 Görevler (Q)${attention ? ' •' : ''}`).setPosition(b.x + 9, b.y + 6);
    this.story.setText(lines.story).setPosition(b.x + 9, b.y + 23).setVisible(this.expanded);
    fitText(this.story, b.w - 18);
    if (!this.expanded) this.title.setPosition(b.x + 9, b.y + (b.h - this.title.height) / 2);
    this.daily.setText(lines.daily ?? '').setPosition(b.x + 9, b.y + 43).setVisible(this.expanded && lines.daily !== null);
    if (this.expanded) drawBar(this.bg, { x: b.x + 9, y: b.y + 38, w: b.w - 18, h: 4 }, lines.storyFraction, lines.storyFraction >= 1);
    this.toggleLabel.setText(this.expanded ? '▾' : '▸').setPosition(t.x + t.w / 2, t.y + t.h / 2);
    this.hit.setPosition(b.x, b.y).setSize(b.w, b.h);
    if (this.hit.input) this.hit.input.hitArea.setTo(0, 0, b.w, b.h);
    this.toggleHit.setPosition(t.x, t.y);
  }
}
