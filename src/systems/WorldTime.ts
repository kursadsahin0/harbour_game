import { CYCLE_MS, DAY_END_MINUTE, DAY_PLAY_MS, DAY_START_MINUTE, LAUNCH_CUTOFF_MINUTE, MINUTES_PER_DAY, NIGHT_GAME_MINUTES, TIME } from '../data/time';
import { GameClock, MAX_FRAME_STEP_MS } from './GameClock';

/**
 * The game calendar (GDD 02 §3.2, 11 §21.1). Pure TypeScript, no Phaser.
 *
 * It owns the one frame-time input of the game: the harbor scene calls `tick(delta)` once per
 * frame, and the step moves both this calendar and the shared GameClock that boat trips and
 * construction already read. Nothing else counts time, so no system runs faster than another.
 *
 * - 06:00 starts each day; 06:00–22:00 is 320 s (20 s per game hour), then the night transition
 *   22:00 → 06:00 takes 20 s.
 * - One frame adds at most MAX_FRAME_STEP_MS (250 ms), so a stalled frame never jumps ahead.
 * - A hidden tab pauses time explicitly (`pause('hidden')`, GDD 12: "sekme gizlendiğinde oyun
 *   durur"): Phaser 4.2.1 only notes the moment on 'hidden' and does not stop its loop, so the scene
 *   pauses the calendar itself. No offline progress (GDD 13: "oyun kapalıyken zaman durur").
 * - Every 22:00 and every 06:00 is reported exactly once, in order, even when a long debug step
 *   crosses several of them.
 */
export type DayPhase = 'day' | 'night';

export interface WorldTimeSave {
  readonly v: 1;
  readonly day: number;
  /** Real ms since 06:00 of `day`, in [0, CYCLE_MS). */
  readonly cycleMs: number;
}

export class WorldTime {
  private currentDay: number;
  private cycle: number;
  private readonly pauses = new Set<string>();
  private readonly nightListeners = new Set<(day: number) => void>();
  private readonly morningListeners = new Set<(day: number) => void>();

  constructor(
    readonly clock: GameClock,
    start: { day?: number; cycleMs?: number } = {},
  ) {
    const day = start.day ?? 1;
    const cycleMs = start.cycleMs ?? 0;
    if (!Number.isInteger(day) || day < 1) throw new Error(`The first day must be a whole number from 1, got ${day}`);
    if (!Number.isFinite(cycleMs) || cycleMs < 0 || cycleMs >= CYCLE_MS) throw new Error(`Time of day out of range: ${cycleMs}`);
    this.currentDay = day;
    this.cycle = cycleMs;
  }

  get day(): number {
    return this.currentDay;
  }

  /** Real ms since 06:00 of today. */
  get cycleMs(): number {
    return this.cycle;
  }

  get phase(): DayPhase {
    return this.cycle < DAY_PLAY_MS ? 'day' : 'night';
  }

  /** Game minute of the day, 0–1439.999 (06:00 = 360). Continuous. */
  get minuteOfDay(): number {
    if (this.cycle < DAY_PLAY_MS) {
      return DAY_START_MINUTE + (this.cycle / TIME.msPerGameHour) * 60;
    }
    const night = (this.cycle - DAY_PLAY_MS) / TIME.nightTransitionMs;
    return (DAY_END_MINUTE + night * NIGHT_GAME_MINUTES) % MINUTES_PER_DAY;
  }

  /** Whole minutes for the HUD: "HH:MM". */
  get clockText(): string {
    return formatClock(this.minuteOfDay);
  }

  /** New boat trips may start (GDD 3.2: not after 21:00, and not at night). */
  get canLaunchTrips(): boolean {
    return this.phase === 'day' && this.minuteOfDay < LAUNCH_CUTOFF_MINUTE;
  }

  get isPaused(): boolean {
    return this.pauses.size > 0;
  }

  /**
   * Pauses game time for a reason ('hidden' tab; later the daily report and settings, GDD 12).
   * Time runs again only when every reason is lifted.
   */
  pause(reason: string): void {
    this.pauses.add(reason);
  }

  resume(reason: string): void {
    this.pauses.delete(reason);
  }

  /** One frame of play. Capped, so a stalled or hidden tab never jumps ahead. */
  tick(frameDeltaMs: number): void {
    if (this.pauses.size > 0 || !Number.isFinite(frameDeltaMs) || frameDeltaMs <= 0) return;
    this.step(Math.min(frameDeltaMs, MAX_FRAME_STEP_MS));
  }

  /**
   * Moves time forward by an exact amount, uncapped, through every 22:00 and 06:00 on the way.
   * For tests and the dev-only time controls; the game itself only uses tick().
   */
  advanceBy(ms: number): void {
    if (!Number.isFinite(ms) || ms < 0) throw new Error(`Cannot advance time by ${ms} ms`);
    this.step(ms);
  }

  /** 22:00 of `day`: the night transition starts. Once per day. */
  onNight(listener: (day: number) => void): () => void {
    this.nightListeners.add(listener);
    return () => this.nightListeners.delete(listener);
  }

  /** 06:00 of a new `day`. Once per day. */
  onMorning(listener: (day: number) => void): () => void {
    this.morningListeners.add(listener);
    return () => this.morningListeners.delete(listener);
  }

  serialize(): WorldTimeSave {
    return { v: 1, day: this.currentDay, cycleMs: this.cycle };
  }

  private step(ms: number): void {
    let left = ms;
    while (left > 0) {
      const boundary = this.cycle < DAY_PLAY_MS ? DAY_PLAY_MS : CYCLE_MS;
      const toBoundary = boundary - this.cycle;
      if (left < toBoundary) {
        this.clock.advance(left);
        this.cycle += left;
        return;
      }
      this.clock.advance(toBoundary);
      left -= toBoundary;
      if (boundary === DAY_PLAY_MS) {
        this.cycle = DAY_PLAY_MS;
        for (const l of [...this.nightListeners]) l(this.currentDay);
      } else {
        this.cycle = 0;
        this.currentDay++;
        for (const l of [...this.morningListeners]) l(this.currentDay);
      }
    }
  }
}

/** "HH:MM" for a game minute (floored to the whole minute). */
export function formatClock(minuteOfDay: number): string {
  const m = ((Math.floor(minuteOfDay) % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  const hh = Math.floor(m / 60);
  const mm = m % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}
