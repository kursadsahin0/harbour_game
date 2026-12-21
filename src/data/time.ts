/**
 * Game time constants (GDD 02 §3.2, 11 §21.1). The one place these numbers live.
 *
 * A day is played from 06:00 to 22:00: 16 game hours of 20 real seconds = 320 s. Then the night
 * transition (22:00 → 06:00) runs for about 20 real seconds, so a whole cycle is 340 s
 * (GDD 02 §3.2: "oyun günü ≈ 5 dk 40 sn").
 */
export const TIME = {
  /** Real milliseconds per game hour, in the day (GDD 3.2: 1 oyun saati = 20 gerçek saniye). */
  msPerGameHour: 20_000,
  /** The day starts at 06:00 and ends at 22:00. */
  dayStartHour: 6,
  dayEndHour: 22,
  /** No new boat trip after 21:00 (GDD 3.2, 6.2, AC-09). */
  launchCutoffHour: 21,
  /** The night transition, 22:00 → 06:00, in real milliseconds (GDD 3.2: ~20 sn). */
  nightTransitionMs: 20_000,
} as const;

export const MINUTES_PER_DAY = 24 * 60;
export const DAY_START_MINUTE = TIME.dayStartHour * 60;
export const DAY_END_MINUTE = TIME.dayEndHour * 60;
export const LAUNCH_CUTOFF_MINUTE = TIME.launchCutoffHour * 60;
/** Real ms of the played day, 06:00–22:00: 16 × 20 s = 320 s. */
export const DAY_PLAY_MS = (TIME.dayEndHour - TIME.dayStartHour) * TIME.msPerGameHour;
/** Game minutes the night transition covers (22:00 → 06:00 = 480). */
export const NIGHT_GAME_MINUTES = MINUTES_PER_DAY - (DAY_END_MINUTE - DAY_START_MINUTE);
/** One whole cycle in real ms: day + night transition (340 s). */
export const CYCLE_MS = DAY_PLAY_MS + TIME.nightTransitionMs;
