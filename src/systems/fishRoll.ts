import {
  LEGENDARY_CHANCE_PER_SUCCESS,
  LEGENDARY_SPECIES,
  MAX_RARITY_MULTIPLIER,
  PERFECT_MULTIPLIER,
  ZONE_1_SPECIES,
  type SpeciesDef,
} from '../data/fishing';

/** A random source returning values in [0, 1). Injected so tests can use a fixed sequence. */
export type Rng = () => number;

export interface CatchContext {
  /** Perfect hook: Uncommon-or-better weights are multiplied. */
  readonly perfect: boolean;
  /** Rain enables the legendary roll (GDD 13.4); the caller reads it from WeatherSystem. */
  readonly raining: boolean;
  /** Other rarity multipliers on Uncommon+ (restored lighthouse ×1.10, GDD 13.3). Default 1. */
  readonly rarityBonus?: number;
}

/**
 * The zone 1 table after the rarity multipliers, before normalising. The multipliers stack
 * (Perfect ×1.5, lighthouse ×1.10, ...) on Uncommon+ only, capped at ×4 in total (AC-07).
 */
export function weightedTable(perfect: boolean, rarityBonus = 1): ReadonlyArray<{ species: SpeciesDef; weight: number }> {
  const total = Math.min((perfect ? PERFECT_MULTIPLIER : 1) * Math.max(1, rarityBonus), MAX_RARITY_MULTIPLIER);
  return ZONE_1_SPECIES.map((species) => {
    const multiplier = species.rarity !== 'common' ? total : 1;
    return { species, weight: species.weight * multiplier };
  });
}

/** Chance of each zone 1 species on one successful catch (sums to 1). */
export function speciesChances(perfect: boolean, rarityBonus = 1): Map<string, number> {
  const table = weightedTable(perfect, rarityBonus);
  const total = table.reduce((sum, e) => sum + e.weight, 0);
  return new Map(table.map((e) => [e.species.id, e.weight / total]));
}

/** Picks one zone 1 species from the weighted table. */
export function pickSpecies(rng: Rng, perfect: boolean, rarityBonus = 1): SpeciesDef {
  const table = weightedTable(perfect, rarityBonus);
  const total = table.reduce((sum, e) => sum + e.weight, 0);
  let roll = rng() * total;
  for (const entry of table) {
    roll -= entry.weight;
    if (roll < 0) {
      return entry.species;
    }
  }
  // Only reachable through floating-point rounding: the last entry takes the rest.
  return table[table.length - 1].species;
}

/** The catch on one successful hook. The legendary roll comes first, and only when raining. */
export function rollCatch(rng: Rng, context: CatchContext): SpeciesDef {
  if (context.raining && rng() < LEGENDARY_CHANCE_PER_SUCCESS) {
    return LEGENDARY_SPECIES;
  }
  return pickSpecies(rng, context.perfect, context.rarityBonus ?? 1);
}
