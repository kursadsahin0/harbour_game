import { inTileRect, sceneBoundsOf, type SceneRect, type TileRect } from '../render/iso';

/**
 * The open-world grid (P13.0 §2.2, P13.1). 256 x 256 isometric cells, tx and ty in
 * [-64, 191]. The Last Harbor keeps its cells at (0, 0)..(35, 29), so no layout, save or test
 * coordinate moves; the world grows around it in every direction.
 *
 * Pure data and maths: no Phaser. Positions are world tiles (see render/iso.ts).
 */
export const WORLD_GRID = {
  minTx: -64,
  minTy: -64,
  cols: 256,
  rows: 256,
} as const;

/** The whole world as an inclusive tile rectangle. */
export const WORLD_RECT: TileRect = {
  tx0: WORLD_GRID.minTx,
  ty0: WORLD_GRID.minTy,
  tx1: WORLD_GRID.minTx + WORLD_GRID.cols - 1,
  ty1: WORLD_GRID.minTy + WORLD_GRID.rows - 1,
};

/** The Last Harbor region: the original 36 x 30 map, unchanged. */
export const HARBOR_COLS = 36;
export const HARBOR_ROWS = 30;
export const HARBOR_REGION: TileRect = { tx0: 0, ty0: 0, tx1: HARBOR_COLS - 1, ty1: HARBOR_ROWS - 1 };

/** Whether a whole cell is in the Last Harbor region (the original 36 x 30 grid). */
export function inHarbor(tx: number, ty: number): boolean {
  return inTileRect(HARBOR_REGION, tx, ty);
}

/** Pixels above a region's top corner kept free for tall props (sheds, lamps, masts). */
export const SCENE_HEADROOM = 48;

/**
 * Scene-pixel box of the harbor region: (0, 0, 1056, 576), the area drawn today. The camera is
 * limited to it and the ground image covers it, until more of the world is drawn (P13.2+).
 */
export const HARBOR_SCENE_BOUNDS: SceneRect = sceneBoundsOf(HARBOR_REGION, SCENE_HEADROOM);

/** Scene-pixel box of the whole world: x -3616..4576, y -1024..3120. */
export const WORLD_SCENE_BOUNDS: SceneRect = sceneBoundsOf(WORLD_RECT, SCENE_HEADROOM);

/** Whether a whole cell is inside the world. Non-integer input is floored to its cell first. */
export function inWorld(tx: number, ty: number): boolean {
  return Number.isFinite(tx) && Number.isFinite(ty) && inTileRect(WORLD_RECT, Math.floor(tx), Math.floor(ty));
}

/**
 * Row-major index of a cell in a world-sized array, or -1 outside the world. Hot path (terrain
 * lookups): NaN and infinities fail the range test on their own, so no separate isFinite check.
 */
export function cellIndex(tx: number, ty: number): number {
  const x = Math.floor(tx) - WORLD_GRID.minTx;
  const y = Math.floor(ty) - WORLD_GRID.minTy;
  if (!(x >= 0 && x < WORLD_GRID.cols && y >= 0 && y < WORLD_GRID.rows)) return -1;
  return y * WORLD_GRID.cols + x;
}

/** Clamps a tile rectangle to the world; null when it lies wholly outside. */
export function clipToWorld(r: TileRect): TileRect | null {
  const tx0 = Math.max(r.tx0, WORLD_RECT.tx0);
  const ty0 = Math.max(r.ty0, WORLD_RECT.ty0);
  const tx1 = Math.min(r.tx1, WORLD_RECT.tx1);
  const ty1 = Math.min(r.ty1, WORLD_RECT.ty1);
  return tx0 > tx1 || ty0 > ty1 ? null : { tx0, ty0, tx1, ty1 };
}
