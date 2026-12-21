import Phaser from 'phaser';
import { originOf, TEXTURE_KEYS } from '../assets/textures';
import { HARBOR_LAYOUT, tripRoute } from '../data/harborLayout';
import { toScreen } from '../render/iso';
import { contactShadowCentre } from '../render/lighting';
import type { BoatSystem, Boat } from '../systems/BoatSystem';
import { boatPose } from '../systems/boatRoute';
import type { Clock } from '../systems/GameClock';

interface BoatSprites {
  readonly boat: Phaser.GameObjects.Image;
  readonly shadow: Phaser.GameObjects.Image;
  readonly wake: Phaser.GameObjects.Image;
  readonly bubble: Phaser.GameObjects.Image;
}

/**
 * Draws the player's boats in the harbor from BoatSystem's state; it never changes that state.
 * Moored boats bob at their berth, boats leaving or coming home sail the route with a wake, and
 * boats in the middle of a trip bob at their berth's fishing station past the harbor mouth (their
 * berth stays empty). Every boat keeps one set of sprites for its whole life; only position and
 * visibility change. A tick bubble marks a finished trip, a crate bubble a boat waiting for depot
 * space (GDD 6.7, 7.9).
 */
export class HarborFleet {
  private readonly sprites = new Map<string, BoatSprites>();
  /** Sterns of the boats drawn this frame (P13.7 wake trails), reused frame after frame. */
  private readonly sternList: Array<{ id: string; x: number; y: number; moving: boolean }> = [];

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly boats: BoatSystem,
    private readonly clock: Clock,
  ) {}

  /** Where each boat's stern is and whether it is under way (for the wake trails). */
  get sterns(): ReadonlyArray<{ id: string; x: number; y: number; moving: boolean }> {
    return this.sternList;
  }

  update(timeMs: number): void {
    this.sternList.length = 0;
    for (const boat of this.boats.boats) {
      this.draw(boat, this.sprites.get(boat.id) ?? this.create(boat), timeMs);
    }
  }

  private create(boat: Boat): BoatSprites {
    const s = this.scene;
    const sprites: BoatSprites = {
      shadow: s.add.image(0, 0, TEXTURE_KEYS.shadowMedium).setAlpha(0.8),
      wake: s.add.image(0, 0, TEXTURE_KEYS.wake).setAlpha(0.85),
      boat: s.add.image(0, 0, TEXTURE_KEYS.boat(boat.typeId, false)),
      bubble: s.add.image(0, 0, TEXTURE_KEYS.bubbleDone).setVisible(false),
    };
    this.sprites.set(boat.id, sprites);
    return sprites;
  }

  private draw(boat: Boat, sp: BoatSprites, timeMs: number): void {
    const berth = HARBOR_LAYOUT.berths[boat.berth] ?? HARBOR_LAYOUT.berths[0];
    const pose = boatPose(boat.status, boat.trip, this.clock.now(), berth, tripRoute(berth, boat.berth));
    const base = toScreen(pose.tx + 0.5, pose.ty + 0.5);
    // Gentle bob, a little stronger under way; each berth bobs out of step with the other.
    const phase = timeMs / (pose.moving ? 420 : 700) + boat.berth * 1.7;
    const bob = Math.round(Math.sin(phase) * (pose.moving ? 1 : 1.5));

    const key = TEXTURE_KEYS.boat(boat.typeId, pose.loaded);
    if (sp.boat.texture.key !== key) {
      sp.boat.setTexture(key);
    }
    const origin = originOf(key);
    sp.boat
      .setOrigin(origin.x, origin.y)
      .setPosition(base.x, base.y + bob)
      .setFlipX(pose.flip)
      .setDepth(base.y + 1)
      .setVisible(pose.visible);

    const shadow = contactShadowCentre(base);
    sp.shadow.setPosition(shadow.x, shadow.y).setDepth(base.y + 0.2).setVisible(pose.visible);

    // The wake trails from the stern: the right side for a boat facing left, and the reverse.
    const half = sp.boat.width * 0.32;
    sp.wake
      .setOrigin(pose.flip ? 1 : 0, 0.5)
      .setFlipX(pose.flip)
      .setPosition(base.x + (pose.flip ? -half : half), base.y + 1)
      .setDepth(base.y + 0.5)
      .setVisible(pose.visible && pose.moving);
    this.sternList.push({ id: boat.id, x: base.x + (pose.flip ? -half : half), y: base.y + 1, moving: pose.visible && pose.moving });

    const bubble = boat.status === 'returned' ? TEXTURE_KEYS.bubbleDone : boat.status === 'waiting-storage' ? TEXTURE_KEYS.bubbleWait : null;
    if (bubble && pose.visible) {
      if (sp.bubble.texture.key !== bubble) {
        sp.bubble.setTexture(bubble);
      }
      const top = base.y - sp.boat.height * origin.y;
      sp.bubble
        .setOrigin(0.5, 1)
        .setPosition(base.x, top - 2 + Math.round(Math.sin(timeMs / 300)))
        .setDepth(base.y + 2)
        .setVisible(true);
    } else {
      sp.bubble.setVisible(false);
    }
  }
}
