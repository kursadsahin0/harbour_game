import { t } from '../../i18n';

/**
 * Calendar of the expansion (GDD 21 §21.2): parts of the day and seasons. Pure data and functions;
 * the game minute comes from WorldTime (06:00 = 360), the day from WorldTime.day (1 = first day).
 */
export type DayPart = 'dawn' | 'day' | 'dusk' | 'night';
export const DAY_PARTS: readonly DayPart[] = ['dawn', 'day', 'dusk', 'night'];

export type Season = 'spring' | 'summer' | 'autumn' | 'winter';
export const SEASONS: readonly Season[] = ['spring', 'summer', 'autumn', 'winter'];

/** Game days per season. */
export const SEASON_DAYS = 7;

/** dawn 06–09, day 09–17, dusk 17–20, night 20–06 (minute of the day, 0–1439). */
export function dayPartAt(minuteOfDay: number): DayPart {
  const m = ((Math.floor(minuteOfDay) % 1440) + 1440) % 1440;
  if (m >= 6 * 60 && m < 9 * 60) return 'dawn';
  if (m >= 9 * 60 && m < 17 * 60) return 'day';
  if (m >= 17 * 60 && m < 20 * 60) return 'dusk';
  return 'night';
}

/** Day 1–7 spring, 8–14 summer, 15–21 autumn, 22–28 winter, then again. */
export function seasonOf(day: number): Season {
  const d = Number.isFinite(day) && day >= 1 ? Math.floor(day) : 1;
  return SEASONS[Math.floor((d - 1) / SEASON_DAYS) % SEASONS.length];
}

/** Day of the season, 1–7. */
export function seasonDay(day: number): number {
  const d = Number.isFinite(day) && day >= 1 ? Math.floor(day) : 1;
  return ((d - 1) % SEASON_DAYS) + 1;
}

export function seasonName(s: Season): string {
  switch (s) {
    case 'spring':
      return t('İlkbahar');
    case 'summer':
      return t('Yaz');
    case 'autumn':
      return t('Sonbahar');
    case 'winter':
      return t('Kış');
  }
}

export function dayPartName(p: DayPart): string {
  switch (p) {
    case 'dawn':
      return t('Şafak');
    case 'day':
      return t('Gündüz');
    case 'dusk':
      return t('Akşam');
    case 'night':
      return t('Gece');
  }
}
