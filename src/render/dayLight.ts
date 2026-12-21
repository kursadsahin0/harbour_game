import { MINUTES_PER_DAY } from '../data/time';

/**
 * Day/night light as plain numbers (GDD 11 §21.1): a full-screen multiply tint plus how strongly
 * the lamps (and the restored lighthouse) shine. No shaders, no real-time lighting.
 *
 *   Şafak 05:30 violet, 06–08 pink-orange · Gündüz 08–17 neutral · Gün batımı 17–20 golden
 *   (19:15) to orange-purple ·
 *   Alacakaranlık 20–22 blue, lamps on · Gece 22–06 dark blue (kept light enough to play).
 *
 * The tint is multiplied over the world, so sprite colours keep their hue; the night colour keeps
 * about half the brightness, so the player and interaction points stay readable.
 */
export interface LightKey {
  readonly minute: number;
  readonly tint: number;
  /** 0 = lamps barely visible, 1 = full glow. */
  readonly lamp: number;
}

export const LIGHT_KEYS: readonly LightKey[] = [
  { minute: 0, tint: 0x6c7ab6, lamp: 1 },
  { minute: 5 * 60, tint: 0x7884be, lamp: 1 },
  // P13.7: first light is violet before it turns rose, and the evening has a golden hour.
  { minute: 5 * 60 + 30, tint: 0x9a90c0, lamp: 0.9 },
  { minute: 6 * 60, tint: 0xf0bcb2, lamp: 0.8 },
  { minute: 7 * 60, tint: 0xffdccc, lamp: 0.4 },
  { minute: 8 * 60, tint: 0xffffff, lamp: 0.15 },
  { minute: 17 * 60, tint: 0xffffff, lamp: 0.15 },
  { minute: 18 * 60 + 30, tint: 0xffd2a6, lamp: 0.4 },
  { minute: 19 * 60 + 15, tint: 0xffbf94, lamp: 0.6 },
  { minute: 20 * 60, tint: 0xd8aacb, lamp: 0.85 },
  { minute: 21 * 60, tint: 0xa2aedd, lamp: 1 },
  { minute: 22 * 60, tint: 0x8292c9, lamp: 1 },
  { minute: MINUTES_PER_DAY, tint: 0x6c7ab6, lamp: 1 },
];

export interface DayLight {
  readonly tint: number;
  readonly lamp: number;
}

/** Light for a game minute (0–1440) and the weather tint, interpolated between the keys. */
export function dayLight(minuteOfDay: number, weatherTint = 0xffffff, keys: readonly LightKey[] = LIGHT_KEYS): DayLight {
  const m = ((minuteOfDay % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  let i = 0;
  while (i < keys.length - 2 && keys[i + 1].minute <= m) i++;
  const a = keys[i];
  const b = keys[i + 1];
  const t = b.minute > a.minute ? (m - a.minute) / (b.minute - a.minute) : 0;
  return { tint: multiplyColour(lerpColour(a.tint, b.tint, t), weatherTint), lamp: a.lamp + (b.lamp - a.lamp) * t };
}

export function lerpColour(a: number, b: number, t: number): number {
  const k = Math.min(1, Math.max(0, t));
  const ch = (shift: number): number => {
    const x = (a >> shift) & 0xff;
    const y = (b >> shift) & 0xff;
    return Math.round(x + (y - x) * k) << shift;
  };
  return ch(16) | ch(8) | ch(0);
}

export function multiplyColour(a: number, b: number): number {
  const ch = (shift: number): number => Math.round((((a >> shift) & 0xff) * ((b >> shift) & 0xff)) / 255) << shift;
  return ch(16) | ch(8) | ch(0);
}

/** Relative brightness of a tint (0–1), for tests and the "not too dark" rule. */
export function brightness(colour: number): number {
  return (0.299 * ((colour >> 16) & 0xff) + 0.587 * ((colour >> 8) & 0xff) + 0.114 * (colour & 0xff)) / 255;
}
