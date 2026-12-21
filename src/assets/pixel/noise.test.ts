import { describe, expect, it } from 'vitest';
import { ditheredBand, hash2, seededRandom, tileableNoise } from './noise';

describe('seededRandom', () => {
  it('is deterministic for the same seed and stays in [0, 1)', () => {
    const a = seededRandom(42);
    const b = seededRandom(42);
    for (let i = 0; i < 100; i++) {
      const v = a();
      expect(v).toBe(b());
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });
});

describe('hash2', () => {
  it('returns values in [0, 1) that depend on the seed', () => {
    expect(hash2(3, 7, 1)).toBe(hash2(3, 7, 1));
    expect(hash2(3, 7, 1)).not.toBe(hash2(3, 7, 2));
    expect(hash2(-5, 9, 1)).toBeGreaterThanOrEqual(0);
    expect(hash2(-5, 9, 1)).toBeLessThan(1);
  });
});

describe('tileableNoise', () => {
  it('repeats exactly after one period, so tiles join without seams', () => {
    // period 4 cells of 8 px = 32 px tile
    expect(tileableNoise(5, 9, 4, 8, 7)).toBeCloseTo(tileableNoise(5 + 32, 9, 4, 8, 7), 10);
    expect(tileableNoise(31, 3, 4, 8, 7)).toBeCloseTo(tileableNoise(31 - 32, 3, 4, 8, 7), 10);
  });
});

describe('ditheredBand', () => {
  it('always returns a valid band index', () => {
    for (let x = 0; x < 8; x++) {
      for (let y = 0; y < 8; y++) {
        for (const v of [-1, 0, 0.3, 0.999, 1, 2]) {
          const band = ditheredBand(v, 5, x, y);
          expect(band).toBeGreaterThanOrEqual(0);
          expect(band).toBeLessThanOrEqual(4);
        }
      }
    }
  });

  it('keeps extreme values in the extreme bands', () => {
    expect(ditheredBand(0, 5, 0, 0)).toBe(0);
    expect(ditheredBand(0.999, 5, 0, 0)).toBe(4);
  });
});
