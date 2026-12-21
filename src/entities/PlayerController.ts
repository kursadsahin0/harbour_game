import Phaser from 'phaser';
import { PLAYER_H } from '../assets/sprites/player';
import { TEXTURE_KEYS } from '../assets/textures';
import { PLAYER } from '../data/player';
import { toScreen, type TilePoint } from '../render/iso';
import type { Point } from '../types';
import { CollisionSystem } from '../systems/CollisionSystem';
import { reachableFromDock } from '../data/world/walkZones';
import { screenDeltaToTile, stepDistancePx } from '../systems/movement';

export type Facing = 'down' | 'up' | 'side';

const WALK_FPS = 8;
/** The sprite is anchored on its feet, the last pixel row of the frame. */
const ORIGIN = { x: 0.5, y: (PLAYER_H - 1) / PLAYER_H } as const;

/**
 * The player's character on the isometric harbor. Its position is kept in tile space,
 * so the collision check and the feet are the same point. Walk animations and the
 * sprite's depth (its feet's screen y) follow from that position.
 */
export class PlayerController {
  readonly sprite: Phaser.GameObjects.Sprite;
  private tile: TilePoint;
  private facing: Facing = 'down';
  private facingSign = 1;
  private moving = false;

  constructor(
    scene: Phaser.Scene,
    private readonly collision: CollisionSystem,
    start: TilePoint,
  ) {
    createWalkAnimations(scene);
    this.tile = start;
    const s = toScreen(start.tx, start.ty);
    this.sprite = scene.add
      .sprite(s.x, s.y, TEXTURE_KEYS.player, 'down-0')
      .setOrigin(ORIGIN.x, ORIGIN.y);
    this.apply();
  }

  /** Feet position in tile space. Also the point interactions are measured from. */
  get feet(): TilePoint {
    return this.tile;
  }

  /** Feet position in world pixels, for the camera to follow. */
  get screenPosition(): Point {
    return { x: this.sprite.x, y: this.sprite.y };
  }

  /** Which way the player faces: down and up are toward and away from the viewer. */
  get facingKind(): Facing {
    return this.facing;
  }

  /** Screen-space unit vector of the facing, used for casts. */
  get facingScreen(): Point {
    if (this.facing === 'down') {
      return { x: 0, y: 1 };
    }
    if (this.facing === 'up') {
      return { x: 0, y: -1 };
    }
    return { x: this.facingSign, y: 0 };
  }

  get isMoving(): boolean {
    return this.moving;
  }

  /**
   * Puts the player on a saved tile (P11) when they can stand there and could have walked there
   * from a dock (P13.3: the harbor coast; P13.5: also the area round another port's dock, which
   * they can always walk back to). False, and no move, otherwise.
   */
  placeAt(tile: TilePoint): boolean {
    if (
      !Number.isFinite(tile.tx) ||
      !Number.isFinite(tile.ty) ||
      !this.collision.canStand(tile, PLAYER.feetRadiusTiles) ||
      !reachableFromDock(tile)
    ) {
      return false;
    }
    this.tile = { tx: tile.tx, ty: tile.ty };
    this.moving = false;
    this.apply();
    return true;
  }

  /** Moves by a screen-space direction (length at most 1), with collision and the central speed setting. */
  update(deltaMs: number, direction: Point): void {
    const px = stepDistancePx(direction, PLAYER.moveSpeedPx, deltaMs);
    const next = this.collision.tryMove(this.tile, screenDeltaToTile(px.x, px.y), PLAYER.feetRadiusTiles);
    this.moving = next.tx !== this.tile.tx || next.ty !== this.tile.ty;
    this.tile = next;

    if (direction.x !== 0 || direction.y !== 0) {
      this.facing = Math.abs(direction.y) >= Math.abs(direction.x) ? (direction.y > 0 ? 'down' : 'up') : 'side';
      if (this.facing === 'side') {
        this.facingSign = direction.x < 0 ? -1 : 1;
        this.sprite.setFlipX(this.facingSign < 0);
      }
    }
    this.apply();
  }

  private apply(): void {
    const s = toScreen(this.tile.tx, this.tile.ty);
    this.sprite.setPosition(s.x, s.y);
    // Feet's base line decides draw order against decks, decor and other sprites.
    this.sprite.setDepth(s.y + 0.6);

    const animKey = `walk-${this.facing}`;
    if (this.moving) {
      if (this.sprite.anims.currentAnim?.key !== animKey) {
        this.sprite.play(animKey);
      }
    } else {
      this.sprite.anims.stop();
      this.sprite.setFrame(`${this.facing}-0`);
    }
  }
}

/** Registers the three walk cycles once per game. Each cycle swaps the two walk frames. */
function createWalkAnimations(scene: Phaser.Scene): void {
  for (const dir of ['down', 'up', 'side'] as const) {
    const key = `walk-${dir}`;
    if (scene.anims.exists(key)) {
      continue;
    }
    scene.anims.create({
      key,
      frames: [
        { key: TEXTURE_KEYS.player, frame: `${dir}-0` },
        { key: TEXTURE_KEYS.player, frame: `${dir}-1` },
      ],
      frameRate: WALK_FPS,
      repeat: -1,
    });
  }
}
