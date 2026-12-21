import { describe, expect, it } from 'vitest';
import {
  clampQuantity,
  cycleSpecies,
  INITIAL_SALE_FORM,
  reconcile,
  selectChannel,
  selectSpecies,
  setMaxQuantity,
  stepQuantity,
} from './saleForm';

const max = (id: string): number => ({ anchovy: 18, sardine: 4 })[id] ?? 0;

describe('sale form', () => {
  it('starts on the stall and picks the first species in stock', () => {
    const f = reconcile(INITIAL_SALE_FORM, ['anchovy', 'sardine'], max);
    expect(f).toEqual({ channel: 'stall', speciesId: 'anchovy', quantity: 1 });
  });

  it('has no species when the depot is empty', () => {
    expect(reconcile(INITIAL_SALE_FORM, [], max).speciesId).toBeNull();
  });

  it('keeps the quantity between 1 and what can be sold', () => {
    expect(clampQuantity(0, 5)).toBe(1);
    expect(clampQuantity(9, 5)).toBe(5);
    expect(clampQuantity(3, 0)).toBe(1);
    expect(clampQuantity(Number.NaN, 5)).toBe(1);
    const f = { channel: 'stall' as const, speciesId: 'sardine', quantity: 1 };
    expect(stepQuantity(f, 10, 4).quantity).toBe(4);
    expect(stepQuantity(f, -3, 4).quantity).toBe(1);
    expect(setMaxQuantity(f, 4).quantity).toBe(4);
  });

  it('moves to another species when the chosen one sells out', () => {
    const f = { channel: 'stall' as const, speciesId: 'sardine', quantity: 4 };
    expect(reconcile(f, ['anchovy'], max)).toEqual({ channel: 'stall', speciesId: 'anchovy', quantity: 1 });
  });

  it('lowers the quantity when less can be sold now', () => {
    const f = { channel: 'stall' as const, speciesId: 'anchovy', quantity: 30 };
    expect(reconcile(f, ['anchovy'], max).quantity).toBe(18);
  });

  it('resets the quantity when another species is chosen, and keeps the channel', () => {
    const f = selectChannel({ channel: 'stall', speciesId: 'anchovy', quantity: 7 }, 'wholesaler');
    expect(selectSpecies(f, 'sardine')).toEqual({ channel: 'wholesaler', speciesId: 'sardine', quantity: 1 });
    expect(selectSpecies(f, 'anchovy')).toBe(f);
  });

  it('cycles species with the arrow keys, wrapping around', () => {
    const f = { channel: 'stall' as const, speciesId: 'sardine', quantity: 1 };
    expect(cycleSpecies(f, ['anchovy', 'sardine'], 1).speciesId).toBe('anchovy');
    expect(cycleSpecies(f, ['anchovy', 'sardine'], -1).speciesId).toBe('anchovy');
    expect(cycleSpecies(f, [], 1)).toBe(f);
  });
});
