import { describe, expect, it } from 'vitest';
import { CAPTAIN, CAPTAIN_CLASSES, captainClassOf, waterObstacleTiles } from '../data/captainBoat';
import { toScreen, type TilePoint } from '../render/iso';
import { TerrainMap, type TerrainKind } from '../world/terrain';
import { WORLD_GRID } from '../world/worldGrid';
import { WORLD_TERRAIN } from '../data/world/harborTerrain';
import { canBoard, CaptainHelm, findLandingSpot, resolveLoadedPosition, SeaCollision, stepBoat, type BoatMotion } from './seaTravel';

/**
 * A test sea: deep water over tiles 0..39 with a shallow band, a rock, a sand beach, a grass
 * patch, a dock and a one-cell land spit. Everything else stays Unknown.
 */
function testSea(): TerrainMap {
  const m = new TerrainMap();
  m.fillRect({ tx0: 0, ty0: 0, tx1: 39, ty1: 39 }, 'DeepWater');
  m.fillRect({ tx0: 0, ty0: 30, tx1: 39, ty1: 33 }, 'ShallowWater');
  m.set(20, 20, 'Rock');
  m.fillRect({ tx0: 34, ty0: 0, tx1: 39, ty1: 29 }, 'Sand');
  m.fillRect({ tx0: 37, ty0: 0, tx1: 39, ty1: 29 }, 'Grass');
  m.set(5, 5, 'Dock');
  // A spit one cell thick, long enough that the hull cannot go round it within the test.
  m.fillRect({ tx0: 10, ty0: 0, tx1: 10, ty1: 18 }, 'Sand');
  return m;
}

const sea = new SeaCollision(testSea());
const still: BoatMotion = { pos: { tx: 15.5, ty: 10.5 }, vel: { x: 0, y: 0 } };
const SPEED = CAPTAIN_CLASSES.motorSkiff.speedPx;

/** Runs `ms` of travel in frames of `frameMs`, returning the final motion and every position. */
function sail(start: BoatMotion, input: { x: number; y: number }, ms: number, frameMs: number, s = sea, speed = SPEED): { end: BoatMotion; path: TilePoint[] } {
  let m = start;
  const path: TilePoint[] = [m.pos];
  let left = ms;
  while (left > 1e-9) {
    const d = Math.min(frameMs, left);
    m = stepBoat(m, input, speed, d, s);
    path.push(m.pos);
    left -= d;
  }
  return { end: m, path };
}

const screenDist = (a: TilePoint, b: TilePoint): number => {
  const p = toScreen(a.tx, a.ty);
  const q = toScreen(b.tx, b.ty);
  return Math.hypot(p.x - q.x, p.y - q.y);
};

describe('captain boat class (D-P13-02)', () => {
  it('is the best boat of the fleet, or none without a boat', () => {
    expect(captainClassOf([])).toBeNull();
    expect(captainClassOf([{ typeId: 'rowboat' }])?.id).toBe('rowboat');
    expect(captainClassOf([{ typeId: 'rowboat' }, { typeId: 'trawler' }, { typeId: 'motorSkiff' }])?.id).toBe('trawler');
    expect(captainClassOf([{ typeId: 'motorSkiff' }, { typeId: 'rowboat' }])?.id).toBe('motorSkiff');
    expect(captainClassOf([{ typeId: 'raft' }])).toBeNull();
  });

  it('uses the P13.0 §6.3 speeds', () => {
    expect(CAPTAIN_CLASSES.rowboat.speedPx).toBe(63);
    expect(CAPTAIN_CLASSES.motorSkiff.speedPx).toBe(90);
    expect(CAPTAIN_CLASSES.trawler.speedPx).toBe(80);
  });

  it('starts moored on open water by the main pier', () => {
    const world = new SeaCollision(WORLD_TERRAIN, (tx, ty) => waterObstacleTiles(5).has(`${tx},${ty}`));
    expect(world.canFloat(CAPTAIN.mooring)).toBe(true);
  });

  it('the decor boats in the water are obstacles, the level-3 one only from level 3', () => {
    expect(waterObstacleTiles(1).has('7,18')).toBe(true);
    expect(waterObstacleTiles(1).has('8,28')).toBe(false);
    expect(waterObstacleTiles(3).has('8,28')).toBe(true);
  });
});

describe('sea collision: where the hull may float', () => {
  it('deep and shallow water are open', () => {
    expect(sea.canFloat({ tx: 15.5, ty: 10.5 })).toBe(true);
    expect(sea.canFloat({ tx: 15.5, ty: 31.5 })).toBe(true);
  });

  it.each<[string, TilePoint]>([
    ['rock', { tx: 20.5, ty: 20.5 }],
    ['sand', { tx: 35.5, ty: 10.5 }],
    ['grass', { tx: 38.5, ty: 10.5 }],
    ['dock', { tx: 5.5, ty: 5.5 }],
    ['Unknown', { tx: 45.5, ty: 10.5 }],
    ['outside the world', { tx: WORLD_GRID.minTx - 3, ty: 10 }],
  ])('%s is closed', (_name, p) => {
    expect(sea.canFloat(p)).toBe(false);
  });

  it('tests the whole hull, not the centre cell', () => {
    // Centre in open water, 0.4 tiles from the rock cell (20,20): the hull (half 0.55) touches it.
    const p = { tx: 19.6, ty: 20.5 };
    expect(Math.floor(p.tx)).toBe(19);
    expect(sea.isOpenTile(19, 20)).toBe(true);
    expect(sea.canFloat(p)).toBe(false);
    expect(sea.canFloat({ tx: 19.4, ty: 20.5 })).toBe(true);
  });

  it('obstacles in the water (pier deck, rocks, moored boats) close a cell', () => {
    const blocked = new SeaCollision(testSea(), (tx, ty) => tx === 12 && ty === 12);
    expect(blocked.canFloat({ tx: 12.5, ty: 12.5 })).toBe(false);
    expect(blocked.canFloat({ tx: 14.5, ty: 14.5 })).toBe(true);
  });

  it('refuses a position that is not a number', () => {
    expect(sea.canFloat({ tx: Number.NaN, ty: 3 })).toBe(false);
    expect(sea.canFloat({ tx: 3, ty: Number.POSITIVE_INFINITY })).toBe(false);
  });
});

describe('boat movement', () => {
  it('reaches the class speed in open water', () => {
    const { end } = sail(still, { x: 1, y: 0 }, 3000, 1000 / 60);
    expect(Math.hypot(end.vel.x, end.vel.y)).toBeCloseTo(SPEED, 0);
  });

  it('diagonal input is not faster than straight input', () => {
    const straight = sail(still, { x: 0, y: 1 }, 2000, 1000 / 60).end;
    const diagonal = sail(still, { x: 1, y: 1 }, 2000, 1000 / 60).end;
    expect(screenDist(still.pos, diagonal.pos)).toBeCloseTo(screenDist(still.pos, straight.pos), 3);
    expect(Math.hypot(diagonal.vel.x, diagonal.vel.y)).toBeLessThanOrEqual(SPEED + 1e-9);
  });

  it('is frame-rate independent: the same path at 30, 60 and 144 fps', () => {
    const at = (fps: number): TilePoint => sail(still, { x: 0.6, y: 0.8 }, 2000, 1000 / fps).end.pos;
    const a = at(30);
    expect(screenDist(a, at(60))).toBeLessThan(0.01);
    expect(screenDist(a, at(144))).toBeLessThan(0.01);
  });

  it('accelerates and coasts to a stop smoothly instead of jumping', () => {
    const first = stepBoat(still, { x: 1, y: 0 }, SPEED, 1000 / 60, sea);
    expect(Math.hypot(first.vel.x, first.vel.y)).toBeLessThan(SPEED * 0.1);
    const moving = sail(still, { x: 1, y: 0 }, 2000, 1000 / 60).end;
    const coasting = sail(moving, { x: 0, y: 0 }, 300, 1000 / 60).end;
    expect(Math.hypot(coasting.vel.x, coasting.vel.y)).toBeGreaterThan(0);
    const stopped = sail(moving, { x: 0, y: 0 }, 6000, 1000 / 60).end;
    expect(stopped.vel).toEqual({ x: 0, y: 0 });
  });

  it('never enters the coast: every frame of a run into the beach floats', () => {
    // Screen right is +tx -ty: straight at the sand from (30.5, 20.5).
    const { path, end } = sail({ pos: { tx: 30.5, ty: 20.5 }, vel: { x: 0, y: 0 } }, { x: 1, y: 0 }, 10_000, 1000 / 60);
    for (const p of path) expect(sea.canFloat(p)).toBe(true);
    expect(end.pos.tx + CAPTAIN.hullHalfTiles).toBeLessThanOrEqual(34);
  });

  it('slides along a coast instead of sticking to it', () => {
    // Screen down-right is mostly +tx with some +ty: hit the beach at an angle and keep moving along it.
    const start = { pos: { tx: 32.5, ty: 10.5 }, vel: { x: 0, y: 0 } };
    const { end, path } = sail(start, { x: 1, y: 1 }, 4000, 1000 / 60);
    for (const p of path) expect(sea.canFloat(p)).toBe(true);
    expect(end.pos.ty).toBeGreaterThan(start.pos.ty + 1);
  });

  it('a long frame never jumps the hull over a one-cell spit', () => {
    const start = { pos: { tx: 8.6, ty: 9.5 }, vel: { x: 400, y: 200 } };
    for (let i = 0; i < 50; i++) {
      const r = stepBoat(start, { x: 1, y: 0.5 }, 400, 250, sea);
      expect(r.pos.tx).toBeLessThan(10);
    }
  });

  it('cannot leave the world: it stops at the edge where Unknown begins', () => {
    const edge = new TerrainMap();
    edge.fillRect({ tx0: WORLD_GRID.minTx, ty0: 0, tx1: WORLD_GRID.minTx + 10, ty1: 10 }, 'DeepWater');
    const s = new SeaCollision(edge);
    // Screen up-left is -tx.
    const { end, path } = sail({ pos: { tx: WORLD_GRID.minTx + 5.5, ty: 5.5 }, vel: { x: 0, y: 0 } }, { x: -1, y: -0.5 }, 8000, 1000 / 60, s);
    for (const p of path) expect(s.canFloat(p)).toBe(true);
    expect(end.pos.tx - CAPTAIN.hullHalfTiles).toBeGreaterThanOrEqual(WORLD_GRID.minTx);
  });

  it('reports a bump and keeps only the speed the hull really had', () => {
    const moving = { pos: { tx: 33.43, ty: 20.5 }, vel: { x: SPEED, y: 0 } };
    const r = stepBoat(moving, { x: 1, y: 0 }, SPEED, 1000 / 60, sea);
    expect(r.bumped).toBe(true);
    expect(Math.hypot(r.vel.x, r.vel.y)).toBeLessThan(SPEED);
  });

  it('a zero or negative frame changes nothing', () => {
    expect(stepBoat(still, { x: 1, y: 0 }, SPEED, 0, sea)).toEqual({ ...still, bumped: false });
    expect(stepBoat(still, { x: 1, y: 0 }, SPEED, -5, sea)).toEqual({ ...still, bumped: false });
  });
});

describe('boarding and landing', () => {
  it('boards only close to the boat', () => {
    expect(canBoard({ tx: 17.5, ty: 10.4 }, CAPTAIN.mooring)).toBe(true);
    expect(canBoard({ tx: 17.5, ty: 13 }, CAPTAIN.mooring)).toBe(false);
  });

  it('the boarding spot on the pier is within reach of the mooring', () => {
    expect(canBoard({ tx: 17.5, ty: 10.45 }, CAPTAIN.mooring)).toBe(true);
  });

  it('lands at the nearest spot the player can stand on', () => {
    const stand = (p: TilePoint): boolean => p.tx >= 34 && p.tx < 37; // the sand strip
    expect(findLandingSpot({ tx: 32.6, ty: 10.5 }, stand)).toEqual({ tx: 34.5, ty: 10.5 });
  });

  it('refuses to land where nobody can stand (open sea, rock, an island without a dock)', () => {
    expect(findLandingSpot({ tx: 15.5, ty: 15.5 }, () => false)).toBeNull();
    const farAway = (p: TilePoint): boolean => p.tx > 30;
    expect(findLandingSpot({ tx: 15.5, ty: 15.5 }, farAway)).toBeNull();
  });

  it('picks the same spot whatever the search order (ties are fixed)', () => {
    const all = (): boolean => true;
    expect(findLandingSpot({ tx: 5, ty: 5 }, all)).toEqual(findLandingSpot({ tx: 5, ty: 5 }, all));
    expect(findLandingSpot({ tx: 5, ty: 5 }, all)).toEqual({ tx: 4.5, ty: 4.5 });
  });

  it('one press does one thing: no board-and-land in the same moment', () => {
    const helm = new CaptainHelm();
    expect(helm.board()).toBe(true);
    expect(helm.board()).toBe(false); // already aboard
    expect(helm.land()).toBe(false); // too soon: the same press (or key and button together)
    helm.tick(CAPTAIN.switchCooldownMs - 1);
    expect(helm.land()).toBe(false);
    helm.tick(1);
    expect(helm.land()).toBe(true);
    expect(helm.mode).toBe('onFoot');
    expect(helm.land()).toBe(false);
    expect(helm.coolingDown).toBe(true);
  });

  it('starts in the mode it is given (a loaded save)', () => {
    expect(new CaptainHelm('aboard').aboard).toBe(true);
    expect(new CaptainHelm().aboard).toBe(false);
  });
});

describe('a loaded position is checked before it is used', () => {
  const ground: TerrainKind = 'Sand';
  const map = testSea();
  const rules = {
    canStand: (p: TilePoint) => Number.isFinite(p.tx) && map.kindAt(Math.floor(p.tx), Math.floor(p.ty)) === ground && p.tx < 37,
    canFloat: (p: TilePoint) => sea.canFloat(p),
  };
  const spawn = { tx: 35.5, ty: 2.5 };
  const mooring = { tx: 31.5, ty: 5.5 };

  it('no save: on foot at the spawn, the boat at its mooring', () => {
    expect(resolveLoadedPosition(null, true, rules, spawn, mooring)).toEqual({ mode: 'onFoot', feet: spawn, boat: mooring, repaired: [] });
  });

  it('on foot with a valid boat nearby: both kept', () => {
    const r = resolveLoadedPosition({ player: { tx: 35.5, ty: 12.5, mode: 'onFoot' }, captainBoat: { tx: 32.6, ty: 12.5 } }, true, rules, spawn, mooring);
    expect(r).toEqual({ mode: 'onFoot', feet: { tx: 35.5, ty: 12.5 }, boat: { tx: 32.6, ty: 12.5 }, repaired: [] });
  });

  it('aboard with a floating boat: stays aboard', () => {
    const r = resolveLoadedPosition({ player: { tx: 35.5, ty: 12.5, mode: 'aboard' }, captainBoat: { tx: 15.5, ty: 15.5 } }, true, rules, spawn, mooring);
    expect(r).toEqual({ mode: 'aboard', feet: { tx: 35.5, ty: 12.5 }, boat: { tx: 15.5, ty: 15.5 }, repaired: [] });
  });

  it.each<[string, TilePoint]>([
    ['in the sea', { tx: 15.5, ty: 15.5 }],
    ['on rock', { tx: 20.5, ty: 20.5 }],
    ['in Unknown', { tx: 45.5, ty: 5.5 }],
    ['outside the world', { tx: -500, ty: 4 }],
    ['not a number', { tx: Number.NaN, ty: 4 }],
  ])('feet %s: back to the spawn', (_name, feet) => {
    const r = resolveLoadedPosition({ player: { ...feet, mode: 'onFoot' }, captainBoat: mooring }, true, rules, spawn, mooring);
    expect(r.feet).toEqual(spawn);
    expect(r.repaired).toContain('feet');
  });

  it.each<[string, TilePoint]>([
    ['on land', { tx: 35.5, ty: 12.5 }],
    ['on rock', { tx: 20.5, ty: 20.5 }],
    ['in Unknown', { tx: 45.5, ty: 5.5 }],
    ['outside the world', { tx: 9999, ty: 9999 }],
    ['not a number', { tx: 3, ty: Number.NaN }],
  ])('aboard with the boat %s: ashore at the safe spot, boat at its mooring', (_name, boat) => {
    const r = resolveLoadedPosition({ player: { tx: 35.5, ty: 12.5, mode: 'aboard' }, captainBoat: boat }, true, rules, spawn, mooring);
    expect(r).toEqual({ mode: 'onFoot', feet: { tx: 35.5, ty: 12.5 }, boat: mooring, repaired: ['mode', 'boat'] });
  });

  it('aboard without any fleet boat (no captain boat): ashore', () => {
    const r = resolveLoadedPosition({ player: { tx: 35.5, ty: 12.5, mode: 'aboard' }, captainBoat: { tx: 15.5, ty: 15.5 } }, false, rules, spawn, mooring);
    expect(r.mode).toBe('onFoot');
    expect(r.repaired).toEqual(['mode']);
  });

  it('aboard with bad feet and a good boat: aboard, the fallback ashore is the spawn', () => {
    const r = resolveLoadedPosition({ player: { tx: 20.5, ty: 20.5, mode: 'aboard' }, captainBoat: { tx: 15.5, ty: 15.5 } }, true, rules, spawn, mooring);
    expect(r).toEqual({ mode: 'aboard', feet: spawn, boat: { tx: 15.5, ty: 15.5 }, repaired: ['feet'] });
  });

  it('on foot with the boat left out of reach in open water: the boat goes home', () => {
    const r = resolveLoadedPosition({ player: { tx: 35.5, ty: 12.5, mode: 'onFoot' }, captainBoat: { tx: 15.5, ty: 15.5 } }, true, rules, spawn, mooring);
    expect(r.boat).toEqual(mooring);
    expect(r.repaired).toEqual(['boat']);
  });
});
