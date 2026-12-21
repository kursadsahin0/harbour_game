import { dockPropTiles } from '../data/world/ports';
import type { TilePoint } from '../render/iso';
import { HARBOR_LAYOUT, isDeckTileWith, type DecorItem, type DecorKind } from '../data/harborLayout';
import { NPC_SOLID_TILES } from '../data/interactions';
import { WORLD_TERRAIN } from '../data/world/harborTerrain';
import type { TerrainView } from '../world/terrain';

/**
 * Tile-based walkability. A position can be stood on when every corner of the
 * feet's box is on walkable terrain (world/terrain.ts) or built deck, and not on a solid object. The feet box is much
 * smaller than the sprite, so collision never follows the visual size.
 *
 * Pure TypeScript (no Phaser) so the rules can be tested directly.
 */

/** Tiles covered by each solid decor kind, relative to its anchor tile. Unlisted kinds are not solid. */
const SOLID_FOOTPRINT: Partial<Record<DecorKind, ReadonlyArray<readonly [number, number]>>> = {
  shed: [[0, 0], [1, 0], [0, 1], [1, 1]],
  // Counter on two tiles along ty, and the seller's spot behind it.
  stall: [[0, 0], [0, 1], [-1, 0], [-1, 1]],
  barrel: [[0, 0]],
  crate: [[0, 0]],
  fishCrate: [[0, 0]],
  net: [[0, 0]],
  coil: [[0, 0]],
  lamp: [[0, 0]],
  dockBoard: [[0, 0]],
  rockLarge: [[0, 0]],
  rockSmall: [[0, 0]],
};

export function solidTilesFrom(decor: readonly DecorItem[]): Set<string> {
  const solid = new Set<string>();
  for (const item of decor) {
    for (const [dx, dy] of SOLID_FOOTPRINT[item.kind] ?? []) {
      solid.add(tileKey(item.tx + dx, item.ty + dy));
    }
  }
  return solid;
}

/** Tiles NPCs stand on, as tile keys. */
export function npcSolidTiles(): Set<string> {
  return new Set(NPC_SOLID_TILES.map((t) => tileKey(t.tx, t.ty)));
}

export function tileKey(tx: number, ty: number): string {
  return `${tx},${ty}`;
}

/** Offsets of the four feet-box corners, scaled by the radius. */
const CORNERS: ReadonlyArray<readonly [number, number]> = [
  [-1, -1],
  [1, -1],
  [-1, 1],
  [1, 1],
];

export class CollisionSystem {
  private extensions = 0;
  private buildings: ReadonlySet<string> = new Set();

  constructor(
    private readonly solid: ReadonlySet<string>,
    private readonly terrain: TerrainView = WORLD_TERRAIN,
  ) {}

  /** Built pier extensions become walkable deck (GDD 19.1). */
  setPierExtensions(count: number): void {
    this.extensions = Math.max(0, Math.floor(count));
  }

  /** Pier extensions built (their deck is walkable, and closed to boats). */
  get pierExtensions(): number {
    return this.extensions;
  }

  /** A solid object or a building stands on this tile (whatever the terrain under it). */
  isBlockedTile(tx: number, ty: number): boolean {
    const key = tileKey(Math.floor(tx), Math.floor(ty));
    return this.solid.has(key) || this.buildings.has(key);
  }

  /** Tiles covered by buildings and construction sites are solid. */
  setBuildingTiles(tiles: ReadonlySet<string>): void {
    this.buildings = new Set(tiles);
  }

  /** The default collision: the harbor's solid decor, the tiles NPCs stand on, and the props of the other ports' docks (P13.5). */
  static forHarbor(): CollisionSystem {
    return new CollisionSystem(new Set([...solidTilesFrom(HARBOR_LAYOUT.decor), ...npcSolidTiles(), ...dockPropTiles()]));
  }

  /**
   * Whole-tile test: walkable terrain (or a built pier extension) and not blocked by a solid
   * object. Unknown terrain, outside the authored world, is never walkable.
   */
  isWalkableTile(tx: number, ty: number): boolean {
    if (!(this.terrain.isWalkable(tx, ty) || isDeckTileWith(this.extensions, tx, ty))) {
      return false;
    }
    const key = tileKey(tx, ty);
    return !this.solid.has(key) && !this.buildings.has(key);
  }

  /** The feet's box, centred on `at` with half-size `radius`, is entirely walkable. */
  canStand(at: TilePoint, radius: number): boolean {
    return CORNERS.every(([sx, sy]) => {
      const tx = Math.floor(at.tx + sx * radius);
      const ty = Math.floor(at.ty + sy * radius);
      return this.isWalkableTile(tx, ty);
    });
  }

  /**
   * Moves as far as the collision allows. Tries the whole step, then each axis on its own,
   * so the player slides along walls instead of stopping dead.
   */
  tryMove(from: TilePoint, delta: TilePoint, radius: number): TilePoint {
    const whole = { tx: from.tx + delta.tx, ty: from.ty + delta.ty };
    if (this.canStand(whole, radius)) {
      return whole;
    }
    const alongX = { tx: from.tx + delta.tx, ty: from.ty };
    if (this.canStand(alongX, radius)) {
      return alongX;
    }
    const alongY = { tx: from.tx, ty: from.ty + delta.ty };
    if (this.canStand(alongY, radius)) {
      return alongY;
    }
    return from;
  }
}
