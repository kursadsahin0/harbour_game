import { BOAT_ORDER, type BoatTypeId } from './boats';
import { HARBOR_LAYOUT, LEVEL_DECOR, type DecorItem, type DecorKind } from './harborLayout';
import type { TilePoint } from '../render/iso';

/**
 * The captain boat (P13.4, P13.0 §6.2 / D-P13-02): the player's own boat for sailing the open
 * world. It is not part of the fleet and not part of the economy: it is never bought, carries no
 * fish, burns no fuel and pays no upkeep. Its class is the best boat type the player owns in the
 * fleet, worked out from the fleet whenever it is needed and never saved.
 *
 * Every captain-boat number lives here. Speeds follow P13.0 §6.3 (tiles per second, converted to
 * screen pixels per second like the player's walking speed: one tile along an axis is about
 * 17.9 px on screen).
 */
export interface CaptainClassDef {
  readonly id: BoatTypeId;
  /** Top speed, in world pixels per second along the screen direction (as PLAYER.moveSpeedPx). */
  readonly speedPx: number;
}

export const CAPTAIN_CLASSES: Readonly<Record<BoatTypeId, CaptainClassDef>> = {
  // P13.0 §6.3: Kayık 3.5, Motorbot 5, Trol 4.5 tiles/s ≈ 63 / 90 / 80 px/s.
  rowboat: { id: 'rowboat', speedPx: 63 },
  motorSkiff: { id: 'motorSkiff', speedPx: 90 },
  trawler: { id: 'trawler', speedPx: 80 },
};

export const CAPTAIN = {
  /** Half-size of the hull's collision box, in tiles (P13.0 §6.4 suggests 0.6). */
  hullHalfTiles: 0.55,
  /**
   * How fast the boat reaches the stick's speed: velocity closes on its target by
   * 1 - exp(-accel · dt) each step (frame-rate independent). 3/s: about 0.75 s to 90 %.
   */
  accelPerSec: 3,
  /** Coasting to a stop with the stick released: slower than speeding up, so it glides. */
  brakePerSec: 2.2,
  /** Largest move tested for collision at once, in tiles: no tunnelling through a 1-tile spit. */
  maxSubstepTiles: 0.25,
  /** Feet within this distance (tiles) of the hull centre may board. */
  boardRadiusTiles: 2,
  /** A landing spot must lie within this distance (tiles) of the hull centre. */
  landRadiusTiles: 2.2,
  /** After boarding or landing, the next change waits this long (one press, one change). */
  switchCooldownMs: 400,
  /**
   * The captain boat's own mooring: north of the main pier, clear of the fleet berths, their
   * lanes, the fishing spot and every interactable. Boarding is from the deck at (17.5, 10.4).
   */
  mooring: { tx: 17.5, ty: 8.7 } as TilePoint,
  /** Camera: smoothing rate (1/s) and look-ahead along the boat's travel (P13.0 §7.3). */
  cameraRate: 6,
  cameraLeadSeconds: 0.6,
  cameraMaxLeadPx: 60,
  /** Chunk prefetch looks this far ahead along the boat's velocity (seconds of travel). */
  prefetchLeadSeconds: 2.5,
} as const;

/** Decor in the water that a boat cannot sail through (moored atmosphere boats). */
const WATER_OBSTACLE_KINDS: ReadonlySet<DecorKind> = new Set<DecorKind>(['boatSmallRed', 'boatSmallBlue', 'boatSailRed', 'boatSailGreen']);

/**
 * Tiles held by moored atmosphere boats at a harbor level (base layout plus the level decor up to
 * that level, as HarborBuildings shows it). Rocks are already solid in CollisionSystem.
 */
export function waterObstacleTiles(level: number): Set<string> {
  const items: DecorItem[] = [...HARBOR_LAYOUT.decor];
  for (const [lv, list] of Object.entries(LEVEL_DECOR)) {
    if (Number(lv) <= level) items.push(...list);
  }
  return new Set(items.filter((d) => WATER_OBSTACLE_KINDS.has(d.kind)).map((d) => `${d.tx},${d.ty}`));
}

/**
 * The captain boat's class: the best boat type in the fleet (Kayık → Motorbot → Trol), or null
 * when the player owns no boat yet. Then there is no captain boat: it is handed over with the
 * first fleet boat (P13.0: captain travel opens with "Kendi Teknen", the first Kayık).
 */
export function captainClassOf(fleet: ReadonlyArray<{ readonly typeId: BoatTypeId | string }>): CaptainClassDef | null {
  let best = -1;
  for (const boat of fleet) {
    best = Math.max(best, BOAT_ORDER.indexOf(boat.typeId as BoatTypeId));
  }
  return best < 0 ? null : CAPTAIN_CLASSES[BOAT_ORDER[best]];
}
