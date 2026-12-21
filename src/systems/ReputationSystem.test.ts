import { describe, expect, it } from 'vitest';
import { HARBOR_LEVELS } from '../data/progression';
import { levelForStars, levelProgress, ReputationSystem } from './ReputationSystem';

describe('harbor level from reputation', () => {
  it('uses the GDD thresholds 200 / 600 / 1.500 / 3.500', () => {
    expect(HARBOR_LEVELS.map((l) => l.stars)).toEqual([0, 200, 600, 1500, 3500]);
    expect(levelForStars(0)).toBe(1);
    expect(levelForStars(199)).toBe(1);
    expect(levelForStars(200)).toBe(2);
    expect(levelForStars(599)).toBe(2);
    expect(levelForStars(600)).toBe(3);
    expect(levelForStars(1500)).toBe(4);
    expect(levelForStars(3499)).toBe(4);
    expect(levelForStars(3500)).toBe(5);
    expect(levelForStars(999999)).toBe(5);
  });

  it('reports the stars left to the next level and the bar fraction', () => {
    const p = levelProgress(400);
    expect(p).toMatchObject({ level: 2, levelStart: 200, nextAt: 600, toNext: 200 });
    expect(p.fraction).toBeCloseTo(0.5);
    const top = levelProgress(4000);
    expect(top).toMatchObject({ level: 5, nextAt: null, toNext: 0, fraction: 1 });
  });
});

describe('reputation', () => {
  it('gains 1 ★ per 10 ₵ of stall sales and keeps the remainder for the next star', () => {
    const rep = new ReputationSystem();
    expect(rep.awardCoins('stall', 'sale:1', 45)).toBe(4);
    expect(rep.awardCoins('stall', 'sale:2', 5)).toBe(1);
    expect(rep.stars).toBe(5);
  });

  it('gains 1 ★ per 20 ₵ spent on construction and 1 ★ per 5 ₵ of orders', () => {
    const rep = new ReputationSystem();
    expect(rep.awardCoins('construction', 'build:warehouse:1', 800)).toBe(40);
    expect(rep.awardCoins('order', 'order:a', 702)).toBe(140);
  });

  it('rounds orders to the nearest star with a carry, while stall sales still round down', () => {
    const rep = new ReputationSystem();
    expect(rep.previewCoins('order', 288)).toBe(58);
    expect(rep.awardCoins('order', 'order:a', 288)).toBe(58); // 57.6 → 58, carry −2 ₵
    expect(rep.previewCoins('order', 2)).toBe(0);
    expect(rep.awardCoins('order', 'order:b', 2)).toBe(0); // −2 + 2 = 0
    expect(rep.awardCoins('order', 'order:c', 12)).toBe(2); // 2.4 → 2, carry +2 ₵
    expect(rep.awardCoins('order', 'order:d', 1)).toBe(1); // 3 ₵ = 0.6 → 1, carry −2 ₵
    // 288 + 2 + 12 + 1 = 303 ₵ → round(60.6) = 61 ★ in total.
    expect(rep.stars).toBe(61);
    // Stall sales are untouched: 1 ★ / 10 ₵, rounded down.
    expect(rep.awardCoins('stall', 'sale:1', 19)).toBe(1);
    expect(rep.stars).toBe(62);
  });

  it('never pays the same key twice', () => {
    const rep = new ReputationSystem();
    rep.awardCoins('stall', 'sale:7', 100);
    expect(rep.awardCoins('stall', 'sale:7', 100)).toBe(0);
    expect(rep.awardFixed('quest:1', 10)).toBe(10);
    expect(rep.awardFixed('quest:1', 10)).toBe(0);
    expect(rep.stars).toBe(20);
    expect(rep.hasPaid('sale:7')).toBe(true);
  });

  it('cannot go down: negative, zero and fractional amounts are refused', () => {
    const rep = new ReputationSystem(50);
    expect(rep.awardCoins('stall', 'a', -100)).toBe(0);
    expect(rep.awardCoins('stall', 'b', 0)).toBe(0);
    expect(rep.awardCoins('stall', 'c', 12.5)).toBe(0);
    expect(rep.awardFixed('d', -5)).toBe(0);
    expect(rep.stars).toBe(50);
    expect(() => new ReputationSystem(-1)).toThrow();
  });

  it('can jump several levels at once and reports both ends', () => {
    const rep = new ReputationSystem();
    const changes: Array<[number, number]> = [];
    rep.onChange((c) => changes.push([c.levelBefore, c.levelAfter]));
    rep.awardFixed('big', 1600);
    expect(rep.level).toBe(4);
    expect(changes).toEqual([[1, 4]]);
  });
});
