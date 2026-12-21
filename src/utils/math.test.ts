import { describe, expect, it } from 'vitest';
import { cameraViewRect, clamp, clampCenterAxis, computeCameraZoom, computeIntegerZoom, pointInRect } from './math';

describe('clamp', () => {
  it('keeps values inside the range', () => {
    expect(clamp(5, 0, 10)).toBe(5);
    expect(clamp(-3, 0, 10)).toBe(0);
    expect(clamp(42, 0, 10)).toBe(10);
  });
});

describe('pointInRect', () => {
  const rect = { x: 10, y: 20, width: 30, height: 40 };

  it('includes the top-left corner and excludes the bottom-right edge', () => {
    expect(pointInRect({ x: 10, y: 20 }, rect)).toBe(true);
    expect(pointInRect({ x: 40, y: 60 }, rect)).toBe(false);
  });

  it('rejects points outside the rectangle', () => {
    expect(pointInRect({ x: 9, y: 30 }, rect)).toBe(false);
    expect(pointInRect({ x: 20, y: 61 }, rect)).toBe(false);
  });
});

describe('computeIntegerZoom', () => {
  it('picks the largest whole-number zoom that fits', () => {
    expect(computeIntegerZoom(1280, 720, 640, 360)).toBe(2);
    expect(computeIntegerZoom(1920, 1080, 640, 360)).toBe(3);
    expect(computeIntegerZoom(1000, 600, 640, 360)).toBe(1);
  });

  it('is limited by the tighter axis', () => {
    // width allows 3x, height only 1.6x -> 1
    expect(computeIntegerZoom(1920, 600, 640, 360)).toBe(1);
  });

  it('falls back to the exact fractional fit when the window is smaller than the design', () => {
    const zoom = computeIntegerZoom(320, 180, 640, 360);
    expect(zoom).toBeCloseTo(0.5);
  });

  it('returns 1 for invalid sizes instead of producing NaN or 0', () => {
    expect(computeIntegerZoom(0, 720, 640, 360)).toBe(1);
    expect(computeIntegerZoom(1280, -1, 640, 360)).toBe(1);
  });
});

describe('computeCameraZoom (D-P15-16)', () => {
  it('shows the 576 x 324 area on every window: about 1.11x closer than the old 640 x 360 view', () => {
    expect(computeCameraZoom(1280, 720, 576, 324, 4)).toBe(2.1875);
    expect(computeCameraZoom(667, 375, 576, 324, 4)).toBe(1.125);
    expect(computeCameraZoom(1000, 600, 576, 324, 4)).toBe(1.6875);
    expect(computeCameraZoom(375, 667, 576, 324, 4)).toBe(0.625);
  });

  it('the visible area is never smaller than the view area, and the zoom is capped', () => {
    for (const [w, h] of [[1280, 720], [667, 375], [375, 667], [360, 640], [1920, 1080], [2560, 1440]] as const) {
      const z = computeCameraZoom(w, h, 576, 324, 4);
      expect(w / z).toBeGreaterThanOrEqual(576);
      expect(h / z).toBeGreaterThanOrEqual(324);
    }
    expect(computeCameraZoom(4000, 3000, 576, 324, 4)).toBe(4);
    expect(computeCameraZoom(0, 720, 576, 324, 4)).toBe(1);
  });
});

describe('clampCenterAxis', () => {
  it('centres the world when the view is at least as large', () => {
    expect(clampCenterAxis(10, 1000, 960)).toBe(480);
  });

  it('keeps the visible area inside the world', () => {
    // view 320 wide in a 960 world: centre must stay in [160, 800]
    expect(clampCenterAxis(0, 320, 960)).toBe(160);
    expect(clampCenterAxis(2000, 320, 960)).toBe(800);
    expect(clampCenterAxis(400, 320, 960)).toBe(400);
  });
});

describe('clampCenterInRange (P13.1: areas that start anywhere)', () => {
  it('matches clampCenterAxis for an area at 0', async () => {
    const { clampCenterAxis, clampCenterInRange } = await import('./math');
    for (const c of [-50, 0, 200, 528, 900, 2000]) {
      expect(clampCenterInRange(c, 320, 0, 1056)).toBe(clampCenterAxis(c, 320, 1056));
    }
  });

  it('keeps the view inside an area that starts at a negative coordinate', async () => {
    const { clampCenterInRange } = await import('./math');
    expect(clampCenterInRange(-5000, 640, -3616, 8192)).toBe(-3616 + 320);
    expect(clampCenterInRange(9000, 640, -3616, 8192)).toBe(-3616 + 8192 - 320);
    expect(clampCenterInRange(0, 640, -3616, 8192)).toBe(0);
    // A view wider than the area is centred on it.
    expect(clampCenterInRange(123, 2000, -1000, 1000)).toBe(-500);
  });
});

describe('cameraViewRect (P13.2)', () => {
  it('is the scroll rectangle at zoom 1', () => {
    expect(cameraViewRect(0, -96, 1024, 768, 1)).toEqual({ x: 0, y: -96, width: 1024, height: 768 });
  });

  it('shrinks around the camera centre when zoomed, like Phaser worldView', () => {
    // A 1280 x 720 canvas at zoom 2 shows 640 x 360 scene pixels around scroll + size / 2.
    expect(cameraViewRect(-128, -72, 1280, 720, 2)).toEqual({ x: 192, y: 108, width: 640, height: 360 });
  });

  it('works at negative world positions', () => {
    expect(cameraViewRect(-4000, -1500, 1280, 720, 2)).toEqual({ x: -3680, y: -1320, width: 640, height: 360 });
  });
});
