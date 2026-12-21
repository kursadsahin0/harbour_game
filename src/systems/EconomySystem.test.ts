import { describe, expect, it } from 'vitest';
import { EconomySystem, type BalanceChange } from './EconomySystem';

describe('EconomySystem', () => {
  it('starts with the GDD starting capital of 150 ₵', () => {
    expect(new EconomySystem().balance).toBe(150);
  });

  it('adds and spends coins', () => {
    const w = new EconomySystem();
    expect(w.add(40)).toEqual({ ok: true, balance: 190 });
    expect(w.spend(90)).toEqual({ ok: true, balance: 100 });
    expect(w.balance).toBe(100);
  });

  it('refuses to spend more than the balance and changes nothing', () => {
    const w = new EconomySystem(50);
    expect(w.spend(51)).toEqual({ ok: false, reason: 'insufficient-funds', balance: 50 });
    expect(w.balance).toBe(50);
    expect(w.spend(50)).toEqual({ ok: true, balance: 0 });
    expect(w.spend(1).ok).toBe(false);
    expect(w.balance).toBe(0);
  });

  it('refuses zero, negative, fractional and non-finite amounts', () => {
    const w = new EconomySystem();
    for (const bad of [0, -5, 2.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(w.add(bad)).toEqual({ ok: false, reason: 'invalid-amount', balance: 150 });
      expect(w.spend(bad)).toEqual({ ok: false, reason: 'invalid-amount', balance: 150 });
    }
    expect(w.canAfford(-1)).toBe(false);
    expect(w.canAfford(150)).toBe(true);
    expect(w.canAfford(151)).toBe(false);
  });

  it('refuses a negative starting balance', () => {
    expect(() => new EconomySystem(-1)).toThrow();
  });

  it('never goes negative over many random operations', () => {
    let seed = 7;
    const rand = (): number => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const w = new EconomySystem();
    let shadow = 150;
    for (let i = 0; i < 5000; i++) {
      const amount = Math.floor(rand() * 120) - 10;
      if (rand() < 0.5) {
        if (w.add(amount).ok) shadow += amount;
      } else if (w.spend(amount).ok) {
        shadow -= amount;
      }
      expect(w.balance).toBeGreaterThanOrEqual(0);
      expect(w.balance).toBe(shadow);
    }
  });

  it('tells listeners about every change, and only real changes', () => {
    const w = new EconomySystem();
    const seen: BalanceChange[] = [];
    const off = w.onChange((c) => seen.push(c));
    w.add(10);
    w.spend(500);
    w.spend(20);
    expect(seen).toEqual([
      { balance: 160, delta: 10 },
      { balance: 140, delta: -20 },
    ]);
    off();
    w.add(1);
    expect(seen).toHaveLength(2);
  });
});
