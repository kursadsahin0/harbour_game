import { PALETTE } from '../pixel/palette';
import { ditheredBand, hash2, tileableNoise, tileableNoise2 } from '../pixel/noise';
import { toTile } from '../../render/iso';
import { WORLD_TERRAIN } from '../../data/world/harborTerrain';
import type { TerrainView } from '../../world/terrain';
import { chunkKey, chunkOf, chunkRect, chunkSceneBounds, chunksInView, type ChunkCoord } from '../../world/chunks';
import { PLAIN_GROUND, type GroundStyle, type GroundStyleId } from '../../world/groundStyle';

/**
 * Ground pixels (P13.2, P13.3): open sea, shallows, sand, grass, rock, surf and deck shadows, as
 * pure data (no Phaser).
 *
 * The ground is drawn in 2 x 2 pixel blocks; block (qx, qy) covers scene pixels (2qx, 2qy) to
 * (2qx + 1, 2qy + 1) and takes its look from the world cell under its sample point
 * (2qx + 1, 2qy + 1). Textures store one texel per block and are drawn at scale 2.
 *
 * Two layers:
 * - The deep sea: open (deep) water repeats every SEA_PERIOD blocks, so one small texture tiles
 *   the whole world. Unknown cells (outside the world) look the same: plain deep sea.
 * - Chunk overlays: per 32 x 32 chunk, only the blocks that are not plain deep sea (shallows,
 *   land, surf, water darkened by a deck's shadow), transparent elsewhere. A chunk of open ocean
 *   has no texture at all.
 *
 * The harbor's water is ShallowWater and is drawn with the very colours, noise and crests the
 * open sea had before P13.3, so every harbor block keeps its pixels bit for bit (ground.test.ts).
 * New looks (deep sea, grass, rock, edges on other sides) only ever apply to cells the harbor
 * does not have, or to neighbours it does not have.
 */

/** Number of animation frames for the ground. */
export const GROUND_FRAME_COUNT = 4;

/** Scene pixels per ground block (each side). */
export const GROUND_BLOCK = 2;

/**
 * The sea repeats every 672 x 1008 blocks (1344 x 2016 px): 672 is a multiple of every water
 * noise scale along x (16, 7, 48), the crest cell width 12 and the dither size 4; 1008 of the
 * same scales, the crest cell height 9 and 4. Both exceed the harbor's 528 x 288 blocks.
 */
export const SEA_PERIOD = { x: 672, y: 1008 } as const;

/** Land noise does not need to repeat: effectively endless, as before P13.2. */
const LAND_PERIOD = 1_000_000;
const CREST_W = 12;
const CREST_H = 9;

/** Shallow water (the harbor's water since before P13.3). */
const WATER = ['water0', 'water1', 'water2', 'water3', 'water4'] as const;
/** Deep water: the same bands, darker (P13.3). */
const DEEP = ['deep0', 'deep1', 'deep2', 'deep3', 'deep4'] as const;
const SAND = ['sand-', 'sand', 'sand+'] as const;
const GRASS = ['grass-', 'grass', 'grass+'] as const;
const CLIFF = ['cliff-', 'cliff', 'cliff+'] as const;

/** A region's ground materials (P13.7): water bands dark to light, ramps as [shade, base, lit]. */
interface RegionLook {
  readonly water: readonly string[];
  readonly sand: readonly string[];
  readonly grass: readonly string[];
  readonly rock: readonly string[];
}

const ramp = (name: string): readonly string[] => [`${name}-`, name, `${name}+`];
const bands = (name: string): readonly string[] => [0, 1, 2, 3, 4].map((i) => `${name}${i}`);

/** The looks of every style but `harbor` (which keeps the exact pre-P13.7 rules). */
const LOOKS: Readonly<Record<Exclude<GroundStyleId, 'harbor'>, RegionLook>> = {
  coast: { water: WATER, sand: SAND, grass: GRASS, rock: CLIFF },
  lagoon: { water: bands('lagoon'), sand: ramp('sandPale'), grass: ramp('grassLush'), rock: CLIFF },
  cold: { water: bands('cold'), sand: ramp('shingle'), grass: ramp('heath'), rock: ramp('basalt') },
  trade: { water: WATER, sand: SAND, grass: GRASS, rock: CLIFF },
  far: { water: bands('far'), sand: ramp('sandPale'), grass: ramp('moss'), rock: CLIFF },
};

const rgbCache = new Map<string, readonly [number, number, number]>();

function rgbOf(name: string): readonly [number, number, number] {
  const cached = rgbCache.get(name);
  if (cached) {
    return cached;
  }
  const hex = PALETTE[name];
  if (hex === undefined || !/^#[0-9a-f]{6}$/i.test(hex)) {
    throw new Error(`ground material '${name}' must be a hex colour`);
  }
  const rgb = [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)] as const;
  rgbCache.set(name, rgb);
  return rgb;
}

function seaNoise(qx: number, qy: number, scale: number, seed: number): number {
  return tileableNoise2(qx, qy, SEA_PERIOD.x / scale, SEA_PERIOD.y / scale, scale, seed);
}

function mod(v: number, m: number): number {
  return ((v % m) + m) % m;
}

/** Water band of a block, before crests: layered noise, lighter and darker patches, shade. */
function waterBand(qx: number, qy: number, seed: number, shaded: boolean): number {
  const n = seaNoise(qx, qy, 16, seed) * 0.7 + seaNoise(qx, qy, 7, seed + 3) * 0.3;
  const v = 0.5 + (n - 0.5) * 0.9;
  let band = ditheredBand(v, WATER.length, qx, qy);
  const patch = seaNoise(qx, qy, 48, seed + 5);
  if (patch > 0.62) {
    band = Math.min(WATER.length - 1, band + 1);
  } else if (patch < 0.3) {
    band = Math.max(0, band - 1);
  }
  if (shaded) {
    band = Math.max(0, band - 1);
  }
  return band;
}

/** Crest dashes: one candidate per 12 x 9 block cell, on a fixed row, sliding with the frame. */
function isCrest(qx: number, qy: number, frame: number, seed: number): boolean {
  const cx = Math.floor(qx / CREST_W);
  const cy = Math.floor(qy / CREST_H);
  const h = hash2(mod(cx, SEA_PERIOD.x / CREST_W), mod(cy, SEA_PERIOD.y / CREST_H), seed + 11);
  if (h <= 0.8) return false;
  const lx = qx - cx * CREST_W;
  const ly = qy - cy * CREST_H;
  const start = (Math.floor(h * 97) + frame * 2) % 10;
  return ly === 4 && lx >= start && lx < start + 3;
}

function sandMaterial(qx: number, qy: number, seed: number): string {
  return SAND[ditheredBand(tileableNoise(qx, qy, LAND_PERIOD, 6, seed + 1), SAND.length, qx, qy)] ?? 'sand';
}

function grassMaterial(qx: number, qy: number, seed: number): string {
  return GRASS[ditheredBand(tileableNoise(qx, qy, LAND_PERIOD, 9, seed + 41), GRASS.length, qx, qy)] ?? 'grass';
}

function cliffMaterial(qx: number, qy: number, seed: number): string {
  const n = tileableNoise(qx, qy, LAND_PERIOD, 5, seed + 43) * 0.7 + tileableNoise(qx, qy, LAND_PERIOD, 2, seed + 44) * 0.3;
  return CLIFF[ditheredBand(n, CLIFF.length, qx, qy)] ?? 'cliff';
}

/** What a block shows apart from plain deep sea. */
type Special =
  | { readonly kind: 'fixed'; readonly material: string }
  | { readonly kind: 'surf' }
  /** Shallow water: a water band (darker under a deck's shadow) with the moving crests. */
  | { readonly kind: 'shade'; readonly band: number; readonly pal: readonly string[] };

/** The world cell a block takes its look from, and where in the cell the sample point lies. */
export function blockCell(qx: number, qy: number): { tx: number; ty: number; fx: number; fy: number } {
  const t = toTile({ x: qx * GROUND_BLOCK + 1, y: qy * GROUND_BLOCK + 1 });
  const tx = Math.floor(t.tx);
  const ty = Math.floor(t.ty);
  return { tx, ty, fx: t.tx - tx, fy: t.ty - ty };
}

/**
 * Distance (0..1, in cell fractions) from the sample point to the cell side facing the first of
 * the four neighbours that passes `test`, checked in the order +tx, -tx, +ty, -ty; 1 when none
 * does. Lets edges (wet sand, surf, cliff foot, grass fringe) appear on every side of a cell.
 */
function edgeGap(tx: number, ty: number, fx: number, fy: number, test: (x: number, y: number) => boolean): number {
  let gap = 1;
  if (test(tx + 1, ty)) gap = Math.min(gap, 1 - fx);
  if (test(tx - 1, ty)) gap = Math.min(gap, fx);
  if (test(tx, ty + 1)) gap = Math.min(gap, 1 - fy);
  if (test(tx, ty - 1)) gap = Math.min(gap, fy);
  return gap;
}

/** Checkerboard on blocks, for one-pixel-art dithered borders. */
function checker(qx: number, qy: number): boolean {
  return ((qx + qy) & 1) === 0;
}

/**
 * The block's look when it is not plain deep sea, or null for plain deep sea. Unknown terrain
 * reads as plain deep sea (the safe default look); the terrain data itself is never changed here.
 *
 * The harbor's rules come first and are exactly the pre-P13.3 ones (sand, wet sand on the +tx
 * edge, surf on the -tx side of water, deck shadow, shallow water); the rules added in P13.3 can
 * only fire next to grass, rock, deep water, or land on a side the harbor's water never has.
 */
function specialOf(qx: number, qy: number, seed: number, terrain: TerrainView, style: GroundStyle = PLAIN_GROUND): Special | null {
  const { tx, ty, fx, fy } = blockCell(qx, qy);
  const look = style.styleAt(tx, ty);
  if (look !== 'harbor') return styledSpecial(qx, qy, tx, ty, fx, fy, seed, terrain, LOOKS[look]);
  const kind = terrain.kindAt(tx, ty);
  const notLand = (x: number, y: number): boolean => !terrain.isLand(x, y);
  if (kind === 'Sand') {
    // Wet sand on the seaward (+tx) edge of the shore (the harbor's rule), then on other sides.
    if (!terrain.isLand(tx + 1, ty) && fx > 0.72) return { kind: 'fixed', material: 'sand-' };
    if (edgeGap(tx, ty, fx, fy, notLand) < 0.28) return { kind: 'fixed', material: 'sand-' };
    return { kind: 'fixed', material: sandMaterial(qx, qy, seed) };
  }
  if (kind === 'Grass') {
    // A dithered fringe where the meadow meets the beach.
    if (edgeGap(tx, ty, fx, fy, (x, y) => terrain.kindAt(x, y) === 'Sand') < 0.3 && checker(qx, qy)) {
      return { kind: 'fixed', material: sandMaterial(qx, qy, seed) };
    }
    return { kind: 'fixed', material: grassMaterial(qx, qy, seed) };
  }
  if (kind === 'Rock') {
    // The cliff foot darkens where rock meets the water.
    if (edgeGap(tx, ty, fx, fy, notLand) < 0.25) return { kind: 'fixed', material: 'cliff-' };
    return { kind: 'fixed', material: cliffMaterial(qx, qy, seed) };
  }
  if (kind === 'Unknown') return null;
  // Water (shallow, deep) and the water under the pier deck (Dock).
  // Surf on the first cell seaward of the shore (under the pier too, where the deck covers it).
  if (terrain.isLand(tx - 1, ty) && fx < 0.4) return { kind: 'surf' };
  if (edgeGap(tx, ty, fx, fy, (x, y) => terrain.isLand(x, y)) < 0.4) return { kind: 'surf' };
  // Deck shadows fall down-right, so a deck up-left of this block darkens the water.
  const above = toTile({ x: qx * GROUND_BLOCK + 1 - 6, y: qy * GROUND_BLOCK + 1 - 8 });
  if (terrain.kindAt(Math.floor(above.tx), Math.floor(above.ty)) === 'Dock') {
    return { kind: 'shade', band: waterBand(qx, qy, seed, true), pal: WATER };
  }
  if (kind === 'DeepWater') return null;
  // Shallows fray into the deep sea with a dithered edge.
  if (edgeGap(tx, ty, fx, fy, (x, y) => terrain.kindAt(x, y) === 'DeepWater') < 0.3 && checker(qx, qy)) return null;
  return { kind: 'shade', band: waterBand(qx, qy, seed, false), pal: WATER };
}

/** A ramp step picked by a dithered value: 0 shade, 1 base, 2 lit. */
function step3(r: readonly string[], v: number, qx: number, qy: number): string {
  return r[ditheredBand(v, 3, qx, qy)] ?? r[1];
}

/**
 * The P13.7 look of a block outside the harbor: the same terrain rules (what is land, surf,
 * shallow or deep never changes), drawn with the region's materials and finer detail:
 * - sand with a wet edge and scattered pebbles or shells;
 * - grass in two noise scales (no more large blotches) with tufts;
 * - rock with relief: lit towards the sun (top-left) and shaded away from it, a dark foot at the
 *   water and a few cracks;
 * - shallows darkening in steps towards the deep sea, and a lighter ring of deep water round
 *   them, so the drop-off reads as a slope and not as a hard checker line.
 */
function styledSpecial(
  qx: number,
  qy: number,
  tx: number,
  ty: number,
  fx: number,
  fy: number,
  seed: number,
  terrain: TerrainView,
  look: RegionLook,
): Special | null {
  const kind = terrain.kindAt(tx, ty);
  const notLand = (x: number, y: number): boolean => !terrain.isLand(x, y);
  if (kind === 'Sand') {
    if ((!terrain.isLand(tx + 1, ty) && fx > 0.72) || edgeGap(tx, ty, fx, fy, notLand) < 0.28) return { kind: 'fixed', material: look.sand[0] };
    const h = hash2(qx, qy, seed + 61);
    if (h > 0.986) return { kind: 'fixed', material: look.sand[0] };
    if (h < 0.01) return { kind: 'fixed', material: look.sand[2] };
    const n = tileableNoise(qx, qy, LAND_PERIOD, 6, seed + 1) * 0.7 + tileableNoise(qx, qy, LAND_PERIOD, 2, seed + 62) * 0.3;
    return { kind: 'fixed', material: step3(look.sand, n, qx, qy) };
  }
  if (kind === 'Grass') {
    if (edgeGap(tx, ty, fx, fy, (x, y) => terrain.kindAt(x, y) === 'Sand') < 0.3 && checker(qx, qy)) {
      return { kind: 'fixed', material: step3(look.sand, tileableNoise(qx, qy, LAND_PERIOD, 6, seed + 1), qx, qy) };
    }
    const h = hash2(qx, qy, seed + 63);
    if (h > 0.975) return { kind: 'fixed', material: look.grass[2] };
    if (h < 0.02) return { kind: 'fixed', material: look.grass[0] };
    const n = tileableNoise(qx, qy, LAND_PERIOD, 9, seed + 41) * 0.5 + tileableNoise(qx, qy, LAND_PERIOD, 3, seed + 64) * 0.5;
    return { kind: 'fixed', material: step3(look.grass, 0.5 + (n - 0.5) * 1.3, qx, qy) };
  }
  if (kind === 'Rock') {
    if (edgeGap(tx, ty, fx, fy, notLand) < 0.25) return { kind: 'fixed', material: look.rock[0] };
    const height = (x: number, y: number): number => tileableNoise(x, y, LAND_PERIOD, 5, seed + 43) * 0.65 + tileableNoise(x, y, LAND_PERIOD, 2, seed + 44) * 0.35;
    // Sun from the top-left: a slope rising towards it is lit, one falling away is shaded.
    const slope = height(qx - 1, qy - 1) - height(qx + 1, qy + 1);
    if (hash2(qx, qy, seed + 65) > 0.982) return { kind: 'fixed', material: look.rock[0] };
    return { kind: 'fixed', material: step3(look.rock, 0.5 - slope * 6, qx, qy) };
  }
  if (kind === 'Unknown') return null;
  if (terrain.isLand(tx - 1, ty) && fx < 0.4) return { kind: 'surf' };
  if (edgeGap(tx, ty, fx, fy, (x, y) => terrain.isLand(x, y)) < 0.4) return { kind: 'surf' };
  const above = toTile({ x: qx * GROUND_BLOCK + 1 - 6, y: qy * GROUND_BLOCK + 1 - 8 });
  if (terrain.kindAt(Math.floor(above.tx), Math.floor(above.ty)) === 'Dock') {
    return { kind: 'shade', band: waterBand(qx, qy, seed, true), pal: look.water };
  }
  if (kind === 'DeepWater') {
    // A lighter ring of deep water round the shallows: the sea bed sloping away.
    const gap = edgeGap(tx, ty, fx, fy, (x, y) => terrain.kindAt(x, y) === 'ShallowWater');
    if (gap < 0.3 || (gap < 0.6 && checker(qx, qy))) {
      return { kind: 'shade', band: Math.min(DEEP.length - 1, waterBand(qx, qy, seed, false) + 1), pal: DEEP };
    }
    return null;
  }
  const deepGap = edgeGap(tx, ty, fx, fy, (x, y) => terrain.kindAt(x, y) === 'DeepWater');
  if (deepGap < 0.16 && checker(qx, qy)) return null;
  let band = waterBand(qx, qy, seed, false);
  if (deepGap < 0.5) band = Math.max(0, band - 1);
  if (deepGap < 0.25) band = Math.max(0, band - 1);
  return { kind: 'shade', band, pal: look.water };
}

function specialMaterial(s: Special, qx: number, qy: number, frame: number, seed: number): string {
  if (s.kind === 'fixed') return s.material;
  if (s.kind === 'surf') return tileableNoise(qx + frame * 2, qy, LAND_PERIOD, 5, seed + 9) > 0.5 ? 'foam' : 'crest';
  return isCrest(qx, qy, frame, seed) ? 'crest' : (s.pal[s.band] ?? s.pal[0]);
}

/** Plain deep sea: the repeating base layer. */
function seaMaterial(qx: number, qy: number, frame: number, seed: number): string {
  return isCrest(qx, qy, frame, seed) ? 'crest' : (DEEP[waterBand(qx, qy, seed, false)] ?? 'deep0');
}

/** The material of any block, sea or not: the reference for tests and dev checks. */
export function groundMaterialAt(
  qx: number,
  qy: number,
  frame: number,
  seed = 31,
  terrain: TerrainView = WORLD_TERRAIN,
  style: GroundStyle = PLAIN_GROUND,
): string {
  const s = specialOf(qx, qy, seed, terrain, style);
  if (s) return specialMaterial(s, qx, qy, frame, seed);
  return seaMaterial(qx, qy, frame, seed);
}

function put(out: Uint8ClampedArray, i: number, material: string): void {
  const [r, g, b] = rgbOf(material);
  out[i] = r;
  out[i + 1] = g;
  out[i + 2] = b;
  out[i + 3] = 255;
}

/**
 * The open sea without its crests: one texture for every frame (P13.3). The crests, the only
 * thing that moves, are stamped on top per frame (seaCrestBlocks), so the sea needs one
 * SEA_PERIOD texture instead of four.
 */
export function buildSeaBase(seed = 31): { readonly width: number; readonly height: number; readonly pixels: Uint8ClampedArray } {
  const { x: w, y: h } = SEA_PERIOD;
  const pixels = new Uint8ClampedArray(w * h * 4);
  for (let qy = 0; qy < h; qy++) {
    for (let qx = 0; qx < w; qx++) {
      put(pixels, (qy * w + qx) * 4, DEEP[waterBand(qx, qy, seed, false)] ?? 'deep0');
    }
  }
  return { width: w, height: h, pixels };
}

/**
 * The crest blocks of the open sea in frame `frame` whose 2 x 2 pixels lie wholly inside `rect`
 * (scene pixels), as flat [qx, qy, qx, qy, ...] block coordinates. Exactly the blocks isCrest
 * marks: the base sea plus these blocks in 'crest' is the sea of buildSeaFrames, pixel for pixel.
 */
export function seaCrestBlocks(rect: { x: number; y: number; width: number; height: number }, frame: number, seed = 31): number[] {
  const qx0 = Math.ceil(rect.x / GROUND_BLOCK);
  const qy0 = Math.ceil(rect.y / GROUND_BLOCK);
  const qx1 = Math.floor((rect.x + rect.width) / GROUND_BLOCK) - 1; // last block wholly inside
  const qy1 = Math.floor((rect.y + rect.height) / GROUND_BLOCK) - 1;
  const out: number[] = [];
  if (qx1 < qx0 || qy1 < qy0) return out;
  for (let cy = Math.floor((qy0 - 4) / CREST_H); cy <= Math.floor((qy1 - 4) / CREST_H); cy++) {
    const qy = cy * CREST_H + 4;
    if (qy < qy0 || qy > qy1) continue;
    for (let cx = Math.floor(qx0 / CREST_W); cx <= Math.floor(qx1 / CREST_W); cx++) {
      const h = hash2(mod(cx, SEA_PERIOD.x / CREST_W), mod(cy, SEA_PERIOD.y / CREST_H), seed + 11);
      if (h <= 0.8) continue;
      const start = (Math.floor(h * 97) + frame * 2) % 10;
      for (let lx = start; lx < start + 3; lx++) {
        const qx = cx * CREST_W + lx;
        if (qx >= qx0 && qx <= qx1) out.push(qx, qy);
      }
    }
  }
  return out;
}

/** One repeat of the open (deep) sea: SEA_PERIOD.x x SEA_PERIOD.y texels (one per block), all frames. */
export interface SeaFrames {
  readonly width: number;
  readonly height: number;
  readonly frames: readonly Uint8ClampedArray[];
}

/**
 * Builds the sea texture's frames. The noise is worked out once per block; the frames differ
 * only by the crest dashes.
 */
export function buildSeaFrames(seed = 31): SeaFrames {
  const { x: w, y: h } = SEA_PERIOD;
  const base = new Uint8ClampedArray(w * h * 4);
  for (let qy = 0; qy < h; qy++) {
    for (let qx = 0; qx < w; qx++) {
      put(base, (qy * w + qx) * 4, DEEP[waterBand(qx, qy, seed, false)] ?? 'deep0');
    }
  }
  const frames: Uint8ClampedArray[] = [];
  for (let f = 0; f < GROUND_FRAME_COUNT; f++) {
    const out = new Uint8ClampedArray(base);
    // Crest rows only: ly === 4 inside each 9-block cell.
    for (let qy = 4; qy < h; qy += CREST_H) {
      for (let qx = 0; qx < w; qx++) {
        if (isCrest(qx, qy, f, seed)) put(out, (qy * w + qx) * 4, 'crest');
      }
    }
    frames.push(out);
  }
  return { width: w, height: h, frames };
}

/** A chunk's overlay: only its non-sea blocks, in a texture trimmed to them. */
export interface ChunkGround {
  readonly key: string;
  /** Scene pixel of the texture's top-left corner (even, so texels line up with blocks). */
  readonly x: number;
  readonly y: number;
  /** Texture size in texels (blocks); drawn at scale GROUND_BLOCK. */
  readonly width: number;
  readonly height: number;
  readonly frames: readonly Uint8ClampedArray[];
  /** Blocks drawn (non-transparent texels). */
  readonly blocks: number;
  /**
   * Whether the frames differ. A chunk with no surf and no shallow water (all land, say) looks
   * the same in every frame: then all four frames are the same array, and the renderer keeps one
   * texture instead of four.
   */
  readonly animated: boolean;
}

/** Whether any cell in or around a chunk can give a block a non-sea look (cheap pre-check). */
function chunkMayHaveGround(c: ChunkCoord, terrain: TerrainView): boolean {
  const r = chunkRect(c);
  // One cell of border: surf and edges look at the four neighbours, shadows at the cell up-left.
  for (let ty = r.ty0 - 1; ty <= r.ty1 + 1; ty++) {
    for (let tx = r.tx0 - 1; tx <= r.tx1 + 1; tx++) {
      const k = terrain.kindAt(tx, ty);
      if (k !== 'DeepWater' && k !== 'Unknown') return true;
    }
  }
  return false;
}

/**
 * The overlay of one chunk, or null when every block of it is plain sea. Each block belongs to
 * exactly one chunk (the chunk of its sample cell), so neighbouring overlays never overlap and
 * never leave a gap. Runs a ChunkGroundJob to the end in one go.
 */
export function buildChunkGround(c: ChunkCoord, seed = 31, terrain: TerrainView = WORLD_TERRAIN, style: GroundStyle = PLAIN_GROUND): ChunkGround | null {
  const job = startChunkGround(c, seed, terrain, CHUNK_JOB_ROWS, style);
  while (!job.step()) {
    // every slice at once
  }
  return job.result;
}

/**
 * A chunk overlay built a slice at a time (P13.4), so the work can be spread over frames: one
 * `step()` scans a band of block rows or paints one animation frame. The finished overlay is
 * identical to buildChunkGround's (ground.test.ts).
 */
export interface ChunkGroundJob {
  readonly coord: ChunkCoord;
  /** Does one slice of the work; true once the overlay is finished (and on every later call). */
  step(): boolean;
  readonly done: boolean;
  /** The finished overlay, null for plain sea. Read it once `done` is true. */
  readonly result: ChunkGround | null;
}

/** Block rows scanned per step: about a sixteenth of a chunk. */
export const CHUNK_JOB_ROWS = 16;

export function startChunkGround(
  c: ChunkCoord,
  seed = 31,
  terrain: TerrainView = WORLD_TERRAIN,
  rowsPerStep = CHUNK_JOB_ROWS,
  style: GroundStyle = PLAIN_GROUND,
): ChunkGroundJob {
  const b = chunkSceneBounds(c);
  const qx0 = Math.floor(b.x / GROUND_BLOCK);
  const qy0 = Math.floor(b.y / GROUND_BLOCK);
  const qx1 = Math.ceil((b.x + b.width) / GROUND_BLOCK);
  const qy1 = Math.ceil((b.y + b.height) / GROUND_BLOCK);
  const found: Array<{ qx: number; qy: number; s: Special }> = [];
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let phase: 'check' | 'scan' | 'paint' | 'done' = 'check';
  let row = qy0;
  let animated = false;
  let width = 0;
  let height = 0;
  const frames: Uint8ClampedArray[] = [];
  let result: ChunkGround | null = null;

  const finish = (value: ChunkGround | null): boolean => {
    result = value;
    phase = 'done';
    return true;
  };

  return {
    coord: c,
    get done() {
      return phase === 'done';
    },
    get result() {
      return result;
    },
    step(): boolean {
      if (phase === 'done') return true;
      if (phase === 'check') {
        if (!chunkMayHaveGround(c, terrain)) return finish(null);
        phase = 'scan';
        return false;
      }
      if (phase === 'scan') {
        const end = Math.min(qy1, row + Math.max(1, rowsPerStep));
        for (let qy = row; qy < end; qy++) {
          for (let qx = qx0; qx < qx1; qx++) {
            const cell = blockCell(qx, qy);
            const owner = chunkOf(cell.tx, cell.ty);
            if (owner.cx !== c.cx || owner.cy !== c.cy) continue;
            const s = specialOf(qx, qy, seed, terrain, style);
            if (!s) continue;
            found.push({ qx, qy, s });
            if (qx < minX) minX = qx;
            if (qy < minY) minY = qy;
            if (qx > maxX) maxX = qx;
            if (qy > maxY) maxY = qy;
          }
        }
        row = end;
        if (row < qy1) return false;
        if (found.length === 0) return finish(null);
        width = maxX - minX + 1;
        height = maxY - minY + 1;
        animated = found.some(({ s }) => s.kind !== 'fixed');
        phase = 'paint';
        return false;
      }
      // Paint one animation frame per step.
      const f = frames.length;
      const out = new Uint8ClampedArray(width * height * 4); // transparent where the sea shows
      for (const { qx, qy, s } of found) {
        put(out, ((qy - minY) * width + (qx - minX)) * 4, specialMaterial(s, qx, qy, f, seed));
      }
      frames.push(out);
      if (frames.length < (animated ? GROUND_FRAME_COUNT : 1)) return false;
      while (frames.length < GROUND_FRAME_COUNT) frames.push(frames[0]);
      return finish({ key: chunkKey(c), x: minX * GROUND_BLOCK, y: minY * GROUND_BLOCK, width, height, frames, blocks: found.length, animated });
    },
  };
}

/**
 * The ground of a scene rectangle as one RGBA image, put together exactly as the game draws it:
 * the sea, then the chunk overlays on top. For tests and dev checks; the game never builds it.
 * `rect` must start on even scene pixels.
 */
export function composeGround(
  rect: { x: number; y: number; width: number; height: number },
  frame: number,
  seed = 31,
  terrain: TerrainView = WORLD_TERRAIN,
  sea: SeaFrames = buildSeaFrames(seed),
  style: GroundStyle = PLAIN_GROUND,
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(rect.width * rect.height * 4);
  const seaFrame = sea.frames[frame % GROUND_FRAME_COUNT];
  for (let py = 0; py < rect.height; py++) {
    const qy = Math.floor((rect.y + py) / GROUND_BLOCK);
    const my = mod(qy, sea.height);
    for (let px = 0; px < rect.width; px++) {
      const qx = Math.floor((rect.x + px) / GROUND_BLOCK);
      const si = (my * sea.width + mod(qx, sea.width)) * 4;
      const o = (py * rect.width + px) * 4;
      out[o] = seaFrame[si];
      out[o + 1] = seaFrame[si + 1];
      out[o + 2] = seaFrame[si + 2];
      out[o + 3] = 255;
    }
  }
  // A block's sample point is at most one pixel from its pixels: look one block further out.
  for (const c of chunksInView(rect, GROUND_BLOCK)) {
    const g = buildChunkGround(c, seed, terrain, style);
    if (!g) continue;
    const src = g.frames[frame % GROUND_FRAME_COUNT];
    for (let ly = 0; ly < g.height; ly++) {
      for (let lx = 0; lx < g.width; lx++) {
        const si = (ly * g.width + lx) * 4;
        if (src[si + 3] === 0) continue;
        for (let dy = 0; dy < GROUND_BLOCK; dy++) {
          for (let dx = 0; dx < GROUND_BLOCK; dx++) {
            const px = g.x + lx * GROUND_BLOCK + dx - rect.x;
            const py = g.y + ly * GROUND_BLOCK + dy - rect.y;
            if (px < 0 || py < 0 || px >= rect.width || py >= rect.height) continue;
            const o = (py * rect.width + px) * 4;
            out[o] = src[si];
            out[o + 1] = src[si + 1];
            out[o + 2] = src[si + 2];
            out[o + 3] = 255;
          }
        }
      }
    }
  }
  return out;
}
