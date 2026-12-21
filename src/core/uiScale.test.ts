import { describe, expect, it } from 'vitest';
import { SHORT_SCREEN_H } from '../ui/controlLayout';
import { UI_SCALE_MIN, UI_SCALE_REF_H, uiScaleFor, virtualSize } from './uiScale';

describe('uiScaleFor (D-P15-19)', () => {
  it('leaves desktop windows and normal phones in landscape at 1:1', () => {
    expect(uiScaleFor(1280, 720)).toBe(1);
    expect(uiScaleFor(512, 744)).toBe(1);
    expect(uiScaleFor(667, 375)).toBe(1);
    expect(uiScaleFor(568, UI_SCALE_REF_H)).toBe(1);
  });

  it('shrinks short screens, never below the minimum', () => {
    const s = uiScaleFor(820, 210);
    expect(s).toBeLessThan(1);
    expect(s).toBeGreaterThanOrEqual(UI_SCALE_MIN);
    expect(uiScaleFor(820, 120)).toBe(UI_SCALE_MIN);
    // Shorter never means bigger.
    expect(uiScaleFor(820, 200)).toBeLessThanOrEqual(uiScaleFor(820, 280));
  });

  it('treats an unknown size as 1:1', () => {
    expect(uiScaleFor(0, 0)).toBe(1);
    expect(uiScaleFor(Number.NaN, 200)).toBe(1);
  });
});

describe('virtualSize', () => {
  it('is the real size at scale 1', () => {
    expect(virtualSize(1280, 720)).toEqual({ width: 1280, height: 720, scale: 1 });
  });

  it('gives a short phone a larger virtual screen with the same shape', () => {
    const v = virtualSize(820, 210);
    expect(v.height).toBeGreaterThan(210);
    expect(v.width / v.height).toBeCloseTo(820 / 210, 1);
    expect(v.width * v.scale).toBeLessThanOrEqual(820);
    // Still a short screen for the touch controls: they stay in the bottom corners.
    expect(v.height).toBeLessThan(SHORT_SCREEN_H);
  });
});
