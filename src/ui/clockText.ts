import type { WeatherDef } from '../data/weather';

/**
 * Clock and weather HUD as plain values (GDD 12: "hava ikonu, saat + gün" in the top HUD).
 * It sits at the top, between the quest tracker (left) and the depot counter (right), and drops
 * the weather name on narrow gaps (the icon stays).
 */
export const CLOCK_HUD = {
  top: 10,
  height: 24,
  /** Icon box at the left of the pill. */
  icon: 16,
  padX: 6,
  gap: 8,
  /** Rough width per character of the 13 px HUD font, for the fit check. */
  charW: 7,
} as const;

export function clockLabel(day: number, clock: string, weather: WeatherDef, compact: boolean): string {
  return compact ? `G${day} ${clock}` : `Gün ${day} · ${clock} · ${weather.nameTr}`;
}

export interface ClockHudLayout {
  readonly compact: boolean;
  /** Left edge and width of the pill. */
  readonly x: number;
  readonly w: number;
  readonly y: number;
  /** True when the pill moved to the row under the quest tracker (no room in the top gap). */
  readonly below: boolean;
}

/** Pill width for a label (icon + text + padding). */
export function pillWidth(label: string): number {
  return CLOCK_HUD.padX * 3 + CLOCK_HUD.icon + label.length * CLOCK_HUD.charW;
}

/**
 * Centres the pill in the free top gap between `leftEdge` (right end of the quest tracker) and
 * `rightEdge` (left end of the depot counter). Falls back to the compact label when the full one
 * does not fit, and clamps into the gap. When even the compact pill does not fit (a portrait phone,
 * P11.1) and a `below` spot is given, the pill goes there instead of covering the depot counter.
 */
export function clockHudLayout(
  leftEdge: number,
  rightEdge: number,
  full: string,
  compactLabel: string,
  below?: { readonly x: number; readonly y: number },
): ClockHudLayout {
  const room = rightEdge - leftEdge - 2 * CLOCK_HUD.gap;
  const fullW = pillWidth(full);
  const compact = fullW > room;
  const w = compact ? pillWidth(compactLabel) : fullW;
  if (below && w > room) return { compact, x: Math.round(below.x), w, y: Math.round(below.y), below: true };
  const centre = (leftEdge + rightEdge) / 2;
  const x = Math.round(Math.max(leftEdge + CLOCK_HUD.gap, Math.min(centre - w / 2, rightEdge - CLOCK_HUD.gap - w)));
  return { compact, x, w, y: CLOCK_HUD.top, below: false };
}
