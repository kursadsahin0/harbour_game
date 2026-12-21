import Phaser from 'phaser';
import { originOf, TEXTURE_KEYS } from '../assets/textures';
import type { CaptainClassDef } from '../data/captainBoat';
import { toScreen, type TilePoint } from '../render/iso';
import { contactShadowCentre } from '../render/lighting';
import type { Point } from '../types';

/**
 * Draws the captain boat (P13.4) from the position and velocity the sea-travel rules give it; it
 * never moves the boat itself. Same depth rule as the fleet's boats (base line), so the pier,
 * decor and other boats sort against it correctly. It faces the way it moves (flip on X), bobs,
 * and trails a wake while under way. Hidden while the player owns no boat (no captain boat yet).
 */
export class CaptainBoat {
  private readonly boat: Phaser.GameObjects.Image;
  private readonly shadow: Phaser.GameObjects.Image;
  private readonly wake: Phaser.GameObjects.Image;
  private flip = false;
  private sternAt: { x: number; y: number; moving: boolean } = { x: 0, y: 0, moving: false };

  constructor(scene: Phaser.Scene) {
    this.shadow = scene.add.image(0, 0, TEXTURE_KEYS.shadowMedium).setAlpha(0.8).setVisible(false);
    this.wake = scene.add.image(0, 0, TEXTURE_KEYS.wake).setAlpha(0.85).setVisible(false);
    this.boat = scene.add.image(0, 0, TEXTURE_KEYS.captainBoat('rowboat', false)).setVisible(false);
  }

  /** Where the stern is and whether the boat is under way, for the wake trail (P13.7). */
  get stern(): { x: number; y: number; moving: boolean } {
    return this.sternAt;
  }

  /** The hull's screen point (base line), for the camera. */
  get screenPosition(): Point {
    return { x: this.boat.x, y: this.boat.y };
  }

  /** `facing`: how a boat at rest lies (a moored boat faces its dock's way, P13.5). */
  update(at: TilePoint, velocity: Point, cls: CaptainClassDef | null, aboard: boolean, timeMs: number, facing?: 'left' | 'right'): void {
    const visible = cls !== null;
    this.boat.setVisible(visible);
    this.shadow.setVisible(visible);
    if (!cls) {
      this.wake.setVisible(false);
      this.sternAt.moving = false;
      return;
    }
    const speed = Math.hypot(velocity.x, velocity.y);
    const moving = speed > 6;
    // The sprites face left (stern and motor on the right); flipped, they face right. Going
    // straight up or down the screen keeps the last facing.
    if (Math.abs(velocity.x) > 4) this.flip = velocity.x > 0;
    else if (facing && !moving) this.flip = facing === 'right';
    const base = toScreen(at.tx, at.ty);
    const bob = Math.round(Math.sin(timeMs / (moving ? 380 : 700)) * (moving ? 1 : 1.5));
    const key = TEXTURE_KEYS.captainBoat(cls.id, aboard);
    if (this.boat.texture.key !== key) this.boat.setTexture(key);
    const origin = originOf(key);
    this.boat
      .setOrigin(origin.x, origin.y)
      .setPosition(Math.round(base.x), Math.round(base.y) + bob)
      .setFlipX(this.flip)
      .setDepth(base.y + 1);

    const shadow = contactShadowCentre(base);
    this.shadow.setPosition(shadow.x, shadow.y).setDepth(base.y + 0.2);

    // The wake trails from the stern, as for the fleet's boats (HarborFleet).
    const half = this.boat.width * 0.32;
    this.wake
      .setOrigin(this.flip ? 1 : 0, 0.5)
      .setFlipX(this.flip)
      .setPosition(base.x + (this.flip ? -half : half), base.y + 1)
      .setDepth(base.y + 0.5)
      .setAlpha(Math.min(0.85, speed / 60))
      .setVisible(moving);
    this.sternAt = { x: base.x + (this.flip ? -half : half), y: base.y + 1, moving };
  }

  destroy(): void {
    this.boat.destroy();
    this.shadow.destroy();
    this.wake.destroy();
  }
}
