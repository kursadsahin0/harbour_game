import { describe, expect, it } from 'vitest';
import { HARBOR_SCENE_BOUNDS } from '../../world/worldGrid';
import { PALETTE } from '../pixel/palette';
import { buildGull, buildSailBoat, buildSmallBoat } from './props';
import { BOAT_SPRITE_BUILDERS, buildCaptainBoat } from './boats';
import { BOAT_ORDER } from '../../data/boats';
import type { PixelGrid } from '../pixel/grid';
import { spriteEntries, TEXTURE_KEYS } from './registry';
import { composeGround, GROUND_FRAME_COUNT } from './ground';
import { buildBollard, buildPortFlag, buildQuayTile } from './port';
import { buildDeckTile } from './terrain';

/** The harbor's ground as the game draws it (sea + chunk overlays; P13.2). */
const buildGroundFrame = (frame: number): Uint8ClampedArray => composeGround(HARBOR_SCENE_BOUNDS, frame);

describe('sprite registry', () => {
  const entries = spriteEntries();

  it('has unique texture keys', () => {
    const keys = entries.map(([key]) => key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('uses only materials that exist in the palette', () => {
    for (const [key, build] of entries) {
      for (const material of build().materials()) {
        expect(PALETTE[material], `${key} uses unknown material '${material}'`).toBeDefined();
      }
    }
  });

  it('builds non-empty grids whose anchor (ground contact) lies inside the sprite', () => {
    for (const [key, build] of entries) {
      const grid = build();
      expect(grid.width, key).toBeGreaterThan(0);
      expect(grid.height, key).toBeGreaterThan(0);
      expect(grid.materials().size, key).toBeGreaterThan(0);
      expect(grid.anchorX, key).toBeGreaterThanOrEqual(0);
      expect(grid.anchorX, key).toBeLessThanOrEqual(grid.width);
      expect(grid.anchorY, key).toBeGreaterThanOrEqual(0);
      expect(grid.anchorY, key).toBeLessThanOrEqual(grid.height);
    }
  });
});

describe('boats', () => {
  it('use their colour family', () => {
    expect(buildSmallBoat('Blue').materials().has('hullBlue')).toBe(true);
    expect(buildSmallBoat('Blue').materials().has('hullRed')).toBe(false);
  });

  it('sailing boats have striped sails', () => {
    const sail = buildSailBoat('hullRed', 'cloth');
    expect(sail.materials().has('cloth')).toBe(true);
    expect(sail.materials().has('cloth2')).toBe(true);
  });
});

/** Every pixel's material, row by row: for comparing two sprites exactly. */
const pixels = (g: PixelGrid): string[] => {
  const out: string[] = [];
  for (let y = 0; y < g.height; y++) for (let x = 0; x < g.width; x++) out.push(g.get(x, y) ?? '');
  return out;
};

describe('captain boat sprites (P13.4)', () => {
  it.each([...BOAT_ORDER])('%s: same hull, size and anchor as the fleet boat, told apart by a gold pennant', (type) => {
    const fleet = BOAT_SPRITE_BUILDERS[type](false);
    const moored = buildCaptainBoat(type, false);
    const aboard = buildCaptainBoat(type, true);
    for (const g of [moored, aboard]) {
      expect([g.width, g.height, g.anchorX, g.anchorY]).toEqual([fleet.width, fleet.height, fleet.anchorX, fleet.anchorY]);
      expect(g.materials().has('fishGold')).toBe(true);
    }
    expect(pixels(moored)).not.toEqual(pixels(fleet));
    // The captain at the helm: green cap, blue jacket.
    expect(pixels(aboard)).not.toEqual(pixels(moored));
    expect(aboard.materials().has('hullGreen')).toBe(true);
  });

  it('the fleet sprites are unchanged by the captain hook (no extras: the same pixels)', () => {
    for (const type of BOAT_ORDER) {
      for (const loaded of [false, true]) {
        expect(pixels(BOAT_SPRITE_BUILDERS[type](loaded, undefined))).toEqual(pixels(BOAT_SPRITE_BUILDERS[type](loaded)));
      }
    }
  });

  it('every captain texture is registered', () => {
    const keys = new Set(spriteEntries().map(([k]) => k));
    for (const type of BOAT_ORDER) {
      expect(keys.has(TEXTURE_KEYS.captainBoat(type, false))).toBe(true);
      expect(keys.has(TEXTURE_KEYS.captainBoat(type, true))).toBe(true);
    }
  });
});

describe('ground frames', () => {
  it('has one RGBA pixel per world pixel', () => {
    const data = buildGroundFrame(0);
    expect(data.length).toBe(HARBOR_SCENE_BOUNDS.width * HARBOR_SCENE_BOUNDS.height * 4);
    expect(data[3]).toBe(255);
  }, 20000);

  it('changes between animation frames, so the water moves', () => {
    const a = buildGroundFrame(0);
    const b = buildGroundFrame(1);
    let differs = 0;
    for (let i = 0; i < a.length; i += 4) {
      if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2]) {
        differs++;
      }
    }
    expect(differs).toBeGreaterThan(0);
  }, 20000);

  it('has the expected number of frames and keys', () => {
    expect(GROUND_FRAME_COUNT).toBeGreaterThan(1);
    expect(TEXTURE_KEYS.sea(2)).toBe('ph-sea-2');
    expect(TEXTURE_KEYS.groundChunk('0,-1', 2)).toBe('ph-ground-0,-1-2');
  });
});

describe('gulls', () => {
  it('both frames are the same size', () => {
    expect(buildGull(0).width).toBe(buildGull(1).width);
    expect(buildGull(0).height).toBe(buildGull(1).height);
    expect(TEXTURE_KEYS.gull(1)).toBe('ph-gull-1');
  });
});

describe('fish market sprites', () => {
  it('registers the stall, both seller frames and the coin', () => {
    const keys = spriteEntries().map(([k]) => k);
    expect(keys).toEqual(expect.arrayContaining([TEXTURE_KEYS.stall, TEXTURE_KEYS.seller(0), TEXTURE_KEYS.seller(1), TEXTURE_KEYS.coin]));
  });

  it('draws the stall with a striped awning, a plank counter and fish on display', () => {
    const stall = spriteEntries().find(([k]) => k === TEXTURE_KEYS.stall)![1]();
    const m = stall.materials();
    for (const material of ['cloth', 'cloth2', 'plank', 'woodDark', 'fishBlue']) {
      expect(m.has(material), material).toBe(true);
    }
  });

  it('gives the seller a waving frame that differs from the idle one', () => {
    const entries = new Map(spriteEntries());
    const idle = entries.get(TEXTURE_KEYS.seller(0))!();
    const wave = entries.get(TEXTURE_KEYS.seller(1))!();
    let differs = false;
    for (let y = 0; y < idle.height; y++) {
      for (let x = 0; x < idle.width; x++) {
        if (idle.get(x, y) !== wave.get(x, y)) differs = true;
      }
    }
    expect(differs).toBe(true);
  });
});

describe('port sprites (P13.5)', () => {
  it('registers the quay, bollard and flag', () => {
    const keys = new Set(spriteEntries().map(([k]) => k));
    for (const k of [TEXTURE_KEYS.quay, TEXTURE_KEYS.bollard, TEXTURE_KEYS.portFlag]) expect(keys.has(k), k).toBe(true);
  });

  it('builds the stone quay on the deck tile footprint, in stone, so it joins and sorts like the pier', () => {
    const quay = buildQuayTile();
    const deck = buildDeckTile();
    expect([quay.width, quay.height, quay.anchorX, quay.anchorY]).toEqual([deck.width, deck.height, deck.anchorX, deck.anchorY]);
    const m = [...quay.materials()];
    expect(m.some((x) => x.startsWith('stone'))).toBe(true);
    expect(m.some((x) => x.startsWith('plank'))).toBe(false);
  });

  it("flies Saltmere's colours (navy with a brick-red stripe) on the flag; the bollard is iron", () => {
    const flag = [...buildPortFlag().materials()];
    expect(flag.some((x) => x.startsWith('roof'))).toBe(true);
    expect(flag.some((x) => x.startsWith('cloth'))).toBe(true);
    expect([...buildBollard().materials()].some((x) => x.startsWith('metal'))).toBe(true);
  });
});
