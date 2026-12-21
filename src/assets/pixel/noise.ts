/**
 * Deterministic randomness for the art. The same seed always gives the same
 * texture, so builds and screenshots stay stable.
 */

/** Small seeded PRNG (mulberry32). Returns values in [0, 1). */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Integer hash of a lattice point into [0, 1). */
export function hash2(x: number, y: number, seed: number): number {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/**
 * Value noise that tiles seamlessly: the lattice wraps every `period` cells.
 * `scale` is the size of one lattice cell in pixels.
 */
export function tileableNoise(x: number, y: number, period: number, scale: number, seed: number): number {
  return tileableNoise2(x, y, period, period, scale, seed);
}

/** tileableNoise with its own lattice period on each axis (P13.2: the repeating sea). */
export function tileableNoise2(x: number, y: number, periodX: number, periodY: number, scale: number, seed: number): number {
  const fx = x / scale;
  const fy = y / scale;
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const tx = smoothstep(fx - x0);
  const ty = smoothstep(fy - y0);
  const wx = (v: number): number => ((v % periodX) + periodX) % periodX;
  const wy = (v: number): number => ((v % periodY) + periodY) % periodY;
  const a = hash2(wx(x0), wy(y0), seed);
  const b = hash2(wx(x0 + 1), wy(y0), seed);
  const c = hash2(wx(x0), wy(y0 + 1), seed);
  const d = hash2(wx(x0 + 1), wy(y0 + 1), seed);
  return lerp(lerp(a, b, tx), lerp(c, d, tx), ty);
}

/** 4x4 Bayer ordered-dither matrix, thresholds in (0, 1). */
const BAYER_4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
] as const;

/**
 * Picks one of `levels` bands for a value in [0, 1], dithering between neighbouring
 * bands with the Bayer matrix so gradients look like pixel art, not smooth blends.
 */
export function ditheredBand(value: number, levels: number, x: number, y: number): number {
  const scaled = Math.min(0.999999, Math.max(0, value)) * levels;
  const base = Math.floor(scaled);
  const frac = scaled - base;
  const threshold = (BAYER_4[y & 3][x & 3] + 0.5) / 16;
  const band = frac > threshold ? base + 1 : base;
  return Math.min(levels - 1, Math.max(0, band));
}

function smoothstep(t: number): number {
  return t * t * (3 - 2 * t);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}
