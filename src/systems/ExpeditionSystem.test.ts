import { describe, expect, it } from 'vitest';
import { SEA_REGIONS } from '../data/seaRegions';
import { seededRng } from '../utils/rng';
import { fishTotal, unitsOf } from './boatCatch';
import { BoatSystem } from './BoatSystem';
import { EconomySystem } from './EconomySystem';
import { ExpeditionSystem } from './ExpeditionSystem';
import { FishInventory } from './FishInventory';
import { GameClock } from './GameClock';
import { MarketSystem } from './MarketSystem';

interface Setup {
  readonly boats: BoatSystem;
  readonly wallet: EconomySystem;
  readonly depot: FishInventory;
  readonly clock: GameClock;
  readonly trips: ExpeditionSystem;
}

function setup(opts: { coins?: number; depot?: number; level?: number; licenses?: Array<'z2' | 'z3'>; seed?: number } = {}): Setup {
  const level = opts.level ?? 1;
  const boats = new BoatSystem({ harborLevel: level });
  const wallet = new EconomySystem(opts.coins ?? 1000);
  const depot = new FishInventory(opts.depot ?? 60);
  const clock = new GameClock();
  const trips = new ExpeditionSystem(boats, depot, wallet, clock, {
    rng: seededRng(opts.seed ?? 11),
    harborLevel: level,
    licenses: opts.licenses,
  });
  return { boats, wallet, depot, clock, trips };
}

function buy(s: Setup, type: 'rowboat' | 'motorSkiff' | 'trawler' = 'rowboat'): string {
  const r = s.boats.buy(s.boats.quotePurchase(type, s.wallet.balance), s.wallet);
  if (!r.ok) throw new Error(r.reason);
  return r.boat.id;
}

describe('starting a trip', () => {
  it('sends an owned, docked rowboat to zone 1 for 75 s', () => {
    const s = setup();
    const id = buy(s);
    expect(s.trips.checkDispatch(id, 'z1')).toEqual({ ok: true, reason: null, durationMs: 75_000, fuel: 0 });
    expect(s.trips.dispatch(id, 'z1')).toEqual({ ok: true, boatId: id, regionId: 'z1', returnsAt: 75_000 });
    expect(s.boats.get(id)).toMatchObject({ status: 'at-sea', trip: { regionId: 'z1', startedAt: 0, returnsAt: 75_000, unloadEndsAt: 80_000 } });
    expect(s.wallet.balance).toBe(650);
  });

  it('refuses a boat the player does not own', () => {
    const s = setup();
    expect(s.trips.dispatch('boat-9', 'z1')).toEqual({ ok: false, reason: 'not-owned' });
  });

  it('refuses a boat that is already out, so a trip never starts twice', () => {
    const s = setup();
    const id = buy(s);
    expect(s.trips.dispatch(id, 'z1').ok).toBe(true);
    expect(s.trips.dispatch(id, 'z1')).toEqual({ ok: false, reason: 'boat-busy' });
    s.clock.advance(76_000);
    s.trips.update();
    expect(s.boats.get(id)?.status).toBe('unloading');
    expect(s.trips.dispatch(id, 'z1')).toEqual({ ok: false, reason: 'boat-busy' });
  });

  it('keeps zone 2 locked below harbor level 3 and without its license', () => {
    const s = setup({ level: 1 });
    const id = buy(s);
    expect(s.trips.regionStatus('z1')).toEqual({ open: true, reason: null });
    expect(s.trips.regionStatus('z2')).toEqual({ open: false, reason: 'region-locked' });
    expect(s.trips.dispatch(id, 'z2')).toEqual({ ok: false, reason: 'region-locked' });
    const noLicense = setup({ level: 3 });
    expect(noLicense.trips.regionStatus('z2')).toEqual({ open: false, reason: 'license-required' });
    expect(setup({ level: 3, licenses: ['z2'] }).trips.regionStatus('z2')).toEqual({ open: true, reason: null });
  });

  it('keeps zone 3 closed in the MVP, whatever the level and licenses', () => {
    const s = setup({ level: 9, licenses: ['z2', 'z3'], coins: 20_000 });
    const trawler = buy(s, 'trawler');
    expect(s.trips.regionStatus('z3')).toEqual({ open: false, reason: 'region-unavailable' });
    expect(s.trips.dispatch(trawler, 'z3')).toEqual({ ok: false, reason: 'region-unavailable' });
  });

  it('refuses a boat that cannot fish the zone', () => {
    const s = setup({ level: 4, licenses: ['z2'], coins: 20_000 });
    const rowboat = buy(s);
    const trawler = buy(s, 'trawler');
    expect(s.trips.dispatch(rowboat, 'z2')).toEqual({ ok: false, reason: 'boat-not-suited' });
    expect(s.trips.dispatch(trawler, 'z1')).toEqual({ ok: false, reason: 'boat-not-suited' });
    expect(s.boats.boats.every((b) => b.status === 'docked')).toBe(true);
  });

  it('charges the Motor Skiff 8 ₵ of fuel per trip, and refuses without it', () => {
    const s = setup({ level: 3, licenses: ['z2'], coins: 1805 });
    const skiff = buy(s, 'motorSkiff');
    expect(s.wallet.balance).toBe(5);
    expect(s.trips.dispatch(skiff, 'z2')).toEqual({ ok: false, reason: 'insufficient-funds' });
    s.wallet.add(10);
    expect(s.trips.dispatch(skiff, 'z2')).toMatchObject({ ok: true, returnsAt: 90_000 });
    expect(s.wallet.balance).toBe(7);
  });
});

describe('trip timing and completion', () => {
  it('moves forward with the clock and finishes at exactly 75 s', () => {
    const s = setup();
    const id = buy(s);
    s.trips.dispatch(id, 'z1');
    s.clock.advance(30_000);
    expect(s.trips.update()).toEqual([]);
    expect(s.trips.progress(id)).toEqual({ elapsedMs: 30_000, totalMs: 75_000, remainingMs: 45_000, fraction: 0.4 });
    s.clock.advance(44_999);
    expect(s.trips.update()).toEqual([]);
    expect(s.boats.get(id)?.status).toBe('at-sea');
    s.clock.advance(1);
    const events = s.trips.update();
    expect(events.map((e) => e.type)).toEqual(['arrived']);
    expect(s.boats.get(id)?.status).toBe('unloading');
    expect(s.trips.progress(id)).toBeNull();
    expect(s.trips.unloadRemainingMs(id)).toBe(5_000);
    expect(s.depot.total).toBe(0);
    s.clock.advance(5_000);
    expect(s.trips.update().map((e) => e.type)).toEqual(['returned']);
    expect(s.boats.get(id)?.status).toBe('returned');
    expect(s.depot.usedUnits).toBe(12);
  });

  it('finishes a long gap in one update, in order', () => {
    const s = setup();
    const id = buy(s);
    s.trips.dispatch(id, 'z1');
    s.clock.advance(500_000);
    expect(s.trips.update().map((e) => e.type)).toEqual(['arrived', 'returned']);
    expect(s.boats.get(id)?.lastReport?.finishedAt).toBe(500_000);
  });

  it('fills the hold from the zone table without exceeding the boat capacity', () => {
    const s = setup({ depot: 1000 });
    const id = buy(s);
    const zone1 = new Set(SEA_REGIONS.z1.table.map((e) => e.speciesId));
    for (let i = 0; i < 20; i++) {
      s.trips.dispatch(id, 'z1');
      s.clock.advance(80_000);
      s.trips.update();
      const report = s.boats.get(id)!.lastReport!;
      expect(report.units).toBe(12);
      expect(unitsOf(report.caught)).toBe(12);
      expect(report.caught.every((f) => zone1.has(f.speciesId))).toBe(true);
    }
    expect(s.depot.usedUnits).toBe(240);
    expect(s.boats.get(id)?.tripsCompleted).toBe(20);
  });

  it('a Motor Skiff in zone 2 brings 24 units of reef fish, two-unit fish included', () => {
    const s = setup({ level: 3, licenses: ['z2'], coins: 5000, depot: 1000, seed: 3 });
    const skiff = buy(s, 'motorSkiff');
    const reef = new Set(SEA_REGIONS.z2.table.map((e) => e.speciesId));
    s.trips.dispatch(skiff, 'z2');
    s.clock.advance(95_000);
    s.trips.update();
    const report = s.boats.get(skiff)!.lastReport!;
    expect(report.units).toBe(24);
    expect(report.caught.every((f) => reef.has(f.speciesId))).toBe(true);
    expect(s.depot.usedUnits).toBe(24);
  });

  it('never rewards a trip twice', () => {
    const s = setup();
    const id = buy(s);
    s.trips.dispatch(id, 'z1');
    s.clock.advance(80_000);
    s.trips.update();
    const after = s.depot.usedUnits;
    for (let i = 0; i < 10; i++) {
      s.clock.advance(80_000);
      expect(s.trips.update()).toEqual([]);
    }
    expect(s.depot.usedUnits).toBe(after);
    expect(s.boats.get(id)?.tripsCompleted).toBe(1);
  });

  it('can sail again after returning, from "returned" or after acknowledging', () => {
    const s = setup({ depot: 200 });
    const id = buy(s);
    s.trips.dispatch(id, 'z1');
    s.clock.advance(80_000);
    s.trips.update();
    expect(s.boats.get(id)?.status).toBe('returned');
    expect(s.trips.dispatch(id, 'z1').ok).toBe(true);
    s.clock.advance(80_000);
    s.trips.update();
    expect(s.boats.acknowledge(id)).toBe(true);
    expect(s.trips.dispatch(id, 'z1').ok).toBe(true);
    s.clock.advance(80_000);
    s.trips.update();
    expect(s.boats.get(id)?.tripsCompleted).toBe(3);
    expect(s.depot.usedUnits).toBe(36);
  });

  it('gives the same catch for the same seed and timing', () => {
    const run = () => {
      const s = setup({ seed: 77 });
      const id = buy(s);
      s.trips.dispatch(id, 'z1');
      s.clock.advance(80_000);
      s.trips.update();
      return s.boats.get(id)!.lastReport!.caught;
    };
    expect(run()).toEqual(run());
  });
});

describe('unloading into the depot', () => {
  it('never exceeds the depot: the rest waits on the boat and unloads when space frees up', () => {
    const s = setup({ depot: 60 });
    s.depot.add('sardine', 55);
    const id = buy(s);
    s.trips.dispatch(id, 'z1');
    s.clock.advance(80_000);
    const events = s.trips.update();
    expect(events.map((e) => e.type)).toEqual(['arrived', 'waiting-storage']);
    expect(s.depot.usedUnits).toBe(60);
    const boat = s.boats.get(id)!;
    expect(boat.status).toBe('waiting-storage');
    expect(unitsOf(boat.cargo)).toBe(7);
    expect(s.trips.dispatch(id, 'z1')).toEqual({ ok: false, reason: 'boat-busy' });

    // Still full: nothing moves, nothing is lost, no repeated event.
    s.clock.advance(10_000);
    expect(s.trips.update()).toEqual([]);
    expect(unitsOf(s.boats.get(id)!.cargo)).toBe(7);

    // Sell some fish: the boat finishes unloading on its own.
    s.depot.remove('sardine', 20);
    expect(s.trips.update().map((e) => e.type)).toEqual(['returned']);
    expect(s.depot.usedUnits).toBe(47);
    expect(s.boats.get(id)).toMatchObject({ status: 'returned', cargo: [] });
    expect(fishTotal(s.boats.get(id)!.lastReport!.caught)).toBe(12);
  });

  it('keeps the total of fish exact across many trips with a small depot', () => {
    const s = setup({ depot: 30, coins: 2000, seed: 5 });
    const a = buy(s);
    const b = buy(s);
    let caught = 0;
    let removed = 0;
    for (let i = 0; i < 40; i++) {
      for (const id of [a, b]) {
        s.trips.dispatch(id, 'z1');
      }
      s.clock.advance(40_000);
      for (const e of s.trips.update()) {
        if (e.type === 'arrived') caught += fishTotal(e.caught);
      }
      expect(s.depot.usedUnits).toBeLessThanOrEqual(30);
      if (i % 3 === 0) {
        for (const st of s.depot.stacks()) removed += s.depot.remove(st.species.id, st.count);
      }
    }
    const onBoats = s.boats.boats.reduce((sum, boat) => sum + fishTotal(boat.cargo), 0);
    expect(caught).toBe(s.depot.total + removed + onBoats);
  });
});

describe('fishing and selling still work with boat fish', () => {
  it('sells a boat catch at the stall like rod fish', () => {
    const s = setup();
    const id = buy(s);
    s.trips.dispatch(id, 'z1');
    s.clock.advance(80_000);
    s.trips.update();
    const market = new MarketSystem(s.depot, s.wallet);
    const stack = s.depot.stacks()[0];
    const quote = market.quote(stack.species.id, stack.count, 'stall');
    expect(quote.ok).toBe(true);
    const before = s.wallet.balance;
    const sold = market.sell(quote);
    expect(sold.ok).toBe(true);
    expect(s.wallet.balance).toBe(before + quote.total);
    expect(s.depot.count(stack.species.id)).toBe(0);
  });
});
