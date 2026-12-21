import { describe, expect, it } from 'vitest';
import { HARBOR_LAYOUT } from '../data/harborLayout';
import { alongPath, boatPose, legDuration, LEG_MAX_MS } from './boatRoute';

const berth = HARBOR_LAYOUT.berths[0];
const exit = HARBOR_LAYOUT.seaExit;
const trip = { regionId: 'z1' as const, startedAt: 1000, returnsAt: 76_000, unloadEndsAt: 81_000, fuelPaid: 0 };

describe('boat route in the harbor', () => {
  it('walks a path by length', () => {
    const path = [{ tx: 0, ty: 0 }, { tx: 10, ty: 0 }, { tx: 10, ty: 10 }];
    expect(alongPath(path, 0)).toMatchObject({ tx: 0, ty: 0 });
    expect(alongPath(path, 0.25)).toMatchObject({ tx: 5, ty: 0, headingRight: true });
    expect(alongPath(path, 0.75)).toMatchObject({ tx: 10, ty: 5, headingRight: false });
    expect(alongPath(path, 1)).toMatchObject({ tx: 10, ty: 10 });
  });

  it('caps the sailing legs', () => {
    expect(legDuration(75_000)).toBe(LEG_MAX_MS);
    expect(legDuration(20_000)).toBe(4000);
  });

  it('moors docked and returned boats at their berth, loaded while unloading or waiting', () => {
    expect(boatPose('docked', null, 0, berth, exit)).toMatchObject({ ...berth, visible: true, moving: false, loaded: false });
    expect(boatPose('unloading', trip, 77_000, berth, exit)).toMatchObject({ visible: true, loaded: true });
    expect(boatPose('waiting-storage', trip, 99_000, berth, exit)).toMatchObject({ loaded: true });
    expect(boatPose('returned', null, 99_000, berth, exit)).toMatchObject({ loaded: false });
  });

  it('sails out empty, waits in view at the route end mid-trip, and sails back loaded', () => {
    const start = boatPose('at-sea', trip, 1000, berth, exit);
    expect(start).toMatchObject({ tx: berth.tx, ty: berth.ty, visible: true, moving: true, loaded: false });
    const away = boatPose('at-sea', trip, 40_000, berth, exit);
    // Bugfix (otomatik Kayık görünmez olma): mid-trip the boat is drawn at the route's end, not hidden.
    const end = exit[exit.length - 1];
    expect(away).toMatchObject({ tx: end.tx, ty: end.ty, visible: true, moving: false, loaded: false });
    const home = boatPose('at-sea', trip, 75_999, berth, exit);
    expect(home).toMatchObject({ visible: true, moving: true, loaded: true });
    expect(Math.hypot(home.tx - berth.tx, home.ty - berth.ty)).toBeLessThan(0.1);
    const out = boatPose('at-sea', trip, 1000 + LEG_MAX_MS - 1, berth, exit);
    const last = exit[exit.length - 1];
    expect(Math.hypot(out.tx - last.tx, out.ty - last.ty)).toBeLessThan(0.1);
  });
});
