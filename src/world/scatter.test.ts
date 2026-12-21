import { describe, expect, it } from 'vitest';
import { AMBIENT_FRAMES } from '../assets/sprites/ambient';
import { WORLD_TERRAIN } from '../data/world/harborTerrain';
import { DOCKS } from '../data/world/ports';
import { WORLD_CHUNKS, type ChunkCoord } from './chunks';
import { chunkDetails, PORT_CLEARANCE } from './scatter';
import { inHarbor } from './worldGrid';

function allChunks(): ChunkCoord[] {
  const out: ChunkCoord[] = [];
  for (let cy = WORLD_CHUNKS.cy0; cy <= WORLD_CHUNKS.cy1; cy++) {
    for (let cx = WORLD_CHUNKS.cx0; cx <= WORLD_CHUNKS.cx1; cx++) out.push({ cx, cy });
  }
  return out;
}

const details = allChunks().flatMap((c) => chunkDetails(c, WORLD_TERRAIN));

describe('P13.7 environmental details', () => {
  it('cover the world with both flat details and standing rocks', () => {
    expect(details.filter((d) => !d.standing).length).toBeGreaterThan(500);
    expect(details.filter((d) => d.standing).length).toBeGreaterThan(20);
  });

  it('are the same every time (no randomness at run time)', () => {
    const c = { cx: 2, cy: 2 };
    expect(chunkDetails(c, WORLD_TERRAIN)).toEqual(chunkDetails(c, WORLD_TERRAIN));
  });

  it('stand only on Rock with Rock all around: what looks solid is already solid, no path or water changes', () => {
    for (const d of details.filter((x) => x.standing)) {
      const tx = Math.floor(d.tx);
      const ty = Math.floor(d.ty);
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          expect(WORLD_TERRAIN.kindAt(tx + dx, ty + dy)).toBe('Rock');
        }
      }
      expect(WORLD_TERRAIN.isWalkable(tx, ty)).toBe(false);
      expect(WORLD_TERRAIN.isBoatPassable(tx, ty)).toBe(false);
    }
  });

  it('lie flat only on sand, grass or the shallows, never on deep water or a dock', () => {
    for (const d of details.filter((x) => !x.standing)) {
      const k = WORLD_TERRAIN.kindAt(Math.floor(d.tx), Math.floor(d.ty));
      expect(['Sand', 'Grass', 'ShallowWater']).toContain(k);
    }
  });

  it('keep out of the Last Harbor and clear of every port', () => {
    for (const d of details) {
      expect(inHarbor(Math.floor(d.tx), Math.floor(d.ty))).toBe(false);
      for (const dock of DOCKS) {
        expect(Math.hypot(d.tx - dock.berth.tx, d.ty - dock.berth.ty)).toBeGreaterThanOrEqual(PORT_CLEARANCE - 1);
        expect(Math.hypot(d.tx - dock.disembark.tx, d.ty - dock.disembark.ty)).toBeGreaterThanOrEqual(PORT_CLEARANCE - 1);
      }
    }
  });

  it('use only art that exists in the ambience atlas or the sprite registry', () => {
    const frames = new Set(AMBIENT_FRAMES.map((f) => f.name));
    for (const d of details) {
      if (d.standing) expect(['boulder-stone', 'boulder-basalt', 'cairn']).toContain(d.kind);
      else expect(frames.has(d.kind)).toBe(true);
    }
  });

  it('give each region its own details', () => {
    const kinds = (x0: number, y0: number, x1: number, y1: number) =>
      new Set(details.filter((d) => d.tx >= x0 && d.tx <= x1 && d.ty >= y0 && d.ty <= y1).map((d) => d.kind));
    const lagoon = kinds(64, 60, 112, 112);
    const cold = kinds(64, -64, 160, -12);
    expect(lagoon.has('coral') || lagoon.has('shells')).toBe(true);
    expect(cold.has('heather') || cold.has('boulder-basalt') || cold.has('cairn')).toBe(true);
    expect(lagoon.has('heather')).toBe(false);
    expect(cold.has('coral')).toBe(false);
  });
});
