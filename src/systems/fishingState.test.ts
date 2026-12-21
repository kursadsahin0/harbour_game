import { describe, expect, it } from 'vitest';
import { BAMBOO_ROD, FISHING_TIMING, type RodDef } from '../data/fishing';
import { IDLE_FISHING, stepFishing, type FishingEvent, type FishingInput, type FishingState } from './fishingState';
import type { Rng } from './fishRoll';

const FRAME = 16;
const ROD: RodDef = { ...BAMBOO_ROD, waitMinMs: 2000, waitMaxMs: 2000 };
const LOW: Rng = () => 0; // always the first table entry: anchovy
const CAST_OK: FishingInput = { castHeld: true, actionPressed: false, canCast: true, raining: false, dtMs: FRAME };
const RELEASE: FishingInput = { castHeld: false, actionPressed: false, canCast: true, raining: false, dtMs: FRAME };

/** Runs the machine for `ms` of time with a fixed input applied on every frame. */
function run(
  state: FishingState,
  input: Partial<FishingInput>,
  ms: number,
  rng: Rng = LOW,
): { state: FishingState; events: FishingEvent[] } {
  let s = state;
  const events: FishingEvent[] = [];
  const steps = Math.ceil(ms / FRAME);
  for (let i = 0; i < steps; i++) {
    const r = stepFishing(s, { ...CAST_OK, castHeld: false, dtMs: FRAME, ...input }, ROD, rng);
    s = r.state;
    events.push(...r.events);
  }
  return { state: s, events };
}

/** Casts and returns the state once the bobber is out and waiting. */
function cast(): FishingState {
  let s = stepFishing(IDLE_FISHING, CAST_OK, ROD, LOW).state; // charging
  s = stepFishing(s, { ...CAST_OK, castHeld: true }, ROD, LOW).state;
  s = stepFishing(s, RELEASE, ROD, LOW).state; // waiting
  return s;
}

describe('fishing state: casting', () => {
  it('does not start charging without a valid cast spot', () => {
    const r = stepFishing(IDLE_FISHING, { ...CAST_OK, canCast: false }, ROD, LOW);
    expect(r.state.phase).toBe('idle');
  });

  it('starts charging when cast is held on a valid spot', () => {
    const r = stepFishing(IDLE_FISHING, CAST_OK, ROD, LOW);
    expect(r.state.phase).toBe('charging');
  });

  it('casts on release and emits a cast event', () => {
    const charging = stepFishing(IDLE_FISHING, CAST_OK, ROD, LOW).state;
    const r = stepFishing(charging, RELEASE, ROD, LOW);
    expect(r.state.phase).toBe('waiting');
    expect(r.events).toEqual([{ type: 'cast' }]);
  });

  it('does not restart a cast while one is already running', () => {
    const waiting = cast();
    const r = stepFishing(waiting, { ...CAST_OK, castHeld: true, canCast: true }, ROD, LOW);
    expect(r.state.phase).toBe('waiting');
  });

  it('ignores an action press while charging, since it is the cast itself', () => {
    const charging = stepFishing(IDLE_FISHING, CAST_OK, ROD, LOW).state;
    const r = stepFishing(charging, { ...CAST_OK, actionPressed: true }, ROD, LOW);
    expect(r.state.phase).toBe('charging');
    expect(r.events).toEqual([]);
  });
});

describe('fishing state: bite and hook', () => {
  it('bites after the rolled wait, and emits a bite event', () => {
    const r = run(cast(), {}, 2000);
    expect(r.state.phase).toBe('hooked');
    expect(r.events).toContainEqual({ type: 'bite' });
  });

  it('a press during the wait is an early hook that loses the fish', () => {
    const r = run(cast(), { actionPressed: true }, FRAME);
    expect(r.events).toContainEqual({ type: 'hook', grade: 'early' });
    expect(r.events).toContainEqual({ type: 'reel', success: false, catchId: null });
    expect(r.state.phase).toBe('reeling');
    expect(r.state.catchId).toBeNull();
  });

  it('a press right at the bite is a perfect hook that catches a fish', () => {
    const bitten = run(cast(), {}, 2000).state;
    const r = run(bitten, { actionPressed: true }, FRAME);
    expect(r.events).toContainEqual({ type: 'hook', grade: 'perfect' });
    expect(r.state.grade).toBe('perfect');
    expect(r.state.catchId).toBe('anchovy');
  });

  it('a press after the perfect window but inside the good window is a good hook', () => {
    const bitten = run(cast(), {}, 2000).state;
    const advanced = run(bitten, {}, FISHING_TIMING.perfectWindowMs + FRAME).state;
    const r = run(advanced, { actionPressed: true }, FRAME);
    expect(r.state.grade).toBe('good');
    expect(r.state.catchId).not.toBeNull();
  });

  it('no press inside the good window lets the fish go', () => {
    const bitten = run(cast(), {}, 2000).state;
    const r = run(bitten, {}, ROD.goodWindowMs + 2 * FRAME);
    expect(r.events).toContainEqual({ type: 'hook', grade: 'missed' });
    expect(r.state.phase).toBe('reeling');
    expect(r.state.catchId).toBeNull();
  });

  it('once the window has closed, a later press cannot save the catch', () => {
    const bitten = run(cast(), {}, 2000).state;
    const gone = run(bitten, {}, ROD.goodWindowMs + 3 * FRAME).state;
    expect(gone.phase).toBe('reeling');
    expect(gone.grade).toBe('missed');
    expect(gone.catchId).toBeNull();
    const late = stepFishing(gone, { ...CAST_OK, castHeld: false, actionPressed: true }, ROD, LOW);
    expect(late.state.catchId).toBeNull();
    expect(late.events.some((e) => e.type === 'hook' && e.grade !== 'missed')).toBe(false);
  });
});

describe('fishing state: reel and result', () => {
  it('a successful catch finishes with the species after the reel time', () => {
    const bitten = run(cast(), {}, 2000).state;
    const hooked = run(bitten, { actionPressed: true }, FRAME);
    const done = run(hooked.state, {}, FISHING_TIMING.reelMs + FRAME);
    expect(done.state.phase).toBe('idle');
    expect(done.events.find((e) => e.type === 'finish')).toEqual({
      type: 'finish',
      result: { success: true, grade: 'perfect', catchId: 'anchovy' },
    });
  });

  it('a lost fish finishes with success false', () => {
    const bitten = run(cast(), {}, 2000).state;
    const missed = run(bitten, {}, ROD.goodWindowMs + 2 * FRAME);
    const done = run(missed.state, {}, FISHING_TIMING.reelMs + FRAME);
    expect(done.events.find((e) => e.type === 'finish')).toEqual({
      type: 'finish',
      result: { success: false, grade: 'missed', catchId: null },
    });
  });

  it('returns to idle, so the player can cast again', () => {
    const reeling = run(run(cast(), {}, 2000).state, { actionPressed: true }, FRAME).state;
    expect(reeling.phase).toBe('reeling');
    expect(run(reeling, {}, FISHING_TIMING.reelMs + FRAME).state).toEqual(IDLE_FISHING);
  });

  it('never completes while the reel timer has not run out', () => {
    const reeling = run(run(cast(), {}, 2000).state, { actionPressed: true }, FRAME).state;
    const partial = run(reeling, {}, FISHING_TIMING.reelMs / 2);
    expect(partial.state.phase).toBe('reeling');
    expect(partial.events.some((e) => e.type === 'finish')).toBe(false);
  });
});

describe('fishing state: movement does not interfere', () => {
  it('stays busy from the cast until the result, so the caller can lock movement', () => {
    let s = cast();
    let frames = 0;
    while (s.phase !== 'idle' && frames < 1000) {
      expect(s.phase).not.toBe('idle');
      s = run(s, {}, FRAME).state;
      frames++;
    }
    expect(s.phase).toBe('idle');
    expect(frames).toBeLessThan(1000);
  });
});

describe('rod wait roll', () => {
  it('uses the rod wait range at both ends', () => {
    const rod: RodDef = { ...BAMBOO_ROD };
    const charging = { ...IDLE_FISHING, phase: 'charging' as const };
    const low = stepFishing(charging, RELEASE, rod, () => 0).state.waitMs;
    const high = stepFishing(charging, RELEASE, rod, () => 0.999999).state.waitMs;
    expect(low).toBeCloseTo(rod.waitMinMs, 6);
    expect(high).toBeLessThanOrEqual(rod.waitMaxMs);
    expect(high).toBeGreaterThan(rod.waitMaxMs - 1);
  });
});
