import { describe, expect, it } from 'vitest';
import { ALL_SPECIES } from '../data/fishing';
import { DEPOT_CAPACITY_BY_LEVEL } from '../data/inventory';
import { FishInventory, speciesOf } from './FishInventory';

describe('FishInventory: adding', () => {
  it('starts empty, with the Dock Shed capacity from the GDD (60 units)', () => {
    const inv = new FishInventory();
    expect(inv.capacity).toBe(60);
    expect(DEPOT_CAPACITY_BY_LEVEL).toEqual([60, 210, 460, 960]);
    expect(inv.total).toBe(0);
    expect(inv.usedUnits).toBe(0);
    expect(inv.stacks()).toEqual([]);
    expect(inv.isFull).toBe(false);
  });

  it('adds fish and counts them per species', () => {
    const inv = new FishInventory();
    expect(inv.add('anchovy')).toEqual({ accepted: 1, rejected: 0 });
    inv.add('anchovy');
    inv.add('red-mullet', 3);
    expect(inv.count('anchovy')).toBe(2);
    expect(inv.count('red-mullet')).toBe(3);
    expect(inv.total).toBe(5);
  });

  it('refuses unknown species and bad amounts', () => {
    const inv = new FishInventory();
    expect(() => inv.add('shark')).toThrow();
    expect(() => inv.add('anchovy', -1)).toThrow();
    expect(() => inv.add('anchovy', 1.5)).toThrow();
  });
});

describe('FishInventory: removing', () => {
  it('lowers the amount of a species', () => {
    const inv = new FishInventory();
    inv.add('sardine', 5);
    expect(inv.remove('sardine', 2)).toBe(2);
    expect(inv.count('sardine')).toBe(3);
    expect(inv.usedUnits).toBe(3);
  });

  it('never goes below zero and drops the empty stack', () => {
    const inv = new FishInventory();
    inv.add('sardine', 2);
    expect(inv.remove('sardine', 5)).toBe(2);
    expect(inv.count('sardine')).toBe(0);
    expect(inv.stacks()).toEqual([]);
    expect(inv.remove('anchovy')).toBe(0);
  });

  it('frees space that new fish can use again', () => {
    const inv = new FishInventory(3);
    inv.add('anchovy', 3);
    expect(inv.isFull).toBe(true);
    inv.remove('anchovy');
    expect(inv.add('sardine')).toEqual({ accepted: 1, rejected: 0 });
  });
});

describe('FishInventory: capacity', () => {
  it('counts space in units, not in fish', () => {
    // All MVP zone 1 fish take 1 unit; the formula is still count × units.
    const inv = new FishInventory();
    inv.add('anchovy', 4);
    inv.add('golden-goby', 2);
    const expected = 4 * speciesOf('anchovy').units + 2 * speciesOf('golden-goby').units;
    expect(inv.usedUnits).toBe(expected);
    expect(inv.freeUnits).toBe(60 - expected);
  });

  it('accepts only what fits and reports the rest as rejected', () => {
    const inv = new FishInventory(5);
    expect(inv.add('anchovy', 8)).toEqual({ accepted: 5, rejected: 3 });
    expect(inv.usedUnits).toBe(5);
  });

  it('rejects a new catch when the depot is full, and changes nothing', () => {
    const inv = new FishInventory(60);
    inv.add('horse-mackerel', 60);
    expect(inv.isFull).toBe(true);
    const before = inv.version;
    expect(inv.canAdd('anchovy')).toBe(false);
    expect(inv.add('anchovy')).toEqual({ accepted: 0, rejected: 1 });
    expect(inv.count('anchovy')).toBe(0);
    expect(inv.usedUnits).toBe(60);
    expect(inv.version).toBe(before);
  });

  it('refuses to shrink the capacity below the stock', () => {
    const inv = new FishInventory(60);
    inv.add('anchovy', 40);
    expect(inv.setCapacity(30)).toBe(false);
    expect(inv.capacity).toBe(60);
    expect(inv.setCapacity(DEPOT_CAPACITY_BY_LEVEL[1])).toBe(true);
    expect(inv.capacity).toBe(210);
  });
});

describe('FishInventory: grouping', () => {
  it('groups by species, one stack each, in the species table order', () => {
    const inv = new FishInventory();
    inv.add('golden-goby');
    inv.add('anchovy');
    inv.add('red-mullet');
    inv.add('anchovy');
    const stacks = inv.stacks();
    expect(stacks.map((s) => s.species.id)).toEqual(['anchovy', 'red-mullet', 'golden-goby']);
    expect(stacks.map((s) => s.count)).toEqual([2, 1, 1]);
    expect(stacks.map((s) => s.usedUnits)).toEqual([2, 1, 1]);
  });
});

describe('FishInventory: consistency', () => {
  it('keeps totals, units and capacity consistent over many random changes', () => {
    let seed = 99;
    const rand = (): number => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const inv = new FishInventory(60);
    const shadow = new Map<string, number>();
    for (let i = 0; i < 5000; i++) {
      const species = ALL_SPECIES[Math.floor(rand() * ALL_SPECIES.length)];
      const amount = 1 + Math.floor(rand() * 6);
      if (rand() < 0.6) {
        const { accepted, rejected } = inv.add(species.id, amount);
        expect(accepted + rejected).toBe(amount);
        shadow.set(species.id, (shadow.get(species.id) ?? 0) + accepted);
      } else {
        const removed = inv.remove(species.id, amount);
        shadow.set(species.id, (shadow.get(species.id) ?? 0) - removed);
      }
      const stacks = inv.stacks();
      expect(inv.usedUnits).toBeLessThanOrEqual(inv.capacity);
      expect(inv.usedUnits).toBe(stacks.reduce((sum, s) => sum + s.usedUnits, 0));
      expect(inv.total).toBe(stacks.reduce((sum, s) => sum + s.count, 0));
      expect(stacks.every((s) => s.count > 0)).toBe(true);
      expect(inv.count(species.id)).toBe(shadow.get(species.id));
    }
  });

  it('bumps the version only when something changed', () => {
    const inv = new FishInventory(2);
    const v0 = inv.version;
    inv.add('anchovy');
    expect(inv.version).toBe(v0 + 1);
    inv.remove('sardine');
    expect(inv.version).toBe(v0 + 1);
  });
});
