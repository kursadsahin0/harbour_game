import { describe, expect, it } from 'vitest';
import { FLEET_LINE_MIN_W, fleetLineWrap } from './hudLayout';

describe('fleet line beside the tutorial hint (P13.8)', () => {
  it('375 px portrait: the hint shares the rows, so the line wraps right of it', () => {
    // Hint: x 12, word wrap 135 (+ 12 px padding), from below the clock pill well past the fleet line.
    const hint = { x: 12, y: 104, w: 147, h: 300 };
    const wrap = fleetLineWrap(375, 108, 21, hint);
    expect(wrap).toBe(375 - 12 - 159 - 8);
    // Right-aligned at 375 - 12, the wrapped line starts right of the hint.
    expect(375 - 12 - (wrap ?? 0)).toBeGreaterThanOrEqual(hint.x + hint.w + 8);
  });

  it('no wrap where the hint ends above the fleet line, or is hidden', () => {
    expect(fleetLineWrap(1280, 108, 21, { x: 12, y: 50, w: 1052, h: 40 })).toBeNull();
    expect(fleetLineWrap(375, 108, 21, null)).toBeNull();
    expect(fleetLineWrap(375, 108, 21, { x: 12, y: 104, w: 0, h: 0 })).toBeNull();
  });

  it('never narrower than one boat entry', () => {
    expect(fleetLineWrap(320, 108, 21, { x: 12, y: 90, w: 200, h: 300 })).toBe(FLEET_LINE_MIN_W);
  });
});
