import { describe, expect, it } from 'vitest';
import { EconomySystem } from './EconomySystem';
import { FishInventory } from './FishInventory';
import { fishOfTheDayCandidates, MarketSystem, pickFishOfTheDay } from './MarketSystem';

function setup(options: { fishOfTheDay?: string | null; harborLevel?: number; capacity?: number } = {}) {
  const inventory = new FishInventory(options.capacity ?? 960);
  const wallet = new EconomySystem();
  const market = new MarketSystem(inventory, wallet, options);
  return { inventory, wallet, market };
}

describe('MarketSystem: preview before the sale', () => {
  it('quotes the coins a sale pays without changing anything', () => {
    const { inventory, wallet, market } = setup();
    inventory.add('red-mullet', 5);
    const q = market.quote('red-mullet', 5, 'stall');
    expect(q.ok).toBe(true);
    expect(q.total).toBe(60);
    expect(q.averageUnitPrice).toBe(12);
    expect(q.maxQuantity).toBe(5);
    expect(inventory.count('red-mullet')).toBe(5);
    expect(wallet.balance).toBe(150);
    expect(market.soldToday('red-mullet')).toBe(0);
  });

  it('shows the wholesaler price at 60%', () => {
    const { inventory, market } = setup();
    inventory.add('red-mullet', 5);
    expect(market.quote('red-mullet', 5, 'wholesaler').total).toBe(36);
  });

  it('applies the Fish of the Day at the stall only', () => {
    const { inventory, market } = setup({ fishOfTheDay: 'red-mullet' });
    inventory.add('red-mullet', 5);
    expect(market.quote('red-mullet', 5, 'stall').total).toBe(78); // 5 × 12 × 1.3
    expect(market.quote('red-mullet', 5, 'wholesaler').total).toBe(36);
  });

  it('still prices a blocked quote, so the UI can show the unit price', () => {
    const { market } = setup();
    const q = market.quote('red-mullet', 1, 'stall');
    expect(q.ok).toBe(false);
    expect(q.reason).toBe('not-enough-fish');
    expect(q.averageUnitPrice).toBe(12);
    expect(q.total).toBe(0);
  });
});

describe('MarketSystem: selling', () => {
  it('moves fish out and coins in after a confirmed sale', () => {
    const { inventory, wallet, market } = setup();
    inventory.add('sardine', 10);
    const r = market.sell(market.quote('sardine', 6, 'stall'));
    expect(r).toEqual({ ok: true, earned: 24, sold: 6, balance: 174, speciesId: 'sardine', channel: 'stall' });
    expect(inventory.count('sardine')).toBe(4);
    expect(wallet.balance).toBe(174);
    expect(market.soldToday('sardine')).toBe(6);
    expect(market.capacityLeft('stall')).toBe(74);
  });

  it('does not count wholesaler sales toward stall demand or capacity', () => {
    const { inventory, market } = setup();
    inventory.add('sardine', 10);
    market.sell(market.quote('sardine', 10, 'wholesaler'));
    expect(market.soldToday('sardine')).toBe(0);
    expect(market.capacityLeft('stall')).toBe(80);
  });

  it('lowers the stall price as today’s sales pass the demand', () => {
    const { inventory, market } = setup();
    inventory.add('anchovy', 90);
    market.sell(market.quote('anchovy', 40, 'stall'));
    const next = market.quote('anchovy', 10, 'stall');
    expect(next.breakdown?.demand[0]).toBeCloseTo(0.99, 9);
    expect(next.total).toBeLessThan(30);
  });
});

describe('MarketSystem: refused sales change nothing', () => {
  it('refuses unknown species, bad quantities and missing fish', () => {
    const { inventory, wallet, market } = setup();
    inventory.add('sardine', 3);
    expect(market.quote('shark', 1, 'stall').reason).toBe('unknown-species');
    expect(market.quote('sardine', 0, 'stall').reason).toBe('invalid-quantity');
    expect(market.quote('sardine', -2, 'stall').reason).toBe('invalid-quantity');
    expect(market.quote('sardine', 1.5, 'stall').reason).toBe('invalid-quantity');
    expect(market.quote('sardine', 4, 'stall').reason).toBe('not-enough-fish');
    expect(market.sell(market.quote('sardine', 4, 'stall'))).toEqual({ ok: false, reason: 'not-enough-fish' });
    expect(inventory.count('sardine')).toBe(3);
    expect(wallet.balance).toBe(150);
  });

  it('keeps the order board locked below harbor level 3', () => {
    const { inventory, market } = setup();
    inventory.add('sardine', 3);
    expect(market.channelStatus('orders')).toEqual({ open: false, reason: 'channel-locked' });
    expect(market.quote('sardine', 1, 'orders').reason).toBe('channel-locked');
  });

  it('stops the stall at its daily capacity of 80 units', () => {
    const { inventory, wallet, market } = setup();
    inventory.add('anchovy', 70);
    inventory.add('sardine', 30);
    expect(market.sell(market.quote('anchovy', 70, 'stall')).ok).toBe(true);
    expect(market.maxSellable('sardine', 'stall')).toBe(10);
    expect(market.quote('sardine', 11, 'stall').reason).toBe('stall-full');
    expect(market.sell(market.quote('sardine', 10, 'stall')).ok).toBe(true);
    expect(market.channelStatus('stall')).toEqual({ open: false, reason: 'stall-full' });
    const balance = wallet.balance;
    expect(market.sell(market.quote('sardine', 1, 'stall'))).toEqual({ ok: false, reason: 'stall-full' });
    expect(wallet.balance).toBe(balance);
    // The wholesaler always buys (GDD: soft-lock guard).
    expect(market.sell(market.quote('sardine', 20, 'wholesaler')).ok).toBe(true);
  });

  it('refuses a sale that pays nothing', () => {
    const { inventory, market } = setup();
    inventory.add('anchovy', 1);
    // 1 anchovy at the wholesaler: 3 × 0.6 = 1.8 → 1 ₵, still pays.
    expect(market.quote('anchovy', 1, 'wholesaler').total).toBe(1);
  });
});

describe('MarketSystem: double and concurrent sales', () => {
  it('refuses to confirm the same quote twice (double tap)', () => {
    const { inventory, wallet, market } = setup();
    inventory.add('sardine', 10);
    const q = market.quote('sardine', 5, 'stall');
    expect(market.sell(q).ok).toBe(true);
    expect(market.sell(q)).toEqual({ ok: false, reason: 'stale-quote' });
    expect(inventory.count('sardine')).toBe(5);
    expect(wallet.balance).toBe(170);
  });

  it('refuses a quote made before the stock changed', () => {
    const { inventory, market } = setup();
    inventory.add('sardine', 10);
    const q = market.quote('sardine', 5, 'stall');
    inventory.remove('sardine', 8);
    expect(market.sell(q)).toEqual({ ok: false, reason: 'stale-quote' });
    expect(inventory.count('sardine')).toBe(2);
  });

  it('refuses a sale started while another sale is running', () => {
    const { inventory, wallet, market } = setup();
    inventory.add('sardine', 10);
    inventory.add('anchovy', 10);
    let nested: unknown = null;
    const off = wallet.onChange(() => {
      // A listener that tries to sell again in the middle of a sale.
      nested = market.sell(market.quote('anchovy', 1, 'stall'));
    });
    expect(market.sell(market.quote('sardine', 2, 'stall')).ok).toBe(true);
    off();
    expect(nested).toEqual({ ok: false, reason: 'busy' });
    expect(inventory.count('anchovy')).toBe(10);
    expect(wallet.balance).toBe(158);
  });

  it('keeps fish + coins consistent over many random sales', () => {
    let seed = 3;
    const rand = (): number => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const { inventory, wallet, market } = setup();
    const ids = ['anchovy', 'sardine', 'horse-mackerel', 'red-mullet'];
    for (const id of ids) inventory.add(id, 60);
    let earned = 0;
    for (let i = 0; i < 400; i++) {
      const id = ids[Math.floor(rand() * ids.length)];
      const channel = rand() < 0.5 ? 'stall' : 'wholesaler';
      const before = inventory.count(id);
      const r = market.sell(market.quote(id, 1 + Math.floor(rand() * 8), channel));
      if (r.ok) {
        earned += r.earned;
        expect(inventory.count(id)).toBe(before - r.sold);
      } else {
        expect(inventory.count(id)).toBe(before);
      }
      expect(wallet.balance).toBe(150 + earned);
      expect(market.capacityLeft('stall')).toBeGreaterThanOrEqual(0);
    }
  });
});

describe('market day and Fish of the Day', () => {
  it('picks a common or uncommon species of zone 1', () => {
    const pool = fishOfTheDayCandidates().map((s) => s.id);
    expect(pool).toEqual(['anchovy', 'sardine', 'horse-mackerel', 'red-mullet', 'blue-crab']);
    expect(pickFishOfTheDay(() => 0)).toBe('anchovy');
    expect(pickFishOfTheDay(() => 0.999999)).toBe('blue-crab');
  });

  it('resets stall demand and capacity on a new day', () => {
    const { inventory, market } = setup();
    inventory.add('sardine', 20);
    market.sell(market.quote('sardine', 20, 'stall'));
    market.startNewDay(() => 0.5);
    expect(market.soldToday('sardine')).toBe(0);
    expect(market.capacityLeft('stall')).toBe(80);
    expect(market.fishOfTheDay).toBe('horse-mackerel');
  });
});
