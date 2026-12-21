import { describe, expect, it } from 'vitest';
import { berthRoute, HARBOR_LAYOUT, seaStation, tripRoute } from '../data/harborLayout';
import { accessAreaAt } from '../data/world/regionAccess';
import { WORLD_TERRAIN } from '../data/world/harborTerrain';
import { toScreen, type TilePoint } from '../render/iso';
import { cameraViewRect } from '../utils/math';
import { CHUNK_SIZE, chunkOf } from '../world/chunks';
import { boatPose, legDuration } from './boatRoute';
import type { Trip } from './BoatSystem';

/**
 * Bugfix "otomatik seferdeki Kayık görünmez oluyor": a fleet boat on a trip is drawn for the
 * whole trip, sails a continuous path (no jump), waits at its own station in open water, and
 * stays drawn wherever the camera, chunk or zoom is. Pure checks on the pose; the sprite
 * lifecycle is in entities/HarborFleet.test.ts.
 */
const trip = (startedAt: number, ms: number): Trip => ({ regionId: 'z1', startedAt, returnsAt: startedAt + ms, unloadEndsAt: startedAt + ms + 5000, fuelPaid: 0 });
const poseAt = (i: number, t: Trip, now: number) => {
  const berth = HARBOR_LAYOUT.berths[i];
  return boatPose('at-sea', t, now, berth, tripRoute(berth, i));
};

describe('fleet boat on a trip stays in the world', () => {
  it.each(HARBOR_LAYOUT.berths.map((_, i) => i))('berth %i: drawn at every moment of the trip, along one unbroken path', (i) => {
    for (const ms of [75_000, 66_000, 20_000, 5_000]) {
      const t = trip(1000, ms);
      let prev: TilePoint | null = null;
      // 60 fps steps over the whole trip, including both leg boundaries.
      for (let now = t.startedAt; now <= t.returnsAt; now += 1000 / 60) {
        const p = poseAt(i, t, now);
        expect(p.visible, `berth ${i}, trip ${ms} ms, t=${Math.round(now - t.startedAt)} ms`).toBe(true);
        if (prev) {
          // A leg is at most ~40 tiles in at least 1 s; anything bigger is a teleport.
          expect(Math.hypot(p.tx - prev.tx, p.ty - prev.ty), `jump at t=${Math.round(now - t.startedAt)}`).toBeLessThan(1);
        }
        prev = p;
      }
    }
  });

  it('waits at its own station, the point where both legs meet', () => {
    const t = trip(0, 75_000);
    const leg = legDuration(75_000);
    HARBOR_LAYOUT.berths.forEach((_, i) => {
      const st = seaStation(i);
      for (const now of [leg, leg + 1, 37_500, t.returnsAt - leg - 1]) {
        expect(poseAt(i, t, now)).toMatchObject({ tx: st.tx, ty: st.ty, visible: true, moving: false, loaded: false });
      }
      const outEnd = poseAt(i, t, leg - 1);
      const backStart = poseAt(i, t, t.returnsAt - leg + 1);
      expect(Math.hypot(outEnd.tx - st.tx, outEnd.ty - st.ty)).toBeLessThan(0.05);
      expect(Math.hypot(backStart.tx - st.tx, backStart.ty - st.ty)).toBeLessThan(0.05);
    });
  });

  it('gives every berth its own station, apart from the others, on open water near home', () => {
    const stations = HARBOR_LAYOUT.berths.map((_, i) => seaStation(i));
    expect(HARBOR_LAYOUT.seaStations.length).toBe(HARBOR_LAYOUT.berths.length);
    for (let a = 0; a < stations.length; a++) {
      const s = stations[a];
      expect(WORLD_TERRAIN.kindAt(Math.floor(s.tx), Math.floor(s.ty))).toBe('ShallowWater');
      expect(WORLD_TERRAIN.isBoatPassable(Math.floor(s.tx), Math.floor(s.ty))).toBe(true);
      expect(accessAreaAt(s.tx, s.ty)?.id).toBe('A'); // the starting region: always open
      for (let b = a + 1; b < stations.length; b++) {
        // Apart on screen by more than a boat sprite (≈ 26 px wide, 16 px tall).
        const p = toScreen(s.tx, s.ty);
        const q = toScreen(stations[b].tx, stations[b].ty);
        expect(Math.abs(p.x - q.x) >= 26 || Math.abs(p.y - q.y) >= 16, `stations ${a} and ${b}`).toBe(true);
      }
    }
    // The way there stays on water: from the route end to each station.
    const end = HARBOR_LAYOUT.seaExit[HARBOR_LAYOUT.seaExit.length - 1];
    for (const s of stations) {
      for (let k = 0; k <= 1; k += 0.05) {
        const tx = Math.floor(end.tx + (s.tx - end.tx) * k);
        const ty = Math.floor(end.ty + (s.ty - end.ty) * k);
        expect(WORLD_TERRAIN.isBoatPassable(tx, ty)).toBe(true);
      }
    }
  });

  it('extends the old route without changing it', () => {
    HARBOR_LAYOUT.berths.forEach((berth, i) => {
      const route = tripRoute(berth, i);
      expect(route.slice(0, -1)).toEqual(berthRoute(berth));
      expect(route[route.length - 1]).toEqual(seaStation(i));
    });
    expect(seaStation(99)).toEqual(seaStation(0));
  });

  it('crosses a chunk boundary without a gap', () => {
    const t = trip(0, 75_000);
    const leg = legDuration(75_000);
    const chunks = new Set<string>();
    for (let now = 0; now <= leg; now += 10) {
      const p = poseAt(0, t, now);
      expect(p.visible).toBe(true);
      const c = chunkOf(p.tx, p.ty);
      chunks.add(`${c.cx},${c.cy}`);
    }
    // The route runs from tx ≈ 15 to the station past tx = 32 (a chunk edge, CHUNK_SIZE 32).
    expect(CHUNK_SIZE).toBe(32);
    expect(chunks.size).toBeGreaterThan(1);
  });

  it('works the same in negative world coordinates', () => {
    const berth = { tx: -20.5, ty: -40.2 };
    const route = [{ tx: -30, ty: -45 }, { tx: -50.5, ty: -60 }];
    const t = trip(0, 75_000);
    for (let now = 0; now <= t.returnsAt; now += 250) {
      const p = boatPose('at-sea', t, now, berth, route);
      expect(p.visible).toBe(true);
      expect(Number.isFinite(p.tx) && Number.isFinite(p.ty)).toBe(true);
    }
    expect(boatPose('at-sea', t, 37_500, berth, route)).toMatchObject({ tx: -50.5, ty: -60, visible: true });
    const s = toScreen(-50.5, -60);
    expect(Number.isFinite(s.x) && Number.isFinite(s.y)).toBe(true);
  });

  it('is inside a camera centred on it at zoom 1 and 2, and outside the view does not change the pose', () => {
    const t = trip(0, 75_000);
    for (const now of [3000, 37_500, 70_000]) {
      const p = poseAt(1, t, now);
      const s = toScreen(p.tx + 0.5, p.ty + 0.5);
      for (const zoom of [1, 2]) {
        const w = 1280;
        const h = 720;
        const v = cameraViewRect(s.x - w / 2, s.y - h / 2, w, h, zoom);
        expect(s.x).toBeGreaterThan(v.x);
        expect(s.x).toBeLessThan(v.x + v.width);
        expect(s.y).toBeGreaterThan(v.y);
        expect(s.y).toBeLessThan(v.y + v.height);
      }
      // The pose does not depend on any camera: the same input always gives the same, drawn pose.
      expect(poseAt(1, t, now)).toEqual(p);
    }
  });
});
