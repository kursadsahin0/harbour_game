import type { Point } from '../types';

/**
 * The one isometric projection (2:1 diamond tiles, 32 x 16 px). Every system converts between
 * world tiles and pixels through this module; none keeps its own copy of the formulas.
 *
 * Three spaces (P13.1):
 * - World tiles (tx, ty): the simulation, layout, collision and saves. Fractional values are
 *   positions inside a tile; the cell is (floor(tx), floor(ty)). Negative values are valid.
 * - Iso pixels: the bare projection, with world tile (0, 0) at iso (0, 0).
 *     isoX = (tx - ty) * halfW,  isoY = (tx + ty) * halfH
 * - Scene pixels: where game objects are placed in HarborScene: iso pixels plus SCENE_ORIGIN.
 *   The origin keeps the Last Harbor exactly where it has always been drawn. The camera turns
 *   scene pixels into canvas pixels (zoom and scroll); UI scenes use canvas pixels only.
 *
 * `toScreen` / `toTile` are the world-tile <-> scene-pixel conversions; their historical names
 * say "screen", but they return scene (camera world) pixels, not canvas pixels.
 *
 * A tile (tx, ty) covers corners from (tx, ty) to (tx + 1, ty + 1).
 */
export const ISO = {
  halfW: 16,
  halfH: 8,
} as const;

/**
 * Where world tile corner (0, 0) sits in scene pixels. x = 30 * halfW puts the Last Harbor's
 * leftmost corner (tile 0, 30) at x = 0; y = 48 is headroom above its top corner for tall props.
 */
export const SCENE_ORIGIN: Point = { x: 30 * ISO.halfW, y: 48 };

export interface TilePoint {
  readonly tx: number;
  readonly ty: number;
}

/** Inclusive rectangle of tiles. */
export interface TileRect {
  readonly tx0: number;
  readonly ty0: number;
  readonly tx1: number;
  readonly ty1: number;
}

/** World tiles to iso pixels (no scene origin). */
export function tileToIso(tx: number, ty: number): Point {
  return { x: (tx - ty) * ISO.halfW, y: (tx + ty) * ISO.halfH };
}

/** Iso pixels to fractional world tiles: the exact inverse of tileToIso. */
export function isoToTile(p: Point): TilePoint {
  const u = p.x / ISO.halfW;
  const v = p.y / ISO.halfH;
  return { tx: (u + v) / 2, ty: (v - u) / 2 };
}

/** Projects a tile corner (or any fractional tile position) to scene pixels. */
export function toScreen(tx: number, ty: number): Point {
  const p = tileToIso(tx, ty);
  return { x: p.x + SCENE_ORIGIN.x, y: p.y + SCENE_ORIGIN.y };
}

/** Inverse projection: scene pixels to fractional world tiles. */
export function toTile(p: Point): TilePoint {
  return isoToTile({ x: p.x - SCENE_ORIGIN.x, y: p.y - SCENE_ORIGIN.y });
}

/**
 * A displacement in scene pixels as a displacement in tiles (the linear part of toTile).
 * Movement and casting use it, so "up" on the screen walks diagonally across the grid.
 */
export function sceneDeltaToTile(dx: number, dy: number): TilePoint {
  return isoToTile({ x: dx, y: dy });
}

/** Screen position of a tile's centre: where objects standing on it are anchored. */
export function tileCentre(tx: number, ty: number): Point {
  return toScreen(tx + 0.5, ty + 0.5);
}

/**
 * Depth of a flat tile someone can stand on (pier deck): the y of its top corner. Anything
 * standing with its feet on or in front of that corner draws above it, so a walker's feet never
 * go under the plank in front of them; things behind the deck (in the water) stay below it.
 */
export function flatTileDepth(tile: TilePoint): number {
  return toScreen(tile.tx, tile.ty).y;
}

/**
 * The cell containing a fractional tile position. Floors, so a point exactly on a cell edge
 * belongs to the cell on its positive side, and -0.5 is in cell -1 (not 0) for negatives too.
 */
export function cellOf(t: TilePoint): TilePoint {
  return { tx: Math.floor(t.tx), ty: Math.floor(t.ty) };
}

/** The whole tile under a scene-pixel point. */
export function tileAt(p: Point): TilePoint {
  return cellOf(toTile(p));
}

/** Whether a whole cell lies inside an inclusive tile rectangle. */
export function inTileRect(r: TileRect, tx: number, ty: number): boolean {
  return tx >= r.tx0 && tx <= r.tx1 && ty >= r.ty0 && ty <= r.ty1;
}

/** Scene-pixel rectangle (top-left corner and size). */
export interface SceneRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/**
 * The scene-pixel box that exactly encloses the diamonds of a tile rectangle, with `headroom`
 * pixels added above the top corner for props that stand taller than their tile.
 */
export function sceneBoundsOf(r: TileRect, headroom = 0): SceneRect {
  const left = toScreen(r.tx0, r.ty1 + 1).x;
  const right = toScreen(r.tx1 + 1, r.ty0).x;
  const top = toScreen(r.tx0, r.ty0).y - headroom;
  const bottom = toScreen(r.tx1 + 1, r.ty1 + 1).y;
  return { x: left, y: top, width: right - left, height: bottom - top };
}
