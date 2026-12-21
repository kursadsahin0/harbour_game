import Phaser from 'phaser';
import { pick, t } from '../i18n';
import type { Expansion } from '../systems/ext/Expansion';
import { EXT_EVENTS } from '../systems/harborEvents';
import { REGISTRY_KEYS } from '../scenes/keys';
import { KIT } from './screenKit';
import { tutorialHintRect } from './tutorialLayout';
import { drawButton, INK } from './uiTheme';

/**
 * HUD pieces of the expansion (GDD 21): the 📖 Journal button under the sea-map button (also J),
 * and the progressive tutorial hint, placed clear of the touch joystick and action button
 * (tutorialLayout.ts). A tap on the hint opens the settings tab, where hints can be turned off.
 */
export class ExtHud {
  private readonly bg: Phaser.GameObjects.Graphics;
  private readonly hit: Phaser.GameObjects.Zone;
  private readonly label: Phaser.GameObjects.Text;
  private readonly hintBg: Phaser.GameObjects.Graphics;
  private readonly hintText: Phaser.GameObjects.Text;
  private readonly hintHit: Phaser.GameObjects.Zone;
  private readonly jKey: Phaser.Input.Keyboard.Key | null;
  private drawnKey = '';
  private hintKey = '';

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly ext: Expansion,
    private readonly touch: boolean,
  ) {
    this.bg = scene.add.graphics().setDepth(100);
    this.hit = scene.add.zone(0, 0, 96, 44).setOrigin(1, 0).setDepth(103);
    this.hit.setInteractive({ useHandCursor: true });
    this.hit.on(Phaser.Input.Events.POINTER_DOWN, () => this.request('journal', null));
    this.label = scene.add.text(0, 0, '', { fontFamily: KIT.font, fontSize: '13px', color: INK.onWood, fontStyle: 'bold' }).setOrigin(1, 0.5).setDepth(101);
    this.hintBg = scene.add.graphics().setDepth(104);
    // No plate behind the hint (user request): light text with a dark outline and shadow, so it
    // reads over sand, grass and water alike.
    this.hintText = scene.add
      .text(0, 0, '', { fontFamily: KIT.font, fontSize: '12px', color: INK.onWood, align: 'center', fontStyle: 'bold', stroke: '#1b130c', strokeThickness: 3 })
      .setShadow(0, 1, '#000000', 2, true, true)
      .setOrigin(0.5, 0.5)
      .setDepth(105);
    this.hintHit = scene.add.zone(0, 0, 10, 10).setOrigin(0, 0).setDepth(104);
    this.hintHit.setInteractive({ useHandCursor: true });
    this.hintHit.on(Phaser.Input.Events.POINTER_DOWN, () => this.request('journal', 'settings'));
    this.jKey = scene.input.keyboard?.addKey(Phaser.Input.Keyboard.KeyCodes.J) ?? null;
  }

  private request(screen: 'journal', arg: string | null): void {
    this.scene.game.events.emit(EXT_EVENTS.request, { screen, arg });
  }

  /** @param top where the button goes (under the map button) @param visible false while a screen is open */
  update(top: number, visible: boolean): void {
    if (this.jKey && Phaser.Input.Keyboard.JustDown(this.jKey)) {
      if (visible) this.request('journal', null);
      else this.scene.game.events.emit(EXT_EVENTS.close);
    }
    const right = this.scene.scale.width - 12;
    const w = 96;
    const text = `📖 ${t('Günlük')}`;
    const key = `${right}|${top}|${visible}|${text}`;
    if (key !== this.drawnKey) {
      this.drawnKey = key;
      this.bg.clear();
      if (visible) drawButton(this.bg, { x: right - w, y: top, w, h: 44 }, 'wood');
      this.hit.setPosition(right, top);
      if (this.hit.input) this.hit.input.enabled = visible;
      this.label.setText(text).setPosition(right - 12, top + 22).setVisible(visible);
    }
    const step = this.ext.tutorial.current;
    const { width, height } = this.scene.scale;
    const hint = visible && step ? `💡 ${pick(step.tr, step.en)}` : '';
    const r = tutorialHintRect(width, height, this.touch);
    const hk = `${hint}|${r.x},${r.y},${r.w}`;
    if (hk === this.hintKey) return;
    // Play test: the bottom message banner was drawn under the hint and never seen.
    this.scene.registry.set(REGISTRY_KEYS.hintTop, hint ? r.y : null);
    this.hintKey = hk;
    this.hintBg.clear();
    this.hintText.setVisible(hint !== '');
    if (this.hintHit.input) this.hintHit.input.enabled = hint !== '';
    if (!hint) return;
    this.hintText.setText(hint).setWordWrapWidth(r.w - 20).setPosition(r.x + r.w / 2, r.y + r.h / 2);
    if (this.hintText.height > r.h - 8) this.hintText.setFontSize(10);
    this.hintHit.setPosition(r.x, r.y).setSize(r.w, r.h);
  }
}
