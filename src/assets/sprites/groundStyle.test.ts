import { describe, expect, it } from 'vitest';
import { blockCell, buildChunkGround, buildSeaFrames, composeGround, GROUND_BLOCK, groundMaterialAt } from './ground';
import { PALETTE } from '../pixel/palette';
import { chunkOf } from '../../world/chunks';
import { WORLD_TERRAIN } from '../../data/world/harborTerrain';
import { HARBOR_SCENE_BOUNDS, inHarbor } from '../../world/worldGrid';
import { PLAIN_GROUND, WORLD_GROUND, worldStyleAt } from '../../world/groundStyle';
import { toScreen } from '../../render/iso';

/** The P13.2 harbor blocks (ground.test.ts OLD_HARBOR_BLOCKS): the P13.3 reference look. */
const OLD_HARBOR_BLOCKS = [
  '5aa4bd8abd316cfcdf4355a54f1da05e5ffc6e1bdeeb3560fdc9d44459c1d978',
  '9538a7268a6ba753b2311f534205ff210932d82e194de5ae008bb1f7b6b66f5b',
  '86f365c2a69bbae26148a3b00fed86f21101de347fb972b5456567dc6285dc83',
  '1454fe8fecb3764d2b93a1acd24cd4fcd1cb9a94bb84234e2660af59a0af4853',
];

const sea = buildSeaFrames();

async function sha(d: Uint8ClampedArray): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', Uint8Array.from(d));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function harborPixelsOnly(img: Uint8ClampedArray): Uint8ClampedArray {
  const R = HARBOR_SCENE_BOUNDS;
  const out = new Uint8ClampedArray(img.length);
  for (let py = 0; py < R.height; py++) {
    for (let px = 0; px < R.width; px++) {
      const c = blockCell(Math.floor((R.x + px) / GROUND_BLOCK), Math.floor((R.y + py) / GROUND_BLOCK));
      if (!inHarbor(c.tx, c.ty)) continue;
      const o = (py * R.width + px) * 4;
      out.set(img.subarray(o, o + 4), o);
    }
  }
  return out;
}

function rgb(material: string): [number, number, number] {
  const hex = PALETTE[material] as string;
  return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
}

/** Materials of every block whose sample cell lies in a tile rectangle (frame 0, world style). */
function materialsIn(tx0: number, ty0: number, tx1: number, ty1: number): Map<string, number> {
  const out = new Map<string, number>();
  const a = toScreen(tx0, ty1);
  const b = toScreen(tx1, ty0);
  const top = toScreen(tx0, ty0);
  const bottom = toScreen(tx1, ty1);
  for (let qy = Math.floor(top.y / 2); qy <= Math.ceil(bottom.y / 2); qy += 2) {
    for (let qx = Math.floor(a.x / 2); qx <= Math.ceil(b.x / 2); qx += 2) {
      const c = blockCell(qx, qy);
      if (c.tx < tx0 || c.tx > tx1 || c.ty < ty0 || c.ty > ty1) continue;
      const m = groundMaterialAt(qx, qy, 0, 31, WORLD_TERRAIN, WORLD_GROUND);
      out.set(m, (out.get(m) ?? 0) + 1);
    }
  }
  return out;
}

const startsWithAny = (m: Map<string, number>, prefix: string): boolean => [...m.keys()].some((k) => k.startsWith(prefix));

describe('region ground looks (P13.7)', () => {
  it('keeps every Last Harbor block bit for bit the P13.3 reference with the region style on', async () => {
    for (let f = 0; f < 4; f++) {
      const img = composeGround(HARBOR_SCENE_BOUNDS, f, 31, WORLD_TERRAIN, sea, WORLD_GROUND);
      expect(await sha(harborPixelsOnly(img)), `frame ${f}`).toBe(OLD_HARBOR_BLOCKS[f]);
    }
  }, 60000);

  it('without a style draws exactly the old rules everywhere (the plain style is the default)', () => {
    for (let i = 0; i < 400; i++) {
      const qx = 300 + ((i * 97) % 2600);
      const qy = -400 + ((i * 61) % 1900);
      expect(groundMaterialAt(qx, qy, i % 4, 31, WORLD_TERRAIN)).toBe(groundMaterialAt(qx, qy, i % 4, 31, WORLD_TERRAIN, PLAIN_GROUND));
    }
  });

  it('maps cells to styles by region, with the harbor kept apart', () => {
    expect(worldStyleAt(18, 15)).toBe('harbor');
    expect(worldStyleAt(-10, 10)).toBe('coast');
    expect(worldStyleAt(85, 85)).toBe('lagoon');
    expect(worldStyleAt(95, -40)).toBe('cold');
    expect(worldStyleAt(14, 140)).toBe('trade');
    expect(worldStyleAt(165, 95)).toBe('far');
    expect(worldStyleAt(130, 40)).toBe('coast'); // open sea between regions
  });

  it('gives each region its own materials', () => {
    const sandpiper = materialsIn(70, 72, 100, 98);
    expect(startsWithAny(sandpiper, 'lagoon')).toBe(true);
    expect(startsWithAny(sandpiper, 'sandPale')).toBe(true);
    expect(startsWithAny(sandpiper, 'grassLush')).toBe(true);
    const crowhead = materialsIn(84, -48, 106, -32);
    expect(startsWithAny(crowhead, 'basalt')).toBe(true);
    expect(startsWithAny(crowhead, 'heath')).toBe(true);
    expect(startsWithAny(crowhead, 'cold')).toBe(true);
    const far = materialsIn(155, 86, 175, 104);
    expect(startsWithAny(far, 'far')).toBe(true);
    expect(startsWithAny(far, 'moss')).toBe(true);
    // The harbor's own cells use none of them.
    const harbor = materialsIn(0, 0, 35, 29);
    for (const p of ['lagoon', 'cold', 'far', 'sandPale', 'basalt', 'heath', 'grassLush', 'moss', 'shingle']) {
      expect(startsWithAny(harbor, p), p).toBe(false);
    }
  });

  it('every region material is a palette colour', () => {
    for (const area of [materialsIn(70, 72, 100, 98), materialsIn(84, -48, 106, -32), materialsIn(155, 86, 175, 104), materialsIn(-30, -40, 0, 40)]) {
      for (const m of area.keys()) expect(PALETTE[m], m).toMatch(/^#[0-9a-f]{6}$/i);
    }
  });

  it('only recolours: a block is land, shore, shallow or deep exactly where the terrain says', () => {
    const family = (m: string): string =>
      m === 'crest' || m === 'foam' ? 'water' : /^(water|deep|lagoon|cold|far)\d$/.test(m) ? 'water' : 'land';
    for (let i = 0; i < 3000; i++) {
      const qx = -600 + ((i * 131) % 4400);
      const qy = -700 + ((i * 89) % 2600);
      const c = blockCell(qx, qy);
      const kind = WORLD_TERRAIN.kindAt(c.tx, c.ty);
      if (kind === 'Unknown') continue;
      const styled = groundMaterialAt(qx, qy, 1, 31, WORLD_TERRAIN, WORLD_GROUND);
      const plain = groundMaterialAt(qx, qy, 1, 31, WORLD_TERRAIN, PLAIN_GROUND);
      expect(family(styled), `${qx},${qy} ${kind}`).toBe(family(plain));
    }
  });

  it('rings the shallows with lighter deep water: the drop-off is a slope, not a hard line', () => {
    // Deep water round Sandpiper: where the region style differs from the plain look, it is a
    // lighter deep band (the ring), never a shallow colour.
    let lighter = 0;
    const lum = (m: string): number => rgb(m).reduce((x, y) => x + y, 0);
    const p = toScreen(85, 85);
    for (let qy = Math.floor(p.y / 2) - 220; qy < Math.floor(p.y / 2) + 220; qy++) {
      for (let qx = Math.floor(p.x / 2) - 300; qx < Math.floor(p.x / 2) + 300; qx += 3) {
        const c = blockCell(qx, qy);
        if (WORLD_TERRAIN.kindAt(c.tx, c.ty) !== 'DeepWater') continue;
        const styled = groundMaterialAt(qx, qy, 0, 31, WORLD_TERRAIN, WORLD_GROUND);
        const plain = groundMaterialAt(qx, qy, 0, 31, WORLD_TERRAIN, PLAIN_GROUND);
        if (styled === plain || plain === 'crest' || styled === 'crest' || plain === 'foam' || plain.startsWith('water')) continue;
        expect(styled.startsWith('deep'), styled).toBe(true);
        expect(lum(styled)).toBeGreaterThan(lum(plain));
        lighter++;
      }
    }
    expect(lighter).toBeGreaterThan(200);
  });

  it('joins styled chunks without a seam and never writes to the terrain', () => {
    const before = WORLD_TERRAIN.toBytes();
    for (const [tx, ty] of [[96, 96], [96, -32], [160, 96], [32, 128]] as const) {
      const p = toScreen(tx, ty);
      const rect = { x: Math.round(p.x / 2) * 2 - 160, y: Math.round(p.y / 2) * 2 - 96, width: 320, height: 192 };
      const img = composeGround(rect, 2, 31, WORLD_TERRAIN, sea, WORLD_GROUND);
      let bad = 0;
      for (let py = 0; py < rect.height; py++) {
        for (let px = 0; px < rect.width; px++) {
          const [r, g, b] = rgb(groundMaterialAt(Math.floor((rect.x + px) / 2), Math.floor((rect.y + py) / 2), 2, 31, WORLD_TERRAIN, WORLD_GROUND));
          const o = (py * rect.width + px) * 4;
          if (img[o] !== r || img[o + 1] !== g || img[o + 2] !== b) bad++;
        }
      }
      expect(bad, `${tx},${ty}`).toBe(0);
      const c = chunkOf(tx, ty);
      const a = buildChunkGround(c, 31, WORLD_TERRAIN, WORLD_GROUND);
      const again = buildChunkGround(c, 31, WORLD_TERRAIN, WORLD_GROUND);
      expect(a?.blocks).toBe(again?.blocks);
    }
    expect(WORLD_TERRAIN.toBytes()).toEqual(before);
  }, 60000);
});
