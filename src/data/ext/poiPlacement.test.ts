import { describe, expect, it } from 'vitest';
import { WORLD_TERRAIN } from '../world/harborTerrain';
import { DOCKS } from '../world/ports';
import { CollisionSystem } from '../../systems/CollisionSystem';
import { reachMask } from '../../world/reachability';
import { cellIndex } from '../../world/worldGrid';
import { DIG_SITES, POIS, WRECKS } from './pois';
import { FISHING_SPOTS, inRects } from './fishingSpots';

const col = CollisionSystem.forHarbor();
const walk = (tx: number, ty: number) => col.isWalkableTile(tx, ty);
const DOCK_OF = { A: 'lastHarbor', B: 'sandpiper', C: 'crowhead', D: 'saltmere' } as const;
const LH_START = { tx: 12.5, ty: 11.5 };
const masks = new Map<string, Uint8Array>();
function landMask(region: 'A' | 'B' | 'C' | 'D'): Uint8Array {
  if (!masks.has(region)) {
    const d = DOCKS.find((x) => x.id === DOCK_OF[region])!;
    masks.set(region, reachMask(region === 'A' ? LH_START : d.disembark, walk));
  }
  return masks.get(region)!;
}
const sea = reachMask({ tx: 17.5, ty: 6.5 }, (x, y) => WORLD_TERRAIN.isBoatPassable(x, y));

describe('P15 placements on the real terrain', () => {
  it('every land POI and dig site is walkable and reachable on foot from its region dock', () => {
    for (const p of [...POIS, ...DIG_SITES.map((d) => ({ id: d.map, region: d.region, tx: d.tx, ty: d.ty }))]) {
      const x = Math.floor(p.tx);
      const y = Math.floor(p.ty);
      expect(walk(x, y), `${p.id} walkable at ${x},${y}`).toBe(true);
      expect(landMask(p.region)[cellIndex(x, y)], `${p.id} reachable`).toBe(1);
    }
  });

  it('every wreck lies on boat-reachable water', () => {
    for (const w of WRECKS) {
      const x = Math.floor(w.tx);
      const y = Math.floor(w.ty);
      expect(WORLD_TERRAIN.isBoatPassable(x, y), `${w.id} water`).toBe(true);
      expect(sea[cellIndex(x, y)], `${w.id} reachable by boat`).toBe(1);
    }
  });

  it('every fishing spot has water a cast from a reachable deck can land on', () => {
    for (const s of FISHING_SPOTS) {
      let ok = false;
      for (const r of s.water) for (let x = r.tx0; x <= r.tx1; x++) for (let y = r.ty0; y <= r.ty1; y++) {
        if (!WORLD_TERRAIN.isWater(x, y)) continue;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (WORLD_TERRAIN.kindAt(x + dx, y + dy) === 'Dock' && landMask(s.region)[cellIndex(x + dx, y + dy)]) ok = true;
      }
      expect(ok, s.id).toBe(true);
      expect(s.water.every((r) => r.tx0 <= r.tx1 && r.ty0 <= r.ty1)).toBe(true);
      expect(inRects(s.water, s.water[0].tx0, s.water[0].ty0)).toBe(true);
    }
  });

  it('every cove POI has water within reach of its shore', () => {
    for (const p of POIS.filter((q) => q.kind === 'cove')) {
      let water = false;
      for (let dx = -2; dx <= 2; dx++) for (let dy = -2; dy <= 2; dy++) if (WORLD_TERRAIN.isWater(Math.floor(p.tx) + dx, Math.floor(p.ty) + dy)) water = true;
      expect(water, p.id).toBe(true);
    }
  });
});
