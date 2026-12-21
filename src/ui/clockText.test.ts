import { describe, expect, it } from 'vitest';
import { WEATHER } from '../data/weather';
import { trackerLayout } from './questLayout';
import { CLOCK_HUD, clockHudLayout, clockLabel } from './clockText';

describe('clock HUD', () => {
  it('shows day, HH:MM and the weather name; short form on narrow gaps', () => {
    expect(clockLabel(3, '14:05', WEATHER.rain, false)).toBe('Gün 3 · 14:05 · Yağmurlu');
    expect(clockLabel(3, '14:05', WEATHER.rain, true)).toBe('G3 14:05');
  });

  // Depot counter "Depo: 60/60" is about 80 px wide at the top right, 12 px from the edge.
  for (const [w, h] of [
    [1280, 720],
    [667, 375],
    [568, 320],
  ] as const) {
    it(`fits between the quest tracker and the depot counter at ${w}×${h}`, () => {
      const tracker = trackerLayout(10, true, w);
      const left = tracker.toggle.x + tracker.toggle.w;
      const right = w - 12 - 80;
      const full = clockLabel(12, '21:45', WEATHER.cloudy, false);
      const short = clockLabel(12, '21:45', WEATHER.cloudy, true);
      const l = clockHudLayout(left, right, full, short);
      expect(l.x).toBeGreaterThanOrEqual(left + CLOCK_HUD.gap);
      expect(l.x + l.w).toBeLessThanOrEqual(right - CLOCK_HUD.gap);
      // Above the joystick and buttons, which sit at the bottom.
      expect(l.y + CLOCK_HUD.height).toBeLessThan(h / 3);
    });
  }

  it('uses the short label when the full one does not fit', () => {
    const full = clockLabel(12, '21:45', WEATHER.cloudy, false);
    const short = clockLabel(12, '21:45', WEATHER.cloudy, true);
    expect(clockHudLayout(0, 160, full, short).compact).toBe(true);
    expect(clockHudLayout(0, 600, full, short).compact).toBe(false);
  });

  it('moves to the row under the quest tracker when even the short pill would cover the depot counter', () => {
    const full = 'Gün 1 · 06:00 · Açık';
    const short = 'G1 06:00';
    // Portrait phone (375 px): tracker ends at 240, depot counter starts at 290.
    const l = clockHudLayout(240, 290, full, short, { x: 12, y: 76 });
    expect(l).toMatchObject({ compact: true, below: true, x: 12, y: 76 });
    // Without a fallback spot it stays in the top row (old behaviour).
    expect(clockHudLayout(240, 290, full, short).below).toBe(false);
    // Landscape gaps keep the top row.
    expect(clockHudLayout(240, 900, full, short, { x: 12, y: 76 })).toMatchObject({ below: false, y: CLOCK_HUD.top });
  });
});
