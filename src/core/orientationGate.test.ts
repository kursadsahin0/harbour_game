import { describe, expect, it } from 'vitest';
import { PauseController } from '../platform/PauseController';
import { PLATFORM_TARGETS } from '../platform/targets/types';
import { installOrientationGate, landscapeOnly, mustRotate, type OrientationGateEnv } from './orientationGate';

describe('landscapeOnly (D-P15-18)', () => {
  it('is on for every build except GamePix, whose rules ask for both orientations', () => {
    for (const target of PLATFORM_TARGETS) expect(landscapeOnly(target)).toBe(target !== 'gamepix');
    expect(landscapeOnly('gamepix')).toBe(false);
    expect(landscapeOnly('local')).toBe(true);
  });
});

describe('mustRotate (D-P15-18)', () => {
  it('asks a touch device held upright to turn', () => {
    expect(mustRotate(375, 667, true)).toBe(true);
    expect(mustRotate(768, 1024, true)).toBe(true);
  });

  it('lets a touch device in landscape play', () => {
    expect(mustRotate(667, 375, true)).toBe(false);
    expect(mustRotate(1024, 768, true)).toBe(false);
  });

  it('never blocks a desktop window, even a tall one', () => {
    expect(mustRotate(512, 744, false)).toBe(false);
    expect(mustRotate(1280, 720, false)).toBe(false);
  });

  it('a square or unknown size is not upright', () => {
    expect(mustRotate(600, 600, true)).toBe(false);
    expect(mustRotate(0, 0, true)).toBe(false);
  });
});

/** A window whose size can be changed, with its resize listeners. */
function fakeEnv(width: number, height: number, coarse: boolean) {
  const listeners = new Map<string, Set<() => void>>();
  const mediaListeners = new Set<() => void>();
  const media = {
    matches: coarse,
    addEventListener: (_: string, fn: () => void) => mediaListeners.add(fn),
    removeEventListener: (_: string, fn: () => void) => mediaListeners.delete(fn),
  };
  const classes = new Set<string>();
  const win = {
    innerWidth: width,
    innerHeight: height,
    addEventListener: (type: string, fn: () => void) => {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type)!.add(fn);
    },
    removeEventListener: (type: string, fn: () => void) => listeners.get(type)?.delete(fn),
    matchMedia: () => media,
  };
  const card = { classList: { toggle: (c: string, on: boolean) => (on ? classes.add(c) : classes.delete(c)) } };
  const env = { win, card } as unknown as OrientationGateEnv;
  const resize = (w: number, h: number): void => {
    win.innerWidth = w;
    win.innerHeight = h;
    for (const fn of listeners.get('resize') ?? []) fn();
  };
  const setCoarse = (value: boolean): void => {
    media.matches = value;
    for (const fn of mediaListeners) fn();
  };
  return {
    env,
    resize,
    setCoarse,
    shown: () => classes.has('shown'),
    listenerCount: () => [...listeners.values()].reduce((n, s) => n + s.size, 0) + mediaListeners.size,
  };
}

describe('installOrientationGate', () => {
  it('pauses and shows the card while upright, and resumes when turned', () => {
    const f = fakeEnv(375, 667, true);
    const pause = new PauseController();
    installOrientationGate(f.env, pause);
    expect(pause.isPaused).toBe(true);
    expect(f.shown()).toBe(true);
    f.resize(667, 375);
    expect(pause.isPaused).toBe(false);
    expect(f.shown()).toBe(false);
  });

  it('turning the phone never lifts a platform pause (an ad keeps the game stopped)', () => {
    const f = fakeEnv(375, 667, true);
    const pause = new PauseController();
    installOrientationGate(f.env, pause);
    pause.pause('platform');
    f.resize(667, 375);
    expect(pause.has('orientation')).toBe(false);
    expect(pause.isPaused).toBe(true);
    pause.resume('platform');
    expect(pause.isPaused).toBe(false);
  });

  it('re-checks when the pointer kind changes without a resize', () => {
    const f = fakeEnv(375, 667, false);
    const pause = new PauseController();
    installOrientationGate(f.env, pause);
    expect(pause.isPaused).toBe(false);
    f.setCoarse(true);
    expect(pause.isPaused).toBe(true);
    expect(f.shown()).toBe(true);
  });

  it('does nothing on a desktop and removes its listeners', () => {
    const f = fakeEnv(500, 900, false);
    const pause = new PauseController();
    const off = installOrientationGate(f.env, pause);
    expect(pause.isPaused).toBe(false);
    expect(f.shown()).toBe(false);
    off();
    expect(f.listenerCount()).toBe(0);
  });
});
