import { COVE_TABLES, FISHING_SPOTS, inRects, type SpotDef } from '../../data/ext/fishingSpots';
import { POIS } from '../../data/ext/pois';
import { castTarget } from '../castRules';
import type { TilePoint } from '../../render/iso';
import type { Point } from '../../types';
import { WORLD_TERRAIN } from '../../data/world/harborTerrain';

/**
 * Where a rod cast can go (GDD 21 §21.3): from a Dock deck onto a spot's water, or from the shore
 * of a discovered cove onto the water next to it. Pure; the scene passes the terrain probe.
 */
export interface SpotProbe {
  isDeck(tx: number, ty: number): boolean;
  isWater(tx: number, ty: number): boolean;
  isLand(tx: number, ty: number): boolean;
}

export const WORLD_SPOT_PROBE: SpotProbe = {
  isDeck: (tx, ty) => WORLD_TERRAIN.kindAt(tx, ty) === 'Dock',
  isWater: (tx, ty) => WORLD_TERRAIN.isWater(tx, ty),
  isLand: (tx, ty) => WORLD_TERRAIN.isWalkable(tx, ty),
};

/** A cove's water reaches this far (tiles) from its POI. */
export const COVE_REACH = 3;

export interface SpotCast {
  /** The spot the bobber would land in, or null when the target is no fishing water. */
  readonly spot: SpotDef | null;
  /** Cast allowed: a spot, the right footing, and a rod good enough. */
  readonly ok: boolean;
  /** A spot is there but the rod is too weak for it. */
  readonly rodTooWeak: boolean;
  readonly target: TilePoint;
}

const coveSpots = new Map<string, SpotDef>();

/** The cove spot of a cove POI (built once). */
export function coveSpot(poiId: string): SpotDef | null {
  const poi = POIS.find((p) => p.id === poiId && p.kind === 'cove');
  if (!poi) return null;
  let s = coveSpots.get(poiId);
  if (!s) {
    s = {
      id: poi.id,
      nameTr: poi.nameTr,
      nameEn: poi.nameEn,
      region: poi.region,
      depth: 'shallow',
      water: [{ tx0: Math.floor(poi.tx) - COVE_REACH, ty0: Math.floor(poi.ty) - COVE_REACH, tx1: Math.floor(poi.tx) + COVE_REACH, ty1: Math.floor(poi.ty) + COVE_REACH }],
      from: 'shore',
      minRod: 0,
      needsPoi: poi.id,
      table: COVE_TABLES[poi.region],
      legendary: null,
    };
    coveSpots.set(poiId, s);
  }
  return s;
}

export function spotCast(feet: TilePoint, facingScreen: Point, rodTier: number, found: (poiId: string) => boolean, probe: SpotProbe = WORLD_SPOT_PROBE): SpotCast {
  const target = castTarget(feet, facingScreen);
  const fx = Math.floor(feet.tx);
  const fy = Math.floor(feet.ty);
  const tx = Math.floor(target.tx);
  const ty = Math.floor(target.ty);
  const none: SpotCast = { spot: null, ok: false, rodTooWeak: false, target };
  if (!probe.isWater(tx, ty)) return none;
  let spot: SpotDef | null = null;
  if (probe.isDeck(fx, fy)) spot = FISHING_SPOTS.find((s) => s.from === 'deck' && inRects(s.water, tx, ty)) ?? null;
  if (!spot && probe.isLand(fx, fy)) {
    for (const p of POIS) {
      if (p.kind !== 'cove' || !found(p.id)) continue;
      const s = coveSpot(p.id);
      if (s && inRects(s.water, tx, ty)) {
        spot = s;
        break;
      }
    }
  }
  if (!spot) return none;
  const weak = rodTier < spot.minRod;
  return { spot, ok: !weak, rodTooWeak: weak, target };
}
