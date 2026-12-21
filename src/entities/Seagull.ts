import Phaser from 'phaser';
import { TEXTURE_KEYS } from '../assets/textures';
import { DEPTH } from '../render/lighting';

const FLAP_MS = 150;

/**
 * A gull crossing the harbor. Flaps by swapping two frames and drifts across
 * the view on a loop. Purely atmospheric; it never blocks or reacts to input.
 */
export class Seagull {
  private readonly sprite: Phaser.GameObjects.Image;
  private frame: 0 | 1 = 0;

  constructor(scene: Phaser.Scene, startX: number, y: number, endX: number, durationMs: number, delayMs: number) {
    this.sprite = scene.add
      .image(startX, y, TEXTURE_KEYS.gull(0))
      .setDepth(DEPTH.flyingAbove);

    scene.time.addEvent({
      delay: FLAP_MS,
      loop: true,
      callback: () => {
        this.frame = this.frame === 0 ? 1 : 0;
        this.sprite.setTexture(TEXTURE_KEYS.gull(this.frame));
      },
    });
    scene.tweens.add({
      targets: this.sprite,
      x: endX,
      duration: durationMs,
      delay: delayMs,
      repeat: -1,
      repeatDelay: 2000, // a tween loop restarts from its start value, so the gull re-enters from startX
    });
    scene.tweens.add({
      targets: this.sprite,
      y: y - 6,
      duration: 1100,
      ease: 'Sine.easeInOut',
      yoyo: true,
      repeat: -1,
    });
  }
}
