import { describe, expect, it } from 'vitest';
import { BUILDINGS } from '../data/buildings';
import { STALL_CAPACITY_BY_LEVEL } from '../data/economy';
import { DEPOT_CAPACITY_BY_LEVEL } from '../data/inventory';
import { BoatSystem } from './BoatSystem';
import { buildingEffects, startingLevels } from './buildingEffects';
import { ConstructionSystem } from './ConstructionSystem';
import { EconomySystem } from './EconomySystem';
import { ExpeditionSystem } from './ExpeditionSystem';
import { FishInventory } from './FishInventory';
import { GameClock } from './GameClock';
import { HarborProgress } from './HarborProgress';
import { MarketSystem } from './MarketSystem';
import { ReputationSystem } from './ReputationSystem';
import { seededRng } from '../utils/rng';

function setup(opts: { coins?: number; stars?: number } = {}) {
  const clock = new GameClock();
  const wallet = new EconomySystem(opts.coins ?? 20000);
  const depot = new FishInventory();
  const market = new MarketSystem(depot, wallet);
  const boats = new BoatSystem();
  const expeditions = new ExpeditionSystem(boats, depot, wallet, clock, { rng: seededRng(3) });
  const reputation = new ReputationSystem(opts.stars ?? 0);
  const construction = new ConstructionSystem(clock, { harborLevel: reputation.level });
  const progress = new HarborProgress(reputation, construction, { market, boats, expeditions, depot });
  return { clock, wallet, depot, market, boats, expeditions, reputation, construction, progress };
}

describe('buying a building', () => {
  it('builds the warehouse: pays, waits the GDD time, then raises the depot once', () => {
    const s = setup({ stars: 200 });
    const quote = s.construction.quote('warehouse', 'p_shore_a', s.wallet.balance);
    expect(quote).toMatchObject({ ok: true, price: 800, seconds: 10, targetLevel: 1, plotId: 'p_shore_a' });
    const started = s.construction.start(quote, s.wallet);
    expect(started.ok).toBe(true);
    expect(s.wallet.balance).toBe(20000 - 800);
    expect(s.construction.plotOf('warehouse')).toBe('p_shore_a');

    s.clock.advance(9_999);
    expect(s.progress.update()).toEqual([]);
    expect(s.depot.capacity).toBe(60);
    s.clock.advance(1);
    const events = s.progress.update();
    expect(events).toEqual([{ type: 'built', buildingId: 'warehouse', level: 1, stars: 40 }]);
    expect(s.depot.capacity).toBe(DEPOT_CAPACITY_BY_LEVEL[1]);
    expect(s.reputation.stars).toBe(240);
    // Further updates change nothing: no double effect, no double reputation.
    s.clock.advance(60_000);
    expect(s.progress.update()).toEqual([]);
    expect(s.depot.capacity).toBe(210);
    expect(s.reputation.stars).toBe(240);
  });

  it('refuses with too little money, and nothing changes', () => {
    const s = setup({ coins: 799, stars: 200 });
    const quote = s.construction.quote('warehouse', 'p_shore_a', s.wallet.balance);
    expect(quote.reason).toBe('insufficient-funds');
    expect(s.construction.start(quote, s.wallet)).toEqual({ ok: false, reason: 'insufficient-funds' });
    expect(s.wallet.balance).toBe(799);
    expect(s.construction.site).toBeNull();
  });

  it('refuses below the harbor level', () => {
    const s = setup();
    expect(s.construction.quote('warehouse', 'p_shore_a', s.wallet.balance).reason).toBe('harbor-level');
    expect(s.construction.quote('lighthouse', null, s.wallet.balance).reason).toBe('harbor-level');
    expect(s.construction.quote('pier', null, s.wallet.balance).reason).toBe('harbor-level');
  });

  it('a second confirm of the same quote does not build twice', () => {
    const s = setup({ stars: 200 });
    const quote = s.construction.quote('pier', null, s.wallet.balance);
    expect(s.construction.start(quote, s.wallet).ok).toBe(true);
    expect(s.construction.start(quote, s.wallet)).toEqual({ ok: false, reason: 'stale-quote' });
    expect(s.wallet.balance).toBe(20000 - 500);
  });

  it('allows one construction at a time', () => {
    const s = setup({ stars: 600 });
    s.construction.start(s.construction.quote('pier', null, s.wallet.balance), s.wallet);
    expect(s.construction.quote('warehouse', 'p_shore_a', s.wallet.balance).reason).toBe('site-busy');
  });

  it('cannot build the same building again once it is at its top level', () => {
    // P15: the Net Workshop has three levels now (net upgrades, GDD 21 §21.9), so it is built to its top.
    const s = setup({ stars: 3500 });
    for (let lv = 1; lv <= 3; lv++) {
      expect(s.construction.start(s.construction.quote('netWorkshop', 'p_shore_b', s.wallet.balance), s.wallet).ok).toBe(true);
      s.clock.advance(400_000);
      s.progress.update();
    }
    expect(s.construction.levelOf('netWorkshop')).toBe(3);
    expect(s.construction.quote('netWorkshop', 'p_shore_a', s.wallet.balance).reason).toBe('max-level');
  });

  it('needs a valid plot for a new building', () => {
    const s = setup({ stars: 1500 });
    expect(s.construction.quote('warehouse', null, s.wallet.balance).reason).toBe('needs-plot');
    expect(s.construction.quote('warehouse', 'p_rock', s.wallet.balance).reason).toBe('wrong-plot');
    s.construction.start(s.construction.quote('warehouse', 'p_shore_a', s.wallet.balance), s.wallet);
    s.clock.advance(10_000);
    s.progress.update();
    // Shore plot A is taken now; the workshop must go to B.
    expect(s.construction.quote('netWorkshop', 'p_shore_a', s.wallet.balance).reason).toBe('plot-occupied');
    expect(s.construction.quote('netWorkshop', 'p_shore_b', s.wallet.balance).ok).toBe(true);
    const options = s.construction.plotOptions('netWorkshop');
    expect(options.map((o) => [o.plot.id, o.failure])).toEqual([
      ['p_shore_a', 'plot-occupied'],
      ['p_shore_b', null],
    ]);
  });

  it('upgrades in place keep the plot', () => {
    const s = setup({ stars: 600 });
    s.construction.start(s.construction.quote('warehouse', 'p_shore_b', s.wallet.balance), s.wallet);
    s.clock.advance(10_000);
    s.progress.update();
    const up = s.construction.quote('warehouse', null, s.wallet.balance);
    expect(up).toMatchObject({ ok: true, plotId: 'p_shore_b', targetLevel: 2, price: 2500, seconds: 30 });
  });

  it('the notice board is repaired through a quest, not with coins', () => {
    const s = setup({ stars: 600 });
    expect(s.construction.quote('noticeBoard', null, s.wallet.balance).reason).toBe('via-quest');
  });

  it('pier extensions add berths, up to 5', () => {
    const s = setup({ stars: 1500 });
    for (let i = 0; i < 3; i++) {
      const q = s.construction.quote('pier', null, s.wallet.balance);
      expect(q.ok).toBe(true);
      s.construction.start(q, s.wallet);
      s.clock.advance(q.seconds * 1000);
      s.progress.update();
    }
    expect(s.boats.berths).toBe(5);
    expect(s.construction.quote('pier', null, s.wallet.balance).reason).toBe('max-level');
    expect(s.wallet.balance).toBe(20000 - 500 - 1500 - 4000);
  });

  it('the stall upgrade raises the daily stall capacity', () => {
    const s = setup({ stars: 600 });
    expect(s.market.capacityLeft('stall')).toBe(STALL_CAPACITY_BY_LEVEL[0]);
    s.construction.start(s.construction.quote('stall', null, s.wallet.balance), s.wallet);
    s.clock.advance(30_000);
    s.progress.update();
    expect(s.market.capacityLeft('stall')).toBe(STALL_CAPACITY_BY_LEVEL[1]);
  });
});

describe('building effects', () => {
  it('are a function of levels only, so applying them twice adds nothing', () => {
    const levels = { ...startingLevels(), warehouse: 2, pier: 1, lighthouse: 1 };
    const a = buildingEffects(levels);
    expect(a).toEqual(buildingEffects(levels));
    expect(a).toMatchObject({ depotCapacity: 460, berths: 3, rarityMultiplier: 1.1, stallLevel: 1, stallCapacity: 80 });
    expect(buildingEffects(startingLevels())).toMatchObject({ depotCapacity: 60, berths: 2, rarityMultiplier: 1 });
  });

  it('the GDD prices are read from one table', () => {
    expect(BUILDINGS.warehouse.levels.map((l) => l.price)).toEqual([800, 2500, 7000]);
    expect(BUILDINGS.pier.levels.map((l) => l.price)).toEqual([500, 1500, 4000]);
    expect(BUILDINGS.stall.levels.map((l) => l.price)).toEqual([1200, 4000]);
    expect(BUILDINGS.lighthouse.levels[0].price).toBe(10000);
    expect(BUILDINGS.netWorkshop.levels[0].price).toBe(1500);
  });
});
