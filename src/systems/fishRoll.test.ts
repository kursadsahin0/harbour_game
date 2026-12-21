import { describe, expect, it } from 'vitest';
import { LEGENDARY_CHANCE_PER_SUCCESS, LEGENDARY_SPECIES, PERFECT_MULTIPLIER } from '../data/fishing';
import { pickSpecies, rollCatch, speciesChances, weightedTable, type Rng } from './fishRoll';

/** Seeded generator (mulberry32), so Monte Carlo tests are repeatable. */
function seeded(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A fixed sequence of values, for exact boundary tests. */
function sequence(values: number[]): Rng {
  let i = 0;
  return () => values[i++ % values.length];
}

describe('species chances', () => {
  it('sums to 1 with and without a perfect hook', () => {
    for (const perfect of [false, true]) {
      const sum = [...speciesChances(perfect).values()].reduce((a, b) => a + b, 0);
      expect(sum).toBeCloseTo(1, 12);
    }
  });

  it('gives the base zone 1 chances without a perfect hook', () => {
    const c = speciesChances(false);
    expect(c.get('anchovy')).toBeCloseTo(0.3, 12);
    expect(c.get('red-mullet')).toBeCloseTo(0.1, 12);
    expect(c.get('golden-goby')).toBeCloseTo(0.01, 12);
  });

  it('multiplies only Uncommon-or-better weights on a perfect hook', () => {
    const table = weightedTable(true);
    const common = table.filter((e) => e.species.rarity === 'common');
    const uncommonPlus = table.filter((e) => e.species.rarity !== 'common');
    for (const e of common) {
      expect(e.weight).toBe(e.species.weight);
    }
    for (const e of uncommonPlus) {
      expect(e.weight).toBeCloseTo(e.species.weight * PERFECT_MULTIPLIER, 12);
    }
  });

  it('computes exact perfect-hook chances for the mullet and the goby', () => {
    // Total after the perfect multiplier: 85 + 15 + 6 + 1.5 = 107.5.
    const c = speciesChances(true);
    expect(c.get('red-mullet')).toBeCloseTo(15 / 107.5, 12);
    expect(c.get('golden-goby')).toBeCloseTo(1.5 / 107.5, 12);
    expect(c.get('anchovy')).toBeCloseTo(30 / 107.5, 12);
  });

  it('raises the Uncommon-or-better share on a perfect hook, and only that share', () => {
    const share = (perfect: boolean): number => {
      const c = speciesChances(perfect);
      return ['red-mullet', 'blue-crab', 'golden-goby'].reduce((sum, id) => sum + (c.get(id) ?? 0), 0);
    };
    expect(share(false)).toBeCloseTo(0.15, 12);
    expect(share(true)).toBeCloseTo(22.5 / 107.5, 12);
  });
});

describe('pickSpecies', () => {
  it('picks by the cumulative weight, in table order', () => {
    // Table order and weights: anchovy 30, sardine 30, horse mackerel 25, mullet 10, crab 4, goby 1.
    expect(pickSpecies(sequence([0]), false).id).toBe('anchovy');
    expect(pickSpecies(sequence([0.299]), false).id).toBe('anchovy');
    expect(pickSpecies(sequence([0.301]), false).id).toBe('sardine');
    expect(pickSpecies(sequence([0.6]), false).id).toBe('horse-mackerel');
    expect(pickSpecies(sequence([0.9]), false).id).toBe('red-mullet');
    expect(pickSpecies(sequence([0.999]), false).id).toBe('golden-goby');
  });

  it('matches the chances in a large seeded sample, to about one percent', () => {
    const rng = seeded(12345);
    const n = 200_000;
    const counts = new Map<string, number>();
    for (let i = 0; i < n; i++) {
      const id = pickSpecies(rng, false).id;
      counts.set(id, (counts.get(id) ?? 0) + 1);
    }
    const expected = speciesChances(false);
    for (const [id, p] of expected) {
      const observed = (counts.get(id) ?? 0) / n;
      expect(Math.abs(observed - p), `${id}: observed ${observed}, expected ${p}`).toBeLessThan(0.01);
    }
  });

  it('boosts the rare species on a perfect hook in a seeded sample', () => {
    const rng = seeded(777);
    const n = 200_000;
    let goby = 0;
    for (let i = 0; i < n; i++) {
      if (pickSpecies(rng, true).id === 'golden-goby') goby++;
    }
    expect(goby / n).toBeGreaterThan(1.5 / 107.5 - 0.003);
    expect(goby / n).toBeLessThan(1.5 / 107.5 + 0.003);
  });
});

describe('rollCatch: legendary', () => {
  it('never returns the legendary when it is not raining, even with a roll that would pass', () => {
    const rng = sequence([0]);
    expect(rollCatch(rng, { perfect: false, raining: false }).id).not.toBe(LEGENDARY_SPECIES.id);
  });

  it('returns the legendary when raining and the roll is under the chance', () => {
    const rng = sequence([LEGENDARY_CHANCE_PER_SUCCESS / 2]);
    expect(rollCatch(rng, { perfect: false, raining: true })).toBe(LEGENDARY_SPECIES);
  });

  it('falls through to the table when raining and the roll is above the chance', () => {
    const rng = sequence([0.5, 0.0]);
    expect(rollCatch(rng, { perfect: false, raining: true }).id).not.toBe(LEGENDARY_SPECIES.id);
  });

  it('hits about 0.2% of successful catches in rain, in a seeded sample', () => {
    const rng = seeded(4242);
    const n = 200_000;
    let hits = 0;
    for (let i = 0; i < n; i++) {
      if (rollCatch(rng, { perfect: false, raining: true }) === LEGENDARY_SPECIES) hits++;
    }
    const rate = hits / n;
    expect(rate).toBeGreaterThan(0.0012);
    expect(rate).toBeLessThan(0.0028);
  });
});
