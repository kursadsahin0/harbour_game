import { describe, expect, it } from 'vitest';
import { DAILY_POOL, dailyReward } from '../data/quests';
import { eventAmount } from './questProgress';
import { seededRng } from '../utils/rng';
import { DailyQuestSystem, type DailyContext } from './DailyQuestSystem';
import { EconomySystem } from './EconomySystem';
import type { GameEvent } from './gameEvents';
import { ReputationSystem } from './ReputationSystem';
import { RewardService } from './RewardService';

const ALL: DailyContext = { harborLevel: 2, ownsBoat: true, hasFishOfTheDay: true };

function setup(seed = 1) {
  const wallet = new EconomySystem(0);
  const reputation = new ReputationSystem(0);
  const daily = new DailyQuestSystem(new RewardService(wallet, reputation), seededRng(seed));
  return { wallet, reputation, daily };
}

let n = 0;
/** Events that finish any pool quest. */
function finishAll(daily: DailyQuestSystem): void {
  for (const q of daily.quests) {
    const o = q.def.objective;
    const events: GameEvent[] = [];
    switch (o.kind) {
      case 'catch':
        for (let i = 0; i < o.amount; i++)
          events.push({ type: 'fish-caught', key: `c${++n}`, source: 'rod', speciesId: o.filter?.rarity ? 'golden-goby' : 'sardine', count: 1, grade: 'perfect' });
        break;
      case 'sell':
        events.push({ type: 'fish-sold', key: `s${++n}`, speciesId: 'sardine', channel: 'stall', quantity: o.amount, earned: 40, fishOfTheDay: true });
        break;
      case 'earn':
        events.push({ type: 'fish-sold', key: `s${++n}`, speciesId: 'sardine', channel: 'stall', quantity: 100, earned: o.amount, fishOfTheDay: false });
        break;
      case 'trip':
        for (let i = 0; i < o.amount; i++) events.push({ type: 'trip-completed', key: `t${++n}`, boatId: 'b' });
        break;
      case 'perfectHit':
        for (let i = 0; i < o.amount; i++) events.push({ type: 'perfect-fishing-hit', key: `p${++n}` });
        break;
      default:
        throw new Error(o.kind);
    }
    for (const e of events) daily.handle(e);
  }
}

describe('daily quest targets match the GDD pool (16.4) one by one', () => {
  const byId = Object.fromEntries(DAILY_POOL.map((d) => [d.id, d.objective]));

  it('has exactly the six GDD targets', () => {
    expect(DAILY_POOL.map((d) => [d.objective.labelTr, d.objective.amount])).toEqual([
      ['Oltayla 15 balık tut', 15],
      ['Günün Balığından 10 sat', 10],
      ['Tezgâhta 400 ₵ sat', 400],
      ['3 Mükemmel vuruş yap', 3],
      ['6 sefer tamamla', 6],
      ['1 Nadir balık tut', 1],
    ]);
  });

  it('counts only what each target names', () => {
    const catchOf = (speciesId: string, source: 'rod' | 'boat', grade: 'perfect' | 'good' | null): GameEvent => ({
      type: 'fish-caught', key: 'k', source, speciesId, count: 1, grade,
    });
    // Rod catches only.
    expect(eventAmount(byId['rod-15'], catchOf('sardine', 'rod', null))).toBe(1);
    expect(eventAmount(byId['rod-15'], catchOf('sardine', 'boat', null))).toBe(0);
    // Perfect hits only, counted from the hit itself, not from a catch (P09.2).
    expect(eventAmount(byId['perfect-3'], { type: 'perfect-fishing-hit', key: 'k' })).toBe(1);
    expect(eventAmount(byId['perfect-3'], catchOf('sardine', 'rod', 'perfect'))).toBe(0);
    expect(eventAmount(byId['perfect-3'], catchOf('sardine', 'rod', 'good'))).toBe(0);
    expect(eventAmount(byId['rod-15'], { type: 'perfect-fishing-hit', key: 'k' })).toBe(0);
    // Rare means the Rare tier: not uncommon, and not epic or legendary either.
    expect(eventAmount(byId['rare-1'], catchOf('golden-goby', 'rod', null))).toBe(1);
    expect(eventAmount(byId['rare-1'], catchOf('red-mullet', 'rod', null))).toBe(0);
    expect(eventAmount(byId['rare-1'], catchOf('moonscale-snapper', 'boat', null))).toBe(0);
    expect(eventAmount(byId['rare-1'], catchOf('old-gray', 'rod', null))).toBe(0);
    // Coins from stall sales only; fish of the day sales only.
    const sale = (channel: 'stall' | 'wholesaler', fishOfTheDay: boolean): GameEvent => ({
      type: 'fish-sold', key: 'k', speciesId: 'sardine', channel, quantity: 5, earned: 20, fishOfTheDay,
    });
    expect(eventAmount(byId['stall-400'], sale('stall', false))).toBe(20);
    expect(eventAmount(byId['stall-400'], sale('wholesaler', false))).toBe(0);
    expect(eventAmount(byId['fotd-10'], sale('stall', true))).toBe(5);
    expect(eventAmount(byId['fotd-10'], sale('stall', false))).toBe(0);
    expect(eventAmount(byId['trips-6'], { type: 'trip-completed', key: 'k', boatId: 'b' })).toBe(1);
  });
});

describe('daily tiers (approved in P09.2, GDD 10 §16.4)', () => {
  const EASY = ['rod-15', 'fotd-10'];
  const MEDIUM = ['stall-400', 'perfect-3'];
  const HARD = ['trips-6', 'rare-1'];

  it('puts each pool entry in its approved tier', () => {
    const tierOf = Object.fromEntries(DAILY_POOL.map((d) => [d.id, d.tier]));
    for (const id of EASY) expect(tierOf[id]).toBe('easy');
    for (const id of MEDIUM) expect(tierOf[id]).toBe('medium');
    for (const id of HARD) expect(tierOf[id]).toBe('hard');
    expect(DAILY_POOL).toHaveLength(6);
  });

  it('draws exactly one easy, one medium and one hard, each from its own tier', () => {
    const seen = { easy: new Set<string>(), medium: new Set<string>(), hard: new Set<string>() };
    for (let seed = 1; seed <= 80; seed++) {
      const { daily } = setup(seed);
      daily.refresh(1, ALL);
      const q = daily.quests;
      expect(q.map((x) => x.tier)).toEqual(['easy', 'medium', 'hard']);
      expect(EASY).toContain(q[0].def.id);
      expect(MEDIUM).toContain(q[1].def.id);
      expect(HARD).toContain(q[2].def.id);
      seen.easy.add(q[0].def.id);
      seen.medium.add(q[1].def.id);
      seen.hard.add(q[2].def.id);
    }
    // The random pick is kept: both entries of every tier come up.
    expect([...seen.easy].sort()).toEqual([...EASY].sort());
    expect([...seen.medium].sort()).toEqual([...MEDIUM].sort());
    expect([...seen.hard].sort()).toEqual([...HARD].sort());
  });

  it('keeps the set for the whole day and draws a new one on the next', () => {
    let changed = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const { daily } = setup(seed);
      daily.refresh(5, ALL);
      const day5 = daily.quests.map((q) => q.def.id);
      for (let i = 0; i < 5; i++) expect(daily.refresh(5, ALL)).toBe(false);
      expect(daily.quests.map((q) => q.def.id)).toEqual(day5);
      expect(daily.refresh(6, ALL)).toBe(true);
      const day6 = daily.quests.map((q) => q.def.id);
      expect(daily.quests.map((q) => q.tier)).toEqual(['easy', 'medium', 'hard']);
      expect(daily.quests.every((q) => q.status === 'in-progress' && q.progress === 0)).toBe(true);
      if (day6.join() !== day5.join()) changed++;
    }
    // A new day is a fresh draw, not a copy of yesterday's set.
    expect(changed).toBeGreaterThan(0);
  });
});

describe('daily quests (GDD 16.4)', () => {
  it('open at harbor level 2', () => {
    const { daily } = setup();
    expect(daily.refresh(1, { ...ALL, harborLevel: 1 })).toBe(false);
    expect(daily.quests).toEqual([]);
    expect(daily.refresh(1, ALL)).toBe(true);
    expect(daily.quests.map((q) => q.tier)).toEqual(['easy', 'medium', 'hard']);
    expect(daily.quests.every((q) => q.status === 'in-progress' && q.progress === 0)).toBe(true);
  });

  it('draws only from the GDD pool and only what the player has unlocked', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const { daily } = setup(seed);
      daily.refresh(1, { harborLevel: 2, ownsBoat: false, hasFishOfTheDay: false });
      const ids = daily.quests.map((q) => q.def.id);
      expect(ids.every((id) => DAILY_POOL.some((d) => d.id === id))).toBe(true);
      expect(ids).not.toContain('trips-6');
      expect(ids).not.toContain('fotd-10');
      expect(ids).toHaveLength(3);
    }
  });

  it('does not draw again on the same day', () => {
    const { daily } = setup(3);
    daily.refresh(1, ALL);
    const first = daily.quests.map((q) => q.def.id);
    finishAll(daily);
    expect(daily.refresh(1, ALL)).toBe(false);
    expect(daily.refresh(1, { ...ALL, harborLevel: 4 })).toBe(false);
    expect(daily.quests.map((q) => q.def.id)).toEqual(first);
    expect(daily.quests.every((q) => q.status === 'completed')).toBe(true);
  });

  it('renews on a new day: fresh progress, the old set is gone', () => {
    const { daily } = setup(4);
    daily.refresh(1, ALL);
    finishAll(daily);
    expect(daily.refresh(2, ALL)).toBe(true);
    expect(daily.currentDay).toBe(2);
    expect(daily.quests.every((q) => q.status === 'in-progress' && q.progress === 0)).toBe(true);
  });

  it('pays the reward of the harbor level it was drawn at (GDD table and the level 5+ formula)', () => {
    expect([dailyReward('easy', 2), dailyReward('medium', 2), dailyReward('hard', 2)]).toEqual([
      { coins: 30, stars: 10 },
      { coins: 50, stars: 15 },
      { coins: 80, stars: 25 },
    ]);
    expect(dailyReward('hard', 3)).toEqual({ coins: 130, stars: 40 });
    expect(dailyReward('medium', 4)).toEqual({ coins: 130, stars: 35 });
    // Level 5: level 4 × 1.6
    expect(dailyReward('easy', 5)).toEqual({ coins: 128, stars: 32 });
    expect(dailyReward('hard', 5)).toEqual({ coins: 352, stars: 88 });
    expect(dailyReward('easy', 1)).toEqual({ coins: 0, stars: 0 });
    const { daily } = setup();
    daily.refresh(1, { ...ALL, harborLevel: 3 });
    expect(daily.quests.map((q) => q.reward.coins)).toEqual([50, 80, 130]);
  });

  it('counts each event once and claims each quest once', () => {
    const { daily, wallet, reputation } = setup(7);
    daily.refresh(1, ALL);
    const e: GameEvent = { type: 'fish-caught', key: 'same', source: 'rod', speciesId: 'sardine', count: 1, grade: 'perfect' };
    daily.handle(e);
    daily.handle(e);
    const touched = daily.quests.filter((q) => q.progress > 0);
    expect(touched.every((q) => q.progress === 1)).toBe(true);

    finishAll(daily);
    expect(daily.claim(0)).toEqual({ ok: true, coins: 30, stars: 10 });
    expect(daily.claim(0)).toEqual({ ok: false, reason: 'already-claimed' });
    expect(wallet.balance).toBe(30);
    expect(reputation.stars).toBe(10);
  });

  it('cannot be claimed while running', () => {
    const { daily, wallet } = setup();
    daily.refresh(1, ALL);
    expect(daily.claim(0)).toEqual({ ok: false, reason: 'not-completed' });
    expect(daily.claim(9)).toEqual({ ok: false, reason: 'no-quest' });
    expect(wallet.balance).toBe(0);
  });

  it('opens the bonus chest (+50% of the total) once all three are claimed, once', () => {
    const { daily, wallet, reputation } = setup(9);
    daily.refresh(1, ALL);
    finishAll(daily);
    daily.claim(0);
    daily.claim(1);
    expect(daily.bonus).toBeNull();
    expect(daily.claimBonus()).toEqual({ ok: false, reason: 'not-ready' });
    daily.claim(2);
    expect(daily.bonus).toEqual({ coins: 80, stars: 25 }); // (30+50+80)/2, (10+15+25)/2
    expect(daily.claimBonus()).toEqual({ ok: true, coins: 80, stars: 25 });
    expect(daily.claimBonus()).toEqual({ ok: false, reason: 'not-ready' });
    expect(wallet.balance).toBe(160 + 80);
    expect(reputation.stars).toBe(50 + 25);
  });

  it('saves and loads as plain JSON without paying twice', () => {
    const a = setup(11);
    a.daily.refresh(5, ALL);
    finishAll(a.daily);
    a.daily.claim(0);
    const json = JSON.parse(JSON.stringify(a.daily.serialize()));

    const b = setup(12);
    b.daily.restore(json);
    expect(b.daily.currentDay).toBe(5);
    expect(b.daily.quests.map((q) => q.status)).toEqual(['claimed', 'completed', 'completed']);
    expect(b.daily.claim(0).ok).toBe(false);
    expect(b.daily.claim(1).ok).toBe(true);
    // Same day after loading: no new draw.
    expect(b.daily.refresh(5, ALL)).toBe(false);
  });
});
