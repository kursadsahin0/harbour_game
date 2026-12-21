import { describe, expect, it } from 'vitest';
import { checkCast, castTarget, HARBOR_CAST_PROBE, type CastProbe } from './castRules';

const RIGHT = { x: 1, y: 0 };
const LEFT = { x: -1, y: 0 };
const DOWN = { x: 0, y: 1 };

/** Probe for a tiny fake map: deck on x 0..1, water everywhere else, spot = x 2 only. */
const FAKE: CastProbe = {
  isDeck: (tx) => tx >= 0 && tx <= 1,
  isWater: (tx) => tx >= 2,
  inSpot: (tx) => tx === 2,
};

describe('castTarget', () => {
  it('lands about the cast distance away, in the facing direction', () => {
    const t = castTarget({ tx: 5, ty: 5 }, DOWN);
    expect(Math.hypot(t.tx - 5, t.ty - 5)).toBeCloseTo(1.2, 6);
    expect(t.tx).toBeGreaterThan(5);
    expect(t.ty).toBeGreaterThan(5);
  });

  it('lands screen-right as tile +x and -y', () => {
    const t = castTarget({ tx: 5, ty: 5 }, RIGHT);
    expect(t.tx).toBeGreaterThan(5);
    expect(t.ty).toBeLessThan(5);
  });
});

describe('checkCast with the fake map', () => {
  it('allows a cast from the deck toward water in the spot', () => {
    expect(checkCast({ tx: 1.5, ty: 3.5 }, RIGHT, FAKE).ok).toBe(true);
  });

  it('blocks a cast when facing the deck instead of the water', () => {
    expect(checkCast({ tx: 1.5, ty: 3.5 }, LEFT, FAKE).ok).toBe(false);
  });

  it('blocks a cast from land, which is not a pier edge', () => {
    expect(checkCast({ tx: -3.5, ty: 3.5 }, RIGHT, FAKE).ok).toBe(false);
  });

  it('blocks a cast that lands on water outside the spot', () => {
    const outsideSpot: CastProbe = { ...FAKE, inSpot: () => false };
    expect(checkCast({ tx: 1.5, ty: 3.5 }, RIGHT, outsideSpot).ok).toBe(false);
  });
});

describe('checkCast on the real harbor layout', () => {
  it('allows casting from the inner edge of the east jetty, facing right into the spot', () => {
    // Jetty 1 covers tx 12..14, ty 13..24. The spot is tx 15..17, ty 15..19.
    expect(checkCast({ tx: 14.5, ty: 17.5 }, RIGHT, HARBOR_CAST_PROBE).ok).toBe(true);
  });

  it('allows casting down from the north end of jetty 1 into the spot', () => {
    expect(checkCast({ tx: 14.5, ty: 14.5 }, DOWN, HARBOR_CAST_PROBE).ok).toBe(true);
  });

  it('blocks facing away from the water on the jetty', () => {
    expect(checkCast({ tx: 14.5, ty: 17.5 }, LEFT, HARBOR_CAST_PROBE).ok).toBe(false);
  });

  it('blocks casting from the main pier, which lands outside the designated spot', () => {
    expect(checkCast({ tx: 14.5, ty: 12.5 }, DOWN, HARBOR_CAST_PROBE).ok).toBe(false);
  });

  it('blocks casting from land', () => {
    expect(checkCast({ tx: 2.5, ty: 2.5 }, RIGHT, HARBOR_CAST_PROBE).ok).toBe(false);
  });

  it('blocks casting from open water', () => {
    expect(checkCast({ tx: 16.5, ty: 15.5 }, RIGHT, HARBOR_CAST_PROBE).ok).toBe(false);
  });
});
