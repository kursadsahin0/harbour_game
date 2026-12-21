import { describe, expect, it } from 'vitest';
import { CYCLE_MS, DAY_PLAY_MS } from '../data/time';
import { seededRng } from '../utils/rng';
import { BoatSystem } from './BoatSystem';
import { ConstructionSystem } from './ConstructionSystem';
import { DailyCycle } from './DailyCycle';
import { EconomySystem } from './EconomySystem';
import { ExpeditionSystem } from './ExpeditionSystem';
import { FishInventory } from './FishInventory';
import { GameClock } from './GameClock';
import { GameEventBridge } from './GameEventBridge';
import type { GameEvent } from './gameEvents';
import { HarborProgress } from './HarborProgress';
import { MarketSystem } from './MarketSystem';
import { QuestHub } from './QuestHub';
import { ReputationSystem } from './ReputationSystem';
import { WeatherSystem } from './WeatherSystem';
import { WorldTime } from './WorldTime';

/** The harbor scene's systems without Phaser, on the real day cycle. */
function world(opts: { coins?: number; stars?: number; seed?: number; tripSeed?: number; depot?: number } = {}) {
  const clock = new GameClock();
  const time = new WorldTime(clock);
  const weather = new WeatherSystem(opts.seed ?? 7);
  const economy = new EconomySystem(opts.coins ?? 150);
  const inventory = new FishInventory(opts.depot ?? 960);
  const market = new MarketSystem(inventory, economy);
  const boats = new BoatSystem();
  const expeditions = new ExpeditionSystem(boats, inventory, economy, clock, {
    rng: seededRng(opts.tripSeed ?? 2),
    launchAllowed: () => time.canLaunchTrips,
    weatherRarity: () => weather.current.rarityMultiplier,
    holdWaiting: () => time.phase === 'night',
  });
  const reputation = new ReputationSystem(opts.stars ?? 0);
  const construction = new ConstructionSystem(clock, { harborLevel: reputation.level });
  const progress = new HarborProgress(reputation, construction, { market, boats, expeditions, depot: inventory });
  const hub = new QuestHub({ economy, reputation, inventory, construction, boats, expeditions, market, rng: seededRng(opts.seed ?? 3) });
  const bridge = new GameEventBridge(hub.bus, { market, boats, expeditions });
  const events: GameEvent[] = [];
  hub.bus.on((e) => events.push(e));
  const cycle = new DailyCycle({
    time,
    day: hub.day,
    weather,
    market,
    quests: hub,
    bus: hub.bus,
    pendingDueTimes: () => [...expeditions.pendingDueTimes(), ...construction.pendingDueTimes()],
    recheckWaiting: () => expeditions.recheckWaiting(),
    rng: seededRng(5),
  });
  cycle.begin();
  /** Frames of the harbor scene: the time step, then every system that reads time. */
  const frame = (ms = 0): void => {
    time.advanceBy(ms);
    for (let i = 0; i < 3; i++) {
      for (const e of expeditions.update()) bridge.expedition(e);
      for (const e of progress.update()) bridge.progress(e);
    }
    bridge.update();
    hub.update();
  };
  const toMinute = (minute: number): void => {
    const target = ((minute - 360) / 60) * 20_000;
    frame(target - time.cycleMs);
  };
  const nextMorning = (): void => frame(CYCLE_MS - time.cycleMs);
  frame();
  return { clock, time, weather, economy, inventory, market, boats, expeditions, reputation, construction, progress, hub, bridge, cycle, events, frame, toMinute, nextMorning };
}

const ids = (s: ReturnType<typeof world>) => s.hub.daily.quests.map((q) => q.def.id);
const typesOf = (events: GameEvent[], type: GameEvent['type']) => events.filter((e) => e.type === type);

function buyRowboat(s: ReturnType<typeof world>): string {
  const r = s.boats.buy(s.boats.quotePurchase('rowboat', s.economy.balance), s.economy);
  if (!r.ok) throw new Error('could not buy');
  return r.boat.id;
}

function openBoard(s: ReturnType<typeof world>): void {
  s.construction.allowQuestRepair('noticeBoard');
  s.construction.start(s.construction.quote('noticeBoard', null, 0), s.economy);
  s.frame(10_000);
}

describe('daily cycle: the morning (P10)', () => {
  it('day 1 starts at 06:00 with weather, a market day and the day-started event', () => {
    const s = world();
    expect(s.time.clockText).toBe('06:00');
    expect(s.hub.day.day).toBe(1);
    expect(s.weather.currentState?.day).toBe(1);
    expect(s.market.fishOfTheDay).not.toBeNull();
    expect(typesOf(s.events, 'day-started')).toEqual([{ type: 'day-started', key: 'day:1', day: 1 }]);
    expect(typesOf(s.events, 'weather-changed')).toHaveLength(1);
  });

  it('renews the dailies at 06:00: 1 easy, 1 medium, 1 hard, fresh progress; same set all day', () => {
    const s = world({ stars: 600 });
    const day1 = ids(s);
    expect(s.hub.daily.quests.map((q) => q.tier)).toEqual(['easy', 'medium', 'hard']);
    s.toMinute(21 * 60 + 59);
    expect(ids(s)).toEqual(day1);
    s.nextMorning();
    expect(s.hub.daily.currentDay).toBe(2);
    expect(s.hub.daily.quests.map((q) => q.tier)).toEqual(['easy', 'medium', 'hard']);
    expect(s.hub.daily.quests.every((q) => q.status === 'in-progress' && q.progress === 0)).toBe(true);
  });

  it('a new day draws again (over a week the sets are not all the same)', () => {
    const s = world({ stars: 600 });
    const sets = new Set<string>([ids(s).join()]);
    for (let d = 0; d < 7; d++) {
      s.nextMorning();
      sets.add(ids(s).join());
    }
    expect(sets.size).toBeGreaterThan(1);
  });

  it('a claimed daily pays once; the next morning does not pay it again', () => {
    const s = world({ stars: 600 });
    const easy = s.hub.daily.quests[0];
    // Finish the easy one through real events.
    if (easy.def.id === 'rod-15') {
      for (let i = 0; i < 15; i++) s.bridge.rodCatch('sardine', 'good');
    } else {
      const fotd = s.market.fishOfTheDay as string;
      s.inventory.add(fotd, 10);
      expect(s.market.sell(s.market.quote(fotd, 10, 'stall')).ok).toBe(true);
    }
    expect(s.hub.daily.quests[0].status).toBe('completed');
    const before = s.economy.balance;
    expect(s.hub.daily.claim(0).ok).toBe(true);
    const paid = s.economy.balance - before;
    expect(paid).toBeGreaterThan(0);
    expect(s.hub.daily.claim(0)).toMatchObject({ ok: false, reason: 'already-claimed' });
    s.nextMorning();
    expect(s.economy.balance).toBe(before + paid);
  });

  it('drops expired orders and fills the board with new ones in the morning', () => {
    const s = world({ stars: 600, coins: 1000 });
    openBoard(s);
    const first = s.hub.orders.orders.map((o) => ({ id: o.id, expiresDay: o.expiresDay }));
    expect(first).toHaveLength(3);
    for (let d = 2; d <= 4; d++) {
      s.nextMorning();
      const now = s.hub.orders.orders;
      for (const o of first) {
        expect(now.some((x) => x.id === o.id)).toBe(d < o.expiresDay);
      }
      expect(now).toHaveLength(3);
    }
    expect(s.hub.orders.orders.every((o) => !first.some((f) => f.id === o.id))).toBe(true);
  });

  it('resets the stall demand and picks a new Fish of the Day', () => {
    const s = world({ coins: 0 });
    s.inventory.add('sardine', 30);
    expect(s.market.sell(s.market.quote('sardine', 30, 'stall')).ok).toBe(true);
    expect(s.market.soldToday('sardine')).toBe(30);
    const v = s.market.version;
    s.nextMorning();
    expect(s.market.soldToday('sardine')).toBe(0);
    expect(s.market.version).toBeGreaterThan(v);
    expect(s.market.fishOfTheDay).not.toBeNull();
  });

  it('keeps coins, stars, the depot, boats and buildings over the night', () => {
    const s = world({ stars: 600, coins: 5000 });
    buyRowboat(s);
    openBoard(s);
    s.inventory.add('mackerel', 12);
    const snap = () => ({
      coins: s.economy.balance,
      stars: s.reputation.stars,
      depot: s.inventory.usedUnits,
      boats: s.boats.boats.length,
      board: s.construction.levelOf('noticeBoard'),
    });
    const before = snap();
    s.nextMorning();
    s.nextMorning();
    expect(snap()).toEqual(before);
  });

  it('runs each morning once: a repeated call changes nothing and pays nothing', () => {
    const s = world({ stars: 600, coins: 1000 });
    openBoard(s);
    s.nextMorning();
    const state = JSON.stringify({ d: ids(s), o: s.hub.orders.orders, c: s.economy.balance, f: s.market.fishOfTheDay, w: s.weather.currentState });
    expect(s.cycle.morning(2)).toBe(false);
    expect(s.cycle.morning(1)).toBe(false);
    s.hub.update();
    expect(JSON.stringify({ d: ids(s), o: s.hub.orders.orders, c: s.economy.balance, f: s.market.fishOfTheDay, w: s.weather.currentState })).toBe(state);
    expect(typesOf(s.events, 'day-started').map((e) => e.key)).toEqual(['day:1', 'day:2']);
    expect(s.cycle.serialize()).toEqual({ v: 1, lastMorning: 2, lastNight: 1 });
  });

  it('a long step over several days runs every morning and night once, in order', () => {
    const s = world({ stars: 600 });
    s.frame(4 * CYCLE_MS);
    expect(s.hub.day.day).toBe(5);
    expect(typesOf(s.events, 'day-started').map((e) => e.key)).toEqual(['day:1', 'day:2', 'day:3', 'day:4', 'day:5']);
    expect(typesOf(s.events, 'night-started').map((e) => e.key)).toEqual(['night:1', 'night:2', 'night:3', 'night:4']);
    expect(typesOf(s.events, 'weather-changed').map((e) => e.key)).toEqual(['weather:1', 'weather:2', 'weather:3', 'weather:4', 'weather:5']);
    expect(s.hub.daily.currentDay).toBe(5);
  });

  it('publishes the weather change with the weather before', () => {
    const s = world();
    s.nextMorning();
    const w = typesOf(s.events, 'weather-changed');
    expect(w[1]).toMatchObject({ day: 2, weatherId: s.weather.current.id });
    expect(w[1]).toHaveProperty('previousId', (w[0] as { weatherId: string }).weatherId);
  });
});

describe('daily cycle: boats and construction on the shared clock', () => {
  it('no new trip after 21:00; boats sail again the next morning', () => {
    const s = world({ coins: 5000 });
    const id = buyRowboat(s);
    s.toMinute(21 * 60);
    expect(s.expeditions.checkDispatch(id, 'z1')).toMatchObject({ ok: false, reason: 'too-late' });
    expect(s.expeditions.dispatch(id, 'z1')).toEqual({ ok: false, reason: 'too-late' });
    s.frame(DAY_PLAY_MS - s.time.cycleMs + 5000); // 22:00 + 2 game hours, at night
    expect(s.time.phase).toBe('night');
    expect(s.expeditions.dispatch(id, 'z1')).toEqual({ ok: false, reason: 'too-late' });
    s.nextMorning();
    expect(s.expeditions.dispatch(id, 'z1').ok).toBe(true);
  });

  it('a trip runs on the same clock as the day: 75 s at sea is 3 h 45 min of game time', () => {
    const s = world({ coins: 5000 });
    const id = buyRowboat(s);
    s.toMinute(8 * 60);
    expect(s.expeditions.dispatch(id, 'z1')).toMatchObject({ ok: true });
    s.frame(74_900);
    expect(s.boats.get(id)?.status).toBe('at-sea');
    s.frame(200);
    expect(s.boats.get(id)?.status).not.toBe('at-sea');
    expect(s.time.clockText).toBe('11:45');
  });

  it('the night transition brings boats home and finishes the site, through the normal update', () => {
    const s = world({ coins: 5000, stars: 600 });
    const id = buyRowboat(s);
    s.toMinute(20 * 60 + 59);
    expect(s.expeditions.dispatch(id, 'z1').ok).toBe(true);
    s.construction.allowQuestRepair('noticeBoard');
    s.toMinute(21 * 60 + 59);
    expect(s.construction.start(s.construction.quote('noticeBoard', null, 0), s.economy).ok).toBe(true);
    expect(s.boats.get(id)?.status).toBe('at-sea');
    s.frame(DAY_PLAY_MS - s.time.cycleMs); // 22:00
    s.frame();
    expect(s.boats.get(id)?.status).toBe('returned');
    expect(s.inventory.usedUnits).toBeGreaterThan(0);
    expect(s.construction.levelOf('noticeBoard')).toBe(1);
    expect(typesOf(s.events, 'night-started')).toEqual([{ type: 'night-started', key: 'night:1', day: 1, finishedWork: 2 }]);
    expect(typesOf(s.events, 'trip-completed')).toHaveLength(1);
  });

  it('a trip finished by the night gives the same catch as one finished in daytime (AC-12)', () => {
    const night = world({ coins: 5000, tripSeed: 77, seed: 9 });
    const day = world({ coins: 5000, tripSeed: 77, seed: 9 });
    const a = buyRowboat(night);
    const b = buyRowboat(day);
    night.toMinute(20 * 60 + 59);
    day.toMinute(20 * 60 + 59);
    night.expeditions.dispatch(a, 'z1');
    day.expeditions.dispatch(b, 'z1');
    night.frame(DAY_PLAY_MS - night.time.cycleMs);
    night.frame();
    day.frame(80_000); // the whole trip and the unloading in daytime terms
    expect(night.boats.get(a)?.lastReport?.caught).toEqual(day.boats.get(b)?.lastReport?.caught);
  });

  it('a site running at 06:00 is not reset by the morning', () => {
    const s = world({ stars: 600 });
    s.construction.allowQuestRepair('noticeBoard');
    s.nextMorning();
    s.construction.start(s.construction.quote('noticeBoard', null, 0), s.economy);
    s.frame(5000);
    expect(s.construction.progress()?.fraction).toBeCloseTo(0.5, 5);
    expect(s.cycle.morning(2)).toBe(false);
    expect(s.construction.progress()?.fraction).toBeCloseTo(0.5, 5);
  });

  it('a weather change never re-rolls a catch already made', () => {
    const s = world({ coins: 5000 });
    const id = buyRowboat(s);
    s.toMinute(9 * 60);
    s.expeditions.dispatch(id, 'z1');
    s.frame(80_000);
    const caught = s.boats.get(id)?.lastReport?.caught;
    const stock = s.inventory.stacks().map((x) => [x.species.id, x.count]);
    s.weather.force(s.weather.current.id === 'rain' ? 'clear' : 'rain');
    s.frame(1000);
    expect(s.boats.get(id)?.lastReport?.caught).toEqual(caught);
    expect(s.inventory.stacks().map((x) => [x.species.id, x.count])).toEqual(stock);
  });
});

describe('P10.1: the 320 + 20 = 340 s cycle', () => {
  it('06:00–22:00 is 320 s of play, the night 20 s, the whole cycle 340 s', () => {
    expect(DAY_PLAY_MS).toBe(320_000);
    expect(CYCLE_MS - DAY_PLAY_MS).toBe(20_000);
    expect(CYCLE_MS).toBe(340_000);
    const s = world();
    s.frame(20_000);
    expect(s.time.clockText).toBe('07:00'); // 20 real s = 1 game hour
    s.frame(DAY_PLAY_MS - 20_000 - 1);
    expect([s.time.phase, s.time.clockText]).toEqual(['day', '21:59']);
    s.frame(1);
    expect([s.time.phase, s.time.clockText]).toEqual(['night', '22:00']);
    expect(typesOf(s.events, 'night-started')).toHaveLength(1);
    s.frame(20_000 - 1);
    expect([s.time.day, s.time.phase]).toEqual([1, 'night']);
    s.frame(1);
    expect([s.time.day, s.time.phase, s.time.clockText]).toEqual([2, 'day', '06:00']);
    expect(s.clock.now()).toBe(340_000);
  });

  it('dailies, orders, demand and weather renew only at the start of a day, never at 22:00', () => {
    const s = world({ stars: 600 });
    openBoard(s);
    const before = { dailies: ids(s), orders: s.hub.orders.orders.map((o) => o.id), weather: s.weather.currentState, fotd: s.market.fishOfTheDay };
    const counts = () => [typesOf(s.events, 'day-started').length, typesOf(s.events, 'weather-changed').length];
    s.toMinute(21 * 60 + 59);
    s.frame(10_000); // into the night
    expect(s.time.phase).toBe('night');
    expect(counts()).toEqual([1, 1]);
    expect({ dailies: ids(s), orders: s.hub.orders.orders.map((o) => o.id), weather: s.weather.currentState, fotd: s.market.fishOfTheDay }).toEqual(before);
    s.nextMorning();
    expect(counts()).toEqual([2, 2]);
    expect(s.hub.daily.currentDay).toBe(2);
    expect(s.weather.currentState?.day).toBe(2);
    // The rest of day 2 renews nothing more.
    s.toMinute(21 * 60);
    expect(counts()).toEqual([2, 2]);
  });
});

describe('P10.1: a boat waiting for a full depot', () => {
  /** A rowboat back from zone 1 into a depot with `free` units left. Returns its id. */
  function fullDepotTrip(s: ReturnType<typeof world>, free: number, atMinute: number): string {
    s.inventory.add('sardine', s.inventory.capacity - free);
    const id = buyRowboat(s);
    s.toMinute(atMinute);
    expect(s.expeditions.dispatch(id, 'z1').ok).toBe(true);
    return id;
  }
  const held = (s: ReturnType<typeof world>, id: string) => s.boats.get(id)!.cargo.reduce((a, f) => a + f.count, 0);

  it('by day: unloads what fits, keeps the rest, waits without retrying, and unloads when space frees', () => {
    const s = world({ depot: 60, coins: 5000 });
    const id = fullDepotTrip(s, 5, 8 * 60);
    s.frame(90_000);
    const boat = s.boats.get(id)!;
    expect(boat.status).toBe('waiting-storage');
    expect(s.inventory.freeUnits).toBe(0);
    const caughtTotal = s.inventory.total - 55 + held(s, id); // unloaded part + what is still on board
    const kept = held(s, id);
    expect(kept).toBeGreaterThan(0);
    // No retry while nothing changes: the depot is not touched again.
    const add = s.inventory.add.bind(s.inventory);
    let tries = 0;
    s.inventory.add = (sp, n) => (tries++, add(sp, n));
    for (let i = 0; i < 50; i++) s.frame(100);
    expect(tries).toBe(0);
    expect(s.expeditions.dispatch(id, 'z1')).toEqual({ ok: false, reason: 'boat-busy' });
    // A sale frees space: the boat unloads by itself (AC-11), each fish once.
    s.inventory.remove('sardine', 55);
    s.frame(100);
    expect(tries).toBeGreaterThan(0);
    expect(s.boats.get(id)!.status).toBe('returned');
    expect(s.inventory.total).toBe(caughtTotal); // all 55 sardines sold: the depot holds exactly the catch, nothing lost or doubled
  });

  it('at night: waits until morning even if space frees, then unloads at 06:00; still full → keeps waiting', () => {
    const s = world({ depot: 60, coins: 5000 });
    const id = fullDepotTrip(s, 3, 20 * 60 + 50); // back only after 22:00 → finished by the night
    s.toMinute(21 * 60 + 59);
    s.frame(5_000);
    expect(s.time.phase).toBe('night');
    expect(s.boats.get(id)!.status).toBe('waiting-storage');
    const caughtTotal = s.inventory.total - 57 + held(s, id); // unloaded part + what is still on board
    const kept = held(s, id);
    s.inventory.remove('sardine', 57); // sold at night: the cargo still waits (GDD 04 §6.2)
    s.frame(5_000);
    expect(held(s, id)).toBe(kept);
    expect(s.boats.get(id)!.status).toBe('waiting-storage');
    s.nextMorning();
    expect(s.time.clockText).toBe('06:00');
    expect(s.boats.get(id)!.status).toBe('returned');
    expect(s.inventory.total).toBe(caughtTotal); // all 57 sardines sold: exactly the catch, each fish once
  });

  it('the morning check with the depot still full keeps the boat waiting, without losing fish', () => {
    const s = world({ depot: 60, coins: 5000 });
    const id = fullDepotTrip(s, 2, 20 * 60 + 50);
    s.nextMorning();
    const kept = held(s, id);
    expect(s.boats.get(id)!.status).toBe('waiting-storage');
    expect(kept).toBeGreaterThan(0);
    expect(s.inventory.freeUnits).toBeLessThan(2);
    s.nextMorning();
    expect(s.boats.get(id)!.status).toBe('waiting-storage');
    expect(held(s, id)).toBe(kept);
    expect(typesOf(s.events, 'day-started')).toHaveLength(3);
  });
});
