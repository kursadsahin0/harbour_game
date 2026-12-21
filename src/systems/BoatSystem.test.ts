import { describe, expect, it } from 'vitest';
import { BoatSystem, isAvailable } from './BoatSystem';
import { EconomySystem } from './EconomySystem';
import { FishInventory } from './FishInventory';

const trip = { regionId: 'z1' as const, startedAt: 0, returnsAt: 75_000, unloadEndsAt: 80_000, fuelPaid: 0 };

function buy(boats: BoatSystem, wallet: EconomySystem, type: 'rowboat' | 'motorSkiff' | 'trawler' = 'rowboat') {
  return boats.buy(boats.quotePurchase(type, wallet.balance), wallet);
}

describe('buying boats', () => {
  it('buys a rowboat for 350 ₵ and docks it at the first berth', () => {
    const boats = new BoatSystem();
    const wallet = new EconomySystem(400);
    const quote = boats.quotePurchase('rowboat', wallet.balance);
    expect(quote).toMatchObject({ ok: true, price: 350, reason: null });
    const result = buy(boats, wallet);
    expect(result.ok).toBe(true);
    expect(wallet.balance).toBe(50);
    expect(boats.boats).toHaveLength(1);
    expect(boats.boats[0]).toMatchObject({ typeId: 'rowboat', name: 'Kayık 1', berth: 0, status: 'docked', trip: null });
    expect(boats.freeBerths).toBe(1);
  });

  it('refuses with too little money and changes nothing', () => {
    const boats = new BoatSystem();
    const wallet = new EconomySystem(150);
    expect(boats.quotePurchase('rowboat', wallet.balance)).toMatchObject({ ok: false, reason: 'insufficient-funds' });
    expect(buy(boats, wallet)).toEqual({ ok: false, reason: 'insufficient-funds' });
    expect(wallet.balance).toBe(150);
    expect(boats.boats).toHaveLength(0);
  });

  it('buys once on a double tap: the second confirm uses a stale quote', () => {
    const boats = new BoatSystem();
    const wallet = new EconomySystem(1000);
    const quote = boats.quotePurchase('rowboat', wallet.balance);
    expect(boats.buy(quote, wallet).ok).toBe(true);
    expect(boats.buy(quote, wallet)).toEqual({ ok: false, reason: 'stale-quote' });
    expect(boats.boats).toHaveLength(1);
    expect(wallet.balance).toBe(650);
  });

  it('allows a second rowboat on the second berth, then the pier is full', () => {
    const boats = new BoatSystem();
    const wallet = new EconomySystem(2000);
    expect(buy(boats, wallet).ok).toBe(true);
    expect(buy(boats, wallet).ok).toBe(true);
    expect(boats.boats.map((b) => [b.name, b.berth])).toEqual([['Kayık 1', 0], ['Kayık 2', 1]]);
    expect(buy(boats, wallet)).toEqual({ ok: false, reason: 'no-berth' });
    expect(wallet.balance).toBe(1300);
  });

  it('keeps the Motor Skiff and Trawler locked below their harbor levels', () => {
    const boats = new BoatSystem();
    const wallet = new EconomySystem(20_000);
    expect(buy(boats, wallet, 'motorSkiff')).toEqual({ ok: false, reason: 'boat-locked' });
    expect(buy(boats, wallet, 'trawler')).toEqual({ ok: false, reason: 'boat-locked' });
    expect(wallet.balance).toBe(20_000);
    const level4 = new BoatSystem({ harborLevel: 4 });
    expect(buy(level4, wallet, 'motorSkiff').ok).toBe(true);
    expect(buy(level4, wallet, 'trawler').ok).toBe(true);
    expect(wallet.balance).toBe(20_000 - 1800 - 7500);
  });

  it('adds no boat when the payment fails', () => {
    const boats = new BoatSystem();
    const quote = boats.quotePurchase('rowboat', 1000);
    const broke = { balance: 1000, spend: () => ({ ok: false as const, reason: 'insufficient-funds' as const, balance: 0 }) };
    expect(boats.buy(quote, broke)).toEqual({ ok: false, reason: 'insufficient-funds' });
    expect(boats.boats).toHaveLength(0);
  });

  it('refuses a purchase started inside another purchase', () => {
    const boats = new BoatSystem();
    let inner: unknown = null;
    const payer = {
      balance: 5000,
      spend: (amount: number) => {
        inner = boats.buy(boats.quotePurchase('rowboat', 5000), payer);
        return { ok: true as const, balance: 5000 - amount };
      },
    };
    expect(boats.buy(boats.quotePurchase('rowboat', 5000), payer).ok).toBe(true);
    expect(inner).toEqual({ ok: false, reason: 'busy' });
    expect(boats.boats).toHaveLength(1);
  });
});

describe('fleet state', () => {
  it('knows which boats are owned', () => {
    const boats = new BoatSystem();
    buy(boats, new EconomySystem(500));
    expect(boats.owns('boat-1')).toBe(true);
    expect(boats.owns('boat-2')).toBe(false);
    expect(boats.get('nope')).toBeUndefined();
  });

  it('moves through the trip states in order, and refuses steps out of order', () => {
    const boats = new BoatSystem();
    buy(boats, new EconomySystem(500));
    const depot = new FishInventory(60);
    expect(boats.arrive('boat-1', [])).toBe(false);
    expect(boats.startTrip('boat-1', trip)).toBe(true);
    expect(boats.get('boat-1')?.status).toBe('at-sea');
    expect(isAvailable(boats.get('boat-1')!)).toBe(false);
    expect(boats.startTrip('boat-1', trip)).toBe(false);
    expect(boats.acknowledge('boat-1')).toBe(false);
    expect(boats.arrive('boat-1', [{ speciesId: 'anchovy', count: 12 }])).toBe(true);
    expect(boats.arrive('boat-1', [{ speciesId: 'anchovy', count: 12 }])).toBe(false);
    expect(boats.get('boat-1')?.status).toBe('unloading');
    expect(boats.unload('boat-1', depot, 80_000).done).toBe(true);
    expect(boats.get('boat-1')).toMatchObject({ status: 'returned', trip: null, cargo: [], tripsCompleted: 1 });
    expect(boats.unload('boat-1', depot, 81_000).moved).toEqual([]);
    expect(depot.count('anchovy')).toBe(12);
    expect(boats.acknowledge('boat-1')).toBe(true);
    expect(boats.get('boat-1')?.status).toBe('docked');
  });

  it('refuses a catch bigger than the hold', () => {
    const boats = new BoatSystem();
    buy(boats, new EconomySystem(500));
    boats.startTrip('boat-1', trip);
    expect(() => boats.arrive('boat-1', [{ speciesId: 'anchovy', count: 13 }])).toThrow();
  });
});
