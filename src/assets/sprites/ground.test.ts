import { describe, expect, it } from 'vitest';
import {
  blockCell,
  buildChunkGround,
  startChunkGround,
  buildSeaBase,
  buildSeaFrames,
  seaCrestBlocks,
  composeGround,
  GROUND_BLOCK,
  GROUND_FRAME_COUNT,
  groundMaterialAt,
  SEA_PERIOD,
} from './ground';
import { PALETTE } from '../pixel/palette';
import { chunkKey, chunkOf, chunkSceneBounds, chunksInView } from '../../world/chunks';
import { TerrainMap } from '../../world/terrain';
import { paintHarborTerrain, WORLD_TERRAIN } from '../../data/world/harborTerrain';
import { HARBOR_SCENE_BOUNDS, inHarbor } from '../../world/worldGrid';
import { WORLD_CHUNKS } from '../../world/chunks';

/**
 * SHA-256 of the harbor's four ground frames as the single 1056 x 576 image drew them before
 * P13.2 (measured in P13.1, unchanged since P12). P13.2 matched them bit for bit.
 *
 * Since P13.3 that rectangle is no longer all harbor: its corners, outside the harbor diamond,
 * show the new mainland and sea instead of the Unknown cells that were drawn as sea. So the
 * harbor is now pinned by OLD_HARBOR_BLOCKS: the same four frames with only the pixels whose
 * block samples a harbor cell kept (every other pixel zeroed), measured with the P13.2 code
 * before any P13.3 change. Those pixels must not change at all.
 */
const OLD_HARBOR_FRAMES = [
  '143f3fa95cd7424c176820984c51726df5713ff7ef7c6ee312b3b2b2b79e1e02',
  'c3165f4b94934c038510926e26071b8a3d68f98cea04ef5d5eca2ba2c10057c2',
  '455f9cfd6c054dbe86877a9678c864cda27a596081aa7f2ecb3d726f6e411c5f',
  '469c1f2437fec05f2ba66ae149a03190032f945c690f126d855e3483d6e79a68',
];
const OLD_HARBOR_BLOCKS = [
  '5aa4bd8abd316cfcdf4355a54f1da05e5ffc6e1bdeeb3560fdc9d44459c1d978',
  '9538a7268a6ba753b2311f534205ff210932d82e194de5ae008bb1f7b6b66f5b',
  '86f365c2a69bbae26148a3b00fed86f21101de347fb972b5456567dc6285dc83',
  '1454fe8fecb3764d2b93a1acd24cd4fcd1cb9a94bb84234e2660af59a0af4853',
];
/** Pixels of the harbor rectangle whose block samples a harbor cell (the masked hash's size). */
const HARBOR_BLOCK_PIXELS = 276_480;

/** The harbor rectangle with every pixel outside the harbor's own blocks zeroed. */
function harborPixelsOnly(img: Uint8ClampedArray): { pixels: Uint8ClampedArray; count: number } {
  const R = HARBOR_SCENE_BOUNDS;
  const out = new Uint8ClampedArray(img.length);
  let count = 0;
  for (let py = 0; py < R.height; py++) {
    for (let px = 0; px < R.width; px++) {
      const c = blockCell(Math.floor((R.x + px) / GROUND_BLOCK), Math.floor((R.y + py) / GROUND_BLOCK));
      if (!inHarbor(c.tx, c.ty)) continue;
      const o = (py * R.width + px) * 4;
      out.set(img.subarray(o, o + 4), o);
      count++;
    }
  }
  return { pixels: out, count };
}

const sea = buildSeaFrames();
/** SHA-256 through Web Crypto (the browser API Node also has; no Node typings needed). */
async function sha(d: Uint8ClampedArray): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', Uint8Array.from(d));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Every cell's kind, to prove a call did not change the terrain. */
function terrainSnapshot(t: TerrainMap): string {
  const kinds: string[] = [];
  for (let ty = -64; ty < 192; ty++) for (let tx = -64; tx < 192; tx++) kinds.push(t.kindAt(tx, ty));
  return kinds.join(',');
}

function rgb(material: string): [number, number, number] {
  const hex = PALETTE[material] as string;
  return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
}

/** Every pixel of `img` (covering `rect`) against the per-block reference, no chunks involved. */
function mismatches(img: Uint8ClampedArray, rect: { x: number; y: number; width: number; height: number }, frame: number, terrain: TerrainMap): number {
  let bad = 0;
  for (let py = 0; py < rect.height; py++) {
    for (let px = 0; px < rect.width; px++) {
      const qx = Math.floor((rect.x + px) / GROUND_BLOCK);
      const qy = Math.floor((rect.y + py) / GROUND_BLOCK);
      const [r, g, b] = rgb(groundMaterialAt(qx, qy, frame, 31, terrain));
      const o = (py * rect.width + px) * 4;
      if (img[o] !== r || img[o + 1] !== g || img[o + 2] !== b || img[o + 3] !== 255) bad++;
    }
  }
  return bad;
}

/**
 * The harbor painted alone, plus what the world puts right round it: sand on the shore's rows
 * (west, north, south) and shallows on the water side. That is the only context a harbor block's
 * look depends on, so the world must give every harbor block the same look as this.
 */
function withHarborRing(alone: TerrainMap): TerrainMap {
  const t = new TerrainMap();
  t.fillRect({ tx0: -8, ty0: -8, tx1: 4, ty1: 37 }, 'Sand');
  t.fillRect({ tx0: 5, ty0: -8, tx1: 43, ty1: 37 }, 'ShallowWater');
  for (let ty = 0; ty < 30; ty++) for (let tx = 0; tx < 36; tx++) t.set(tx, ty, alone.kindAt(tx, ty));
  return t;
}

describe('harbor ground after chunking (P13.2) and the new geography (P13.3)', () => {
  it('draws every harbor pixel of all four frames bit for bit as before P13.3', async () => {
    for (let f = 0; f < GROUND_FRAME_COUNT; f++) {
      const { pixels, count } = harborPixelsOnly(composeGround(HARBOR_SCENE_BOUNDS, f, 31, WORLD_TERRAIN, sea));
      expect(count).toBe(HARBOR_BLOCK_PIXELS);
      expect(await sha(pixels), `frame ${f}`).toBe(OLD_HARBOR_BLOCKS[f]);
    }
  }, 30000);

  it('draws the harbor exactly like the harbor painted alone (the new world changes no harbor block)', () => {
    const alone = new TerrainMap();
    paintHarborTerrain(alone);
    let n = 0;
    for (let qy = 0; qy < HARBOR_SCENE_BOUNDS.height / 2; qy++) {
      for (let qx = 0; qx < HARBOR_SCENE_BOUNDS.width / 2; qx++) {
        const { tx, ty } = blockCell(qx, qy);
        if (!inHarbor(tx, ty)) continue;
        n++;
        for (const f of [0, 2]) {
          // Shore cells on the harbor's edge look at their neighbours: the harbor's own rows
          // see sand on land and shallows on water either way, so nothing may differ.
          if (groundMaterialAt(qx, qy, f, 31, WORLD_TERRAIN) !== groundMaterialAt(qx, qy, f, 31, withHarborRing(alone))) {
            throw new Error(`harbor block ${qx},${qy} (cell ${tx},${ty}) changed in frame ${f}`);
          }
        }
      }
    }
    expect(n).toBe(HARBOR_BLOCK_PIXELS / 4);
  }, 30000);

  it('keeps four distinct animation frames', () => {
    expect(GROUND_FRAME_COUNT).toBe(4);
    expect(new Set(OLD_HARBOR_FRAMES).size).toBe(4);
    expect(new Set(OLD_HARBOR_BLOCKS).size).toBe(4);
  });

  it('matches the terrain data: each kind has its own look', () => {
    // The ground look comes from WORLD_TERRAIN, block by block, over the harbor and the coast.
    const seen = new Set<string>();
    const rect = { x: -1400, y: -200, width: 2600, height: 1200 };
    for (let qy = rect.y / 2; qy < (rect.y + rect.height) / 2; qy += 3) {
      for (let qx = rect.x / 2; qx < (rect.x + rect.width) / 2; qx += 3) {
        const { tx, ty } = blockCell(qx, qy);
        const kind = WORLD_TERRAIN.kindAt(tx, ty);
        const m = groundMaterialAt(qx, qy, 0);
        seen.add(kind);
        const ok =
          kind === 'Sand' ? m.startsWith('sand') :
          kind === 'Grass' ? m.startsWith('grass') || m.startsWith('sand') : // dithered fringe by the beach
          kind === 'Rock' ? m.startsWith('cliff') :
          kind === 'DeepWater' ? m.startsWith('deep') || m === 'crest' || m === 'foam' :
          kind === 'Unknown' ? m.startsWith('deep') || m === 'crest' : // outside the world: plain deep sea
          /* ShallowWater, Dock (water under the deck) */ m.startsWith('water') || m.startsWith('deep') || m === 'crest' || m === 'foam';
        if (!ok) throw new Error(`${kind} at ${tx},${ty} drawn as ${m}`);
      }
    }
    expect([...seen].filter((k) => k !== 'Unknown').sort()).toEqual(['DeepWater', 'Dock', 'Grass', 'Rock', 'Sand', 'ShallowWater']);
  });

  it('draws shallow water with the harbor water colours and deep water darker', () => {
    const shallow = new TerrainMap();
    shallow.fillRect({ tx0: -64, ty0: -64, tx1: 191, ty1: 191 }, 'ShallowWater');
    const deep = new TerrainMap();
    deep.fillRect({ tx0: -64, ty0: -64, tx1: 191, ty1: 191 }, 'DeepWater');
    for (let i = 0; i < 500; i++) {
      const qx = (i * 37) % 700;
      const qy = (i * 53) % 700;
      const s = groundMaterialAt(qx, qy, 0, 31, shallow);
      const d = groundMaterialAt(qx, qy, 0, 31, deep);
      if (s === 'crest') continue;
      expect(s.startsWith('water')).toBe(true);
      expect(d).toBe(s.replace('water', 'deep'));
      const lum = (m: string): number => rgb(m).reduce((a, b) => a + b, 0);
      expect(lum(d)).toBeLessThan(lum(s));
    }
  });

  it('needs overlays only where there is something but deep sea: open ocean chunks cost nothing', () => {
    const drawn = chunksInView(HARBOR_SCENE_BOUNDS, GROUND_BLOCK)
      .map((c) => buildChunkGround(c))
      .filter((g) => g !== null);
    expect(drawn.map((g) => g.key)).toContain('0,0');
    let ocean = 0;
    for (let cy = WORLD_CHUNKS.cy0; cy <= WORLD_CHUNKS.cy1; cy++) {
      for (let cx = WORLD_CHUNKS.cx0; cx <= WORLD_CHUNKS.cx1; cx++) {
        if (buildChunkGround({ cx, cy }) === null) ocean++;
      }
    }
    expect(ocean).toBeGreaterThanOrEqual(12);
  }, 60000);

  it('keeps one texture for chunks that never move (land only), four for chunks with water', () => {
    const land = buildChunkGround({ cx: -2, cy: 0 })!; // inland rock and meadow
    expect(land.animated).toBe(false);
    expect(new Set(land.frames).size).toBe(1);
    const harbor = buildChunkGround({ cx: 0, cy: 0 })!;
    expect(harbor.animated).toBe(true);
    expect(new Set(harbor.frames).size).toBe(4);
  }, 30000);

  it('does not depend on pier extensions (built extensions are drawn as deck sprites, as before)', async () => {
    // The terrain keeps extensions as shallow water; the ground image never changed with them.
    const a = buildChunkGround({ cx: 0, cy: 0 });
    const b = buildChunkGround({ cx: 0, cy: 0 });
    expect(a && b).toBeTruthy();
    expect(await sha(a!.frames[0])).toBe(await sha(b!.frames[0]));
    for (const r of [{ tx0: 0, ty0: 0, tx1: 35, ty1: 29 }]) {
      for (let ty = r.ty0; ty <= r.ty1; ty++) for (let tx = 5; tx <= r.tx1; tx++) {
        expect(['ShallowWater', 'Dock']).toContain(WORLD_TERRAIN.kindAt(tx, ty));
      }
    }
  });
});

describe('chunk borders', () => {
  /** Land and docks spread over nine chunks around the origin, negative ones included. */
  function borderTerrain(): TerrainMap {
    const t = new TerrainMap();
    t.fillRect({ tx0: -40, ty0: -40, tx1: 40, ty1: 40 }, 'ShallowWater');
    t.fillRect({ tx0: -36, ty0: -6, tx1: 3, ty1: 5 }, 'Sand'); // crosses cx -2/-1/0
    t.fillRect({ tx0: -5, ty0: -38, tx1: -1, ty1: 37 }, 'Grass'); // crosses cy -2..1
    t.fillRect({ tx0: 28, ty0: 28, tx1: 36, ty1: 35 }, 'Dock'); // around the 0/1 corner
    t.fillRect({ tx0: 30, ty0: -34, tx1: 33, ty1: -30 }, 'Rock');
    return t;
  }

  it('leaves no gap, overlap or seam: the chunked picture equals the per-block reference', () => {
    const terrain = borderTerrain();
    const rect = { x: -1200, y: -640, width: 2400, height: 1600 };
    for (const f of [0, 3]) {
      const img = composeGround(rect, f, 31, terrain, sea);
      expect(mismatches(img, rect, f, terrain), `frame ${f}`).toBe(0);
    }
  }, 60000);

  it('gives every block to exactly one chunk: the chunk of its sample cell', () => {
    const terrain = borderTerrain();
    const owners = new Map<string, string>();
    for (const c of chunksInView({ x: -1200, y: -640, width: 2400, height: 1600 }, 0)) {
      const g = buildChunkGround(c, 31, terrain);
      if (!g) continue;
      for (let ly = 0; ly < g.height; ly++) {
        for (let lx = 0; lx < g.width; lx++) {
          if (g.frames[0][(ly * g.width + lx) * 4 + 3] === 0) continue;
          const qx = g.x / 2 + lx;
          const qy = g.y / 2 + ly;
          const k = `${qx},${qy}`;
          expect(owners.has(k), `block ${k} drawn twice`).toBe(false);
          owners.set(k, g.key);
          const cell = blockCell(qx, qy);
          expect(chunkKey(chunkOf(cell.tx, cell.ty))).toBe(g.key);
        }
      }
    }
    expect(owners.size).toBeGreaterThan(10000);
    expect(new Set(owners.values()).size).toBeGreaterThanOrEqual(6);
  }, 30000);

  it('puts overlay textures on even pixels inside the chunk box, so scale 2 lines up with blocks', () => {
    const terrain = borderTerrain();
    for (const c of chunksInView({ x: -1200, y: -640, width: 2400, height: 1600 }, 0)) {
      const g = buildChunkGround(c, 31, terrain);
      if (!g) continue;
      const b = chunkSceneBounds(c);
      expect(Math.abs(g.x % 2)).toBe(0);
      expect(Math.abs(g.y % 2)).toBe(0);
      expect(g.x).toBeGreaterThanOrEqual(b.x - 2);
      expect(g.y).toBeGreaterThanOrEqual(b.y - 2);
      expect(g.x + g.width * 2).toBeLessThanOrEqual(b.x + b.width + 2);
      expect(g.y + g.height * 2).toBeLessThanOrEqual(b.y + b.height + 2);
    }
  }, 30000);
});

describe('chunk borders in the real world (P13.3)', () => {
  // Chunk corners where coasts cross: the mainland at the Deep Water Quay (cell 0,32), the
  // village behind the harbor (cell -32,0), the Sandpiper Islands (96,96) and Crowhead (96,-32).
  const corners: Array<[number, number]> = [[0, 32], [-32, 0], [96, 96], [96, -32]];
  for (const [tx, ty] of corners) {
    it(`joins the chunks around cell ${tx},${ty} without a gap, a line or a colour jump`, () => {
      const x = (tx - ty) * 16 + 480;
      const y = (tx + ty) * 8 + 48;
      const rect = { x: x - 200, y: y - 120, width: 400, height: 240 };
      for (const f of [0, 1]) {
        const img = composeGround(rect, f, 31, WORLD_TERRAIN, sea);
        expect(mismatches(img, rect, f, WORLD_TERRAIN), `frame ${f}`).toBe(0);
      }
      // The same chunk built twice is the same picture (no hidden state between builds).
      const c = chunkOf(tx, ty);
      const a = buildChunkGround(c);
      const b = buildChunkGround(c);
      expect(a?.frames[0]).toEqual(b?.frames[0]);
    }, 30000);
  }
});

describe('open sea and unknown terrain', () => {
  it('draws unknown terrain as plain sea and never writes to the terrain', () => {
    const t = new TerrainMap(); // all Unknown
    const before = terrainSnapshot(t);
    expect(buildChunkGround({ cx: -2, cy: 4 }, 31, t)).toBeNull();
    expect(buildChunkGround({ cx: 3, cy: 0 }, 31, WORLD_TERRAIN)).toBeNull(); // open ocean east of the harbor
    const rect = { x: -3000, y: 1800, width: 200, height: 120 };
    expect(mismatches(composeGround(rect, 1, 31, t, sea), rect, 1, t)).toBe(0);
    expect(terrainSnapshot(t)).toBe(before);
    const harborBefore = terrainSnapshot(WORLD_TERRAIN);
    buildChunkGround({ cx: 0, cy: 0 });
    expect(terrainSnapshot(WORLD_TERRAIN)).toBe(harborBefore);
  });

  it('repeats the sea exactly every SEA_PERIOD blocks, so copies join without a seam', () => {
    const t = new TerrainMap();
    for (let i = 0; i < 4000; i++) {
      const qx = ((i * 7919) % 3000) - 1500;
      const qy = ((i * 104729) % 3000) - 1500;
      const f = i % 4;
      const m = groundMaterialAt(qx, qy, f, 31, t);
      expect(groundMaterialAt(qx + SEA_PERIOD.x, qy, f, 31, t)).toBe(m);
      expect(groundMaterialAt(qx, qy - SEA_PERIOD.y, f, 31, t)).toBe(m);
    }
  });

  it('builds the sea texture from the same rules (one texel per block)', () => {
    const t = new TerrainMap();
    for (let i = 0; i < 2000; i++) {
      const qx = (i * 37) % SEA_PERIOD.x;
      const qy = (i * 53) % SEA_PERIOD.y;
      const f = i % 4;
      const o = (qy * SEA_PERIOD.x + qx) * 4;
      expect([...sea.frames[f].slice(o, o + 3)]).toEqual(rgb(groundMaterialAt(qx, qy, f, 31, t)));
    }
  });

  it('rebuilds every sea frame from one still texture plus the stamped crest blocks (P13.3)', () => {
    const base = buildSeaBase();
    expect(base.width).toBe(sea.width);
    expect(base.height).toBe(sea.height);
    const [cr, cg, cb] = rgb('crest');
    for (let f = 0; f < GROUND_FRAME_COUNT; f++) {
      const rebuilt = new Uint8ClampedArray(base.pixels);
      const blocks = seaCrestBlocks({ x: 0, y: 0, width: sea.width * GROUND_BLOCK, height: sea.height * GROUND_BLOCK }, f);
      for (let i = 0; i < blocks.length; i += 2) {
        const o = (blocks[i + 1] * sea.width + blocks[i]) * 4;
        rebuilt[o] = cr;
        rebuilt[o + 1] = cg;
        rebuilt[o + 2] = cb;
      }
      expect(rebuilt, `frame ${f}`).toEqual(sea.frames[f]);
    }
  }, 30000);

  it('stamps only crest blocks wholly inside the asked area, negative and odd edges included', () => {
    const rect = { x: -1001, y: -333, width: 517, height: 211 };
    const blocks = seaCrestBlocks(rect, 2);
    expect(blocks.length).toBeGreaterThan(0);
    const t = new TerrainMap();
    const set = new Set<string>();
    for (let i = 0; i < blocks.length; i += 2) {
      const [qx, qy] = [blocks[i], blocks[i + 1]];
      set.add(`${qx},${qy}`);
      expect(qx * 2 >= rect.x && qx * 2 + 2 <= rect.x + rect.width && qy * 2 >= rect.y && qy * 2 + 2 <= rect.y + rect.height).toBe(true);
    }
    for (let qy = Math.ceil(rect.y / 2); (qy + 1) * 2 <= rect.y + rect.height; qy++) {
      for (let qx = Math.ceil(rect.x / 2); (qx + 1) * 2 <= rect.x + rect.width; qx++) {
        expect(set.has(`${qx},${qy}`), `${qx},${qy}`).toBe(groundMaterialAt(qx, qy, 2, 31, t) === 'crest');
      }
    }
  });

  it('keeps every ground texture far under the 4096 px limit and the sea at a fixed size', () => {
    expect(sea.width).toBe(672);
    expect(sea.height).toBe(1008);
    expect(Math.max(sea.width, sea.height)).toBeLessThan(4096);
    // An all-land chunk is the biggest overlay a chunk can have: its box in blocks.
    const t = new TerrainMap();
    t.fillRect({ tx0: -64, ty0: -64, tx1: 191, ty1: 191 }, 'Sand');
    const g = buildChunkGround({ cx: 1, cy: 1 }, 31, t);
    expect(g).not.toBeNull();
    expect(g!.width).toBeLessThanOrEqual(513);
    expect(g!.height).toBeLessThanOrEqual(257);
  }, 30000);
});

describe('chunk ground built a slice at a time (P13.4)', () => {
  it('gives exactly the overlay of a one-go build, for land, harbor and open sea chunks', () => {
    for (const c of [{ cx: 0, cy: 0 }, { cx: -2, cy: 0 }, { cx: 1, cy: 1 }, { cx: 3, cy: 3 }, { cx: -2, cy: 4 }]) {
      const job = startChunkGround(c);
      let steps = 0;
      while (!job.step()) steps++;
      expect(job.done).toBe(true);
      expect(job.step()).toBe(true); // finished stays finished
      expect(job.result, chunkKey(c)).toEqual(buildChunkGround(c));
      if (job.result) expect(steps, chunkKey(c)).toBeGreaterThan(3);
    }
  });

  it('a single slice is a small part of the work', () => {
    const job = startChunkGround({ cx: 0, cy: 0 });
    job.step();
    job.step();
    expect(job.done).toBe(false);
  });
});
