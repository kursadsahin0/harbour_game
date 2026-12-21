import { hash2 } from '../assets/pixel/noise';
import { toTile, type SceneRect } from '../render/iso';
import type { TerrainView } from './terrain';
import { worldStyleAt, type GroundStyleId } from './groundStyle';

/**
 * World ambience as plain numbers (P13.7): where sea glints, rain drops, splashes and distant
 * birds are at a given time, worked out from the world position alone. No Phaser.
 *
 * Every effect is a field over a fixed world grid: each grid cell hashes its own few items, and
 * an item's position is a function of its cell and the time. So:
 * - items are fixed in the world: moving the camera never slides or re-rolls them;
 * - only cells that touch the view are visited, so nothing off screen costs anything;
 * - the same view and time always give the same picture (tests, screenshots).
 * Positions are scene pixels; sea items snap to the ground's 2 x 2 px blocks.
 */

/** Scene pixels per ground block: sea effects sit on the same grid as the water. */
const BLOCK = 2;

/** How lively the open sea is in each region's style (1 = the open sea between regions). */
const SWELL_BY_STYLE: Readonly<Record<GroundStyleId, number>> = {
  harbor: 0.25,
  coast: 0.7,
  lagoon: 0.55,
  cold: 1.5,
  trade: 0.6,
  far: 1.25,
};

/** Sea calms near the Last Harbor: full swell only beyond this many tiles from its centre. */
const HARBOR_CENTRE = { tx: 18, ty: 15 } as const;
const CALM_RADIUS = 34;
const CALM_FADE = 30;

/**
 * Strength of the sea's movement at a cell: the region's swell, faded out towards the harbor
 * (0.25 of the open sea inside it, rising to the region's own value 64 tiles away).
 */
export function swellAt(tx: number, ty: number): number {
  const base = SWELL_BY_STYLE[worldStyleAt(Math.floor(tx), Math.floor(ty))];
  const d = Math.hypot(tx - HARBOR_CENTRE.tx, ty - HARBOR_CENTRE.ty);
  const t = Math.min(1, Math.max(0, (d - CALM_RADIUS) / CALM_FADE));
  return 0.25 + (base - 0.25) * t;
}

/** Glint grid cell (scene pixels) and the life of one glint in animation ticks. */
export const GLINT_CELL = { w: 48, h: 32 } as const;
export const GLINT_LIFE = 8;
/** Frames of a glint over its life: grow, peak, fade (indices into the glint atlas frames). */
const GLINT_FRAMES = [0, 1, 2, 2, 1, 0] as const;

/**
 * Sea glints in `rect` at animation tick `tick`: [x, y, frame, ...] (x, y on even pixels, the
 * frame's top-left). Each glint cell holds at most one glint; its chance follows swellAt, so the
 * harbor stays calm and Grey Wind and the Far Waters sparkle more. Glints appear and fade on
 * their own beat (cells are out of step), sitting only over open water (DeepWater cells), so
 * they never touch land, docks or the shallows the boats moor in.
 */
export function seaGlints(rect: SceneRect, tick: number, terrain: TerrainView, density = 1): number[] {
  const out: number[] = [];
  const cx0 = Math.floor(rect.x / GLINT_CELL.w);
  const cy0 = Math.floor(rect.y / GLINT_CELL.h);
  const cx1 = Math.floor((rect.x + rect.width) / GLINT_CELL.w);
  const cy1 = Math.floor((rect.y + rect.height) / GLINT_CELL.h);
  for (let cy = cy0; cy <= cy1; cy++) {
    for (let cx = cx0; cx <= cx1; cx++) {
      const offset = Math.floor(hash2(cx, cy, 71) * GLINT_LIFE * 3);
      const age = (tick + offset) % (GLINT_LIFE * 3);
      if (age >= GLINT_FRAMES.length) continue; // resting: each glint shows a third of the time
      const round = Math.floor((tick + offset) / (GLINT_LIFE * 3));
      // A new spot in the cell every round, so the sea never shows the same pattern twice.
      const hx = hash2(cx * 7 + round, cy, 72);
      const hy = hash2(cx, cy * 5 + round, 73);
      const x = Math.floor((cx * GLINT_CELL.w + hx * (GLINT_CELL.w - 8)) / BLOCK) * BLOCK;
      const y = Math.floor((cy * GLINT_CELL.h + hy * (GLINT_CELL.h - 4)) / BLOCK) * BLOCK;
      const t = toTile({ x: x + 3, y: y + 1 });
      if (terrain.kindAt(Math.floor(t.tx), Math.floor(t.ty)) !== 'DeepWater') continue;
      const chance = Math.min(0.95, 0.6 * swellAt(t.tx, t.ty) * density);
      if (hash2(cx + round * 13, cy, 74) >= chance) continue;
      out.push(x, y, GLINT_FRAMES[age]);
    }
  }
  return out;
}

/** Rain grid cell (scene pixels) and drops per cell at full strength. */
export const RAIN_CELL = 96;
const RAIN_PER_CELL = 7;
/** Fall speed (scene px per second) and the slant: the wind drifts drops to the left. */
const RAIN_FALL = 340;
const RAIN_SLANT = -0.25;

/**
 * Rain streaks in `rect` at `timeMs`: [x, y, ...] (whole pixels, top of a streak). Drops fall
 * through their own world cell and wrap inside it, so the field is fixed in the world.
 * `density` 1 is a steady rain; low quality uses about half.
 */
export function rainDrops(rect: SceneRect, timeMs: number, density = 1): number[] {
  const out: number[] = [];
  const n = Math.round(RAIN_PER_CELL * density);
  const cx0 = Math.floor(rect.x / RAIN_CELL);
  const cy0 = Math.floor(rect.y / RAIN_CELL);
  const cx1 = Math.floor((rect.x + rect.width) / RAIN_CELL);
  const cy1 = Math.floor((rect.y + rect.height) / RAIN_CELL);
  const fall = (timeMs / 1000) * RAIN_FALL;
  for (let cy = cy0; cy <= cy1; cy++) {
    for (let cx = cx0; cx <= cx1; cx++) {
      const drops = rainCell(cx, cy);
      for (let i = 0; i < n; i++) {
        const dy = (drops[i * 3] + fall * drops[i * 3 + 1]) % RAIN_CELL;
        const x = cx * RAIN_CELL + drops[i * 3 + 2] + dy * RAIN_SLANT;
        out.push(Math.round(x), Math.round(cy * RAIN_CELL + dy));
      }
    }
  }
  return out;
}

/**
 * The fixed numbers of one rain cell's drops (phase, speed, x), hashed once and kept: a frame then
 * only moves them. The cache is bounded (cleared when it grows past a few screens of cells), and
 * it changes no result, only the cost.
 */
const rainCells = new Map<number, Float32Array>();
const RAIN_CACHE_MAX = 1024;

function rainCell(cx: number, cy: number): Float32Array {
  const key = (cx + 32768) * 65536 + (cy + 32768);
  let d = rainCells.get(key);
  if (d) return d;
  if (rainCells.size >= RAIN_CACHE_MAX) rainCells.clear();
  d = new Float32Array(RAIN_PER_CELL * 3);
  for (let i = 0; i < RAIN_PER_CELL; i++) {
    d[i * 3] = hash2(cx * 16 + i, cy, 81) * RAIN_CELL;
    d[i * 3 + 1] = 0.8 + hash2(cx, cy * 16 + i, 82) * 0.4;
    d[i * 3 + 2] = hash2(cx * 16 + i, cy * 3, 83) * RAIN_CELL;
  }
  rainCells.set(key, d);
  return d;
}

/** Splash grid cell (scene pixels), the life of a splash in ticks, and its frames. */
export const SPLASH_CELL = 40;
const SPLASH_LIFE = 3;
const SPLASH_CYCLE = 5;

/**
 * Rain rings on the water in `rect` at tick `tick`: [x, y, frame, ...] on the block grid.
 * Only on water cells (shallows and deep), so the harbor's water and the sea both show the rain.
 */
export function rainSplashes(rect: SceneRect, tick: number, terrain: TerrainView, density = 1): number[] {
  const out: number[] = [];
  const cx0 = Math.floor(rect.x / SPLASH_CELL);
  const cy0 = Math.floor(rect.y / SPLASH_CELL);
  const cx1 = Math.floor((rect.x + rect.width) / SPLASH_CELL);
  const cy1 = Math.floor((rect.y + rect.height) / SPLASH_CELL);
  for (let cy = cy0; cy <= cy1; cy++) {
    for (let cx = cx0; cx <= cx1; cx++) {
      if (hash2(cx, cy, 91) >= 0.6 * density) continue;
      const offset = Math.floor(hash2(cx, cy, 92) * SPLASH_CYCLE);
      const age = (tick + offset) % SPLASH_CYCLE;
      if (age >= SPLASH_LIFE) continue;
      const round = Math.floor((tick + offset) / SPLASH_CYCLE);
      const x = Math.floor((cx * SPLASH_CELL + hash2(cx + round * 31, cy, 93) * (SPLASH_CELL - 8)) / BLOCK) * BLOCK;
      const y = Math.floor((cy * SPLASH_CELL + hash2(cx, cy + round * 17, 94) * (SPLASH_CELL - 4)) / BLOCK) * BLOCK;
      const t = toTile({ x: x + 3, y: y + 1 });
      if (!terrain.isWater(Math.floor(t.tx), Math.floor(t.ty))) continue;
      out.push(x, y, age);
    }
  }
  return out;
}

/** Bird lane grid (scene pixels): each cell may send one small flock across itself. */
export const BIRD_CELL = { w: 720, h: 420 } as const;
const BIRD_SPEED = 26;

/**
 * Distant seabirds gliding over the view at `timeMs`: [x, y, frame, ...] (whole pixels).
 * About one cell in three has a flock of 1–3 birds crossing it on a slow straight lane and
 * wrapping inside the cell (birds leave on one side as they come in on the other, far from the
 * view's centre most of the time). Frames alternate slowly: these birds mostly glide.
 */
export function seabirds(rect: SceneRect, timeMs: number): number[] {
  const out: number[] = [];
  const cx0 = Math.floor(rect.x / BIRD_CELL.w);
  const cy0 = Math.floor(rect.y / BIRD_CELL.h);
  const cx1 = Math.floor((rect.x + rect.width) / BIRD_CELL.w);
  const cy1 = Math.floor((rect.y + rect.height) / BIRD_CELL.h);
  const s = timeMs / 1000;
  for (let cy = cy0; cy <= cy1; cy++) {
    for (let cx = cx0; cx <= cx1; cx++) {
      if (hash2(cx, cy, 101) >= 0.36) continue;
      const dir = hash2(cx, cy, 102) < 0.5 ? -1 : 1;
      const speed = BIRD_SPEED * (0.8 + hash2(cx, cy, 103) * 0.5);
      const laneY = cy * BIRD_CELL.h + 40 + hash2(cx, cy, 104) * (BIRD_CELL.h - 80);
      const start = hash2(cx, cy, 105) * BIRD_CELL.w;
      const count = 1 + Math.floor(hash2(cx, cy, 106) * 3);
      for (let i = 0; i < count; i++) {
        const along = (((start + dir * s * speed - i * 14 * dir) % BIRD_CELL.w) + BIRD_CELL.w) % BIRD_CELL.w;
        const x = cx * BIRD_CELL.w + along;
        const y = laneY + (i % 2) * 7 + Math.sin(s * 0.9 + i + cx) * 3;
        const flap = Math.floor(s * 2.2 + i * 1.3 + cy) % 5 === 0 ? 1 : 0;
        out.push(Math.round(x), Math.round(y), flap + (dir > 0 ? 2 : 0));
      }
    }
  }
  return out;
}

/** One foam puff of a boat's wake. */
export interface WakePuff {
  x: number;
  y: number;
  age: number;
}

/** Life of a wake puff (ms) and its frames (big to small). */
export const WAKE_LIFE_MS = 1400;
export const WAKE_FRAMES = 4;
const WAKE_SPACING_PX = 7;
const WAKE_MAX = 64;

/**
 * Wake trails (P13.7): each moving boat drops a foam puff behind its stern every few pixels it
 * travels; puffs stay where they fell (fixed in the world) and shrink away. A fixed pool, so a
 * long voyage never grows memory. Pure: the renderer only draws `puffs`.
 */
export class WakeTrails {
  readonly puffs: WakePuff[] = [];
  private readonly last = new Map<string, { x: number; y: number }>();

  /** A boat's stern this frame (scene pixels); `moving` false forgets its last drop. */
  track(id: string, x: number, y: number, moving: boolean): void {
    if (!moving) {
      this.last.delete(id);
      return;
    }
    const prev = this.last.get(id);
    if (prev && Math.hypot(x - prev.x, y - prev.y) < WAKE_SPACING_PX) return;
    this.last.set(id, { x, y });
    if (this.puffs.length >= WAKE_MAX) this.puffs.shift();
    this.puffs.push({ x: Math.round(x / BLOCK) * BLOCK, y: Math.round(y / BLOCK) * BLOCK, age: 0 });
  }

  /** Ages every puff and drops the finished ones. */
  step(deltaMs: number): void {
    let keep = 0;
    for (const p of this.puffs) {
      p.age += deltaMs;
      if (p.age < WAKE_LIFE_MS) this.puffs[keep++] = p;
    }
    this.puffs.length = keep;
  }

  /** Atlas frame of a puff of this age (0 = freshest). */
  static frameOf(age: number): number {
    return Math.min(WAKE_FRAMES - 1, Math.floor((age / WAKE_LIFE_MS) * WAKE_FRAMES));
  }
}
