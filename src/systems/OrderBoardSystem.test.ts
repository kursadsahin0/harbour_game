import { describe, expect, it } from 'vitest';
import { ORDER_RULES } from '../data/economy';
import { SEA_REGIONS } from '../data/seaRegions';
import { seededRng } from '../utils/rng';
import { EconomySystem } from './EconomySystem';
import { FishInventory } from './FishInventory';
import { GameEventBus, type GameEvent } from './gameEvents';
import { orderPremium, OrderBoardSystem, quantityRange, type BoardContext, type BoardOrder } from './OrderBoardSystem';
import { dailyProduction } from './orderProduction';
import { orderReward } from './orders';
import { ReputationSystem } from './ReputationSystem';

const Z1 = new Set(SEA_REGIONS.z1.table.map((c) => c.speciesId));
const rodOnly = dailyProduction({ boats: [], harborLevel: 3, hasLicense: () => false });

function setup(seed = 1, coins = 0) {
  const depot = new FishInventory(2000);
  const wallet = new EconomySystem(coins);
  const reputation = new ReputationSystem(0);
  const bus = new GameEventBus();
  const events: GameEvent[] = [];
  bus.on((e) => events.push(e));
  const board = new OrderBoardSystem(depot, wallet, reputation, bus, seededRng(seed));
  return { depot, wallet, reputation, bus, events, board };
}

const OPEN: BoardContext = { harborLevel: 3, boardLevel: 1, production: rodOnly };

function sardineOrder(): BoardOrder {
  return {
    id: 'order-lokanta',
    merchant: 'Köy Lokantası',
    lines: [{ speciesId: 'sardine', quantity: 60 }],
    premium: 1.2,
    daysLeft: 3,
    status: 'open',
    createdDay: 1,
    expiresDay: 4,
    reward: 288,
    deliveredDay: null,
  };
}

describe('order premium and reward (GDD 8.1 examples)', () => {
  it('fits the three GDD examples', () => {
    const cipura = [{ speciesId: 'sea-bream', quantity: 30 }];
    const mixed = [
      { speciesId: 'octopus', quantity: 3 },
      { speciesId: 'mackerel', quantity: 20 },
    ];
    const sardines = [{ speciesId: 'sardine', quantity: 60 }];
    expect(orderPremium(cipura, 2)).toBe(1.3);
    expect(orderPremium(mixed, 2)).toBe(1.35);
    expect(orderPremium(sardines, 3)).toBe(1.2);
    expect(orderReward({ id: 'a', merchant: 'Corvin Hale', lines: cipura, premium: 1.3, daysLeft: 2 })).toBe(702);
    expect(orderReward({ id: 'b', merchant: 'Corvin Hale', lines: mixed, premium: 1.35, daysLeft: 2 })).toBe(439);
    expect(orderReward({ id: 'c', merchant: 'Köy Lokantası', lines: sardines, premium: 1.2, daysLeft: 3 })).toBe(288);
  });

  it('pays the GDD reputation for each example, alone and one after another', () => {
    const examples: Array<[BoardOrder['lines'], number, number, number]> = [
      [[{ speciesId: 'sea-bream', quantity: 30 }], 1.3, 702, 140],
      [[{ speciesId: 'octopus', quantity: 3 }, { speciesId: 'mackerel', quantity: 20 }], 1.35, 439, 88],
      [[{ speciesId: 'sardine', quantity: 60 }], 1.2, 288, 58],
    ];
    const order = (i: number, lines: BoardOrder['lines'], premium: number, reward: number): BoardOrder => ({
      ...sardineOrder(),
      id: `gdd-${i}`,
      lines,
      premium,
      reward,
    });
    // Each on a fresh harbor: exactly the GDD's stars.
    examples.forEach(([lines, premium, coins, stars], i) => {
      const s = setup();
      s.board.restore({ serial: 1, filledDay: 1, orders: [order(i, lines, premium, coins)], history: [] });
      for (const l of lines) s.depot.add(l.speciesId, l.quantity);
      expect(s.board.quote(`gdd-${i}`)).toMatchObject({ ok: true, coins, stars });
      expect(s.board.deliver(`gdd-${i}`)).toMatchObject({ ok: true, coins, stars });
      expect(s.reputation.stars).toBe(stars);
    });
    // All three on one harbor: the carry keeps the total at round(Σ ₵ / 5) = round(1429 / 5) = 286.
    const s = setup();
    s.board.restore({ serial: 1, filledDay: 1, orders: examples.map(([l, p, c], i) => order(i, l, p, c)), history: [] });
    for (const [lines] of examples) for (const l of lines) s.depot.add(l.speciesId, l.quantity);
    for (let i = 0; i < 3; i++) expect(s.board.deliver(`gdd-${i}`).ok).toBe(true);
    expect(s.wallet.balance).toBe(702 + 439 + 288);
    expect(s.reputation.stars).toBe(286);
    // A repeated delivery pays nothing.
    expect(s.board.deliver('gdd-0')).toEqual({ ok: false, reason: 'not-open' });
    expect(s.reputation.stars).toBe(286);
  });

  it('stays inside 1.20–1.50: shorter and rarer pay more', () => {
    expect(orderPremium([{ speciesId: 'sardine', quantity: 1 }], 1)).toBe(1.35);
    expect(orderPremium([{ speciesId: 'moonscale-snapper', quantity: 1 }], 1)).toBe(1.5);
    expect(orderPremium([{ speciesId: 'moonscale-snapper', quantity: 1 }], 3)).toBe(1.35);
    expect(orderPremium([{ speciesId: 'sardine', quantity: 1 }], 3)).toBe(1.2);
  });

  it('asks for 30–80% of a day, at least one fish', () => {
    expect(quantityRange(10)).toEqual({ min: 3, max: 8 });
    expect(quantityRange(1)).toBeNull();
    expect(quantityRange(1.3)).toEqual({ min: 1, max: 1 });
  });
});

describe('daily production estimate', () => {
  it('without boats: the rod in zone 1 only, never a locked zone or the rain legend', () => {
    expect([...rodOnly.keys()].every((id) => Z1.has(id))).toBe(true);
    expect(rodOnly.has('old-gray')).toBe(false);
    expect(rodOnly.get('sardine')).toBeGreaterThan(0);
  });

  it('zone 2 counts only with its license and a boat that can go there', () => {
    const noLicense = dailyProduction({ boats: [{ typeId: 'motorSkiff' }], harborLevel: 3, hasLicense: () => false });
    expect(noLicense.has('sea-bream')).toBe(false);
    const rowboat = dailyProduction({ boats: [{ typeId: 'rowboat' }], harborLevel: 3, hasLicense: () => true });
    expect(rowboat.has('sea-bream')).toBe(false);
    const skiff = dailyProduction({ boats: [{ typeId: 'motorSkiff' }], harborLevel: 3, hasLicense: (r) => r === 'z2' });
    expect(skiff.get('sea-bream')).toBeGreaterThan(0);
    expect(skiff.has('bonito')).toBe(false); // zone 3 is not in the MVP
  });

  it('boats add to the rod', () => {
    const withBoat = dailyProduction({ boats: [{ typeId: 'rowboat' }], harborLevel: 1, hasLicense: () => false });
    expect(withBoat.get('sardine') ?? 0).toBeGreaterThan(rodOnly.get('sardine') ?? 0);
  });
});

describe('order board', () => {
  it('stays empty below level 3 or while the notice board is a ruin', () => {
    const { board } = setup();
    board.refresh(1, { ...OPEN, harborLevel: 2 });
    expect(board.orders).toHaveLength(0);
    board.refresh(1, { ...OPEN, boardLevel: 0 });
    expect(board.orders).toHaveLength(0);
    expect(board.isAvailable({ harborLevel: 3, boardLevel: 1 })).toBe(true);
  });

  it('posts up to 3 valid orders from what the player can catch', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const { board } = setup(seed);
      board.refresh(1, OPEN);
      expect(board.orders.length).toBe(ORDER_RULES.maxActive);
      for (const o of board.orders) {
        expect(o.lines.length).toBeGreaterThanOrEqual(1);
        expect(o.lines.length).toBeLessThanOrEqual(2);
        expect(o.daysLeft).toBeGreaterThanOrEqual(1);
        expect(o.daysLeft).toBeLessThanOrEqual(3);
        expect(o.premium).toBeGreaterThanOrEqual(1.2);
        expect(o.premium).toBeLessThanOrEqual(1.5);
        expect(o.reward).toBe(orderReward(o));
        for (const l of o.lines) {
          expect(Z1.has(l.speciesId)).toBe(true);
          const range = quantityRange(rodOnly.get(l.speciesId) ?? 0);
          expect(range).not.toBeNull();
          expect(l.quantity).toBeGreaterThanOrEqual(range?.min ?? 0);
          expect(l.quantity).toBeLessThanOrEqual(range?.max ?? 0);
        }
      }
    }
  });

  it('asks for zone 2 fish only when zone 2 is really open', () => {
    const z2Only = new Set(SEA_REGIONS.z2.table.map((c) => c.speciesId).filter((id) => !Z1.has(id)));
    const open = dailyProduction({ boats: [{ typeId: 'motorSkiff' }], harborLevel: 3, hasLicense: (r) => r === 'z2' });
    let sawZone2 = false;
    for (let seed = 1; seed <= 40; seed++) {
      const locked = setup(seed);
      locked.board.refresh(1, { ...OPEN, production: dailyProduction({ boats: [{ typeId: 'motorSkiff' }], harborLevel: 3, hasLicense: () => false }) });
      expect(locked.board.orders.flatMap((o) => o.lines).some((l) => z2Only.has(l.speciesId))).toBe(false);
      const unlocked = setup(seed);
      unlocked.board.refresh(1, { ...OPEN, production: open });
      sawZone2 ||= unlocked.board.orders.flatMap((o) => o.lines).some((l) => z2Only.has(l.speciesId));
    }
    expect(sawZone2).toBe(true);
  });

  it('fills empty slots once a morning; orders expire after their days', () => {
    const s = setup(2, 0);
    s.board.refresh(1, OPEN);
    const first = s.board.orders[0];
    for (const l of first.lines) s.depot.add(l.speciesId, l.quantity);
    expect(s.board.deliver(first.id).ok).toBe(true);
    expect(s.board.orders).toHaveLength(2);
    s.board.refresh(1, OPEN);
    expect(s.board.orders).toHaveLength(2); // same day: no refill
    s.board.refresh(2, OPEN);
    expect(s.board.orders).toHaveLength(3);
    const longest = Math.max(...s.board.orders.map((o) => o.expiresDay));
    s.board.refresh(longest, { ...OPEN, boardLevel: 0 });
    expect(s.board.orders.every((o) => o.expiresDay > longest)).toBe(true);
  });

  it('refuses a delivery with too few fish and changes nothing', () => {
    const s = setup();
    s.board.restore({ serial: 1, filledDay: 1, orders: [sardineOrder()], history: [] });
    s.depot.add('sardine', 59);
    const q = s.board.quote('order-lokanta');
    expect(q.ok).toBe(false);
    expect(q.missing).toEqual([{ speciesId: 'sardine', need: 60, have: 59 }]);
    expect(s.board.deliver('order-lokanta')).toEqual({ ok: false, reason: 'not-enough-fish' });
    expect(s.depot.count('sardine')).toBe(59);
    expect(s.wallet.balance).toBe(0);
    expect(s.reputation.stars).toBe(0);
    expect(s.events).toEqual([]);
  });

  it('delivers 60 Sardalya for 288 ₵ and order reputation, exactly once', () => {
    const s = setup();
    s.board.restore({ serial: 1, filledDay: 1, orders: [sardineOrder()], history: [] });
    s.depot.add('sardine', 65);
    expect(s.board.quote('order-lokanta')).toMatchObject({ ok: true, coins: 288, stars: 58 });
    const r = s.board.deliver('order-lokanta');
    expect(r).toEqual({ ok: true, orderId: 'order-lokanta', coins: 288, stars: 58, balance: 288 });
    expect(s.depot.count('sardine')).toBe(5);
    expect(s.wallet.balance).toBe(288);
    // GDD 06 §8.1: 288 ₵ + 58 ★ (57.6 rounds to 58; the −2 ₵ carries to the next order).
    expect(s.reputation.stars).toBe(58);
    expect(s.board.orders).toHaveLength(0);
    expect(s.board.history.map((o) => o.status)).toEqual(['delivered']);
    expect(s.events.map((e) => e.type)).toEqual(['order-delivered', 'coins-earned']);

    s.depot.add('sardine', 60);
    expect(s.board.deliver('order-lokanta')).toEqual({ ok: false, reason: 'not-open' });
    expect(s.depot.count('sardine')).toBe(65);
    expect(s.wallet.balance).toBe(288);
    expect(s.reputation.stars).toBe(58);
    expect(s.events).toHaveLength(2);
  });

  it('delivers a two-line order in full or not at all', () => {
    const s = setup();
    const order: BoardOrder = {
      ...sardineOrder(),
      id: 'order-2',
      lines: [
        { speciesId: 'sardine', quantity: 4 },
        { speciesId: 'red-mullet', quantity: 2 },
      ],
      reward: 0,
    };
    s.board.restore({ serial: 2, filledDay: 1, orders: [{ ...order, reward: orderReward(order) }], history: [] });
    s.depot.add('sardine', 4);
    s.depot.add('red-mullet', 1);
    expect(s.board.deliver('order-2')).toEqual({ ok: false, reason: 'not-enough-fish' });
    expect(s.depot.count('sardine')).toBe(4);
    s.depot.add('red-mullet', 1);
    expect(s.board.deliver('order-2').ok).toBe(true);
    expect(s.depot.count('sardine')).toBe(0);
    expect(s.depot.count('red-mullet')).toBe(0);
  });

  it('saves and loads as plain JSON', () => {
    const a = setup(5);
    a.board.refresh(1, OPEN);
    const json = JSON.parse(JSON.stringify(a.board.serialize()));
    const b = setup(6);
    b.board.restore(json);
    expect(b.board.orders).toEqual(a.board.orders);
    // Loaded on the same day: no second fill.
    b.board.refresh(1, OPEN);
    expect(b.board.orders).toEqual(a.board.orders);
  });
});
