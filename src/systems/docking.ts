import { CAPTAIN } from '../data/captainBoat';
import { DOCKS, dockById, HOME_DOCK, type DockId, type DockPoint } from '../data/world/ports';
import { toScreen, type TilePoint } from '../render/iso';
import type { Point } from '../types';
import { cellIndex, WORLD_GRID } from '../world/worldGrid';
import { canBoard, resolveLoadedPosition, type HelmMode, type PositionRules, type SeaCollision } from './seaTravel';

/**
 * Docking the captain boat at the ports (P13.5), the safe route at sea (A*), the 22:00 return to
 * port (P13.0 D-P13-08) and the check of a loaded position against the docks. Pure TypeScript, no
 * Phaser: the scene feeds input and time in and draws the result.
 */

// ---------------------------------------------------------------------------------------------
// Routes at sea
// ---------------------------------------------------------------------------------------------

const SQRT2 = Math.SQRT2;
const DIRS: ReadonlyArray<readonly [number, number, number]> = [
  [1, 0, 1],
  [-1, 0, 1],
  [0, 1, 1],
  [0, -1, 1],
  [1, 1, SQRT2],
  [1, -1, SQRT2],
  [-1, 1, SQRT2],
  [-1, -1, SQRT2],
];

/** Cells searched at most per route: the whole world, so a route is found whenever one exists. */
export const MAX_ROUTE_EXPANSIONS = WORLD_GRID.cols * WORLD_GRID.rows;

/** Centre of a cell. */
const centre = (tx: number, ty: number): TilePoint => ({ tx: tx + 0.5, ty: ty + 0.5 });

/** The straight line from a to b keeps the whole hull afloat (sampled every quarter tile). */
export function clearLine(sea: SeaCollision, a: TilePoint, b: TilePoint): boolean {
  const d = Math.hypot(b.tx - a.tx, b.ty - a.ty);
  const n = Math.max(1, Math.ceil(d / 0.25));
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    if (!sea.canFloat({ tx: a.tx + (b.tx - a.tx) * t, ty: a.ty + (b.ty - a.ty) * t })) return false;
  }
  return true;
}

/** A floating cell centre near `p` that the hull can reach in a straight line, or null. */
function nearestNode(sea: SeaCollision, p: TilePoint): { tx: number; ty: number } | null {
  const cx = Math.floor(p.tx);
  const cy = Math.floor(p.ty);
  let best: { tx: number; ty: number } | null = null;
  let bestD = Infinity;
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      const c = centre(cx + dx, cy + dy);
      const d = Math.hypot(c.tx - p.tx, c.ty - p.ty);
      if (d >= bestD || !sea.canFloat(c) || !clearLine(sea, p, c)) continue;
      best = { tx: cx + dx, ty: cy + dy };
      bestD = d;
    }
  }
  return best;
}

/** Min-heap of cell indices by priority. */
class Heap {
  private readonly items: number[] = [];
  private readonly prio: number[] = [];
  get size(): number {
    return this.items.length;
  }
  push(item: number, p: number): void {
    const a = this.items;
    const q = this.prio;
    a.push(item);
    q.push(p);
    let i = a.length - 1;
    while (i > 0) {
      const up = (i - 1) >> 1;
      if (q[up] <= q[i]) break;
      [a[up], a[i]] = [a[i], a[up]];
      [q[up], q[i]] = [q[i], q[up]];
      i = up;
    }
  }
  pop(): number {
    const a = this.items;
    const q = this.prio;
    const top = a[0];
    const lastItem = a.pop() as number;
    const lastPrio = q.pop() as number;
    if (a.length > 0) {
      a[0] = lastItem;
      q[0] = lastPrio;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1;
        const r = l + 1;
        let m = i;
        if (l < a.length && q[l] < q[m]) m = l;
        if (r < a.length && q[r] < q[m]) m = r;
        if (m === i) break;
        [a[m], a[i]] = [a[i], a[m]];
        [q[m], q[i]] = [q[i], q[m]];
        i = m;
      }
    }
    return top;
  }
}

/**
 * The shortest safe route for the hull from `from` to `to` (A*, game-ai skill): nodes are cell
 * centres where the hull floats, 8 neighbours, a diagonal only when both side cells are open (no
 * cutting past a coast corner), octile heuristic (admissible with costs 1 and √2). The route
 * starts at `from`, ends at `to` and is pulled straight where the line stays afloat. Null when
 * there is no route (or the search limit is reached).
 */
export function seaRoute(sea: SeaCollision, from: TilePoint, to: TilePoint, maxExpansions = MAX_ROUTE_EXPANSIONS): TilePoint[] | null {
  if (!sea.canFloat(from) || !sea.canFloat(to)) return null;
  if (clearLine(sea, from, to)) return [from, to];
  const s = nearestNode(sea, from);
  const g = nearestNode(sea, to);
  if (!s || !g) return null;
  const n = WORLD_GRID.cols * WORLD_GRID.rows;
  const cost = new Float64Array(n).fill(Infinity);
  const prev = new Int32Array(n).fill(-1);
  const closed = new Uint8Array(n);
  const open = new Heap();
  const si = cellIndex(s.tx, s.ty);
  const gi = cellIndex(g.tx, g.ty);
  const h = (tx: number, ty: number): number => {
    const dx = Math.abs(tx - g.tx);
    const dy = Math.abs(ty - g.ty);
    return Math.max(dx, dy) + (SQRT2 - 1) * Math.min(dx, dy);
  };
  const floats = new Int8Array(n); // 0 unknown, 1 yes, -1 no
  const isNode = (tx: number, ty: number): boolean => {
    const i = cellIndex(tx, ty);
    if (i < 0) return false;
    if (floats[i] === 0) floats[i] = sea.canFloat(centre(tx, ty)) ? 1 : -1;
    return floats[i] === 1;
  };
  cost[si] = 0;
  open.push(si, h(s.tx, s.ty));
  let expanded = 0;
  while (open.size > 0) {
    const i = open.pop();
    if (closed[i]) continue;
    closed[i] = 1;
    if (i === gi) break;
    if (++expanded > maxExpansions) return null;
    const x = (i % WORLD_GRID.cols) + WORLD_GRID.minTx;
    const y = Math.floor(i / WORLD_GRID.cols) + WORLD_GRID.minTy;
    for (const [dx, dy, c] of DIRS) {
      const nx = x + dx;
      const ny = y + dy;
      if (!isNode(nx, ny)) continue;
      if (dx !== 0 && dy !== 0 && (!isNode(x + dx, y) || !isNode(x, y + dy))) continue;
      const j = cellIndex(nx, ny);
      if (closed[j]) continue;
      const nc = cost[i] + c;
      if (nc >= cost[j]) continue;
      cost[j] = nc;
      prev[j] = i;
      open.push(j, nc + h(nx, ny));
    }
  }
  if (!closed[gi]) return null;
  const cells: TilePoint[] = [];
  for (let i = gi; i !== -1; i = prev[i]) {
    cells.push(centre((i % WORLD_GRID.cols) + WORLD_GRID.minTx, Math.floor(i / WORLD_GRID.cols) + WORLD_GRID.minTy));
    if (i === si) break;
  }
  cells.reverse();
  return pullStraight(sea, [from, ...cells, to]);
}

/** Drops waypoints that a straight, afloat line can skip (string pulling). */
export function pullStraight(sea: SeaCollision, path: readonly TilePoint[]): TilePoint[] {
  if (path.length <= 2) return [...path];
  const out: TilePoint[] = [path[0]];
  let i = 0;
  while (i < path.length - 1) {
    let j = path.length - 1;
    while (j > i + 1 && !clearLine(sea, path[i], path[j])) j--;
    out.push(path[j]);
    i = j;
  }
  return out;
}

/** Length of a route in screen pixels (what the boat's speed is measured in). */
export function routeLengthPx(path: readonly TilePoint[]): number {
  let px = 0;
  for (let i = 1; i < path.length; i++) {
    const a = toScreen(path[i - 1].tx, path[i - 1].ty);
    const b = toScreen(path[i].tx, path[i].ty);
    px += Math.hypot(b.x - a.x, b.y - a.y);
  }
  return px;
}

// ---------------------------------------------------------------------------------------------
// Docking
// ---------------------------------------------------------------------------------------------

/** The open dock the boat is close enough to dock at (nearest berth first), or null. */
export function dockInReach(boat: TilePoint, docks: readonly DockPoint[]): DockPoint | null {
  let best: DockPoint | null = null;
  let bestD = Infinity;
  for (const d of docks) {
    if (!d.enabled) continue;
    const dist = Math.hypot(boat.tx - d.berth.tx, boat.ty - d.berth.ty);
    if (dist <= d.approachRadius && dist < bestD) {
      best = d;
      bestD = dist;
    }
  }
  return best;
}

/** How long the boat takes to glide into a berth: short, never a jump. */
export const DOCKING_MIN_MS = 350;
export const DOCKING_MAX_MS = 1200;
/** Gliding speed into the berth, screen px per second. */
const DOCKING_SPEED_PX = 70;

/**
 * The boat gliding into its berth along a safe route: one run, input ignored, eased at both ends,
 * always ending exactly on the berth. The scene owns at most one of these at a time.
 */
export class DockingManeuver {
  readonly dock: DockPoint;
  private readonly path: readonly TilePoint[];
  private readonly lengths: number[];
  private readonly total: number;
  readonly durationMs: number;
  private elapsed = 0;

  private constructor(dock: DockPoint, path: readonly TilePoint[]) {
    this.dock = dock;
    this.path = path;
    this.lengths = [0];
    for (let i = 1; i < path.length; i++) this.lengths.push(this.lengths[i - 1] + Math.hypot(path[i].tx - path[i - 1].tx, path[i].ty - path[i - 1].ty));
    this.total = this.lengths[this.lengths.length - 1];
    const ms = (routeLengthPx(path) / DOCKING_SPEED_PX) * 1000;
    this.durationMs = Math.min(DOCKING_MAX_MS, Math.max(DOCKING_MIN_MS, ms));
  }

  /**
   * Starts docking at `dock` from `boat`, or null when the dock is out of reach, closed, or no safe
   * glide into the berth exists (then nothing is offered).
   */
  static begin(dock: DockPoint, boat: TilePoint, sea: SeaCollision): DockingManeuver | null {
    if (!dock.enabled) return null;
    if (Math.hypot(boat.tx - dock.berth.tx, boat.ty - dock.berth.ty) > dock.approachRadius) return null;
    const path = seaRoute(sea, boat, dock.berth, 4000);
    return path ? new DockingManeuver(dock, path) : null;
  }

  get done(): boolean {
    return this.elapsed >= this.durationMs;
  }

  /** Moves on by `deltaMs` and returns the hull's position. */
  step(deltaMs: number): TilePoint {
    this.elapsed = Math.min(this.durationMs, this.elapsed + Math.max(0, deltaMs));
    return this.position;
  }

  get position(): TilePoint {
    if (this.done || this.total === 0) return { ...this.dock.berth };
    const t = this.elapsed / this.durationMs;
    const eased = t * t * (3 - 2 * t);
    const at = eased * this.total;
    let i = 1;
    while (i < this.lengths.length - 1 && this.lengths[i] < at) i++;
    const seg = this.lengths[i] - this.lengths[i - 1];
    const f = seg > 0 ? (at - this.lengths[i - 1]) / seg : 1;
    const a = this.path[i - 1];
    const b = this.path[i];
    return { tx: a.tx + (b.tx - a.tx) * f, ty: a.ty + (b.ty - a.ty) * f };
  }
}

/** The moored boat lets the player step aboard from the deck (feet close to the berth). */
export function canBoardDocked(feet: TilePoint, dock: DockPoint): boolean {
  return canBoard(feet, dock.berth, CAPTAIN.boardRadiusTiles);
}

// ---------------------------------------------------------------------------------------------
// 22:00 return to port (P13.0 D-P13-08, P13.5.1)
// ---------------------------------------------------------------------------------------------

/** Where the captain stands at 22:00. */
export interface NightState {
  readonly mode: HelmMode;
  /** The dock the boat is moored at (null: under way). */
  readonly dockedAt: string | null;
  /** The last dock the boat moored at (save v3). */
  readonly lastDock: string;
  /** A glide into a berth is under way. */
  readonly docking: boolean;
}

export type NightOutcome =
  | { readonly kind: 'stay' }
  | {
      readonly kind: 'land';
      readonly dock: DockPoint;
      readonly feet: TilePoint;
      readonly boat: TilePoint;
      readonly facing: 'left' | 'right';
      readonly dockedAt: DockId;
      readonly lastDock: DockId;
      /** True when the boat was moved from the sea (false: it was moored there already). */
      readonly moved: boolean;
    };

/**
 * The 22:00 rule (P13.0 D-P13-08: "denizdeyse son yanaştığı limana taşınır"), decided at once with
 * no route, no travel and no waiting:
 * - ashore: nothing changes;
 * - aboard and moored (not gliding): the captain steps ashore at that dock, the boat stays;
 * - aboard at sea or gliding in: the glide is dropped and the boat is put on the berth of the last
 *   dock (an unknown, removed or closed id falls back to the Last Harbor), the captain ashore at
 *   its disembark spot. Where the boat happened to be never picks the dock.
 */
export function nightReturn(state: NightState, docks: readonly DockPoint[] = DOCKS): NightOutcome {
  if (state.mode !== 'aboard') return { kind: 'stay' };
  const open = (id: string | null): DockPoint | null => docks.find((d) => d.id === id && d.enabled) ?? null;
  const home = open(HOME_DOCK) ?? (dockById(HOME_DOCK) as DockPoint);
  const moored = state.docking ? null : open(state.dockedAt);
  const dock = moored ?? open(state.lastDock) ?? home;
  return {
    kind: 'land',
    dock,
    feet: { ...dock.disembark },
    boat: { ...dock.berth },
    facing: dock.facing,
    dockedAt: dock.id,
    lastDock: dock.id,
    moved: moored === null,
  };
}

// The route planner and autopilot below are not used by the 22:00 rule since P13.5.1 (the boat is
// moved directly, as D-P13-08 says). They are kept, tested, for later features (e.g. the sea map).

/** Autopilot speed: this many times the class speed, so the return is short. */
export const RETURN_SPEED_FACTOR = 2;
/** A return that would take longer than this (real seconds) moves the boat instead (fallback). */
export const RETURN_MAX_SECONDS = 20;

export type ReturnPlan =
  | { readonly kind: 'sail'; readonly dock: DockPoint; readonly route: readonly TilePoint[]; readonly seconds: number }
  | { readonly kind: 'move'; readonly dock: DockPoint; readonly reason: 'no-route' | 'too-far' | 'no-float' };

/**
 * Where and how the boat goes home at 22:00: the last dock it moored at, by a safe route if one
 * exists and is short enough at autopilot speed; otherwise another open dock that is; otherwise
 * the boat is moved to the last dock directly (P13.0 D-P13-08: "son yanaştığı limana taşınır"),
 * never along an unsafe line.
 */
export function planReturn(boat: TilePoint, lastDock: DockPoint, docks: readonly DockPoint[], sea: SeaCollision, speedPx: number): ReturnPlan {
  if (!sea.canFloat(boat)) return { kind: 'move', dock: lastDock, reason: 'no-float' };
  const speed = speedPx * RETURN_SPEED_FACTOR;
  const order = [lastDock, ...docks.filter((d) => d.enabled && d.id !== lastDock.id).sort((a, b) => Math.hypot(boat.tx - a.berth.tx, boat.ty - a.berth.ty) - Math.hypot(boat.tx - b.berth.tx, boat.ty - b.berth.ty))];
  let reason: 'no-route' | 'too-far' = 'no-route';
  for (const d of order) {
    const route = seaRoute(sea, boat, d.berth);
    if (!route) continue;
    const seconds = routeLengthPx(route) / speed;
    if (seconds <= RETURN_MAX_SECONDS) return { kind: 'sail', dock: d, route, seconds };
    reason = 'too-far';
  }
  return { kind: 'move', dock: lastDock, reason };
}

/** How far ahead on the current leg the autopilot aims (tiles). */
export const AUTOPILOT_LOOKAHEAD = 1;

/**
 * Steers along a route: the screen direction (length 1) and the index of the leg's end
 * waypoint. Null direction once the last point is reached.
 *
 * It follows the leg, not the waypoint: it aims AUTOPILOT_LOOKAHEAD tiles past the boat's
 * projection on the leg (never past the leg's end). Only the leg's line was checked afloat
 * (seaRoute/clearLine), so a boat that drifted off it (it was already moving when the trip
 * began, or carried past a turn) is steered back onto it. Aiming straight at a far waypoint
 * kept such a boat on a parallel line beside the checked one, into the coast (P13.6 bugfix:
 * Saltmere → Last Harbor stuck at about 22.6,124.6).
 */
export function autopilot(pos: TilePoint, route: readonly TilePoint[], next: number, reach = 0.35, lookahead = AUTOPILOT_LOOKAHEAD): { dir: Point | null; next: number } {
  let i = Math.max(1, next);
  for (;;) {
    while (i < route.length && Math.hypot(route[i].tx - pos.tx, route[i].ty - pos.ty) <= reach) i++;
    if (i >= route.length) return { dir: null, next: route.length };
    const a = route[i - 1];
    const b = route[i];
    const len = Math.hypot(b.tx - a.tx, b.ty - a.ty);
    const along = len > 0 ? ((pos.tx - a.tx) * (b.tx - a.tx) + (pos.ty - a.ty) * (b.ty - a.ty)) / (len * len) : 1;
    // Past the end of an inner leg: the next leg takes over (the last one ends at the berth).
    if (along >= 1 && i < route.length - 1) {
      i++;
      continue;
    }
    const s = len > 0 ? Math.min(1, Math.max(0, along) + lookahead / len) : 1;
    const aim = toScreen(a.tx + (b.tx - a.tx) * s, a.ty + (b.ty - a.ty) * s);
    const from = toScreen(pos.tx, pos.ty);
    const d = Math.hypot(aim.x - from.x, aim.y - from.y);
    return { dir: d > 0 ? { x: (aim.x - from.x) / d, y: (aim.y - from.y) / d } : null, next: i };
  }
}

/** Fresh routes the autopilot may try after getting stuck before it gives the helm back. */
export const MAX_REPATHS = 2;

/**
 * After the autopilot got stuck (game-ai skill: repath, then give up): a new safe route from
 * where the boat is now, or null once MAX_REPATHS were used or no route exists.
 */
export function replanAfterStuck(sea: SeaCollision, pos: TilePoint, dest: TilePoint, repathsDone: number): TilePoint[] | null {
  if (repathsDone >= MAX_REPATHS) return null;
  return seaRoute(sea, pos, dest);
}

/** Watches the autopilot's progress: stuck when it gets no closer for `limitMs` (game-ai skill). */
export class StuckGuard {
  private best = Infinity;
  private since = 0;
  constructor(private readonly limitMs = 2000, private readonly minGain = 0.2) {}

  /** Feeds the distance to the current target; true once stuck. */
  update(distance: number, deltaMs: number, targetChanged: boolean): boolean {
    if (targetChanged || distance < this.best - this.minGain) {
      this.best = distance;
      this.since = 0;
      return false;
    }
    this.since += Math.max(0, deltaMs);
    return this.since >= this.limitMs;
  }
}

// ---------------------------------------------------------------------------------------------
// Loading a saved position (schema v3)
// ---------------------------------------------------------------------------------------------

export interface SavedPortPosition {
  readonly player: { readonly tx: number; readonly ty: number; readonly mode: HelmMode };
  readonly captainBoat: { readonly tx: number; readonly ty: number; readonly dockedAt: string | null; readonly lastDock: string };
}

export interface PortRules extends PositionRules {
  /** The dock whose walkable area holds this spot, or null. */
  dockAreaOf(p: TilePoint): DockId | null;
}

export interface ResolvedPortPosition {
  readonly mode: HelmMode;
  readonly feet: TilePoint;
  readonly boat: TilePoint;
  /** The dock the boat is moored at (always one when the player is ashore). */
  readonly dockedAt: DockId | null;
  /** Where the 22:00 return goes. */
  readonly lastDock: DockId;
  readonly repaired: readonly ('feet' | 'boat' | 'mode' | 'dock' | 'night')[];
}

/**
 * Checks a loaded position (P13.5 §8). On top of the P13.4 checks (resolveLoadedPosition):
 * - dock ids must name an open dock; an unknown or removed one falls back to the Last Harbor;
 * - a moored boat sits exactly on its berth;
 * - ashore, the boat is always moored, at the dock of the area the player is walking in (so they
 *   can walk back to it); otherwise it is put there (or at the home dock);
 * - aboard at night (a save made during the 22:00 return) completes the return: the player is put
 *   ashore at the last dock with the boat moored there.
 */
export function resolvePortPosition(saved: SavedPortPosition | null, hasCaptainBoat: boolean, rules: PortRules, spawn: TilePoint, night: boolean): ResolvedPortPosition {
  const repaired: Array<'feet' | 'boat' | 'mode' | 'dock' | 'night'> = [];
  const home = dockById(HOME_DOCK) as DockPoint;
  const open = (id: string | null | undefined): DockPoint | null => {
    const d = dockById(id);
    return d && d.enabled ? d : null;
  };
  if (!saved) return { mode: 'onFoot', feet: spawn, boat: { ...home.berth }, dockedAt: home.id, lastDock: home.id, repaired };

  let last = open(saved.captainBoat.lastDock);
  if (!last) {
    last = home;
    repaired.push('dock');
  }
  let docked: DockPoint | null = null;
  if (saved.captainBoat.dockedAt !== null) {
    docked = open(saved.captainBoat.dockedAt);
    if (!docked && !repaired.includes('dock')) repaired.push('dock');
  }
  const boatSaved = docked ? docked.berth : { tx: saved.captainBoat.tx, ty: saved.captainBoat.ty };
  const base = resolveLoadedPosition({ player: saved.player, captainBoat: boatSaved }, hasCaptainBoat, rules, spawn, last.berth);
  repaired.push(...base.repaired);

  if (base.mode === 'aboard') {
    if (night) {
      repaired.push('night');
      return { mode: 'onFoot', feet: { ...last.disembark }, boat: { ...last.berth }, dockedAt: last.id, lastDock: last.id, repaired };
    }
    const stillDocked = docked && base.boat.tx === docked.berth.tx && base.boat.ty === docked.berth.ty ? docked.id : null;
    return { mode: 'aboard', feet: base.feet, boat: base.boat, dockedAt: stillDocked, lastDock: last.id, repaired };
  }

  // Ashore: the boat is moored at the dock of the player's area (the P13.4 "boat left by a
  // coast" no longer exists: boats moor at docks only), and that dock is the last one.
  const ashore: typeof repaired = repaired.filter((r) => r !== 'boat');
  const area = rules.dockAreaOf(base.feet);
  const areaDock = open(area) ?? home;
  const feet = area === null ? { ...home.disembark } : base.feet;
  if (area === null && !ashore.includes('feet')) ashore.push('feet');
  if (!docked || docked.id !== areaDock.id) ashore.push('boat');
  return { mode: 'onFoot', feet, boat: { ...areaDock.berth }, dockedAt: areaDock.id, lastDock: areaDock.id, repaired: ashore };
}
