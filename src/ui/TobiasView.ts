import Phaser from 'phaser';
import { TEXTURE_KEYS } from '../assets/textures';
import { TOBIAS_EVENTS } from '../systems/InteractionSystem';
import type { QuestHub } from '../systems/QuestHub';
import { formatCoins } from './format';
import { tobiasLayout } from './questLayout';
import { tobiasScreen } from './questText';
import { KIT, ScreenKit } from './screenKit';

const DEPTH_BASE = 125;
const TAP_COOLDOWN_MS = 400;

/**
 * Talking to Old Tobias (GDD 16.1, 16.3): the current story quest with its description,
 * objectives, reward and what it opens; take it, or hand it in when it is done. Tobias's line
 * is the quest's offer or done line. The rules are in QuestSystem; this only shows them.
 *
 * Mouse, touch and keyboard: Enter takes or hands in, Esc or E closes.
 */
export class TobiasView {
  private shown = false;
  private dirty = true;
  private drawn = { w: 0, h: 0, version: -1 };
  private lastTap = -Infinity;
  private result: string | null = null;
  private readonly kit: ScreenKit;
  private readonly keys: { enter: Phaser.Input.Keyboard.Key; esc: Phaser.Input.Keyboard.Key } | null;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly hub: QuestHub,
    private readonly notify: (text: string) => void,
  ) {
    this.kit = new ScreenKit(scene, DEPTH_BASE);
    const kb = scene.input.keyboard;
    this.keys = kb ? { enter: kb.addKey(Phaser.Input.Keyboard.KeyCodes.ENTER), esc: kb.addKey(Phaser.Input.Keyboard.KeyCodes.ESC) } : null;
    const events = scene.game.events;
    events.on(TOBIAS_EVENTS.open, this.onOpen, this);
    events.on(TOBIAS_EVENTS.close, this.onClose, this);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      events.off(TOBIAS_EVENTS.open, this.onOpen, this);
      events.off(TOBIAS_EVENTS.close, this.onClose, this);
    });
  }

  get isShown(): boolean {
    return this.shown;
  }

  update(): void {
    if (!this.shown) return;
    if (this.keys) {
      if (Phaser.Input.Keyboard.JustDown(this.keys.esc)) {
        this.requestClose();
        return;
      }
      if (Phaser.Input.Keyboard.JustDown(this.keys.enter)) this.primary();
    }
    if (!this.shown) return;
    const { width, height } = this.scene.scale;
    if (this.dirty || width !== this.drawn.w || height !== this.drawn.h || this.hub.version !== this.drawn.version) {
      this.draw();
    }
  }

  private onOpen(): void {
    this.shown = true;
    this.result = null;
    this.draw();
  }

  private onClose(): void {
    this.shown = false;
    this.kit.clear();
  }

  private requestClose(): void {
    this.scene.game.events.emit(TOBIAS_EVENTS.close);
  }

  private takeTap(): boolean {
    const now = this.scene.time.now;
    if (now - this.lastTap < TAP_COOLDOWN_MS) return false;
    this.lastTap = now;
    return true;
  }

  /** The main button: take the quest, hand it in, or close. */
  private primary(): void {
    if (!this.takeTap()) return;
    const current = this.hub.story.current;
    const screen = tobiasScreen(current);
    if (!current || screen.action === 'close') {
      this.requestClose();
      return;
    }
    if (screen.action === 'accept') {
      const r = this.hub.story.accept(current.def.id);
      if (r.ok) {
        this.notify(`📜 Yeni görev: ${current.def.titleTr}`);
        this.result = null;
      }
    } else {
      const r = this.hub.story.claim(current.def.id);
      if (r.ok) {
        // Non-breaking space inside each amount: "+10 ★" wrapped and left the ★ alone on a line (play test).
        const parts = [r.coins > 0 ? `+${formatCoins(r.coins)}\u00a0₵` : '', r.stars > 0 ? `+${formatCoins(r.stars)}\u00a0★` : ''].filter(Boolean).join(' ');
        this.result = `“${current.def.titleTr}” tamamlandı ${parts}`;
        this.notify(`✓ ${current.def.titleTr} · ${parts}`);
      } else {
        this.result = 'Ödül zaten alındı.';
      }
    }
    this.dirty = true;
  }

  private draw(): void {
    const kit = this.kit;
    kit.clear();
    this.dirty = false;
    const { width, height } = this.scene.scale;
    this.drawn = { w: width, h: height, version: this.hub.version };
    const L = tobiasLayout(width, height);
    const s = tobiasScreen(this.hub.story.current);

    kit.backdrop(() => this.requestClose());
    kit.panel(L.panel);
    kit.button(L.close, '✕', () => this.requestClose(), { size: 20 });

    // Tobias, three times his map size.
    kit.image(L.portrait.x, L.portrait.y, TEXTURE_KEYS.tobias(s.action === 'close' ? 0 : 1), 3).setOrigin(0.5, 1);
    kit.text(L.portrait.x, L.portrait.y + 6, 'Yaşlı Tobias', 11, KIT.dim).setOrigin(0.5, 0);

    kit.text(L.name.x, L.name.y, s.title ? 'Tobias' : 'Tobias · Hikâye tamam', 16, KIT.gold);
    kit.text(L.speech.x, L.speech.y, `“${s.speech}”`, 12, KIT.soft).setWordWrapWidth(L.speech.w).setFontStyle('italic');

    if (s.title) {
      kit.text(L.title.x, L.title.y, s.title, 14, KIT.text);
      if (s.status) kit.text(L.status.x, L.status.y, s.status, 11, s.action === 'claim' ? KIT.good : KIT.dim).setOrigin(1, 0);
      if (s.description) kit.text(L.description.x, L.description.y, s.description, 11, KIT.dim).setWordWrapWidth(L.description.w);
      s.objectives.slice(0, L.objectives.length).forEach((o, i) => {
        const r = L.objectives[i];
        kit.text(r.x, r.y, o.text, 11, o.done ? KIT.good : KIT.text);
        kit.text(r.x + r.w, r.y, o.count, 11, o.done ? KIT.good : KIT.soft).setOrigin(1, 0);
        kit.bar({ x: r.x, y: r.y + 15, w: r.w, h: 5 }, o.fraction, o.done);
      });
      if (s.howTo) {
        const r = L.objectives[1];
        kit.text(r.x, r.y, s.howTo, 11, KIT.text).setWordWrapWidth(r.w);
      }
      if (s.reward) kit.text(L.reward.x, L.reward.y, s.reward, 12, KIT.gold);
      if (s.unlock) kit.text(L.unlock.x, L.unlock.y, s.unlock, 11, KIT.soft);
    }
    if (this.result) {
      kit.text(L.panel.x + 12, L.button.y + L.button.h / 2, this.result, 11, KIT.good).setOrigin(0, 0.5).setWordWrapWidth(L.button.x - L.panel.x - 20);
    }
    const fill = s.action === 'claim' ? KIT.confirm : s.action === 'accept' ? KIT.armed : KIT.card;
    kit.button(L.button, s.button, () => this.primary(), { fill, size: s.button.length > 22 ? 12 : 14 });
  }
}
