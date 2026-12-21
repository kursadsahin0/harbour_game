import Phaser from 'phaser';
import { addPanelFrame, addPlankButton } from './themeObjects';
import { INK } from './uiTheme';
import { TEXTURE_KEYS } from '../assets/textures';
import { HARBOR_EVENTS, type LevelUpPayload } from '../systems/harborEvents';
import { unlocksAt, type Unlock } from '../systems/HarborProgress';
import { levelUpLayout, levelUpLinesShown } from './harborScreenLayout';
import { TOBIAS_LINES } from './harborText';

const FONT = '"Trebuchet MS", system-ui, sans-serif';
/** Above the harbor screen and the touch controls. */
const DEPTH = 170;
/** Devam ignores taps this soon after the card opens, so a tap meant for the map is not lost on it. */
const GUARD_MS = 600;

/**
 * The level-up moment (GDD 17.4): a full-screen card "Liman Seviyesi 3!", the cards of what
 * the new level opens and Tobias's one line. A jump of several levels lists every level's
 * unlocks. Devam (tap, Enter or Esc) closes it; the harbor scene keeps the player still meanwhile.
 */
export class LevelUpView {
  private objects: Phaser.GameObjects.GameObject[] = [];
  private shown: LevelUpPayload | null = null;
  private openedAt = 0;
  private drawnSize = { w: 0, h: 0 };
  private readonly keys: Phaser.Input.Keyboard.Key[];

  constructor(private readonly scene: Phaser.Scene) {
    const kb = scene.input.keyboard;
    const K = Phaser.Input.Keyboard.KeyCodes;
    this.keys = kb ? [kb.addKey(K.ENTER), kb.addKey(K.ESC), kb.addKey(K.SPACE)] : [];
    scene.game.events.on(HARBOR_EVENTS.levelUp, this.onLevelUp, this);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => scene.game.events.off(HARBOR_EVENTS.levelUp, this.onLevelUp, this));
  }

  get isShown(): boolean {
    return this.shown !== null;
  }

  update(): void {
    if (!this.shown) return;
    const { width, height } = this.scene.scale;
    if (width !== this.drawnSize.w || height !== this.drawnSize.h) {
      this.draw(false);
    }
    if (this.keys.some((k) => Phaser.Input.Keyboard.JustDown(k))) {
      this.close();
    }
  }

  private onLevelUp(payload: LevelUpPayload): void {
    // A second level-up while the card is up widens the range shown.
    this.shown = this.shown ? { from: this.shown.from, to: payload.to } : payload;
    this.openedAt = this.scene.time.now;
    this.draw(true);
  }

  private unlocks(): Array<Unlock & { level: number }> {
    const out: Array<Unlock & { level: number }> = [];
    if (!this.shown) return out;
    for (let l = this.shown.from + 1; l <= this.shown.to; l++) {
      for (const u of unlocksAt(l)) out.push({ ...u, level: l });
    }
    return out;
  }

  private draw(animate: boolean): void {
    this.clear();
    if (!this.shown) return;
    const scene = this.scene;
    const { width, height } = scene.scale;
    this.drawnSize = { w: width, h: height };
    const list = this.unlocks();
    const L = levelUpLayout(width, height, list.length);
    const fit = levelUpLinesShown(height, list.length);

    const backdrop = this.keep(scene.add.rectangle(0, 0, width, height, 0x0a0604, 0.7).setOrigin(0, 0).setDepth(DEPTH));
    backdrop.setInteractive();
    const p = L.panel;
    // Wooden frame, parchment inside (P13.9 UI style, GDD 19.3).
    for (const o of addPanelFrame(scene, p, DEPTH + 1)) this.keep(o);
    const title = this.keep(
      scene.add
        .text(L.title.x, L.title.y, `Liman Seviyesi ${this.shown.to}!`, {
          fontFamily: FONT,
          fontSize: height < 400 ? '22px' : '28px',
          color: INK.gold,
          stroke: '#f5e9cc',
          strokeThickness: 4,
        })
        .setOrigin(0.5, 0)
        .setDepth(DEPTH + 2),
    );

    const shown = list.slice(0, fit);
    const hidden = list.length - shown.length;
    shown.forEach((u, i) => {
      const prefix = this.shown && this.shown.to - this.shown.from > 1 ? `Sv.${u.level} · ` : '';
      const mark = u.inGame ? '✦' : '·';
      const text = hidden > 0 && i === shown.length - 1 ? `… ve ${hidden + 1} açılım daha` : `${mark} ${prefix}${u.text}${u.inGame ? '' : ' (sonraki aşama)'}`;
      this.keep(
        scene.add
          .text(L.list.x, L.list.y + i * L.list.lineH, text, {
            fontFamily: FONT,
            fontSize: height < 400 ? '12px' : '14px',
            color: u.inGame ? INK.text : INK.dim,
          })
          .setDepth(DEPTH + 2)
          .setWordWrapWidth(L.list.w)
          .setMaxLines(1),
      );
    });
    if (list.length === 0) {
      this.keep(
        scene.add.text(L.list.x, L.list.y, 'Yeni içerik yok.', { fontFamily: FONT, fontSize: '13px', color: INK.dim }).setDepth(DEPTH + 2),
      );
    }
    const quote = TOBIAS_LINES[this.shown.to];
    if (quote) {
      this.keep(
        scene.add
          .text(L.quote.x, L.quote.y, `Tobias: ${quote}`, { fontFamily: FONT, fontSize: '12px', color: INK.soft, fontStyle: 'italic', align: 'center' })
          .setOrigin(0.5, 0)
          .setWordWrapWidth(L.quote.w)
          .setDepth(DEPTH + 2),
      );
    }
    const b = L.button;
    for (const o of addPlankButton(scene, b, DEPTH + 2, 'confirm', () => this.close())) this.keep(o);
    this.keep(
      scene.add
        .text(b.x + b.w / 2, b.y + b.h / 2 - 1, 'Devam', { fontFamily: FONT, fontSize: '16px', color: INK.onWood, fontStyle: 'bold' })
        .setOrigin(0.5, 0.5)
        .setDepth(DEPTH + 3),
    );

    if (animate) {
      scene.tweens.add({ targets: title, scale: { from: 0.4, to: 1 }, duration: 450, ease: 'Back.easeOut' });
      scene.cameras.main.flash(250, 242, 201, 76, false);
      for (let i = 0; i < 14; i++) {
        const s = this.keep(
          scene.add
            .image(L.title.x, L.title.y + 16, TEXTURE_KEYS.sparkle)
            .setDepth(DEPTH + 3)
            .setScale(2),
        );
        const angle = (i / 14) * Math.PI * 2;
        scene.tweens.add({
          targets: s,
          x: L.title.x + Math.cos(angle) * 140,
          y: L.title.y + 16 + Math.sin(angle) * 60,
          alpha: 0,
          duration: 1000,
          ease: 'Cubic.easeOut',
        });
      }
    }
  }

  private close(): void {
    if (!this.shown || this.scene.time.now - this.openedAt < GUARD_MS) return;
    this.shown = null;
    this.clear();
    this.scene.game.events.emit(HARBOR_EVENTS.levelUpClosed);
  }

  private keep<T extends Phaser.GameObjects.GameObject>(obj: T): T {
    this.objects.push(obj);
    return obj;
  }

  private clear(): void {
    for (const o of this.objects) o.destroy();
    this.objects = [];
  }
}
