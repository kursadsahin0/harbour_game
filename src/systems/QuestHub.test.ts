import { describe, expect, it } from 'vitest';
import { seededRng } from '../utils/rng';
import { BoatSystem } from './BoatSystem';
import { ConstructionSystem } from './ConstructionSystem';
import { EconomySystem } from './EconomySystem';
import { ExpeditionSystem } from './ExpeditionSystem';
import { FishInventory } from './FishInventory';
import { GameClock } from './GameClock';
import { GameEventBridge } from './GameEventBridge';
import { HarborProgress } from './HarborProgress';
import { MarketSystem } from './MarketSystem';
import { QuestHub } from './QuestHub';
import { ReputationSystem } from './ReputationSystem';

function setup(opts: { coins?: number; stars?: number; seed?: number } = {}) {
  const clock = new GameClock();
  const economy = new EconomySystem(opts.coins ?? 150);
  const inventory = new FishInventory(960);
  const market = new MarketSystem(inventory, economy);
  market.startNewDay(seededRng(1));
  const boats = new BoatSystem();
  const expeditions = new ExpeditionSystem(boats, inventory, economy, clock, { rng: seededRng(2) });
  const reputation = new ReputationSystem(opts.stars ?? 0);
  const construction = new ConstructionSystem(clock, { harborLevel: reputation.level });
  const progress = new HarborProgress(reputation, construction, { market, boats, expeditions, depot: inventory });
  const hub = new QuestHub({ economy, reputation, inventory, construction, boats, expeditions, market, rng: seededRng(opts.seed ?? 3) });
  const bridge = new GameEventBridge(hub.bus, { market, boats, expeditions });
  /** One frame of the harbor scene, as far as quests go. */
  const frame = (ms = 0): void => {
    clock.advance(ms);
    for (const e of expeditions.update()) bridge.expedition(e);
    for (const e of progress.update()) bridge.progress(e);
    bridge.update();
    hub.update();
  };
  return { clock, economy, inventory, market, boats, expeditions, reputation, construction, progress, hub, bridge, frame };
}

function rodCatches(s: ReturnType<typeof setup>, n: number): void {
  for (let i = 0; i < n; i++) {
    s.inventory.add('sardine');
    s.bridge.rodCatch('sardine', 'good');
  }
}

describe('quests on the real systems', () => {
  it('runs the first story steps from game events, paying through Economy and Reputation', () => {
    const s = setup();
    const story = s.hub.story;
    story.accept('first-catch');
    rodCatches(s, 5);
    expect(story.current?.status).toBe('completed');
    story.claim('first-catch');
    expect(s.economy.balance).toBe(180);
    expect(s.reputation.stars).toBe(10);

    story.accept('tobias-advice');
    const sold = s.market.sell(s.market.quote('sardine', 1, 'wholesaler'));
    expect(sold.ok).toBe(true);
    expect(story.current?.status).toBe('completed');
    story.claim('tobias-advice');

    // Step 3 is done already: the stall works from the start.
    story.accept('mira-stall');
    expect(story.current?.status).toBe('completed');
  });

  it('counts a boat bought before the quest (state objective) and trips only after accepting', () => {
    const s = setup({ coins: 5000 });
    const bought = s.boats.buy(s.boats.quotePurchase('rowboat', s.economy.balance), s.economy);
    expect(bought.ok).toBe(true);
    s.frame();
    s.hub.story.restore({
      storyIndex: 4,
      quests: ['first-catch', 'tobias-advice', 'mira-stall', 'market-day'].map((id) => ({ id, status: 'claimed' as const, progress: [] })),
    });
    s.hub.story.accept('own-boat');
    expect(s.hub.story.current?.status).toBe('completed');
    s.hub.story.claim('own-boat');

    s.hub.story.accept('set-sail');
    const boat = s.boats.boats[0];
    for (let trip = 0; trip < 3; trip++) {
      const sent = s.expeditions.dispatch(boat.id, 'z1');
      expect(sent.ok).toBe(true);
      s.frame(200_000);
      s.frame(20_000);
    }
    expect(s.hub.story.current?.progress).toEqual([3]);
    expect(s.hub.story.current?.status).toBe('completed');
  });

  it('opens dailies at level 2 and the board after the notice board quest', () => {
    const s = setup({ coins: 1000 });
    expect(s.hub.daily.quests).toHaveLength(0);
    s.reputation.awardFixed('test:200', 200);
    s.frame();
    expect(s.hub.daily.quests).toHaveLength(3);

    s.reputation.awardFixed('test:600', 400);
    s.frame();
    expect(s.hub.boardAvailable).toBe(false);
    expect(s.construction.quote('noticeBoard', null, s.economy.balance).reason).toBe('via-quest');
    s.hub.story.restore({
      storyIndex: 8,
      quests: ['first-catch', 'tobias-advice', 'mira-stall', 'market-day', 'own-boat', 'set-sail', 'need-depot', 'reef-call'].map((id) => ({
        id,
        status: 'claimed' as const,
        progress: [],
      })),
    });
    expect(s.hub.story.accept('notice-board').ok).toBe(true);
    const q = s.construction.quote('noticeBoard', null, s.economy.balance);
    expect(q).toMatchObject({ ok: true, price: 0 });
    expect(s.construction.start(q, s.economy).ok).toBe(true);
    s.frame(10_000);
    expect(s.construction.levelOf('noticeBoard')).toBe(1);
    expect(s.hub.story.current?.status).toBe('completed');
    expect(s.hub.boardAvailable).toBe(true);
    expect(s.hub.orders.orders).toHaveLength(3);
  });

  it('a delivered order counts for "Corvin\'in Siparişi" once', () => {
    const s = setup({ stars: 600 });
    s.construction.allowQuestRepair('noticeBoard');
    s.construction.start(s.construction.quote('noticeBoard', null, 0), s.economy);
    s.frame(10_000);
    const ids = ['first-catch', 'tobias-advice', 'mira-stall', 'market-day', 'own-boat', 'set-sail', 'need-depot', 'reef-call', 'notice-board', 'engine-sound'];
    s.hub.story.restore({ storyIndex: 10, quests: ids.map((id) => ({ id, status: 'claimed' as const, progress: [] })) });
    s.hub.story.accept('corvin-order');
    const order = s.hub.orders.orders[0];
    for (const l of order.lines) s.inventory.add(l.speciesId, l.quantity);
    expect(s.hub.orders.deliver(order.id).ok).toBe(true);
    expect(s.hub.orders.deliver(order.id).ok).toBe(false);
    expect(s.hub.story.current?.progress).toEqual([1]);
  });

  it('keeps the same set on the same day and renews on the next', () => {
    const s = setup({ stars: 600 });
    s.frame();
    const first = s.hub.daily.quests.map((q) => q.def.id);
    s.frame();
    s.frame();
    expect(s.hub.daily.currentDay).toBe(1);
    expect(s.hub.daily.quests.map((q) => q.def.id)).toEqual(first);
    s.hub.day.advance();
    s.frame();
    expect(s.hub.daily.currentDay).toBe(2);
  });

  it('survives a save and load through JSON', () => {
    const a = setup({ stars: 600 });
    a.hub.story.accept('first-catch');
    rodCatches(a, 3);
    a.hub.day.advance();
    a.frame();
    const blob = JSON.stringify(a.hub.serialize());
    expect(blob.length).toBeLessThan(20_000);

    const b = setup({ stars: 600, seed: 99 });
    expect(b.hub.restore(JSON.parse(blob))).toBe(true);
    expect(b.hub.day.day).toBe(2);
    expect(b.hub.story.current?.progress).toEqual([3]);
    expect(b.hub.daily.quests.map((q) => q.def.id)).toEqual(a.hub.daily.quests.map((q) => q.def.id));
    expect(b.hub.restore({ v: 99 })).toBe(false);
    expect(b.hub.restore(null)).toBe(false);
  });

  it('the bus drops a repeated event key', () => {
    const s = setup();
    s.hub.story.accept('first-catch');
    const e = { type: 'fish-caught' as const, key: 'rod:x', source: 'rod' as const, speciesId: 'sardine', count: 1, grade: null };
    expect(s.hub.bus.emit(e)).toBe(true);
    expect(s.hub.bus.emit(e)).toBe(false);
    expect(s.hub.story.current?.progress).toEqual([1]);
  });
});
