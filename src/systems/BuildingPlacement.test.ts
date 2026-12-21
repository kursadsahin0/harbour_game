import { describe, expect, it } from 'vitest';
import { PLOTS, plotById, plotTiles } from '../data/buildings';
import { tileKey } from './CollisionSystem';
import { candidatePlots, checkFootprint, checkPlot, harborPlacementWorld } from './BuildingPlacement';
import { WORLD_TERRAIN } from '../data/world/harborTerrain';

const world = harborPlacementWorld();
const none = new Map<string, never>();

describe('build plots in the data', () => {
  it('every free plot passes every footprint check on the starting map', () => {
    for (const plot of PLOTS.filter((p) => p.id !== 'p_stall')) {
      expect(checkFootprint(plotTiles(plot), world), plot.id).toBeNull();
    }
  });

  it('the shore plots together still leave the harbor walkable', () => {
    const both = new Set([...plotTiles(plotById('p_shore_a')!), ...plotTiles(plotById('p_shore_b')!)].map((t) => tileKey(t.tx, t.ty)));
    const rock = plotTiles(plotById('p_rock')!);
    expect(checkFootprint(rock, harborPlacementWorld(both))).toBeNull();
  });

  it('shore plots take the warehouse and the net workshop, nothing else', () => {
    expect(candidatePlots('warehouse', PLOTS).map((p) => p.id)).toEqual(['p_shore_a', 'p_shore_b']);
    expect(candidatePlots('netWorkshop', PLOTS).map((p) => p.id)).toEqual(['p_shore_a', 'p_shore_b']);
    expect(checkPlot('warehouse', 'p_rock', none, world)).toBe('wrong-plot');
    expect(checkPlot('lighthouse', 'p_shore_a', none, world)).toBe('wrong-plot');
  });

  it('places a warehouse on a free shore plot', () => {
    expect(checkPlot('warehouse', 'p_shore_a', none, world)).toBeNull();
  });
});

describe('invalid placements', () => {
  it('refuses an occupied plot and an unknown plot', () => {
    expect(checkPlot('warehouse', 'p_shore_a', new Map([['p_shore_a', 'netWorkshop' as const]]), world)).toBe('plot-occupied');
    expect(checkPlot('warehouse', 'p_nowhere', none, world)).toBe('unknown-plot');
  });

  it('refuses water, the pier and outside the map', () => {
    expect(checkFootprint([{ tx: 8, ty: 20 }], world)).toBe('on-water');
    expect(checkFootprint([{ tx: 8, ty: 11 }], world)).toBe('on-pier');
    // Since P13.3 the map is the whole 256 x 256 world: only cells beyond it are off the map.
    expect(checkFootprint([{ tx: -65, ty: 3 }], world)).toBe('out-of-map');
    expect(checkFootprint([{ tx: 2, ty: 192 }], world)).toBe('out-of-map');
    expect(checkFootprint([{ tx: 40, ty: 40 }], world)).toBe('on-water'); // open sea beyond the harbor
  });

  it('refuses decor and interaction points', () => {
    // The shed (depot) and the market counter.
    expect(checkFootprint([{ tx: 2, ty: 6 }], world)).toBe('blocks-object');
    expect(checkFootprint([{ tx: 3, ty: 13 }], world)).toBe('blocks-object');
  });

  it('refuses overlapping buildings', () => {
    const taken = new Set(plotTiles(plotById('p_shore_a')!).map((t) => tileKey(t.tx, t.ty)));
    expect(checkFootprint([{ tx: 3, ty: 19 }, { tx: 3, ty: 20 }], harborPlacementWorld(taken))).toBe('overlaps-building');
  });

  it('refuses a footprint that would cut the shore path', () => {
    // A wall across the land just above the pier head, from the inland rock to the sea: the depot
    // (shed) is cut off. Since P13.3 a wall over the harbor strip alone is not enough: the
    // player could walk round it over the mainland.
    const wall = [];
    for (let tx = -40; tx <= 4; tx++) wall.push({ tx, ty: 8 });
    expect(WORLD_TERRAIN.kindAt(-40, 8)).toBe('Rock');
    expect(checkFootprint(wall, world)).toBe('blocks-path');
    expect(checkFootprint([0, 1, 2, 3, 4].map((tx) => ({ tx, ty: 8 })), world)).toBeNull();
  });

  it('measures reachability with the central walkability rule: rock blocks like a wall', () => {
    // Rock is land (a plot could stand on it) but not walkable. The pier meets the shore at
    // tx 4, rows 10..12; with those three cells rock, the pier and the land are cut apart.
    const rocky = (tx: number, ty: number): boolean => tx === 4 && ty >= 10 && ty <= 12;
    const w = { ...world, isWalkable: (tx: number, ty: number) => !rocky(tx, ty) && world.isWalkable(tx, ty) };
    // A footprint elsewhere that changes nothing on its own is now refused: the path is already cut.
    expect(checkFootprint([{ tx: -10, ty: 20 }], world)).toBeNull();
    expect(checkFootprint([{ tx: -10, ty: 20 }], w)).toBe('blocks-path');
  });

  it('refuses a plot the player is standing on', () => {
    expect(checkPlot('warehouse', 'p_shore_a', none, world, { tx: 2.5, ty: 18.4 })).toBe('player-inside');
  });
});
