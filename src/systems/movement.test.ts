import { describe, expect, it } from 'vitest';
import { toScreen } from '../render/iso';
import { clampLength, screenDeltaToTile, stepDistancePx } from './movement';

describe('movement', () => {
  it('clamps diagonal input to length 1 and leaves short input alone', () => {
    const diag = clampLength({ x: 1, y: 1 });
    expect(Math.hypot(diag.x, diag.y)).toBeCloseTo(1, 9);
    expect(clampLength({ x: 0.3, y: 0 })).toEqual({ x: 0.3, y: 0 });
  });

  it('converts a screen displacement into the same displacement after projection', () => {
    for (const [dx, dy] of [[0, -10], [10, 0], [-7, 3], [4.5, 8]]) {
      const from = toScreen(10, 12);
      const d = screenDeltaToTile(dx, dy);
      const to = toScreen(10 + d.tx, 12 + d.ty);
      expect(to.x - from.x).toBeCloseTo(dx, 9);
      expect(to.y - from.y).toBeCloseTo(dy, 9);
    }
  });

  it('moves up on screen as a decrease in both tile axes', () => {
    const d = screenDeltaToTile(0, -10);
    expect(d.tx).toBeLessThan(0);
    expect(d.ty).toBeLessThan(0);
  });

  it('moves right on screen as an increase in tx and a decrease in ty', () => {
    const d = screenDeltaToTile(10, 0);
    expect(d.tx).toBeGreaterThan(0);
    expect(d.ty).toBeLessThan(0);
  });

  it('turns a direction and a time into a distance at the given speed', () => {
    expect(stepDistancePx({ x: 1, y: 0 }, 60, 1000)).toEqual({ x: 60, y: 0 });
    expect(stepDistancePx({ x: 0, y: 1 }, 60, 500)).toEqual({ x: 0, y: 30 });
    expect(stepDistancePx({ x: 1, y: 0 }, 60, -20)).toEqual({ x: 0, y: 0 });
  });
});
