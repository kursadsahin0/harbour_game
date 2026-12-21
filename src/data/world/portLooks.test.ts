import { describe, expect, it } from 'vitest';
import { WORLD_TERRAIN } from './harborTerrain';
import { PORT_LOOKS } from './portLooks';
import { DOCKS } from './ports';

describe('P13.7 port looks', () => {
  it('give the four active ports four different looks', () => {
    const looks = DOCKS.filter((d) => d.enabled).map((d) => `${d.style}/${PORT_LOOKS[d.id].wood}/${PORT_LOOKS[d.id].beacons.length}`);
    expect(new Set(looks).size).toBe(4);
  });

  it('stand beacons only on Rock (not walked, not sailed), clear of berth and landing', () => {
    for (const d of DOCKS) {
      for (const b of PORT_LOOKS[d.id].beacons) {
        expect(WORLD_TERRAIN.kindAt(Math.floor(b.tx), Math.floor(b.ty))).toBe('Rock');
        expect(WORLD_TERRAIN.isWalkable(b.tx, b.ty)).toBe(false);
        expect(WORLD_TERRAIN.isBoatPassable(b.tx, b.ty)).toBe(false);
        expect(Math.hypot(b.tx - d.berth.tx, b.ty - d.berth.ty)).toBeGreaterThan(2);
        expect(Math.hypot(b.tx - d.disembark.tx, b.ty - d.disembark.ty)).toBeGreaterThan(2);
      }
    }
  });

  it('keep the Last Harbor exactly as authored', () => {
    expect(PORT_LOOKS.lastHarbor).toEqual({ wood: 'plank', beacons: [] });
  });
});
