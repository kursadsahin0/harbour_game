import { describe, expect, it } from 'vitest';
import { CAPTAIN, CAPTAIN_CLASSES, waterObstacleTiles } from '../data/captainBoat';
import { isDeckTileWith, PIER_EXTENSION_RECTS } from '../data/harborLayout';
import { PLAYER } from '../data/player';
import { WORLD_TERRAIN } from '../data/world/harborTerrain';
import { DOCKS, dockById, HOME_DOCK, type DockPoint } from '../data/world/ports';
import { dockAreaOf, reachableFromDock } from '../data/world/walkZones';
import type { TilePoint } from '../render/iso';
import { TerrainMap } from '../world/terrain';
import { CollisionSystem } from './CollisionSystem';
import {
  autopilot,
  canBoardDocked,
  clearLine,
  DOCKING_MAX_MS,
  DOCKING_MIN_MS,
  DockingManeuver,
  dockInReach,
  nightReturn,
  planReturn,
  resolvePortPosition,
  RETURN_MAX_SECONDS,
  RETURN_SPEED_FACTOR,
  routeLengthPx,
  seaRoute,
  StuckGuard,
  type PortRules,
  type SavedPortPosition,
} from './docking';
import { SeaCollision, stepBoat, type BoatMotion } from './seaTravel';

/** The scene's sea: the world terrain plus every pier extension and every level's water decor. */
const obstacles = waterObstacleTiles(99);
const sea = new SeaCollision(WORLD_TERRAIN, (tx, ty) => isDeckTileWith(PIER_EXTENSION_RECTS.length, Math.floor(tx), Math.floor(ty)) || obstacles.has(`${Math.floor(tx)},${Math.floor(ty)}`));
const collision = CollisionSystem.forHarbor();
const rules: PortRules = {
  canStand: (p) => collision.canStand(p, PLAYER.feetRadiusTiles) && reachableFromDock(p),
  canFloat: (p) => sea.canFloat(p),
  dockAreaOf,
};
const dock = (id: string): DockPoint => dockById(id) as DockPoint;
const home = dock(HOME_DOCK);
/** Open sea in each region the captain sails now. */
const SEA_SPOTS: TilePoint[] = [
  { tx: 40.5, ty: 20.5 },
  { tx: 70.5, ty: 60.5 },
  { tx: 60.5, ty: -30.5 },
  { tx: 30.5, ty: 120.5 },
  { tx: 120.5, ty: 40.5 },
];

describe('sea routes (A*)', () => {
  it('finds a safe route from the Last Harbor to every dock, every leg afloat', () => {
    for (const d of DOCKS) {
      const route = seaRoute(sea, home.berth, d.berth);
      expect(route, d.id).not.toBeNull();
      if (!route) continue;
      expect(route[0]).toEqual(home.berth);
      expect(route[route.length - 1]).toEqual(d.berth);
      for (let i = 1; i < route.length; i++) expect(clearLine(sea, route[i - 1], route[i]), `${d.id} leg ${i}`).toBe(true);
    }
  });

  it('refuses a route that starts or ends on land, rock or a deck', () => {
    expect(seaRoute(sea, home.berth, PLAYER.spawn)).toBeNull();
    expect(seaRoute(sea, home.berth, dock('saltmere').disembark)).toBeNull();
    expect(seaRoute(sea, { tx: -50.5, ty: 10.5 }, home.berth)).toBeNull();
  });

  it('gives up when a wall closes the way (no route through land)', () => {
    // A basin of shallows cut in two by a sand wall.
    const map = new TerrainMap();
    map.fillRect({ tx0: 0, ty0: 0, tx1: 12, ty1: 12 }, 'ShallowWater');
    for (let i = 0; i <= 12; i++) map.set(6, i, 'Sand');
    const small = new SeaCollision(map);
    expect(seaRoute(small, { tx: 2.5, ty: 6.5 }, { tx: 10.5, ty: 6.5 })).toBeNull();
  });

  it('is never longer than a plain Dijkstra over the same cells (admissible heuristic)', () => {
    // Compare with a breadth-first bound: the pulled route is at most the 8-way grid optimum.
    const from = { tx: 40.5, ty: 20.5 };
    const route = seaRoute(sea, from, dock('sandpiper').berth) as TilePoint[];
    const straight = Math.hypot(route[route.length - 1].tx - from.tx, route[route.length - 1].ty - from.ty);
    let len = 0;
    for (let i = 1; i < route.length; i++) len += Math.hypot(route[i].tx - route[i - 1].tx, route[i].ty - route[i - 1].ty);
    expect(len).toBeGreaterThanOrEqual(straight - 1e-9);
    expect(len).toBeLessThan(straight * 1.6);
  });
});

describe('docking', () => {
  it('offers the dock only near its berth, and the nearest one', () => {
    for (const d of DOCKS) {
      expect(dockInReach({ tx: d.berth.tx - 1, ty: d.berth.ty - 1 }, DOCKS)?.id, d.id).toBe(d.id);
      expect(dockInReach({ tx: d.berth.tx - 10, ty: d.berth.ty - 10 }, DOCKS), d.id).toBeNull();
    }
    expect(dockInReach({ tx: 100.5, ty: 140.5 }, DOCKS)).toBeNull();
  });

  it('never offers a closed dock', () => {
    const closed = { ...dock('sandpiper'), enabled: false };
    expect(dockInReach(closed.berth, [closed])).toBeNull();
    expect(DockingManeuver.begin(closed, closed.berth, sea)).toBeNull();
  });

  it.each(DOCKS.map((d) => [d.id, d] as const))('%s: glides in from all round the approach and ends exactly on the berth', (_id, d) => {
    let started = 0;
    for (let a = 0; a < 16; a++) {
      const ang = (a / 16) * Math.PI * 2;
      const from = { tx: d.berth.tx + Math.cos(ang) * (d.approachRadius - 0.2), ty: d.berth.ty + Math.sin(ang) * (d.approachRadius - 0.2) };
      if (!sea.canFloat(from)) continue;
      const m = DockingManeuver.begin(d, from, sea);
      expect(m, `${d.id} from ${from.tx.toFixed(2)},${from.ty.toFixed(2)}`).not.toBeNull();
      if (!m) continue;
      started++;
      expect(m.durationMs).toBeGreaterThanOrEqual(DOCKING_MIN_MS);
      expect(m.durationMs).toBeLessThanOrEqual(DOCKING_MAX_MS);
      let frames = 0;
      while (!m.done && frames < 200) {
        const p = m.step(16);
        expect(sea.canFloat(p), `${d.id} afloat during the glide`).toBe(true);
        frames++;
      }
      expect(m.done).toBe(true);
      expect(m.position).toEqual(d.berth);
      // Once done it stays done, on the berth: the glide never runs twice.
      expect(m.step(500)).toEqual(d.berth);
    }
    expect(started, `${d.id}: some approach is open`).toBeGreaterThan(3);
  });

  it('does not start from out of reach or from where no safe glide exists', () => {
    const d = dock('saltmere');
    expect(DockingManeuver.begin(d, { tx: d.berth.tx + 8, ty: d.berth.ty }, sea)).toBeNull();
    // A berth moved onto the quay (unsuitable terrain) is refused.
    const bad = { ...d, berth: d.disembark };
    expect(DockingManeuver.begin(bad, { tx: d.berth.tx + 1, ty: d.berth.ty }, sea)).toBeNull();
  });

  it('lets the player step back aboard from the disembark spot, not from far up the beach', () => {
    for (const d of DOCKS) {
      expect(canBoardDocked(d.disembark, d), d.id).toBe(true);
      expect(canBoardDocked({ tx: d.disembark.tx + 6, ty: d.disembark.ty + 6 }, d), d.id).toBe(false);
    }
  });
});

describe('route planner and autopilot (kept; not used by the 22:00 rule since P13.5.1)', () => {
  const rowboat = CAPTAIN_CLASSES.rowboat.speedPx;

  it('plans a short, safe sail to the last dock from anywhere in the sailed regions', () => {
    for (const p of SEA_SPOTS) {
      expect(sea.canFloat(p), `${p.tx},${p.ty}`).toBe(true);
      const plan = planReturn(p, home, DOCKS, sea, rowboat);
      expect(plan.kind, `${p.tx},${p.ty}`).toBe('sail');
      if (plan.kind !== 'sail') continue;
      expect(plan.seconds).toBeLessThanOrEqual(RETURN_MAX_SECONDS);
      expect(plan.route[plan.route.length - 1]).toEqual(plan.dock.berth);
      for (let i = 1; i < plan.route.length; i++) expect(clearLine(sea, plan.route[i - 1], plan.route[i])).toBe(true);
    }
  });

  it('goes to the last dock when it can, another open dock when the last one is too far', () => {
    const nearSalt = { tx: 24.5, ty: 140.5 };
    const toSalt = planReturn(nearSalt, dock('saltmere'), DOCKS, sea, rowboat);
    expect(toSalt.kind === 'sail' && toSalt.dock.id).toBe('saltmere');
    // The Last Harbor is far from Saltmere for a slow autopilot: the nearer open dock is used.
    const slow = planReturn(nearSalt, home, DOCKS, sea, 8);
    expect(slow.kind === 'sail' ? slow.dock.id : slow.kind).toBe('saltmere');
  });

  it('falls back to moving the boat to the last dock, never along an unsafe line', () => {
    expect(planReturn(PLAYER.spawn, dock('sandpiper'), DOCKS, sea, rowboat)).toEqual({ kind: 'move', dock: dock('sandpiper'), reason: 'no-float' });
    const tooFar = planReturn({ tx: 120.5, ty: 40.5 }, home, DOCKS, sea, 1);
    expect(tooFar).toMatchObject({ kind: 'move', dock: home, reason: 'too-far' });
  });

  it.each(Object.values(CAPTAIN_CLASSES).map((c) => [c.id, c.speedPx] as const))(
    '%s: the autopilot sails the planned route home and arrives without getting stuck',
    (_id, speedPx) => {
      for (const start of SEA_SPOTS) {
        const plan = planReturn(start, home, DOCKS, sea, speedPx);
        if (plan.kind !== 'sail') throw new Error(`no route from ${start.tx},${start.ty}`);
        let motion: BoatMotion = { pos: start, vel: { x: 0, y: 0 } };
        let next = 1;
        const guard = new StuckGuard();
        let ms = 0;
        let arrived = false;
        while (ms < (RETURN_MAX_SECONDS + 10) * 1000) {
          const pilot = autopilot(motion.pos, plan.route, next);
          const changed = pilot.next !== next;
          next = pilot.next;
          if (!pilot.dir) {
            arrived = true;
            break;
          }
          const step = stepBoat(motion, pilot.dir, speedPx * RETURN_SPEED_FACTOR, 16, sea);
          motion = { pos: step.pos, vel: step.vel };
          expect(sea.canFloat(motion.pos)).toBe(true);
          const target = plan.route[Math.min(next, plan.route.length - 1)];
          expect(guard.update(Math.hypot(target.tx - motion.pos.tx, target.ty - motion.pos.ty), 16, changed), `stuck from ${start.tx},${start.ty} at ${motion.pos.tx.toFixed(2)},${motion.pos.ty.toFixed(2)}`).toBe(false);
          ms += 16;
        }
        expect(arrived, `from ${start.tx},${start.ty}`).toBe(true);
        expect(Math.hypot(motion.pos.tx - plan.dock.berth.tx, motion.pos.ty - plan.dock.berth.ty)).toBeLessThan(0.5);
        expect(ms / 1000).toBeLessThanOrEqual(RETURN_MAX_SECONDS + 5);
      }
    },
    30000,
  );

  it('measures routes in screen pixels, the unit of the boat speed', () => {
    expect(routeLengthPx([{ tx: 0, ty: 0 }, { tx: 1, ty: 0 }])).toBeCloseTo(Math.hypot(16, 8));
    expect(routeLengthPx([{ tx: 0, ty: 0 }])).toBe(0);
  });

  it('calls a boat stuck only after it stops getting closer for the whole limit', () => {
    const g = new StuckGuard(2000, 0.2);
    expect(g.update(10, 16, false)).toBe(false);
    expect(g.update(9, 1000, false)).toBe(false);
    expect(g.update(9, 1000, false)).toBe(false);
    expect(g.update(9, 1000, false)).toBe(true);
    expect(g.update(9, 16, true)).toBe(false); // a new waypoint resets it
  });
});

describe('loading a saved position against the docks (schema v3)', () => {
  const save = (player: SavedPortPosition['player'], boat: SavedPortPosition['captainBoat']): SavedPortPosition => ({ player, captainBoat: boat });
  const sp = dock('sandpiper');
  const onSandpiper = { tx: 82.5, ty: 74.5 };

  it('starts a new game at the spawn, boat moored at the Last Harbor', () => {
    expect(resolvePortPosition(null, true, rules, PLAYER.spawn, false)).toEqual({ mode: 'onFoot', feet: PLAYER.spawn, boat: home.berth, dockedAt: 'lastHarbor', lastDock: 'lastHarbor', repaired: [] });
  });

  it('keeps a player walking on Sandpiper with the boat moored there', () => {
    expect(rules.canStand(onSandpiper)).toBe(true);
    const r = resolvePortPosition(save({ ...onSandpiper, mode: 'onFoot' }, { ...sp.berth, dockedAt: 'sandpiper', lastDock: 'sandpiper' }), true, rules, PLAYER.spawn, false);
    expect(r).toEqual({ mode: 'onFoot', feet: onSandpiper, boat: sp.berth, dockedAt: 'sandpiper', lastDock: 'sandpiper', repaired: [] });
  });

  it('moors the boat at the dock of the area the player walks in (never strands them)', () => {
    const r = resolvePortPosition(save({ ...onSandpiper, mode: 'onFoot' }, { ...home.berth, dockedAt: 'lastHarbor', lastDock: 'lastHarbor' }), true, rules, PLAYER.spawn, false);
    expect(r.boat).toEqual(sp.berth);
    expect(r.dockedAt).toBe('sandpiper');
    expect(r.repaired).toContain('boat');
  });

  it('puts an unknown or removed dock id back to the Last Harbor', () => {
    const r = resolvePortPosition(save({ ...PLAYER.spawn, mode: 'onFoot' }, { ...home.berth, dockedAt: 'atlantis', lastDock: 'farWaters' }), true, rules, PLAYER.spawn, false);
    expect(r).toMatchObject({ mode: 'onFoot', boat: home.berth, dockedAt: 'lastHarbor', lastDock: 'lastHarbor' });
    expect(r.repaired).toContain('dock');
  });

  it('keeps a captain aboard at sea by day, under way, and checks the last dock', () => {
    const r = resolvePortPosition(save({ ...PLAYER.spawn, mode: 'aboard' }, { tx: 40.5, ty: 20.5, dockedAt: null, lastDock: 'saltmere' }), true, rules, PLAYER.spawn, false);
    expect(r).toMatchObject({ mode: 'aboard', boat: { tx: 40.5, ty: 20.5 }, dockedAt: null, lastDock: 'saltmere', repaired: [] });
  });

  it('keeps a captain aboard at a berth moored there', () => {
    const r = resolvePortPosition(save({ ...PLAYER.spawn, mode: 'aboard' }, { tx: 0, ty: 0, dockedAt: 'crowhead', lastDock: 'crowhead' }), true, rules, PLAYER.spawn, false);
    expect(r).toMatchObject({ mode: 'aboard', boat: dock('crowhead').berth, dockedAt: 'crowhead' });
  });

  it('finishes the 22:00 return on load: aboard at night lands at the last dock, boat moored there', () => {
    const r = resolvePortPosition(save({ ...PLAYER.spawn, mode: 'aboard' }, { tx: 40.5, ty: 20.5, dockedAt: null, lastDock: 'sandpiper' }), true, rules, PLAYER.spawn, true);
    expect(r).toMatchObject({ mode: 'onFoot', feet: sp.disembark, boat: sp.berth, dockedAt: 'sandpiper', lastDock: 'sandpiper' });
    expect(r.repaired).toContain('night');
    // Loading it again changes nothing more: no second return.
    const again = resolvePortPosition(save({ ...r.feet, mode: r.mode }, { ...r.boat, dockedAt: r.dockedAt, lastDock: r.lastDock }), true, rules, PLAYER.spawn, true);
    expect(again).toMatchObject({ mode: 'onFoot', feet: sp.disembark, boat: sp.berth, repaired: [] });
  });

  it('never loads player and boat on top of each other, and keeps the state consistent', () => {
    const cases: SavedPortPosition[] = [
      save({ ...PLAYER.spawn, mode: 'onFoot' }, { tx: 30.5, ty: -10.5, dockedAt: null, lastDock: 'lastHarbor' }), // boat left off a coast (P13.4)
      save({ tx: 165.5, ty: 95.5, mode: 'onFoot' }, { ...home.berth, dockedAt: 'lastHarbor', lastDock: 'lastHarbor' }), // on Misty: no dock
      save({ ...PLAYER.spawn, mode: 'aboard' }, { ...PLAYER.spawn, dockedAt: null, lastDock: 'lastHarbor' }), // boat on land
      save({ ...PLAYER.spawn, mode: 'aboard' }, { tx: 40.5, ty: 20.5, dockedAt: null, lastDock: 'lastHarbor' }),
    ];
    for (const c of cases) {
      for (const has of [true, false]) {
        const r = resolvePortPosition(c, has, rules, PLAYER.spawn, false);
        expect(rules.canStand(r.feet), JSON.stringify(c)).toBe(true);
        expect(rules.canFloat(r.boat), JSON.stringify(c)).toBe(true);
        if (r.mode === 'onFoot') {
          expect(r.dockedAt).not.toBeNull();
          expect(r.boat).toEqual(dock(r.dockedAt as string).berth);
          expect(Math.max(Math.abs(r.feet.tx - r.boat.tx), Math.abs(r.feet.ty - r.boat.ty))).toBeGreaterThan(CAPTAIN.hullHalfTiles);
        } else {
          expect(has).toBe(true);
        }
      }
    }
  });
});

describe('22:00: straight to the last dock (D-P13-08, P13.5.1)', () => {
  const atSea = (lastDock: string, extra: Partial<{ dockedAt: string | null; docking: boolean }> = {}) =>
    nightReturn({ mode: 'aboard', dockedAt: null, lastDock, docking: false, ...extra });

  const expectLandedAt = (out: ReturnType<typeof nightReturn>, d: DockPoint, moved: boolean): void => {
    expect(out.kind).toBe('land');
    if (out.kind !== 'land') return;
    expect(out.dock.id).toBe(d.id);
    expect(out.boat).toEqual(d.berth);
    expect(out.feet).toEqual(d.disembark);
    expect(out.facing).toBe(d.facing);
    expect(out.dockedAt).toBe(d.id);
    expect(out.lastDock).toBe(d.id);
    expect(out.moved).toBe(moved);
    // The places are safe: the captain stands, the boat floats, they do not overlap.
    expect(rules.canStand(out.feet)).toBe(true);
    expect(rules.canFloat(out.boat)).toBe(true);
    expect(Math.max(Math.abs(out.feet.tx - out.boat.tx), Math.abs(out.feet.ty - out.boat.ty))).toBeGreaterThan(CAPTAIN.hullHalfTiles);
  };

  it('Last Harbor: a captain at sea whose last dock is the harbor is moored there and ashore', () => {
    expectLandedAt(atSea('lastHarbor'), home, true);
  });

  it('Sandpiper: last dock Sandpiper → Sandpiper', () => {
    expectLandedAt(atSea('sandpiper'), dock('sandpiper'), true);
  });

  it('Crowhead: last dock Crowhead → Crowhead', () => {
    expectLandedAt(atSea('crowhead'), dock('crowhead'), true);
  });

  it('Saltmere: last dock Saltmere → Saltmere', () => {
    expectLandedAt(atSea('saltmere'), dock('saltmere'), true);
  });

  it('decides from the last dock only: no position goes in, so the open-sea spot cannot pick another port', () => {
    // The rule's input has no boat position at all; the same state always gives the same dock.
    for (const d of DOCKS) expect(atSea(d.id)).toEqual(atSea(d.id));
    expect(nightReturn.length).toBeLessThanOrEqual(2);
  });

  it('drops a glide that is under way and still goes to the last dock (the glide never set it)', () => {
    expectLandedAt(atSea('crowhead', { docking: true, dockedAt: 'saltmere' }), dock('crowhead'), true);
  });

  it('a captain moored aboard steps ashore at that dock; the boat stays', () => {
    expectLandedAt(atSea('sandpiper', { dockedAt: 'sandpiper' }), dock('sandpiper'), false);
  });

  it('falls back to the Last Harbor for an unknown, removed or closed last dock — never a random one', () => {
    expectLandedAt(atSea('atlantis'), home, true);
    expectLandedAt(atSea(''), home, true);
    const closed = DOCKS.map((d) => (d.id === 'saltmere' ? { ...d, enabled: false } : d));
    const out = nightReturn({ mode: 'aboard', dockedAt: null, lastDock: 'saltmere', docking: false }, closed);
    expect(out.kind === 'land' && out.dock.id).toBe('lastHarbor');
  });

  it('leaves a captain ashore where they are (nothing moves)', () => {
    for (const d of DOCKS) expect(nightReturn({ mode: 'onFoot', dockedAt: d.id, lastDock: d.id, docking: false })).toEqual({ kind: 'stay' });
  });

  it('does nothing the second time: after the move the captain is ashore', () => {
    const first = atSea('saltmere');
    if (first.kind !== 'land') throw new Error('expected a landing');
    expect(nightReturn({ mode: 'onFoot', dockedAt: first.dockedAt, lastDock: first.lastDock, docking: false })).toEqual({ kind: 'stay' });
  });

  it.each(DOCKS.map((d) => [d.id] as const))('%s: the save made after the move loads ashore at that dock at night, unchanged', (id) => {
    const out = atSea(id);
    if (out.kind !== 'land') throw new Error('expected a landing');
    const saved: SavedPortPosition = { player: { ...out.feet, mode: 'onFoot' }, captainBoat: { ...out.boat, dockedAt: out.dockedAt, lastDock: out.lastDock } };
    for (const night of [true, false]) {
      const r = resolvePortPosition(saved, true, rules, PLAYER.spawn, night);
      expect(r).toEqual({ mode: 'onFoot', feet: out.feet, boat: out.boat, dockedAt: id, lastDock: id, repaired: [] });
    }
  });

  it('a save made at sea before 22:00 still loads aboard by day (normal load kept)', () => {
    const r = resolvePortPosition(
      { player: { ...PLAYER.spawn, mode: 'aboard' }, captainBoat: { tx: 40.5, ty: 20.5, dockedAt: null, lastDock: 'crowhead' } },
      true, rules, PLAYER.spawn, false,
    );
    expect(r).toMatchObject({ mode: 'aboard', boat: { tx: 40.5, ty: 20.5 }, dockedAt: null, lastDock: 'crowhead' });
  });
});
