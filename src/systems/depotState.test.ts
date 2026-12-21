import { describe, expect, it } from 'vitest';
import { depotSummary, fillLevel } from './depotState';
import { FishInventory } from './FishInventory';

describe('fillLevel (GDD 14.3: green < 70% < yellow < 90% < red)', () => {
  it('is green below 70%', () => {
    expect(fillLevel(0, 60)).toBe('low');
    expect(fillLevel(41, 60)).toBe('low');
  });

  it('is yellow from 70% to below 90%', () => {
    expect(fillLevel(42, 60)).toBe('mid');
    expect(fillLevel(53, 60)).toBe('mid');
  });

  it('is red from 90%', () => {
    expect(fillLevel(54, 60)).toBe('high');
    expect(fillLevel(60, 60)).toBe('high');
  });
});

describe('depotSummary', () => {
  it('reports an empty depot', () => {
    const s = depotSummary(new FishInventory());
    expect(s.isEmpty).toBe(true);
    expect(s.isFull).toBe(false);
    expect(s.stacks).toEqual([]);
    expect(s.ratio).toBe(0);
    expect(s.capacity).toBe(60);
  });

  it('reports groups, units and the fill ratio', () => {
    const inv = new FishInventory();
    inv.add('anchovy', 30);
    inv.add('blue-crab', 15);
    const s = depotSummary(inv);
    expect(s.isEmpty).toBe(false);
    expect(s.stacks.map((x) => [x.species.id, x.count])).toEqual([
      ['anchovy', 30],
      ['blue-crab', 15],
    ]);
    expect(s.totalFish).toBe(45);
    expect(s.usedUnits).toBe(45);
    expect(s.ratio).toBeCloseTo(0.75, 9);
    expect(s.level).toBe('mid');
  });

  it('reports a full depot', () => {
    const inv = new FishInventory();
    inv.add('sardine', 60);
    const s = depotSummary(inv);
    expect(s.isFull).toBe(true);
    expect(s.ratio).toBe(1);
    expect(s.level).toBe('high');
  });
});
