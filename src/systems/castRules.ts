import { HARBOR_LAYOUT } from '../data/harborLayout';
import { FISHING_TIMING } from '../data/fishing';
import { WORLD_TERRAIN } from '../data/world/harborTerrain';
import type { TilePoint } from '../render/iso';
import type { Point } from '../types';
import { screenDeltaToTile } from './movement';

/**
 * Cast rules. The player may cast only from a pier tile into the designated fishing
 * water, in the direction they face. Everything is in tile space, so the rule is
 * independent of how the screen is drawn.
 */
export interface CastProbe {
  isDeck(tx: number, ty: number): boolean;
  isWater(tx: number, ty: number): boolean;
  inSpot(tx: number, ty: number): boolean;
}

export interface CastCheck {
  readonly ok: boolean;
  /** Where the bobber lands, in tile space. Meaningful only when ok is true. */
  readonly target: TilePoint;
}

/** Tile point a cast lands on, from the feet and a screen-space facing unit vector. */
export function castTarget(feet: TilePoint, facingScreen: Point): TilePoint {
  const d = screenDeltaToTile(facingScreen.x, facingScreen.y);
  const len = Math.hypot(d.tx, d.ty) || 1;
  const k = FISHING_TIMING.castDistanceTiles / len;
  return { tx: feet.tx + d.tx * k, ty: feet.ty + d.ty * k };
}

/** Checks whether a cast from these feet, facing this way, is allowed. */
export function checkCast(feet: TilePoint, facingScreen: Point, probe: CastProbe): CastCheck {
  const target = castTarget(feet, facingScreen);
  const fx = Math.floor(feet.tx);
  const fy = Math.floor(feet.ty);
  const tx = Math.floor(target.tx);
  const ty = Math.floor(target.ty);
  const ok = probe.isDeck(fx, fy) && probe.isWater(tx, ty) && probe.inSpot(tx, ty);
  return { ok, target };
}

/** The probe for the real harbor layout. */
export const HARBOR_CAST_PROBE: CastProbe = {
  // The starting pier is Dock terrain; built extensions are not cast from (unchanged rule).
  isDeck: (tx, ty) => WORLD_TERRAIN.kindAt(tx, ty) === 'Dock',
  isWater: (tx, ty) => WORLD_TERRAIN.isWater(tx, ty),
  inSpot: (tx, ty) => {
    const r = HARBOR_LAYOUT.fishingSpot;
    return tx >= r.tx0 && tx <= r.tx1 && ty >= r.ty0 && ty <= r.ty1;
  },
};
