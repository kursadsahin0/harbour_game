import { describe, expect, it } from 'vitest';
import { WEATHER } from '../data/weather';
import { brightness, dayLight, lerpColour, multiplyColour } from './dayLight';

const red = (c: number) => (c >> 16) & 0xff;
const blue = (c: number) => c & 0xff;

describe('day/night light (GDD 11 §21.1)', () => {
  it('dawn 06:00 is warm (pink-orange) and the lamps are still on', () => {
    const l = dayLight(6 * 60);
    expect(red(l.tint)).toBeGreaterThan(blue(l.tint));
    expect(l.tint).not.toBe(0xffffff);
    expect(l.lamp).toBeGreaterThan(0.5);
  });

  it('day 08:00–17:00 is neutral: the art is untouched and the lamps are dim', () => {
    for (const m of [8 * 60, 12 * 60, 17 * 60]) {
      expect(dayLight(m)).toEqual({ tint: 0xffffff, lamp: 0.15 });
    }
  });

  it('sunset is orange, dusk turns blue, night is dark blue with full lamps', () => {
    const sunset = dayLight(18 * 60 + 30).tint;
    expect(red(sunset)).toBeGreaterThan(blue(sunset));
    const dusk = dayLight(21 * 60).tint;
    expect(blue(dusk)).toBeGreaterThan(red(dusk));
    const night = dayLight(0);
    expect(blue(night.tint)).toBeGreaterThan(red(night.tint));
    expect(night.lamp).toBe(1);
  });

  it('never darkens too much: night keeps the player and markers readable', () => {
    for (let m = 0; m < 1440; m += 10) {
      expect(brightness(dayLight(m).tint)).toBeGreaterThanOrEqual(0.45);
      expect(brightness(dayLight(m, WEATHER.rain.visual.tint).tint)).toBeGreaterThanOrEqual(0.35);
    }
  });

  it('changes smoothly from minute to minute (no jumps)', () => {
    for (let m = 0; m < 1440; m++) {
      const a = dayLight(m).tint;
      const b = dayLight(m + 1).tint;
      for (const shift of [16, 8, 0]) expect(Math.abs(((a >> shift) & 0xff) - ((b >> shift) & 0xff))).toBeLessThanOrEqual(3);
    }
  });

  it('weather darkens and cools the light by multiplication', () => {
    expect(dayLight(12 * 60, WEATHER.cloudy.visual.tint).tint).toBe(WEATHER.cloudy.visual.tint);
    expect(brightness(dayLight(12 * 60, WEATHER.rain.visual.tint).tint)).toBeLessThan(brightness(dayLight(12 * 60, WEATHER.cloudy.visual.tint).tint));
  });

  it('colour helpers', () => {
    expect(lerpColour(0x000000, 0xffffff, 0.5)).toBe(0x808080);
    expect(multiplyColour(0xffffff, 0x123456)).toBe(0x123456);
    expect(multiplyColour(0x808080, 0x808080)).toBe(0x404040);
  });
});
