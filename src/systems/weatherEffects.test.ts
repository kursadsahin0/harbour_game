import { describe, expect, it } from 'vitest';
import { BAMBOO_ROD, LEGENDARY_CHANCE_PER_SUCCESS, LEGENDARY_SPECIES, type RodDef } from '../data/fishing';
import { SEA_REGIONS } from '../data/seaRegions';
import { WEATHER } from '../data/weather';
import { seededRng } from '../utils/rng';
import { BoatSystem } from './BoatSystem';
import { EconomySystem } from './EconomySystem';
import { ExpeditionSystem } from './ExpeditionSystem';
import { FishInventory } from './FishInventory';
import { IDLE_FISHING, stepFishing, type FishingInput, type FishingState } from './fishingState';
import { rollCatch, speciesChances } from './fishRoll';
import { GameClock } from './GameClock';
import { speciesOf } from './FishInventory';

/**
 * Weather on fishing (P10, GDD 13.3, 13.4, 21.2): the rod reads `raining` and the rarity multiplier
 * from the day's weather; boats read the multiplier when their catch is rolled.
 */
const ROD: RodDef = { ...BAMBOO_ROD, waitMinMs: 2000, waitMaxMs: 2000 };
const BASE: FishingInput = { castHeld: false, actionPressed: false, canCast: true, raining: false, dtMs: 16 };

/** Casts, waits for the bite and hooks at once (Perfect); returns the caught species id. */
function perfectCatch(weather: keyof typeof WEATHER, rng: () => number): string | null {
  const w = WEATHER[weather];
  let s: FishingState = IDLE_FISHING;
  const step = (input: Partial<FishingInput>) => (s = stepFishing(s, { ...BASE, raining: w.legendaryRoll, rarityBonus: w.rarityMultiplier, ...input }, ROD, rng).state);
  step({ castHeld: true });
  step({ castHeld: true });
  step({});
  while (s.phase === 'waiting') step({});
  step({ actionPressed: true });
  return s.catchId;
}

const uncommonPlusShare = (chances: Map<string, number>) =>
  [...chances].filter(([id]) => speciesOf(id).rarity !== 'common').reduce((a, [, p]) => a + p, 0);

describe('rain and the rod', () => {
  it('the Old Gray can only bite in rain', () => {
    // A roll of 0 passes the legendary check whenever it is made.
    expect(perfectCatch('rain', () => 0)).toBe(LEGENDARY_SPECIES.id);
    expect(perfectCatch('clear', () => 0)).not.toBe(LEGENDARY_SPECIES.id);
    expect(perfectCatch('cloudy', () => 0)).not.toBe(LEGENDARY_SPECIES.id);
  });

  it('in rain it bites at the GDD rate, 0.2% of successful hooks', () => {
    const rng = seededRng(2024);
    const n = 100_000;
    let legendary = 0;
    for (let i = 0; i < n; i++) if (rollCatch(rng, { perfect: false, raining: true, rarityBonus: 1.1 }).id === LEGENDARY_SPECIES.id) legendary++;
    expect(LEGENDARY_CHANCE_PER_SUCCESS).toBe(0.002);
    expect(legendary / n).toBeGreaterThan(0.0015);
    expect(legendary / n).toBeLessThan(0.0025);
  });

  it('rain multiplies Uncommon+ weights by 1.10; the species weights themselves stay as they are', () => {
    const clear = uncommonPlusShare(speciesChances(false, WEATHER.clear.rarityMultiplier));
    const rain = uncommonPlusShare(speciesChances(false, WEATHER.rain.rarityMultiplier));
    expect(rain).toBeGreaterThan(clear);
    // Odds ratio of Uncommon+ to Common grows by exactly ×1.10.
    expect(rain / (1 - rain) / (clear / (1 - clear))).toBeCloseTo(1.1, 10);
    // Stacks with Perfect (×1.5) under the ×4 cap.
    const perfectRain = uncommonPlusShare(speciesChances(true, 1.1));
    const perfect = uncommonPlusShare(speciesChances(true, 1));
    expect(perfectRain / (1 - perfectRain) / (perfect / (1 - perfect))).toBeCloseTo(1.1, 10);
  });

  it('boats never catch the Old Gray (rod only, GDD 13.4)', () => {
    for (const region of Object.values(SEA_REGIONS)) {
      expect(region.table.some((e) => e.speciesId === LEGENDARY_SPECIES.id)).toBe(false);
    }
  });
});

describe('rain and boats', () => {
  function trips(weatherRarity: number): number {
    const clock = new GameClock();
    const economy = new EconomySystem(100_000);
    const depot = new FishInventory(1_000_000);
    const boats = new BoatSystem();
    const trips = new ExpeditionSystem(boats, depot, economy, clock, { rng: seededRng(31), weatherRarity: () => weatherRarity });
    const bought = boats.buy(boats.quotePurchase('rowboat', economy.balance), economy);
    if (!bought.ok) throw new Error('buy');
    for (let i = 0; i < 400; i++) {
      trips.dispatch(bought.boat.id, 'z1');
      clock.advance(200_000);
      trips.update();
      trips.update();
    }
    return depot.stacks().filter((s) => s.species.rarity !== 'common').reduce((a, s) => a + s.count, 0);
  }

  it('rain raises Uncommon+ boat catches (×1.10 on the zone table at the moment of the catch)', () => {
    expect(trips(WEATHER.rain.rarityMultiplier)).toBeGreaterThan(trips(WEATHER.clear.rarityMultiplier));
  });
});
