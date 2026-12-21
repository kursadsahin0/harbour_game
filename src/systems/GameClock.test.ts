import { describe, expect, it } from 'vitest';
import { GameClock, MAX_FRAME_STEP_MS } from './GameClock';

describe('game clock', () => {
  it('moves only when ticked or advanced', () => {
    const c = new GameClock();
    expect(c.now()).toBe(0);
    c.tick(16);
    c.advance(1000);
    expect(c.now()).toBe(1016);
  });

  it('caps a long frame, so a hidden tab never fast-forwards trips', () => {
    const c = new GameClock();
    c.tick(60_000);
    expect(c.now()).toBe(MAX_FRAME_STEP_MS);
  });

  it('ignores invalid frame steps and refuses to go back', () => {
    const c = new GameClock(500);
    c.tick(-20);
    c.tick(Number.NaN);
    expect(c.now()).toBe(500);
    expect(() => c.advance(-1)).toThrow();
    expect(() => new GameClock(-1)).toThrow();
  });
});
