import { ALL_SPECIES, MAX_RARITY_MULTIPLIER } from '../data/fishing';
import type { RegionCatch } from '../data/seaRegions';
import { speciesOf } from './FishInventory';
import type { Rng } from './fishRoll';

/**
 * A boat's catch at the end of a trip (GDD 5.4), as a pure function:
 *
 *   left = capacity
 *   while left > 0:
 *     species = weighted pick from the zone table
 *     if species.units <= left: add it, left -= its units
 *     else: add the zone's cheapest 1-unit species, left -= 1
 *
 * So the hold is always filled exactly to its capacity. Rarity multipliers (GDD 13.3) are applied
 * to the table first with `boostedTable`; today only the restored lighthouse exists.
 */
export interface FishCount {
  readonly speciesId: string;
  readonly count: number;
}

/** The zone's cheapest species that takes one unit: the filler when a big fish does not fit. */
export function cheapestSingleUnit(table: readonly RegionCatch[]): string {
  let best: { id: string; value: number } | null = null;
  for (const entry of table) {
    const s = speciesOf(entry.speciesId);
    if (s.units === 1 && (best === null || s.baseValue < best.value)) {
      best = { id: s.id, value: s.baseValue };
    }
  }
  if (!best) {
    throw new Error('A zone table needs at least one 1-unit species');
  }
  return best.id;
}

/**
 * The zone table with a rarity multiplier on Uncommon+ weights (GDD 13.3). Capped at ×4
 * (AC-07). A multiplier of 1 returns the table unchanged.
 */
export function boostedTable(table: readonly RegionCatch[], multiplier: number): readonly RegionCatch[] {
  if (!(multiplier > 1)) {
    return table;
  }
  const m = Math.min(multiplier, MAX_RARITY_MULTIPLIER);
  return table.map((e) => (speciesOf(e.speciesId).rarity === 'common' ? e : { ...e, weight: e.weight * m }));
}

/** One weighted pick from a zone table. */
export function pickFromTable(table: readonly RegionCatch[], rng: Rng): string {
  const total = table.reduce((sum, e) => sum + e.weight, 0);
  let roll = rng() * total;
  for (const entry of table) {
    roll -= entry.weight;
    if (roll < 0) {
      return entry.speciesId;
    }
  }
  // Only reachable through floating-point rounding: the last entry takes the rest.
  return table[table.length - 1].speciesId;
}

/** Fills a hold of `capacityUnits` from the zone table. Listed in the species table order. */
export function rollBoatCatch(table: readonly RegionCatch[], capacityUnits: number, rng: Rng): FishCount[] {
  if (!Number.isInteger(capacityUnits) || capacityUnits < 0) {
    throw new Error(`Capacity must be a non-negative whole number, got ${capacityUnits}`);
  }
  const filler = cheapestSingleUnit(table);
  const counts = new Map<string, number>();
  let left = capacityUnits;
  while (left > 0) {
    const picked = pickFromTable(table, rng);
    const units = speciesOf(picked).units;
    const id = units <= left ? picked : filler;
    counts.set(id, (counts.get(id) ?? 0) + 1);
    left -= units <= left ? units : 1;
  }
  return sortCounts(counts);
}

export function sortCounts(counts: ReadonlyMap<string, number>): FishCount[] {
  return ALL_SPECIES.filter((s) => (counts.get(s.id) ?? 0) > 0).map((s) => ({ speciesId: s.id, count: counts.get(s.id) ?? 0 }));
}

/** Depot units a list of fish takes. */
export function unitsOf(fish: readonly FishCount[]): number {
  return fish.reduce((sum, f) => sum + f.count * speciesOf(f.speciesId).units, 0);
}

export function fishTotal(fish: readonly FishCount[]): number {
  return fish.reduce((sum, f) => sum + f.count, 0);
}
