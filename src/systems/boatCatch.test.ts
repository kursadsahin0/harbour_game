import { describe, expect, it } from 'vitest';
import { SEA_REGIONS } from '../data/seaRegions';
import { seededRng } from '../utils/rng';
import { cheapestSingleUnit, fishTotal, pickFromTable, rollBoatCatch, unitsOf } from './boatCatch';

const fixed = (...values: number[]) => {
  let i = 0;
  return () => values[i++ % values.length];
};

describe('boat catch (GDD 5.4)', () => {
  it('fills a hold exactly to its capacity, never more', () => {
    const rng = seededRng(7);
    for (const region of [SEA_REGIONS.z1, SEA_REGIONS.z2, SEA_REGIONS.z3]) {
      for (const capacity of [0, 1, 12, 24, 70]) {
        for (let i = 0; i < 50; i++) {
          expect(unitsOf(rollBoatCatch(region.table, capacity, rng))).toBe(capacity);
        }
      }
    }
  });

  it('a rowboat in zone 1 brings back 12 fish, all from the zone 1 table', () => {
    const zone1 = new Set(SEA_REGIONS.z1.table.map((e) => e.speciesId));
    const rng = seededRng(99);
    for (let i = 0; i < 200; i++) {
      const fish = rollBoatCatch(SEA_REGIONS.z1.table, 12, rng);
      expect(fishTotal(fish)).toBe(12);
      for (const f of fish) {
        expect(zone1.has(f.speciesId)).toBe(true);
      }
    }
  });

  it('follows the zone weights in a large seeded sample', () => {
    const rng = seededRng(2024);
    const counts = new Map<string, number>();
    const n = 100_000;
    for (let i = 0; i < n; i++) {
      const id = pickFromTable(SEA_REGIONS.z1.table, rng);
      counts.set(id, (counts.get(id) ?? 0) + 1);
    }
    for (const e of SEA_REGIONS.z1.table) {
      expect((counts.get(e.speciesId) ?? 0) / n).toBeCloseTo(e.weight / 100, 2);
    }
  });

  it('uses the cheapest 1-unit species when a big fish does not fit', () => {
    expect(cheapestSingleUnit(SEA_REGIONS.z1.table)).toBe('anchovy');
    expect(cheapestSingleUnit(SEA_REGIONS.z2.table)).toBe('horse-mackerel');
    expect(cheapestSingleUnit(SEA_REGIONS.z3.table)).toBe('mackerel');
    // Zone 3, 5 units: tuna (6 units) never fits, so each such roll becomes a mackerel.
    const tunaRoll = 0.999; // the last entry, Bluefin Tuna
    const fish = rollBoatCatch(SEA_REGIONS.z3.table, 5, fixed(tunaRoll));
    expect(fish).toEqual([{ speciesId: 'mackerel', count: 5 }]);
  });

  it('is repeatable with the same seed', () => {
    const a = rollBoatCatch(SEA_REGIONS.z2.table, 24, seededRng(5));
    const b = rollBoatCatch(SEA_REGIONS.z2.table, 24, seededRng(5));
    expect(a).toEqual(b);
  });
});
