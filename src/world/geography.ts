import { hash2, tileableNoise } from '../assets/pixel/noise';
import {
  COAST_POINTS,
  HARBOR_SHALLOWS,
  ISLANDS,
  ROCK_SPOTS,
  WALK_SPANS,
  type IslandDef,
} from '../data/world/regions';
import type { TerrainMap } from './terrain';
import { components } from './reachability';
import { cellIndex, HARBOR_REGION, WORLD_GRID, WORLD_RECT } from './worldGrid';

/**
 * Greybox geography of the 256 x 256 world (P13.3): mainland coast, islands, rocks, shallows
 * and deep sea, generated from the region data (data/world/regions.ts) and one fixed seed.
 *
 * Deterministic: every random choice is an integer hash of the cell and the seed (hash2, plain
 * 32-bit integer arithmetic), so the same seed gives the same world on every machine and every
 * run; there is no Math.random and no call-order dependence. The terrain is one global function
 * of the cell, so coasts run on across chunk borders by construction.
 *
 * The Last Harbor is not generated here: its rows keep the coast at exactly tx 4 and its water
 * shallow, and harborTerrain.ts paints the harbor itself on top, unchanged.
 *
 * Pure TypeScript; no Phaser.
 */
export const WORLD_SEED = 1303;

/** Rows where the coast is exactly the harbor shore (tx 4): the harbor and 8 rows either side. */
export const HARBOR_COAST_ROWS = { ty0: HARBOR_REGION.ty0 - 8, ty1: HARBOR_REGION.ty1 + 8 } as const;
/** Walkable ground smaller than this is turned to rock: no pointless pockets of land. */
export const MIN_WALKABLE_AREA = 16;
/** A second walkable area on one land mass is kept only from this size (e.g. Saltmere). */
const KEEP_SEPARATE_AREA = 200;

const N = WORLD_GRID.cols * WORLD_GRID.rows;

// Cell classes while generating.
const WATER = 0;
const SOFT = 1; // sand or grass, decided by the distance to water
const ROCK = 2;

/** Value noise in [-1, 1] along one axis. */
function noise1(x: number, scale: number, seed: number): number {
  const f = x / scale;
  const i = Math.floor(f);
  const t = f - i;
  const s = t * t * (3 - 2 * t);
  const a = hash2(i, 0, seed);
  const b = hash2(i + 1, 0, seed);
  return (a + (b - a) * s) * 2 - 1;
}

/** Value noise in [-1, 1] over the plane (does not repeat within the world). */
function noise2(tx: number, ty: number, scale: number, seed: number): number {
  return tileableNoise(tx + 4096, ty + 4096, 1_000_000, scale, seed) * 2 - 1;
}

function clamp01(v: number): number {
  return Math.min(1, Math.max(0, v));
}

function smooth(t: number): number {
  return t * t * (3 - 2 * t);
}

/** The mainland coast without noise: control points joined by cosine easing. */
export function coastBase(ty: number): number {
  const pts = COAST_POINTS;
  if (ty <= pts[0][0]) return pts[0][1];
  for (let k = 1; k < pts.length; k++) {
    const [y1, x1] = pts[k];
    if (ty <= y1) {
      const [y0, x0] = pts[k - 1];
      const t = (ty - y0) / (y1 - y0);
      return x0 + (x1 - x0) * (1 - Math.cos(Math.PI * t)) / 2;
    }
  }
  return pts[pts.length - 1][1];
}

/** 0 on the harbor rows (straight shore), rising to 1 over the next 10 rows either side. */
function coastFade(ty: number): number {
  if (ty >= HARBOR_COAST_ROWS.ty0 && ty <= HARBOR_COAST_ROWS.ty1) return 0;
  const d = ty < HARBOR_COAST_ROWS.ty0 ? HARBOR_COAST_ROWS.ty0 - ty : ty - HARBOR_COAST_ROWS.ty1;
  return smooth(clamp01(d / 10));
}

/** Last land column of the mainland on row `ty` (cells with tx <= this are land). */
export function coastAt(ty: number, seed = WORLD_SEED): number {
  const fade = coastFade(ty);
  if (fade === 0) return coastBase(ty);
  return coastBase(ty) + fade * (2.5 * noise1(ty, 9, seed + 1) + 1.2 * noise1(ty, 3, seed + 2));
}

/**
 * Inland edge of the walkable mainland on row `ty`: cells with tx below it are rock. Outside the
 * walk spans the ridge runs into the sea (cliff coast).
 */
export function ridgeAt(ty: number, coast: number, seed = WORLD_SEED): number {
  for (const s of WALK_SPANS) {
    if (ty < s.ty0 || ty > s.ty1) continue;
    const f = smooth(clamp01(Math.min(ty - s.ty0, s.ty1 - ty) / s.taper));
    const ridge = s.ridgeTx + 3 * noise1(ty, 7, seed + 3);
    return coast + 1 + (ridge - (coast + 1)) * f;
  }
  return coast + 1;
}

/** Smooth wobble of an island's coast by angle, in about [-1, 1]. */
function islandWobble(island: IslandDef, theta: number, seed: number): number {
  const s = seed + island.id.length * 131 + Math.round(island.tx * 7 + island.ty * 13);
  let v = 0;
  let total = 0;
  for (let k = 2; k <= 6; k++) {
    const amp = (0.5 + hash2(k, 1, s)) / k;
    v += amp * Math.sin(k * theta + hash2(k, 2, s) * Math.PI * 2);
    total += amp;
  }
  return v / total;
}

function angleGap(a: number, b: number): number {
  const d = Math.abs(a - b) % (Math.PI * 2);
  return d > Math.PI ? Math.PI * 2 - d : d;
}

/** Where `(x, y)` is in world-array space; -1 outside. */
function at(tx: number, ty: number): number {
  return cellIndex(tx, ty);
}

/**
 * Chamfer distance (orthogonal 1, diagonal 1.414) from every cell with `seedDist` 0, carrying
 * the source id along. Two passes over the grid; about Euclidean, so shores come out round.
 */
function chamfer(dist: Float32Array, src: Int16Array): void {
  const { cols, rows } = WORLD_GRID;
  const D = Math.SQRT2;
  const relax = (i: number, j: number, w: number): void => {
    const d = dist[j] + w;
    if (d < dist[i]) {
      dist[i] = d;
      src[i] = src[j];
    }
  };
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const i = y * cols + x;
      if (x > 0) relax(i, i - 1, 1);
      if (y > 0) {
        relax(i, i - cols, 1);
        if (x > 0) relax(i, i - cols - 1, D);
        if (x < cols - 1) relax(i, i - cols + 1, D);
      }
    }
  }
  for (let y = rows - 1; y >= 0; y--) {
    for (let x = cols - 1; x >= 0; x--) {
      const i = y * cols + x;
      if (x < cols - 1) relax(i, i + 1, 1);
      if (y < rows - 1) {
        relax(i, i + cols, 1);
        if (x < cols - 1) relax(i, i + cols + 1, D);
        if (x > 0) relax(i, i + cols - 1, D);
      }
    }
  }
}

/** Source ids: 0 the mainland and its rocks, 1 + k island k. */
const MAINLAND = 0;
const MAINLAND_SHALLOWS = 7;

function beachWidth(source: number, tx: number, ty: number, seed: number): number {
  if (source === MAINLAND) {
    // The harbor's shore is 5 sand columns (tx 0..4): along the harbor rows the beach is at
    // least that wide and wanders behind it (tx <= -1 only; the harbor itself is painted later).
    if (ty >= HARBOR_COAST_ROWS.ty0 && ty <= HARBOR_COAST_ROWS.ty1) return 6.8 + 2.2 * noise2(tx, ty, 5, seed + 20);
    return 3 + 1.2 * noise2(tx, ty, 6, seed + 21);
  }
  const island = ISLANDS[source - 1];
  if (island.style === 'beach' || island.style === 'reef') return Number.POSITIVE_INFINITY;
  return (island.style === 'highland' ? 2 : 2.2) + 0.7 * noise2(tx, ty, 4, seed + 22);
}

/**
 * Writes the geography into `map`, over the whole world. Every world cell gets a kind (no
 * Unknown is left inside the world); the harbor is painted afterwards by the caller.
 */
export function paintGeography(map: TerrainMap, seed = WORLD_SEED): void {
  const cls = new Uint8Array(N); // WATER
  const landSrc = new Int16Array(N); // MAINLAND

  // 1. Mainland: land up to the coast, rock inland of the ridge and along the cliffs.
  for (let ty = WORLD_RECT.ty0; ty <= WORLD_RECT.ty1; ty++) {
    const coast = coastAt(ty, seed);
    const ridge = ridgeAt(ty, coast, seed);
    for (let tx = WORLD_RECT.tx0; tx <= WORLD_RECT.tx1; tx++) {
      if (tx > coast) continue;
      cls[at(tx, ty)] = tx < ridge ? ROCK : SOFT;
    }
  }

  // 2. Rock outcrops and offshore stacks.
  for (const s of ROCK_SPOTS) {
    const R = Math.ceil(s.r * 1.4) + 1;
    for (let ty = Math.floor(s.ty) - R; ty <= Math.floor(s.ty) + R; ty++) {
      for (let tx = Math.floor(s.tx) - R; tx <= Math.floor(s.tx) + R; tx++) {
        const i = at(tx, ty);
        if (i < 0) continue;
        const d = Math.hypot(tx - s.tx, ty - s.ty);
        if (d < s.r * (1 + 0.3 * noise2(tx, ty, 2, seed + 5))) {
          cls[i] = ROCK;
          landSrc[i] = MAINLAND;
        }
      }
    }
  }

  // 3. Islands.
  ISLANDS.forEach((island, k) => {
    const R = Math.ceil(Math.max(island.rx, island.ry) * (1 + island.rough * 1.6)) + 1;
    const cos = Math.cos(-island.angle);
    const sin = Math.sin(-island.angle);
    for (let ty = Math.floor(island.ty) - R; ty <= Math.floor(island.ty) + R; ty++) {
      for (let tx = Math.floor(island.tx) - R; tx <= Math.floor(island.tx) + R; tx++) {
        const i = at(tx, ty);
        if (i < 0) continue;
        const dx = tx + 0.5 - island.tx;
        const dy = ty + 0.5 - island.ty;
        const u = (dx * cos - dy * sin) / island.rx;
        const v = (dx * sin + dy * cos) / island.ry;
        const q = Math.hypot(u, v);
        const edge = 1 + island.rough * islandWobble(island, Math.atan2(v, u), seed) + island.rough * 0.5 * noise2(tx, ty, 3, seed + 6);
        if (q >= edge) continue;
        const depth = 1 - q / edge; // 0 at the coast, 1 in the middle
        let c = SOFT;
        if (island.style === 'rock') c = ROCK;
        else if (island.style === 'reef' && depth < 0.3 && hash2(tx, ty, seed + 7) > 0.55) c = ROCK;
        else if (island.style === 'highland' && depth < 0.34 && angleGap(Math.atan2(dy, dx), island.landing ?? 0) > 0.6) c = ROCK;
        cls[i] = c;
        landSrc[i] = k + 1;
      }
    }
  });

  // 4. Lakes: water cut off from the open sea becomes sand (no stray ponds in the blockout).
  const water = components((tx, ty) => cls[at(tx, ty)] === WATER);
  const touchesEdge = new Uint8Array(water.sizes.length);
  for (let ty = WORLD_RECT.ty0; ty <= WORLD_RECT.ty1; ty++) {
    for (let tx = WORLD_RECT.tx0; tx <= WORLD_RECT.tx1; tx++) {
      const edge = tx === WORLD_RECT.tx0 || tx === WORLD_RECT.tx1 || ty === WORLD_RECT.ty0 || ty === WORLD_RECT.ty1;
      const l = water.labels[at(tx, ty)];
      if (edge && l >= 0) touchesEdge[l] = 1;
    }
  }
  for (let i = 0; i < N; i++) {
    const l = water.labels[i];
    if (l >= 0 && !touchesEdge[l]) cls[i] = SOFT;
  }

  // 5. Distance to land (for the shallows) and to water (for the beaches).
  const toLand = new Float32Array(N).fill(Number.POSITIVE_INFINITY);
  const nearLand = new Int16Array(N);
  const toWater = new Float32Array(N).fill(Number.POSITIVE_INFINITY);
  const unused = new Int16Array(N);
  for (let i = 0; i < N; i++) {
    if (cls[i] === WATER) {
      toWater[i] = 0;
    } else {
      toLand[i] = 0;
      nearLand[i] = landSrc[i];
    }
  }
  chamfer(toLand, nearLand);
  chamfer(toWater, unused);

  // 6. Write the kinds.
  for (let ty = WORLD_RECT.ty0; ty <= WORLD_RECT.ty1; ty++) {
    for (let tx = WORLD_RECT.tx0; tx <= WORLD_RECT.tx1; tx++) {
      const i = at(tx, ty);
      if (cls[i] === ROCK) {
        map.set(tx, ty, 'Rock');
      } else if (cls[i] === SOFT) {
        map.set(tx, ty, toWater[i] <= beachWidth(landSrc[i], tx, ty, seed) ? 'Sand' : 'Grass');
      } else {
        const src = nearLand[i];
        const width = (src === MAINLAND ? MAINLAND_SHALLOWS : ISLANDS[src - 1].shallows) + 1.2 * noise2(tx, ty, 6, seed + 8);
        map.set(tx, ty, toLand[i] <= width || inHarborShallows(tx, ty, seed) ? 'ShallowWater' : 'DeepWater');
      }
    }
  }

  // 7. Walkable pockets: too small, or a second patch on a land mass that is not big enough to
  // stand on its own, become rock. Islands keep one walkable area each; Saltmere is kept.
  tidyWalkable(map);
}

/** The Z1 harbor shallows: an oval around the harbor, plus a 3-cell margin round the harbor map. */
export function inHarborShallows(tx: number, ty: number, seed = WORLD_SEED): boolean {
  const m = 3;
  if (tx >= HARBOR_REGION.tx0 - m && tx <= HARBOR_REGION.tx1 + m && ty >= HARBOR_REGION.ty0 - m && ty <= HARBOR_REGION.ty1 + m) {
    return true;
  }
  const u = (tx + 0.5 - HARBOR_SHALLOWS.tx) / HARBOR_SHALLOWS.rx;
  const v = (ty + 0.5 - HARBOR_SHALLOWS.ty) / HARBOR_SHALLOWS.ry;
  return u * u + v * v <= 1 + 0.22 * noise2(tx, ty, 7, seed + 9) + 0.08 * noise2(tx, ty, 3, seed + 10);
}

function tidyWalkable(map: TerrainMap): void {
  const walk = components((tx, ty) => map.isWalkable(tx, ty));
  const land = components((tx, ty) => map.isLand(tx, ty));
  // Largest walkable area per land mass.
  const best = new Map<number, number>();
  for (let i = 0; i < N; i++) {
    const w = walk.labels[i];
    if (w < 0) continue;
    const l = land.labels[i];
    const cur = best.get(l);
    if (cur === undefined || walk.sizes[w] > walk.sizes[cur]) best.set(l, w);
  }
  for (let ty = WORLD_RECT.ty0; ty <= WORLD_RECT.ty1; ty++) {
    for (let tx = WORLD_RECT.tx0; tx <= WORLD_RECT.tx1; tx++) {
      const i = at(tx, ty);
      const w = walk.labels[i];
      if (w < 0) continue;
      const size = walk.sizes[w];
      const keep = size >= KEEP_SEPARATE_AREA || (size >= MIN_WALKABLE_AREA && best.get(land.labels[i]) === w);
      if (!keep) map.set(tx, ty, 'Rock');
    }
  }
}
