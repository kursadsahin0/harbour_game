import { describe, expect, it } from 'vitest';
import { classifyGesture, DRAG_THRESHOLD_PX } from './gesture';

describe('classifyGesture', () => {
  it('uses an 8 px threshold (GDD 26.2)', () => {
    expect(DRAG_THRESHOLD_PX).toBe(8);
  });

  it('treats small movement as a tap', () => {
    expect(classifyGesture(0, 0)).toBe('tap');
    expect(classifyGesture(3, 4)).toBe('tap'); // length 5
  });

  it('treats movement of exactly the threshold as a drag', () => {
    expect(classifyGesture(8, 0)).toBe('drag');
    expect(classifyGesture(0, -8)).toBe('drag');
  });

  it('uses the diagonal length, not the sum of the axes', () => {
    // 6 + 6 = 12 along the axes, but the length is ~8.49 -> drag
    expect(classifyGesture(6, 6)).toBe('drag');
    // 5 + 5 = 10 along the axes, but the length is ~7.07 -> tap
    expect(classifyGesture(5, 5)).toBe('tap');
  });

  it('accepts a custom threshold', () => {
    expect(classifyGesture(4, 0, 10)).toBe('tap');
    expect(classifyGesture(12, 0, 10)).toBe('drag');
  });
});
