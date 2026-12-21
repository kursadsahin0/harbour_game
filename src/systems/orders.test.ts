import { describe, expect, it } from 'vitest';
import { EconomySystem } from './EconomySystem';
import { FishInventory } from './FishInventory';
import { deliverOrder, orderReward, validateOrder, type Order } from './orders';

const sardines: Order = { id: 'o1', merchant: 'Köy Lokantası', lines: [{ speciesId: 'sardine', quantity: 60 }], premium: 1.2, daysLeft: 3 };

describe('order rules (GDD 8.1)', () => {
  it('pays Σ(base × amount) × premium, as in the GDD example (60 × Sardalya × 4 × 1.20 = 288)', () => {
    expect(orderReward(sardines)).toBe(288);
  });

  it('accepts orders inside the GDD rules and refuses the rest', () => {
    expect(validateOrder(sardines)).toBeNull();
    expect(validateOrder({ ...sardines, premium: 1.1 })).not.toBeNull();
    expect(validateOrder({ ...sardines, premium: 1.6 })).not.toBeNull();
    expect(validateOrder({ ...sardines, daysLeft: 4 })).not.toBeNull();
    expect(validateOrder({ ...sardines, lines: [] })).not.toBeNull();
    expect(validateOrder({ ...sardines, lines: [{ speciesId: 'shark', quantity: 1 }] })).not.toBeNull();
    expect(
      validateOrder({
        ...sardines,
        lines: [
          { speciesId: 'sardine', quantity: 1 },
          { speciesId: 'anchovy', quantity: 1 },
          { speciesId: 'red-mullet', quantity: 1 },
        ],
      }),
    ).not.toBeNull();
  });

  it('delivers in full and pays, never partially', () => {
    const inv = new FishInventory(100);
    const wallet = new EconomySystem();
    inv.add('sardine', 59);
    expect(deliverOrder(sardines, inv, wallet)).toEqual({ ok: false, reason: 'not-enough-fish' });
    expect(inv.count('sardine')).toBe(59);
    expect(wallet.balance).toBe(150);

    inv.add('sardine', 5);
    expect(deliverOrder(sardines, inv, wallet)).toEqual({ ok: true, earned: 288, balance: 438 });
    expect(inv.count('sardine')).toBe(4);
  });
});
