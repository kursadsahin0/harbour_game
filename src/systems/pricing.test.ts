import { describe, expect, it } from 'vitest';
import { ALL_SPECIES } from '../data/fishing';
import { speciesOf } from './FishInventory';
import { dailyDemand, demandMultiplier, eventMultiplier, priceSale } from './pricing';

const anchovy = speciesOf('anchovy');
const mullet = speciesOf('red-mullet');

describe('demand multiplier (GDD 7.2)', () => {
  it('is 1.00 up to D sold today', () => {
    expect(demandMultiplier(1, 40)).toBe(1);
    expect(demandMultiplier(40, 40)).toBe(1);
  });

  it('falls linearly from 1.00 to 0.60 between D and 2D', () => {
    expect(demandMultiplier(50, 40)).toBeCloseTo(0.9, 9);
    expect(demandMultiplier(60, 40)).toBeCloseTo(0.8, 9);
    expect(demandMultiplier(80, 40)).toBeCloseTo(0.6, 9);
  });

  it('stays at 0.60 after 2D', () => {
    expect(demandMultiplier(81, 40)).toBe(0.6);
    expect(demandMultiplier(500, 40)).toBe(0.6);
  });

  it('never drops below the wholesaler price, for any species', () => {
    for (const s of ALL_SPECIES) {
      const D = dailyDemand(s, null);
      for (let n = 1; n <= 3 * D + 2; n++) {
        expect(demandMultiplier(n, D)).toBeGreaterThanOrEqual(0.6 - 1e-12);
        expect(demandMultiplier(n, D)).toBeLessThanOrEqual(1);
      }
    }
  });

  it('uses D by rarity, doubled for the Fish of the Day', () => {
    expect(dailyDemand(anchovy, null)).toBe(40);
    expect(dailyDemand(mullet, null)).toBe(25);
    expect(dailyDemand(speciesOf('golden-goby'), null)).toBe(10);
    expect(dailyDemand(speciesOf('old-gray'), null)).toBe(1);
    expect(dailyDemand(anchovy, 'anchovy')).toBe(80);
    expect(dailyDemand(mullet, 'anchovy')).toBe(25);
  });
});

describe('price formula: base × channel × demand × event', () => {
  it('sells at the base price at the stall', () => {
    const p = priceSale(mullet, 1, { channel: 'stall', soldToday: 0, fishOfTheDay: null });
    expect(p.unitPrices).toEqual([12]);
    expect(p.total).toBe(12);
  });

  it('pays 60% at the wholesaler, with no demand or event', () => {
    const p = priceSale(mullet, 10, { channel: 'wholesaler', soldToday: 999, fishOfTheDay: 'red-mullet' });
    expect(p.channel).toBe(0.6);
    expect(p.event).toBe(1);
    expect(p.demand.every((d) => d === 1)).toBe(true);
    expect(p.total).toBe(72); // 10 × 12 × 0.6
  });

  it('adds ×1.30 for the Fish of the Day at the stall only', () => {
    expect(eventMultiplier(mullet, 'stall', 'red-mullet')).toBe(1.3);
    expect(eventMultiplier(mullet, 'wholesaler', 'red-mullet')).toBe(1);
    expect(eventMultiplier(mullet, 'stall', 'anchovy')).toBe(1);
    const p = priceSale(mullet, 2, { channel: 'stall', soldToday: 0, fishOfTheDay: 'red-mullet' });
    expect(p.total).toBe(31); // 2 × 12 × 1.3 = 31.2
  });

  it('prices each unit on its own as demand falls', () => {
    // Units 40..42 of a common fish (D = 40): 1.00, 0.99, 0.98.
    const p = priceSale(anchovy, 3, { channel: 'stall', soldToday: 39, fishOfTheDay: null });
    expect(p.demand.map((d) => +d.toFixed(4))).toEqual([1, 0.99, 0.98]);
    expect(p.total).toBe(Math.floor(3 * (1 + 0.99 + 0.98)));
  });

  it('rounds the total down once, never per unit', () => {
    // 3 × 0.6 = 1.8 each; 10 units = 18 exactly (no floating-point loss).
    expect(priceSale(anchovy, 10, { channel: 'wholesaler', soldToday: 0, fishOfTheDay: null }).total).toBe(18);
    expect(priceSale(anchovy, 1, { channel: 'wholesaler', soldToday: 0, fishOfTheDay: null }).total).toBe(1);
  });

  it('never pays more for a sale split into single units', () => {
    for (const s of ALL_SPECIES) {
      for (const channel of ['stall', 'wholesaler'] as const) {
        const whole = priceSale(s, 30, { channel, soldToday: 20, fishOfTheDay: null }).total;
        let split = 0;
        for (let i = 0; i < 30; i++) {
          split += priceSale(s, 1, { channel, soldToday: 20 + i, fishOfTheDay: null }).total;
        }
        expect(split).toBeLessThanOrEqual(whole);
      }
    }
  });
});
