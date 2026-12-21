/**
 * Game time for timed systems such as boat trips. Pure TypeScript.
 *
 * Systems read time only through `Clock`, never from `Date` or Phaser, so tests can drive time
 * by hand and a later day/night system can take over: it only has to provide `now()`, or call
 * `advance()` for the night skip (GDD 3.2), where trips at sea finish at once.
 *
 * Time moves only while the game runs. The harbor scene ticks the clock with each frame's
 * delta, and a single step is capped, so a stalled or hidden tab never fast-forwards trips.
 * There are no offline earnings.
 */
export interface Clock {
  /** Game time in milliseconds since the session started. */
  now(): number;
}

/** Longest step one frame may add. Longer gaps (tab hidden, debugger) count as this much. */
export const MAX_FRAME_STEP_MS = 250;

export class GameClock implements Clock {
  private time = 0;

  constructor(start = 0) {
    if (!Number.isFinite(start) || start < 0) {
      throw new Error(`Clock start must be a non-negative number, got ${start}`);
    }
    this.time = start;
  }

  now(): number {
    return this.time;
  }

  /** One frame of play. Negative, invalid or huge steps are ignored or capped. */
  tick(frameDeltaMs: number): void {
    if (!Number.isFinite(frameDeltaMs) || frameDeltaMs <= 0) {
      return;
    }
    this.time += Math.min(frameDeltaMs, MAX_FRAME_STEP_MS);
  }

  /** Moves time forward by an exact amount, uncapped. For tests and a future night skip. */
  advance(ms: number): void {
    if (!Number.isFinite(ms) || ms < 0) {
      throw new Error(`Cannot advance the clock by ${ms} ms`);
    }
    this.time += ms;
  }
}
