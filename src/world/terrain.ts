import type { TileRect } from '../render/iso';
import { cellIndex, clipToWorld, WORLD_GRID } from './worldGrid';

/**
 * Terrain data model (P13.1): what each world cell is made of, independent of how it is drawn.
 * Collision, cast rules, placement and the ground renderer read it; nothing here knows Phaser.
 *
 * Walking and sailing are separate rules: a cell can be walkable, boat-passable, both or
 * neither. Buildings, decor and NPCs are not terrain; they are added on top by CollisionSystem.
 */
export const TERRAIN_KINDS = ['Unknown', 'DeepWater', 'ShallowWater', 'Sand', 'Grass', 'Rock', 'Dock'] as const;
export type TerrainKind = (typeof TERRAIN_KINDS)[number];

export interface TerrainRule {
  /** The player can stand on it. */
  readonly walkable: boolean;
  /** A boat can sail over it (boat classes and depth limits come later, P13.4). */
  readonly boatPassable: boolean;
  /** Open water: a cast can land in it. */
  readonly water: boolean;
  /** Natural ground a building plot may sit on. */
  readonly land: boolean;
}

export const TERRAIN_RULES: Readonly<Record<TerrainKind, TerrainRule>> = {
  /** Not authored yet, or outside the world: blocks everything (safe default). */
  Unknown: { walkable: false, boatPassable: false, water: false, land: false },
  DeepWater: { walkable: false, boatPassable: true, water: true, land: false },
  ShallowWater: { walkable: false, boatPassable: true, water: true, land: false },
  Sand: { walkable: true, boatPassable: false, water: false, land: true },
  Grass: { walkable: true, boatPassable: false, water: false, land: true },
  /** Cliffs and rocky ground: neither walked nor sailed. */
  Rock: { walkable: false, boatPassable: false, water: false, land: true },
  /** Pier deck: walked on; boats moor beside it, not over it. */
  Dock: { walkable: true, boatPassable: false, water: false, land: false },
};

/** Rules indexed by stored code, for the lookup hot path. */
const RULES_BY_CODE: readonly TerrainRule[] = TERRAIN_KINDS.map((k) => TERRAIN_RULES[k]);

/** Read-only queries on terrain, by world cell. Fractional input is floored to its cell. */
export interface TerrainView {
  kindAt(tx: number, ty: number): TerrainKind;
  isWalkable(tx: number, ty: number): boolean;
  isBoatPassable(tx: number, ty: number): boolean;
  isWater(tx: number, ty: number): boolean;
  isLand(tx: number, ty: number): boolean;
}

/**
 * The whole world's terrain in one byte per cell (256 x 256 = 64 KiB). Lookups are O(1) and
 * cells nobody painted read as Unknown. Painting touches only the given rectangle.
 */
export class TerrainMap implements TerrainView {
  private readonly cells = new Uint8Array(WORLD_GRID.cols * WORLD_GRID.rows);

  kindAt(tx: number, ty: number): TerrainKind {
    return TERRAIN_KINDS[this.codeAt(tx, ty)];
  }

  isWalkable(tx: number, ty: number): boolean {
    return RULES_BY_CODE[this.codeAt(tx, ty)].walkable;
  }

  isBoatPassable(tx: number, ty: number): boolean {
    return RULES_BY_CODE[this.codeAt(tx, ty)].boatPassable;
  }

  isWater(tx: number, ty: number): boolean {
    return RULES_BY_CODE[this.codeAt(tx, ty)].water;
  }

  isLand(tx: number, ty: number): boolean {
    return RULES_BY_CODE[this.codeAt(tx, ty)].land;
  }

  /** Stored code of a cell; 0 (Unknown) outside the world. */
  private codeAt(tx: number, ty: number): number {
    const i = cellIndex(tx, ty);
    return i < 0 ? 0 : this.cells[i];
  }

  /** A copy of every cell's stored code, row by row (index: cellIndex). For hashing and checks. */
  toBytes(): Uint8Array {
    return this.cells.slice();
  }

  /** Sets one cell. Cells outside the world are ignored and reported with false. */
  set(tx: number, ty: number, kind: TerrainKind): boolean {
    const i = cellIndex(tx, ty);
    if (i < 0) return false;
    this.cells[i] = TERRAIN_KINDS.indexOf(kind);
    return true;
  }

  /** Paints an inclusive rectangle, clipped to the world. */
  fillRect(r: TileRect, kind: TerrainKind): void {
    const clipped = clipToWorld(r);
    if (!clipped) return;
    const code = TERRAIN_KINDS.indexOf(kind);
    for (let ty = clipped.ty0; ty <= clipped.ty1; ty++) {
      const row = cellIndex(clipped.tx0, ty);
      this.cells.fill(code, row, row + (clipped.tx1 - clipped.tx0 + 1));
    }
  }
}
