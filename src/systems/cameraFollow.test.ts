import { describe, expect, it } from 'vitest';
import { followGoal, followStep, type FollowConfig } from './cameraFollow';

const cfg: FollowConfig = { rate: 6, leadSeconds: 0.6, maxLeadPx: 60 };

/** Follows a target moving at `v` px/s for `ms`, in frames of `frameMs`; returns how far it trails. */
function trail(v: number, ms: number, frameMs: number, c: FollowConfig = { ...cfg, leadSeconds: 0 }): number {
  let focus = { x: 0, y: 0 };
  let t = 0;
  while (t < ms - 1e-9) {
    const d = Math.min(frameMs, ms - t);
    t += d;
    focus = followStep(focus, { x: (v * t) / 1000, y: 0 }, { x: v, y: 0 }, d, c);
  }
  return (v * ms) / 1000 - focus.x;
}

describe('camera follow (P13.4)', () => {
  it('trails the target by about the same distance at 30 and 144 fps', () => {
    const a = trail(90, 3000, 1000 / 30);
    const b = trail(90, 3000, 1000 / 144);
    expect(a).toBeGreaterThan(0);
    expect(Math.abs(a - b) / b).toBeLessThan(0.15);
  });

  it('settles on a still target', () => {
    let focus = { x: 0, y: 0 };
    for (let i = 0; i < 300; i++) focus = followStep(focus, { x: 100, y: 50 }, { x: 0, y: 0 }, 1000 / 60, cfg);
    expect(focus.x).toBeCloseTo(100, 3);
    expect(focus.y).toBeCloseTo(50, 3);
  });

  it('leads in the direction of travel, capped', () => {
    expect(followGoal({ x: 0, y: 0 }, { x: 50, y: 0 }, cfg)).toEqual({ x: 30, y: 0 });
    const g = followGoal({ x: 0, y: 0 }, { x: 300, y: 400 }, cfg);
    expect(Math.hypot(g.x, g.y)).toBeCloseTo(60, 6);
  });

  it('a zero frame does not move the camera', () => {
    expect(followStep({ x: 3, y: 4 }, { x: 100, y: 100 }, { x: 0, y: 0 }, 0, cfg)).toEqual({ x: 3, y: 4 });
  });
});
