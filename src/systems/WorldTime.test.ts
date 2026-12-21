import { describe, expect, it } from 'vitest';
import { CYCLE_MS, DAY_PLAY_MS, TIME } from '../data/time';
import { GameClock, MAX_FRAME_STEP_MS } from './GameClock';
import { formatClock, WorldTime } from './WorldTime';

function make(start?: { day?: number; cycleMs?: number }) {
  const clock = new GameClock();
  const time = new WorldTime(clock, start);
  const mornings: number[] = [];
  const nights: number[] = [];
  time.onMorning((d) => mornings.push(d));
  time.onNight((d) => nights.push(d));
  return { clock, time, mornings, nights };
}

/** Plays `ms` in frames of `frame` ms, like the harbor scene does. */
function play(time: WorldTime, ms: number, frame = 1000 / 60): void {
  let left = ms;
  while (left > 1e-9) {
    const d = Math.min(frame, left);
    time.tick(d);
    left -= d;
  }
}

describe('game time constants (GDD 02 §3.2)', () => {
  it('20 s per game hour, 06:00–22:00 is 320 s, the whole cycle with the 20 s night is 340 s', () => {
    expect(TIME.msPerGameHour).toBe(20_000);
    expect(DAY_PLAY_MS).toBe(320_000);
    expect(TIME.nightTransitionMs).toBe(20_000);
    expect(CYCLE_MS).toBe(340_000);
  });
});

describe('WorldTime', () => {
  it('starts on day 1 at 06:00, in the day phase', () => {
    const { time } = make();
    expect(time.day).toBe(1);
    expect(time.clockText).toBe('06:00');
    expect(time.minuteOfDay).toBe(360);
    expect(time.phase).toBe('day');
  });

  it('one game hour every 20 real seconds, minutes in between', () => {
    const { time } = make();
    play(time, 20_000);
    expect(time.clockText).toBe('07:00');
    play(time, 10_000);
    expect(time.clockText).toBe('07:30');
    play(time, 1000 / 3); // one game minute = 1/3 s
    expect(time.clockText).toBe('07:31');
    expect(formatClock(359.99)).toBe('05:59');
    expect(formatClock(1439.5)).toBe('23:59');
    expect(formatClock(1440)).toBe('00:00');
  });

  it('runs continuously and independently of the frame rate', () => {
    const a = make();
    const b = make();
    play(a.time, 95_000, 1000 / 144);
    play(b.time, 95_000, 1000 / 30);
    expect(a.time.cycleMs).toBeCloseTo(b.time.cycleMs, 6);
    expect(a.clock.now()).toBeCloseTo(b.clock.now(), 6);
    expect(a.time.clockText).toBe(b.time.clockText);
  });

  it('22:00 after 320 s starts the night once, then 06:00 of day 2 after 340 s', () => {
    const { time, mornings, nights } = make();
    play(time, 320_000);
    expect(time.clockText).toBe('22:00');
    expect(time.phase).toBe('night');
    expect(nights).toEqual([1]);
    play(time, 10_000);
    expect(time.clockText).toBe('02:00'); // 8 game hours in 20 s
    play(time, 10_000);
    expect(time.day).toBe(2);
    expect(time.clockText).toBe('06:00');
    expect(time.phase).toBe('day');
    expect(mornings).toEqual([2]);
    expect(nights).toEqual([1]);
  });

  it('moves the shared clock by exactly the same real time', () => {
    const { time, clock } = make();
    play(time, 123_456);
    expect(clock.now()).toBeCloseTo(123_456, 6);
  });

  it('caps a large frame delta: no day is skipped and nothing fires twice', () => {
    const { time, clock, mornings } = make({ cycleMs: CYCLE_MS - 100 });
    time.tick(60_000); // a tab coming back after a minute
    expect(clock.now()).toBe(MAX_FRAME_STEP_MS);
    expect(mornings).toEqual([2]);
    time.tick(10 * CYCLE_MS);
    expect(mornings).toEqual([2]);
    expect(time.day).toBe(2);
  });

  it('a long exact step crosses every 22:00 and 06:00 once, in order', () => {
    const { time, mornings, nights } = make();
    time.advanceBy(3 * CYCLE_MS + 1000);
    expect(nights).toEqual([1, 2, 3]);
    expect(mornings).toEqual([2, 3, 4]);
    expect(time.day).toBe(4);
    expect(time.clockText).toBe('06:03');
  });

  it('pause stops time; resume goes on from the same moment; every reason must be lifted', () => {
    const { time, clock } = make();
    play(time, 5000);
    time.pause('report');
    time.pause('hidden');
    play(time, 60_000);
    expect(clock.now()).toBeCloseTo(5000, 6);
    expect(time.isPaused).toBe(true);
    time.resume('hidden');
    play(time, 1000);
    expect(clock.now()).toBeCloseTo(5000, 6);
    time.resume('report');
    play(time, 5000);
    expect(clock.now()).toBeCloseTo(10_000, 6);
    expect(time.clockText).toBe('06:30');
  });

  it('a hidden tab adds no time, even if frames keep coming; the first long frame back is capped', () => {
    const { time, clock } = make();
    play(time, 1000);
    time.pause('hidden');
    play(time, 600_000); // frames while hidden (some browsers keep a slow loop)
    expect(clock.now()).toBeCloseTo(1000, 6);
    time.resume('hidden');
    time.tick(600_000); // the first frame back after 10 minutes
    expect(clock.now()).toBeCloseTo(1000 + MAX_FRAME_STEP_MS, 6);
  });

  it('ignores zero, negative and invalid frame deltas', () => {
    const { time, clock } = make();
    for (const d of [0, -16, Number.NaN, Number.POSITIVE_INFINITY]) time.tick(d);
    expect(clock.now()).toBe(0);
    expect(() => time.advanceBy(-1)).toThrow();
  });

  it('allows new trips until 21:00, not after and not at night', () => {
    const { time } = make();
    play(time, 299_900); // 20:59:42
    expect(time.clockText).toBe('20:59');
    expect(time.canLaunchTrips).toBe(true);
    play(time, 200);
    expect(time.clockText).toBe('21:00');
    expect(time.canLaunchTrips).toBe(false);
    play(time, 30_000);
    expect(time.phase).toBe('night');
    expect(time.canLaunchTrips).toBe(false);
    play(time, 20_000);
    expect(time.canLaunchTrips).toBe(true);
  });

  it('serializes to plain data and starts again from it', () => {
    const { time } = make();
    play(time, 123_000);
    const save = JSON.parse(JSON.stringify(time.serialize()));
    expect(save).toEqual({ v: 1, day: 1, cycleMs: expect.closeTo(123_000, 6) });
    const again = new WorldTime(new GameClock(), save);
    expect(again.clockText).toBe(time.clockText);
    expect(() => new WorldTime(new GameClock(), { cycleMs: CYCLE_MS })).toThrow();
    expect(() => new WorldTime(new GameClock(), { day: 0 })).toThrow();
  });
});
