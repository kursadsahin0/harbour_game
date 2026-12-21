import { CAPTAIN } from '../data/captainBoat';
import { sceneDeltaToTile, type TilePoint } from '../render/iso';
import type { Point } from '../types';
import type { TerrainView } from '../world/terrain';
import { clampLength } from './movement';

/**
 * Sea travel with the captain boat (P13.4): hull collision, movement, boarding, landing and the
 * check of a loaded position. Pure TypeScript, no Phaser: the scene and the CaptainBoat sprite
 * only feed input in and draw the result.
 *
 * The boat never reads the fleet's state and the fleet never reads the boat's: the two systems
 * share nothing but the boat-type table the captain class is taken from.
 */

/** Offsets of the hull's sample points, as fractions of the half-size: 3 x 3, never > 1 tile apart. */
const HULL_SAMPLES: ReadonlyArray<readonly [number, number]> = [
  [-1, -1], [0, -1], [1, -1],
  [-1, 0], [0, 0], [1, 0],
  [-1, 1], [0, 1], [1, 1],
];

/**
 * Where the captain boat may float. A cell is open when its terrain lets boats through (deep or
 * shallow water; never land, rock, dock or Unknown, so never outside the world) and nothing else
 * holds it (`blocked`: built pier extensions, rocks and moored boats in the water).
 */
export class SeaCollision {
  constructor(
    private readonly terrain: TerrainView,
    private readonly blocked: (tx: number, ty: number) => boolean = () => false,
  ) {}

  isOpenTile(tx: number, ty: number): boolean {
    return this.terrain.isBoatPassable(tx, ty) && !this.blocked(tx, ty);
  }

  /** The hull's box, centred on `at` with half-size `half` (tiles), lies on open cells only. */
  canFloat(at: TilePoint, half: number = CAPTAIN.hullHalfTiles): boolean {
    if (!Number.isFinite(at.tx) || !Number.isFinite(at.ty)) return false;
    return HULL_SAMPLES.every(([sx, sy]) => this.isOpenTile(Math.floor(at.tx + sx * half), Math.floor(at.ty + sy * half)));
  }

  /** Moves as far as the hull fits: the whole step, else each tile axis alone (slides along coasts). */
  tryMove(from: TilePoint, delta: TilePoint, half: number = CAPTAIN.hullHalfTiles): TilePoint {
    const whole = { tx: from.tx + delta.tx, ty: from.ty + delta.ty };
    if (this.canFloat(whole, half)) return whole;
    const alongX = { tx: from.tx + delta.tx, ty: from.ty };
    if (delta.tx !== 0 && this.canFloat(alongX, half)) return alongX;
    const alongY = { tx: from.tx, ty: from.ty + delta.ty };
    if (delta.ty !== 0 && this.canFloat(alongY, half)) return alongY;
    return from;
  }
}

export interface BoatMotion {
  /** Hull centre, tile space. */
  readonly pos: TilePoint;
  /** Velocity on screen, world pixels per second. */
  readonly vel: Point;
}

export interface BoatStep extends BoatMotion {
  /** True when the hull hit something this step and was stopped or slid. */
  readonly bumped: boolean;
}

/** Longest step simulated at once (a hidden tab or a long frame must not fling the boat). */
const MAX_STEP_MS = 100;

/**
 * One movement step. `input` is the screen direction from the keyboard or the joystick; it is
 * clamped to length 1, so diagonal input is never faster. The velocity closes on
 * `input · speedPx` exponentially and the distance is the exact integral of that curve, so the
 * path is the same at 30 and at 144 frames per second. The move is tested in sub-steps of at most
 * CAPTAIN.maxSubstepTiles, so the hull never jumps over a thin spit of land.
 */
export function stepBoat(state: BoatMotion, input: Point, speedPx: number, deltaMs: number, sea: SeaCollision): BoatStep {
  const dt = Math.min(Math.max(0, deltaMs), MAX_STEP_MS) / 1000;
  if (dt === 0) return { ...state, bumped: false };
  const dir = clampLength(input);
  const steering = dir.x !== 0 || dir.y !== 0;
  const rate = steering ? CAPTAIN.accelPerSec : CAPTAIN.brakePerSec;
  const target = { x: dir.x * speedPx, y: dir.y * speedPx };
  const decay = Math.exp(-rate * dt);
  const gain = (1 - decay) / rate;
  const dx = target.x * dt + (state.vel.x - target.x) * gain;
  const dy = target.y * dt + (state.vel.y - target.y) * gain;
  let vel = { x: target.x + (state.vel.x - target.x) * decay, y: target.y + (state.vel.y - target.y) * decay };
  // A drifting boat below a pixel per second has stopped.
  if (!steering && Math.hypot(vel.x, vel.y) < 1) vel = { x: 0, y: 0 };

  const want = sceneDeltaToTile(dx, dy);
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(want.tx), Math.abs(want.ty)) / CAPTAIN.maxSubstepTiles));
  const sub = { tx: want.tx / n, ty: want.ty / n };
  let pos = state.pos;
  let bumped = false;
  for (let i = 0; i < n; i++) {
    const next = sea.tryMove(pos, sub);
    if (next.tx !== pos.tx + sub.tx || next.ty !== pos.ty + sub.ty) bumped = true;
    pos = next;
  }
  if (bumped) {
    // Keep only the speed the hull really had: it slides along a coast and stops against it.
    const moved = { tx: pos.tx - state.pos.tx, ty: pos.ty - state.pos.ty };
    const screen = { x: (moved.tx - moved.ty) * 16, y: (moved.tx + moved.ty) * 8 };
    vel = { x: screen.x / dt, y: screen.y / dt };
    if (Math.hypot(vel.x, vel.y) > speedPx) {
      const s = speedPx / Math.hypot(vel.x, vel.y);
      vel = { x: vel.x * s, y: vel.y * s };
    }
  }
  return { pos, vel, bumped };
}

/** Feet close enough to the hull to step aboard. */
export function canBoard(feet: TilePoint, boat: TilePoint, radius: number = CAPTAIN.boardRadiusTiles): boolean {
  return Math.hypot(feet.tx - boat.tx, feet.ty - boat.ty) <= radius;
}

/**
 * The nearest place to step ashore from a boat at `boat`: the centre of a cell within `radius`
 * tiles where the player can stand (`canStand`: walkable, no solid object, reachable on foot from
 * the harbor). Null when there is none: open sea, rock, an island or Saltmere (no dock there
 * before P13.5).
 */
export function findLandingSpot(boat: TilePoint, canStand: (p: TilePoint) => boolean, radius: number = CAPTAIN.landRadiusTiles): TilePoint | null {
  let best: TilePoint | null = null;
  let bestD = Infinity;
  const r = Math.ceil(radius) + 1;
  const cx = Math.floor(boat.tx);
  const cy = Math.floor(boat.ty);
  for (let ty = cy - r; ty <= cy + r; ty++) {
    for (let tx = cx - r; tx <= cx + r; tx++) {
      const p = { tx: tx + 0.5, ty: ty + 0.5 };
      const d = Math.hypot(p.tx - boat.tx, p.ty - boat.ty);
      // Ties go to the lower row, then column: the result never depends on search order.
      if (d > radius || d > bestD || (d === bestD && best !== null)) continue;
      if (!canStand(p)) continue;
      best = p;
      bestD = d;
    }
  }
  return best;
}

export type HelmMode = 'onFoot' | 'aboard';

/**
 * Who has the controls: the walking player or the captain boat. Boarding and landing are one
 * press each: after a change the next one waits CAPTAIN.switchCooldownMs, so a double press (or a
 * key and the touch button in the same frame) never boards and lands at once.
 */
export class CaptainHelm {
  private modeNow: HelmMode;
  private cooldown = 0;

  constructor(mode: HelmMode = 'onFoot') {
    this.modeNow = mode;
  }

  get mode(): HelmMode {
    return this.modeNow;
  }

  get aboard(): boolean {
    return this.modeNow === 'aboard';
  }

  /** True while a change was made too recently to allow another. */
  get coolingDown(): boolean {
    return this.cooldown > 0;
  }

  tick(deltaMs: number): void {
    this.cooldown = Math.max(0, this.cooldown - Math.max(0, deltaMs));
  }

  /** Steps aboard. False (no change) when already aboard or a change was just made. */
  board(): boolean {
    if (this.modeNow === 'aboard' || this.cooldown > 0) return false;
    this.modeNow = 'aboard';
    this.cooldown = CAPTAIN.switchCooldownMs;
    return true;
  }

  /**
   * Steps ashore whatever the cooldown: the 22:00 return puts the captain ashore when the boat
   * arrives (P13.5). False when already ashore.
   */
  forceLand(): boolean {
    if (this.modeNow === 'onFoot') return false;
    this.modeNow = 'onFoot';
    this.cooldown = CAPTAIN.switchCooldownMs;
    return true;
  }

  /** Steps ashore. False (no change) when already ashore or a change was just made. */
  land(): boolean {
    if (this.modeNow === 'onFoot' || this.cooldown > 0) return false;
    this.modeNow = 'onFoot';
    this.cooldown = CAPTAIN.switchCooldownMs;
    return true;
  }
}

/** The saved position as the save holds it (schema v2). */
export interface SavedPosition {
  readonly player: { readonly tx: number; readonly ty: number; readonly mode: HelmMode };
  readonly captainBoat: { readonly tx: number; readonly ty: number };
}

export interface PositionRules {
  /** The player can stand here and could have walked here from the harbor. */
  canStand(p: TilePoint): boolean;
  /** The captain boat's hull fits here. */
  canFloat(p: TilePoint): boolean;
}

export interface ResolvedPosition {
  readonly mode: HelmMode;
  /** Feet on land: where the player stands, or (aboard) the last safe spot ashore. */
  readonly feet: TilePoint;
  /** The captain boat's hull centre. */
  readonly boat: TilePoint;
  /** What had to be put right, for the log and the tests (empty for a clean save). */
  readonly repaired: readonly ('feet' | 'boat' | 'mode')[];
}

/**
 * Checks a loaded position before anything is placed (P13.4 §10). Nothing saved is trusted:
 * - the feet must be a spot the player can stand on and reach; otherwise the spawn;
 * - the boat must float, and when the player is ashore it must lie where they can board it again
 *   (a stand spot within reach); otherwise it goes back to its mooring;
 * - aboard needs a captain boat (a fleet boat owned) and a valid boat; otherwise the player is
 *   put ashore on the (checked) feet spot.
 */
export function resolveLoadedPosition(
  saved: SavedPosition | null,
  hasCaptainBoat: boolean,
  rules: PositionRules,
  spawn: TilePoint,
  mooring: TilePoint = CAPTAIN.mooring,
): ResolvedPosition {
  const repaired: Array<'feet' | 'boat' | 'mode'> = [];
  if (!saved) return { mode: 'onFoot', feet: spawn, boat: mooring, repaired };
  const finite = (p: { tx: number; ty: number }): boolean => Number.isFinite(p.tx) && Number.isFinite(p.ty);

  const feetOk = finite(saved.player) && rules.canStand(saved.player);
  const feet = feetOk ? { tx: saved.player.tx, ty: saved.player.ty } : spawn;
  if (!feetOk) repaired.push('feet');

  const boatSaved = saved.captainBoat;
  const floats = finite(boatSaved) && rules.canFloat(boatSaved);
  if (saved.player.mode === 'aboard') {
    if (hasCaptainBoat && floats) return { mode: 'aboard', feet, boat: { tx: boatSaved.tx, ty: boatSaved.ty }, repaired };
    repaired.push('mode');
    if (!floats) repaired.push('boat');
    return { mode: 'onFoot', feet, boat: mooring, repaired };
  }
  const boardable = floats && findLandingSpot(boatSaved, rules.canStand, CAPTAIN.boardRadiusTiles) !== null;
  if (!boardable) repaired.push('boat');
  return { mode: 'onFoot', feet, boat: boardable ? { tx: boatSaved.tx, ty: boatSaved.ty } : mooring, repaired };
}
