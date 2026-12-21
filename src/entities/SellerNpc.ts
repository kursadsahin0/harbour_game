import Phaser from 'phaser';
import { originOf, TEXTURE_KEYS } from '../assets/textures';
import { toScreen, type TilePoint } from '../render/iso';

/**
 * The fish market's seller, standing behind the counter. Visual only: the seller has no
 * wages or levels here (workers come later, GDD 08). Waves now and then, and waves at
 * once when the player comes close.
 */
export class SellerNpc {
  private readonly sprite: Phaser.GameObjects.Image;
  private waving = false;

  constructor(private readonly scene: Phaser.Scene, at: TilePoint) {
    const p = toScreen(at.tx, at.ty);
    const origin = originOf(TEXTURE_KEYS.seller(0));
    this.sprite = scene.add
      .image(p.x, p.y, TEXTURE_KEYS.seller(0))
      .setOrigin(origin.x, origin.y)
      .setDepth(p.y + 0.6);
    // Breathing: a one-pixel bob.
    scene.tweens.add({ targets: this.sprite, y: p.y - 1, duration: 900, ease: 'Stepped', yoyo: true, repeat: -1 });
    scene.time.addEvent({ delay: 4200, loop: true, callback: () => this.wave() });
  }

  /** A short wave (about a second). */
  wave(): void {
    if (this.waving) {
      return;
    }
    this.waving = true;
    this.sprite.setTexture(TEXTURE_KEYS.seller(1));
    this.scene.time.delayedCall(900, () => {
      this.sprite.setTexture(TEXTURE_KEYS.seller(0));
      this.waving = false;
    });
  }
}
