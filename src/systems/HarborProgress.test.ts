import { describe, expect, it } from 'vitest';
import { SEA_REGIONS } from '../data/seaRegions';
import { seededRng } from '../utils/rng';
import { boostedTable } from './boatCatch';
import { BoatSystem } from './BoatSystem';
import { ConstructionSystem } from './ConstructionSystem';
import { EconomySystem } from './EconomySystem';
import { ExpeditionSystem } from './ExpeditionSystem';
import { FishInventory } from './FishInventory';
import { speciesChances } from './fishRoll';
import { GameClock } from './GameClock';
import { HarborProgress, unlocksAt } from './HarborProgress';
import { MarketSystem } from './MarketSystem';
import { ReputationSystem } from './ReputationSystem';

function setup(opts: { coins?: number; stars?: number } = {}) {
  const clock = new GameClock();
  const wallet = new EconomySystem(opts.coins ?? 20000);
  const depot = new FishInventory(960);
  const market = new MarketSystem(depot, wallet);
  const boats = new BoatSystem();
  const expeditions = new ExpeditionSystem(boats, depot, wallet, clock, { rng: seededRng(5) });
  const reputation = new ReputationSystem(opts.stars ?? 0);
  const construction = new ConstructionSystem(clock, { harborLevel: reputation.level });
  const progress = new HarborProgress(reputation, construction, { market, boats, expeditions, depot });
  return { clock, wallet, depot, market, boats, expeditions, reputation, construction, progress };
}

function sell(s: ReturnType<typeof setup>, channel: 'stall' | 'wholesaler', count: number): number {
  s.depot.add('sardine', count);
  const r = s.market.sell(s.market.quote('sardine', count, channel));
  if (!r.ok) throw new Error(r.reason);
  return r.earned;
}

describe('reputation from sales', () => {
  it('stall sales give 1 ★ per 10 ₵, the wholesaler gives none', () => {
    const s = setup();
    const earned = sell(s, 'stall', 20);
    expect(s.reputation.stars).toBe(Math.floor(earned / 10));
    const before = s.reputation.stars;
    sell(s, 'wholesaler', 20);
    expect(s.reputation.stars).toBe(before);
  });

  it('coins and reputation stay separate: earning reputation never changes coins', () => {
    const s = setup({ coins: 0 });
    const earned = sell(s, 'stall', 10);
    expect(s.wallet.balance).toBe(earned);
  });

  it('reaching a threshold raises the level everywhere, once', () => {
    const s = setup({ stars: 590 });
    expect(s.boats.quotePurchase('motorSkiff', 99999).reason).toBe('boat-locked');
    s.reputation.awardFixed('test', 10);
    const events = s.progress.update();
    expect(events).toEqual([{ type: 'level-up', from: 2, to: 3 }]);
    expect(s.progress.update()).toEqual([]);
    expect(s.boats.harborLevel).toBe(3);
    expect(s.market.harborLevel).toBe(3);
    expect(s.construction.level).toBe(3);
  });
});

describe('boats and zones with harbor levels', () => {
  it('Motorbot opens at level 3, Trol at level 4', () => {
    const s = setup({ stars: 200 });
    expect(s.boats.quotePurchase('motorSkiff', 99999).reason).toBe('boat-locked');
    s.reputation.awardFixed('a', 400);
    expect(s.boats.quotePurchase('motorSkiff', 99999).ok).toBe(true);
    expect(s.boats.quotePurchase('trawler', 99999).reason).toBe('boat-locked');
    s.reputation.awardFixed('b', 900);
    expect(s.boats.quotePurchase('trawler', 99999).ok).toBe(true);
  });

  it('B2 needs level 3, then the 600 ₵ license', () => {
    const s = setup({ stars: 200, coins: 1000 });
    expect(s.expeditions.regionStatus('z2').reason).toBe('region-locked');
    expect(s.expeditions.quoteLicense('z2', s.wallet.balance).reason).toBe('region-locked');
    s.reputation.awardFixed('a', 400);
    expect(s.expeditions.regionStatus('z2').reason).toBe('license-required');
    const quote = s.expeditions.quoteLicense('z2', s.wallet.balance);
    expect(quote).toMatchObject({ ok: true, price: 600 });
    expect(s.expeditions.buyLicense(quote)).toMatchObject({ ok: true, balance: 400 });
    expect(s.expeditions.regionStatus('z2').open).toBe(true);
    // The same quote again, and a fresh one, are both refused: no double payment.
    expect(s.expeditions.buyLicense(quote)).toEqual({ ok: false, reason: 'stale-quote' });
    expect(s.expeditions.quoteLicense('z2', s.wallet.balance).reason).toBe('already-licensed');
    expect(s.wallet.balance).toBe(400);
  });

  it('refuses the license with too little money', () => {
    const s = setup({ stars: 600, coins: 599 });
    const quote = s.expeditions.quoteLicense('z2', s.wallet.balance);
    expect(quote.reason).toBe('insufficient-funds');
    expect(s.expeditions.buyLicense(quote)).toEqual({ ok: false, reason: 'insufficient-funds' });
    expect(s.wallet.balance).toBe(599);
  });

  it('B3 stays locked through the whole MVP, even at level 5', () => {
    const s = setup({ stars: 5000 });
    expect(s.reputation.level).toBe(5);
    expect(s.expeditions.regionStatus('z3').reason).toBe('region-unavailable');
    expect(s.expeditions.quoteLicense('z3', 99999).reason).toBe('region-unavailable');
    expect(s.expeditions.quoteLicense('z1', 99999).reason).toBe('no-license-needed');
  });

  it('a boat bought at level 3 can sail to B2 once licensed', () => {
    const s = setup({ stars: 600 });
    s.expeditions.buyLicense(s.expeditions.quoteLicense('z2', s.wallet.balance));
    const bought = s.boats.buy(s.boats.quotePurchase('motorSkiff', s.wallet.balance), s.wallet);
    if (!bought.ok) throw new Error(bought.reason);
    expect(s.expeditions.checkDispatch(bought.boat.id, 'z2').ok).toBe(true);
  });
});

describe('lighthouse rarity bonus', () => {
  it('multiplies only Uncommon+ weights and keeps the table otherwise', () => {
    const table = SEA_REGIONS.z1.table;
    expect(boostedTable(table, 1)).toBe(table);
    const boosted = boostedTable(table, 1.1);
    table.forEach((e, i) => {
      const common = e.speciesId === 'anchovy' || e.speciesId === 'sardine' || e.speciesId === 'horse-mackerel';
      expect(boosted[i].weight).toBeCloseTo(common ? e.weight : e.weight * 1.1);
    });
  });

  it('rod chances move towards rarer fish, capped at ×4 in total', () => {
    const base = speciesChances(false);
    const lit = speciesChances(false, 1.1);
    const huge = speciesChances(true, 100);
    const capped = speciesChances(true, 4 / 1.5);
    expect(huge).toEqual(capped);
    const sumRare = (m: Map<string, number>): number => [...m].filter(([id]) => id === 'red-mullet' || id === 'garfish').reduce((a, [, v]) => a + v, 0);
    expect(sumRare(lit)).toBeGreaterThan(sumRare(base));
  });

  it('is applied to the fleet when the lighthouse is restored', () => {
    const s = setup({ stars: 1500 });
    s.construction.start(s.construction.quote('lighthouse', null, s.wallet.balance), s.wallet);
    s.clock.advance(60_000);
    const events = s.progress.update();
    expect(events[0]).toMatchObject({ type: 'built', buildingId: 'lighthouse', stars: 500 });
    expect(s.expeditions.rarityMultiplier).toBe(1.1);
    // 1500 + 500 = 2000 ★: still level 4.
    expect(s.reputation.level).toBe(4);
  });
});

describe('level unlocks', () => {
  it('lists what each level opens, marking what is not in the game yet', () => {
    const at3 = unlocksAt(3).map((u) => u.text);
    expect(at3).toEqual(expect.arrayContaining(['Motorbot', 'İskele uzatma 2', 'Depo Sv.2', 'Balık Tezgâhı Sv.2', 'B2 Kıyı Resifi lisansı']));
    expect(unlocksAt(4).map((u) => u.text)).toEqual(expect.arrayContaining(['Trol Teknesi', 'Deniz Feneri', 'Ağ Atölyesi']));
    expect(unlocksAt(2).find((u) => u.text === 'Fiberglas olta')?.inGame).toBe(false);
  });
});
