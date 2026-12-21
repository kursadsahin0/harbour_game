import { describe, expect, it } from 'vitest';
import { WEATHER, WEATHER_ORDER } from '../data/weather';
import { pickWeather, weatherRoll, WeatherSystem } from './WeatherSystem';

describe('weather data (GDD 11 §21.2)', () => {
  it('has the three MVP types with the GDD chances, summing to 1', () => {
    expect(WEATHER_ORDER).toEqual(['clear', 'cloudy', 'rain']);
    expect(WEATHER.clear.chance).toBe(0.55);
    expect(WEATHER.cloudy.chance).toBe(0.25);
    expect(WEATHER.rain.chance).toBe(0.2);
    expect(WEATHER_ORDER.reduce((s, id) => s + WEATHER[id].chance, 0)).toBeCloseTo(1, 12);
  });

  it('rain: rarity ×1.10, the Old Gray may bite, rain visuals; the others change nothing', () => {
    expect(WEATHER.rain).toMatchObject({ rarityMultiplier: 1.1, legendaryRoll: true, stallIntervalMultiplier: 1.15 });
    expect(WEATHER.rain.visual.rain).toBe(true);
    for (const id of ['clear', 'cloudy'] as const) {
      expect(WEATHER[id]).toMatchObject({ rarityMultiplier: 1, legendaryRoll: false, stallIntervalMultiplier: 1 });
      expect(WEATHER[id].visual.rain).toBe(false);
    }
    expect(WEATHER.clear.visual.tint).toBe(0xffffff);
  });
});

describe('weather pick', () => {
  it('maps a roll to the weighted bands', () => {
    expect(pickWeather(0)).toBe('clear');
    expect(pickWeather(0.5499)).toBe('clear');
    expect(pickWeather(0.55)).toBe('cloudy');
    expect(pickWeather(0.7999)).toBe('cloudy');
    expect(pickWeather(0.8)).toBe('rain');
    expect(pickWeather(0.99999)).toBe('rain');
  });

  it('every type can come up, at the GDD rates over many days', () => {
    const counts = { clear: 0, cloudy: 0, rain: 0 };
    const days = 20_000;
    for (let day = 1; day <= days; day++) counts[pickWeather(weatherRoll(12345, day))]++;
    expect(counts.clear / days).toBeCloseTo(0.55, 1);
    expect(counts.cloudy / days).toBeCloseTo(0.25, 1);
    expect(counts.rain / days).toBeCloseTo(0.2, 1);
    expect(Math.abs(counts.clear / days - 0.55)).toBeLessThan(0.015);
    expect(Math.abs(counts.cloudy / days - 0.25)).toBeLessThan(0.015);
    expect(Math.abs(counts.rain / days - 0.2)).toBeLessThan(0.015);
  });

  it('is deterministic for a seed and differs between seeds', () => {
    const seq = (seed: number) => Array.from({ length: 30 }, (_, i) => pickWeather(weatherRoll(seed, i + 1)));
    expect(seq(7)).toEqual(seq(7));
    expect(seq(7)).not.toEqual(seq(8));
  });
});

describe('WeatherSystem', () => {
  it('sets the weather for the day, 06:00 to the next 06:00, and never re-rolls the same day', () => {
    const w = new WeatherSystem(99);
    const s = w.startDay(3);
    expect(s).toEqual({ id: pickWeather(weatherRoll(99, 3)), day: 3, startsAt: { day: 3, minute: 360 }, endsAt: { day: 4, minute: 360 } });
    expect(w.startDay(3)).toBe(s);
    expect(w.current).toBe(WEATHER[s.id]);
  });

  it('tells listeners on a change, with the weather before', () => {
    const w = new WeatherSystem(1);
    const seen: string[] = [];
    w.onChange((now, before) => seen.push(`${before?.id ?? '-'}>${now.id}@${now.day}`));
    const a = w.startDay(1);
    w.startDay(1);
    const b = w.startDay(2);
    expect(seen).toEqual([`->${a.id}@1`, `${a.id}>${b.id}@2`]);
  });

  it('isRaining follows the rain type; force() is for dev checks', () => {
    const w = new WeatherSystem(1);
    w.startDay(1);
    w.force('rain');
    expect(w.isRaining).toBe(true);
    expect(w.current.rarityMultiplier).toBe(1.1);
    w.force('cloudy');
    expect(w.isRaining).toBe(false);
  });

  it('serializes to plain data (seed + state)', () => {
    const w = new WeatherSystem(42);
    w.startDay(5);
    expect(JSON.parse(JSON.stringify(w.serialize()))).toEqual({ v: 1, seed: 42, state: w.currentState });
  });
});
