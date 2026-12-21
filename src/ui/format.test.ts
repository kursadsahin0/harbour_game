import { describe, expect, it } from 'vitest';
import { formatCoins, formatMultiplier, formatPrice } from './format';

describe('Turkish number formatting', () => {
  it('groups thousands with dots', () => {
    expect(formatCoins(0)).toBe('0');
    expect(formatCoins(150)).toBe('150');
    expect(formatCoins(1054)).toBe('1.054');
    expect(formatCoins(10584)).toBe('10.584');
    expect(formatCoins(250000)).toBe('250.000');
  });

  it('shows prices with one decimal and a comma', () => {
    expect(formatPrice(1.8)).toBe('1,8');
    expect(formatPrice(3)).toBe('3,0');
    expect(formatPrice(3.9)).toBe('3,9');
  });

  it('shows multipliers with two decimals', () => {
    expect(formatMultiplier(0.6)).toBe('×0,60');
    expect(formatMultiplier(1.3)).toBe('×1,30');
  });
});
