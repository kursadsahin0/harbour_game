import { describe, expect, it } from 'vitest';
import { CollisionSystem } from '../../systems/CollisionSystem';
import { NPCS, NPC_ORDER, npcPositionAt, paceOffset, PACE_CYCLE, relationTier } from './npcs';

describe('NPC routines', () => {
  const col = CollisionSystem.forHarbor();
  it('every NPC stands and walks only on walkable tiles, all day', () => {
    for (const id of NPC_ORDER) {
      if (id === 'tobias') continue;
      for (let m = 0; m < 1440; m += 2) {
        const p = npcPositionAt(id, m);
        expect(col.isWalkableTile(Math.floor(p.tx), Math.floor(p.ty)), `${id} at minute ${m}: ${p.tx},${p.ty}`).toBe(true);
      }
    }
  });

  it('routines are sorted and start the day', () => {
    for (const id of NPC_ORDER) {
      const r = NPCS[id].routine;
      for (let i = 1; i < r.length; i++) expect(r[i].m).toBeGreaterThan(r[i - 1].m);
      expect(r[0].m).toBe(0);
    }
  });

  it('is deterministic and continuous (no teleport larger than a step)', () => {
    for (const id of NPC_ORDER) {
      for (let m = 0; m < 1440; m++) {
        const a = npcPositionAt(id, m);
        const b = npcPositionAt(id, m + 1);
        expect(Math.hypot(a.tx - b.tx, a.ty - b.ty), `${id} ${m}`).toBeLessThan(1.2);
      }
    }
  });

  it('nobody stands frozen in the day: between 08:00 and 19:00 each townsperson moves at least every 45 game minutes', () => {
    for (const id of NPC_ORDER) {
      if (id === 'tobias') continue;
      let still = 0;
      let longest = 0;
      for (let m = 8 * 60; m < 19 * 60; m++) {
        const a = npcPositionAt(id, m);
        const b = npcPositionAt(id, m + 1);
        still = a.tx === b.tx && a.ty === b.ty ? still + 1 : 0;
        longest = Math.max(longest, still);
      }
      expect(longest, id).toBeLessThan(45);
    }
  });

  it('a stroll goes out, waits, comes back, and the last one is home before leaving', () => {
    const pace = [[1.5, 0], [0, 1.5]] as const;
    expect(paceOffset(pace, 0, 200)).toEqual({ dx: 0, dy: 0, walking: true });
    expect(paceOffset(pace, 8, 200)).toMatchObject({ dx: 1.5, dy: 0, walking: false });
    expect(paceOffset(pace, 26, 200)).toMatchObject({ dx: 0, dy: 0, walking: false });
    expect(paceOffset(pace, PACE_CYCLE + 8, 200)).toMatchObject({ dx: 0, dy: 1.5 }); // the second point
    // 200 minutes hold 6 whole strolls (180); after that the NPC waits at the spot.
    expect(paceOffset(pace, 185, 200)).toEqual({ dx: 0, dy: 0, walking: false });
    expect(paceOffset(undefined, 8, 200)).toEqual({ dx: 0, dy: 0, walking: false });
  });

  it('relationship tiers are 20 points each, capped at 5', () => {
    expect(relationTier(0)).toBe(0);
    expect(relationTier(39)).toBe(1);
    expect(relationTier(100)).toBe(5);
  });
});
