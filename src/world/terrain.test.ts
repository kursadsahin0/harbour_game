import { describe, expect, it } from 'vitest';
import { TERRAIN_KINDS, TERRAIN_RULES, TerrainMap, type TerrainKind } from './terrain';

describe('terrain rules (P13.1)', () => {
  it('has the kinds the open world needs', () => {
    for (const k of ['DeepWater', 'ShallowWater', 'Sand', 'Grass', 'Rock', 'Dock', 'Unknown'] as TerrainKind[]) {
      expect(TERRAIN_KINDS).toContain(k);
    }
  });

  it('keeps walking and sailing as separate rules', () => {
    const walk = (k: TerrainKind): boolean => TERRAIN_RULES[k].walkable;
    const sail = (k: TerrainKind): boolean => TERRAIN_RULES[k].boatPassable;
    expect([walk('Sand'), sail('Sand')]).toEqual([true, false]);
    expect([walk('Grass'), sail('Grass')]).toEqual([true, false]);
    expect([walk('Dock'), sail('Dock')]).toEqual([true, false]);
    expect([walk('ShallowWater'), sail('ShallowWater')]).toEqual([false, true]);
    expect([walk('DeepWater'), sail('DeepWater')]).toEqual([false, true]);
    expect([walk('Rock'), sail('Rock')]).toEqual([false, false]);
    expect([walk('Unknown'), sail('Unknown')]).toEqual([false, false]);
  });

  it('never makes a cell both walkable and boat-passable', () => {
    for (const k of TERRAIN_KINDS) {
      expect(TERRAIN_RULES[k].walkable && TERRAIN_RULES[k].boatPassable, k).toBe(false);
    }
  });

  it('calls only open water "water", and only natural ground "land"', () => {
    expect(TERRAIN_KINDS.filter((k) => TERRAIN_RULES[k].water)).toEqual(['DeepWater', 'ShallowWater']);
    expect(TERRAIN_KINDS.filter((k) => TERRAIN_RULES[k].land)).toEqual(['Sand', 'Grass', 'Rock']);
  });
});

describe('TerrainMap', () => {
  it('reads Unknown for any cell nobody painted, and blocks walking and sailing there', () => {
    const map = new TerrainMap();
    for (const [tx, ty] of [[0, 0], [-64, -64], [191, 191], [50, -20]]) {
      expect(map.kindAt(tx, ty)).toBe('Unknown');
      expect(map.isWalkable(tx, ty)).toBe(false);
      expect(map.isBoatPassable(tx, ty)).toBe(false);
      expect(map.isWater(tx, ty)).toBe(false);
    }
  });

  it('reads Unknown outside the world and ignores writes there', () => {
    const map = new TerrainMap();
    expect(map.set(192, 0, 'Sand')).toBe(false);
    expect(map.set(-65, 0, 'Sand')).toBe(false);
    expect(map.kindAt(192, 0)).toBe('Unknown');
    expect(map.kindAt(Number.NaN, 0)).toBe('Unknown');
  });

  it('stores and returns every kind, at negative and positive cells', () => {
    const map = new TerrainMap();
    TERRAIN_KINDS.forEach((k, i) => {
      expect(map.set(-64 + i, 191 - i, k)).toBe(true);
    });
    TERRAIN_KINDS.forEach((k, i) => expect(map.kindAt(-64 + i, 191 - i)).toBe(k));
  });

  it('floors fractional queries to the cell', () => {
    const map = new TerrainMap();
    map.set(-1, -1, 'Grass');
    expect(map.kindAt(-0.2, -0.9)).toBe('Grass');
    expect(map.kindAt(0, 0)).toBe('Unknown');
  });

  it('fills inclusive rectangles, clipped to the world, without touching neighbours', () => {
    const map = new TerrainMap();
    map.fillRect({ tx0: -70, ty0: -2, tx1: -63, ty1: 1 }, 'Rock');
    expect(map.kindAt(-64, -2)).toBe('Rock');
    expect(map.kindAt(-63, 1)).toBe('Rock');
    expect(map.kindAt(-62, 0)).toBe('Unknown');
    expect(map.kindAt(-64, 2)).toBe('Unknown');
    expect(map.kindAt(-64, -3)).toBe('Unknown');
    map.fillRect({ tx0: 300, ty0: 300, tx1: 310, ty1: 310 }, 'Sand'); // wholly outside: no-op
  });

  it('answers each rule from the cell kind', () => {
    const map = new TerrainMap();
    map.set(1, 1, 'DeepWater');
    map.set(2, 1, 'Dock');
    map.set(3, 1, 'Rock');
    expect([map.isWalkable(1, 1), map.isBoatPassable(1, 1), map.isWater(1, 1), map.isLand(1, 1)]).toEqual([false, true, true, false]);
    expect([map.isWalkable(2, 1), map.isBoatPassable(2, 1), map.isWater(2, 1), map.isLand(2, 1)]).toEqual([true, false, false, false]);
    expect([map.isWalkable(3, 1), map.isBoatPassable(3, 1), map.isWater(3, 1), map.isLand(3, 1)]).toEqual([false, false, false, true]);
  });
});
