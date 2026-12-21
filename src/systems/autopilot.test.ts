import { describe, expect, it } from 'vitest';
import { CAPTAIN_CLASSES } from '../data/captainBoat';
import { WORLD_TERRAIN } from '../data/world/harborTerrain';
import { DOCKS, dockById } from '../data/world/ports';
import { accessAreaAt } from '../data/world/regionAccess';
import type { TilePoint } from '../render/iso';
import type { Point } from '../types';
import { autopilot, clearLine, MAX_REPATHS, replanAfterStuck, seaRoute, StuckGuard } from './docking';
import { accessContext, blockingAreaAt } from './regionAccess';
import { SeaCollision, stepBoat, type BoatMotion } from './seaTravel';

/** Screen direction back to tile space (inverse of the iso projection, up to scale). */
const toTileDir = (d: Point): TilePoint => ({ tx: (d.x / 16 + d.y / 8) / 2, ty: (d.y / 8 - d.x / 16) / 2 });

/** Small seeded generator (mulberry32) so every run sails the same trips. */
function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('autopilot follows the leg, not the far waypoint (P13.6 map-trip bugfix)', () => {
  const leg: TilePoint[] = [{ tx: 0, ty: 0 }, { tx: 0, ty: -100 }];

  it('steers a boat that drifted off the leg back onto it', () => {
    const pilot = autopilot({ tx: 0.8, ty: -50 }, leg, 1);
    if (!pilot.dir) throw new Error('no direction');
    const d = toTileDir(pilot.dir);
    // Back towards tx = 0 and forward along the leg; aiming at the far waypoint would barely turn (0.8/50).
    expect(d.tx).toBeLessThan(0);
    expect(d.ty).toBeLessThan(0);
    expect(Math.abs(d.tx) / Math.abs(d.ty)).toBeGreaterThan(0.5);
    expect(pilot.next).toBe(1);
  });

  it('on the leg, it keeps going straight along it', () => {
    const pilot = autopilot({ tx: 0, ty: -30 }, leg, 1);
    if (!pilot.dir) throw new Error('no direction');
    const d = toTileDir(pilot.dir);
    expect(Math.abs(d.tx)).toBeLessThan(1e-9);
    expect(d.ty).toBeLessThan(0);
  });

  it('never aims past the end of a leg, hands over to the next leg after it, and stops at the last point', () => {
    const route: TilePoint[] = [{ tx: 0, ty: 0 }, { tx: 10, ty: 0 }, { tx: 10, ty: 10 }];
    const near = autopilot({ tx: 9.5, ty: 0.2 }, route, 1);
    if (!near.dir) throw new Error('no direction');
    const d = toTileDir(near.dir);
    expect(near.next).toBe(1);
    expect(d.tx).toBeGreaterThan(0); // to the corner, not cutting across
    expect(d.ty).toBeLessThan(0);
    expect(autopilot({ tx: 10.6, ty: 1 }, route, 1).next).toBe(2); // past the corner: second leg
    expect(autopilot({ tx: 10, ty: 9.8 }, route, 2)).toEqual({ dir: null, next: 3 });
  });

  it('every map trip between the four ports arrives even when the boat is already moving and frames are uneven', () => {
    // The live failure: Lv5 + trawler, the captain still under way when the trip starts, ~30 ms frames.
    const ctx = accessContext(5, [{ typeId: 'trawler' }]);
    const rand = seeded(7);
    let trips = 0;
    const stuck: string[] = [];
    for (const from of DOCKS) {
      for (const to of DOCKS) {
        if (from === to) continue;
        for (let k = 0; k < 20; k++) {
          const start = { tx: from.berth.tx + (rand() - 0.5) * 4, ty: from.berth.ty + (rand() - 0.5) * 4 };
          const angle = rand() * Math.PI * 2;
          const speed = 30 + rand() * 50;
          const area = accessAreaAt(start.tx, start.ty)?.id ?? null;
          const sea = new SeaCollision(WORLD_TERRAIN, (x, y) => blockingAreaAt(x, y, ctx, area) !== null);
          if (!sea.canFloat(start)) continue;
          const route = seaRoute(sea, start, to.berth);
          if (!route) continue;
          trips++;
          let motion: BoatMotion = { pos: start, vel: { x: Math.cos(angle) * speed, y: Math.sin(angle) * speed } };
          let next = 1;
          const guard = new StuckGuard();
          let arrived = false;
          for (let ms = 0; ms < 150000; ) {
            const dt = rand() < 0.15 ? 60 + rand() * 100 : 16 + rand() * 20;
            ms += dt;
            const pilot = autopilot(motion.pos, route, next);
            const turned = pilot.next !== next;
            next = pilot.next;
            const step = stepBoat(motion, pilot.dir ?? { x: 0, y: 0 }, CAPTAIN_CLASSES.trawler.speedPx, dt, sea);
            motion = { pos: step.pos, vel: step.vel };
            if (Math.hypot(motion.pos.tx - to.berth.tx, motion.pos.ty - to.berth.ty) <= to.approachRadius || !pilot.dir) {
              arrived = true;
              break;
            }
            const target = route[Math.min(next, route.length - 1)];
            if (guard.update(Math.hypot(target.tx - motion.pos.tx, target.ty - motion.pos.ty), dt, turned)) break;
          }
          if (!arrived) stuck.push(`${from.id}->${to.id} stuck at ${motion.pos.tx.toFixed(2)},${motion.pos.ty.toFixed(2)}`);
        }
      }
    }
    expect(trips).toBeGreaterThan(120);
    expect(stuck).toEqual([]);
  }, 60000);
});

describe('replanAfterStuck (game-ai skill: repath, then give the helm back)', () => {
  const ctx = accessContext(5, [{ typeId: 'trawler' }]);
  const sea = new SeaCollision(WORLD_TERRAIN, (x, y) => blockingAreaAt(x, y, ctx, 'D') !== null);
  const home = dockById('lastHarbor');
  const stuckAt = { tx: 22.78, ty: 124.55 }; // where the live trip stopped

  it('plans a new safe route from where the boat is, at most MAX_REPATHS times', () => {
    if (!home) throw new Error('no home dock');
    expect(MAX_REPATHS).toBe(2);
    for (let done = 0; done < MAX_REPATHS; done++) {
      const route = replanAfterStuck(sea, stuckAt, home.berth, done);
      if (!route) throw new Error(`no route after ${done} repaths`);
      expect(route[0]).toEqual(stuckAt);
      expect(route[route.length - 1]).toEqual(home.berth);
      for (let i = 1; i < route.length; i++) expect(clearLine(sea, route[i - 1], route[i])).toBe(true);
    }
    expect(replanAfterStuck(sea, stuckAt, home.berth, MAX_REPATHS)).toBeNull();
  });

  it('gives up (null) when no safe route exists', () => {
    if (!home) throw new Error('no home dock');
    const ashore = { tx: 19.4, ty: 141.4 }; // on land at Saltmere: the hull cannot float there
    expect(replanAfterStuck(sea, ashore, home.berth, 0)).toBeNull();
  });
});
