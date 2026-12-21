import type { RegionId } from './seaRegions';

/**
 * Fishing boats, from docs/game-design/04-boats.md (6.3) and 05-economy.md (7.3).
 * Tuning v0.1: every boat number lives here, once. Systems and screens read it from here.
 *
 * Phase 2+ boats (Purse Seiner, Factory Ship) and boat upgrades are not part of this table yet.
 */
export type BoatTypeId = 'rowboat' | 'motorSkiff' | 'trawler';

export interface BoatTrip {
  /** Whole trip: out, fishing and back (GDD 6.2), in game seconds. */
  readonly seconds: number;
  /** Trips that fit in one day's 300 s launch window (GDD 6.3), for the screens. */
  readonly perDay: number;
}

export interface BoatTypeDef {
  readonly id: BoatTypeId;
  readonly nameTr: string;
  readonly nameEn: string;
  /** Purchase price, ₵. */
  readonly price: number;
  /** Harbor level that unlocks the purchase. */
  readonly unlockHarborLevel: number;
  /** Hold size in units, the same units as the depot (GDD 14.1). */
  readonly capacityUnits: number;
  /** Fishers needed to sail. Workers come in a later phase (GDD 8). */
  readonly crew: number;
  /** The zones this boat may fish, with its trip time in each. A zone not listed is not allowed. */
  readonly trips: Readonly<Partial<Record<RegionId, BoatTrip>>>;
  /** Unloading at the pier, in seconds. */
  readonly unloadSeconds: number;
  /** Paid at the start of every trip, ₵. */
  readonly fuelPerTrip: number;
  /** Paid at the night transition, ₵. There is no day cycle yet, so it is shown, not charged. */
  readonly upkeepPerDay: number;
}

export const BOAT_TYPES: Readonly<Record<BoatTypeId, BoatTypeDef>> = {
  rowboat: {
    id: 'rowboat',
    nameTr: 'Kayık',
    nameEn: 'Rowboat',
    price: 350,
    unlockHarborLevel: 1,
    capacityUnits: 12,
    crew: 1,
    trips: { z1: { seconds: 75, perDay: 4 } },
    unloadSeconds: 5,
    fuelPerTrip: 0,
    upkeepPerDay: 5,
  },
  motorSkiff: {
    id: 'motorSkiff',
    nameTr: 'Motorbot',
    nameEn: 'Motor Skiff',
    price: 1800,
    unlockHarborLevel: 3,
    capacityUnits: 24,
    crew: 1,
    trips: { z1: { seconds: 55, perDay: 6 }, z2: { seconds: 90, perDay: 4 } },
    unloadSeconds: 5,
    fuelPerTrip: 8,
    upkeepPerDay: 15,
  },
  trawler: {
    id: 'trawler',
    nameTr: 'Trol Teknesi',
    nameEn: 'Trawler',
    price: 7500,
    unlockHarborLevel: 4,
    capacityUnits: 70,
    crew: 2,
    trips: { z2: { seconds: 100, perDay: 3 }, z3: { seconds: 150, perDay: 2 } },
    unloadSeconds: 8,
    fuelPerTrip: 25,
    upkeepPerDay: 40,
  },
};

/** Shop order, cheapest first. */
export const BOAT_ORDER: readonly BoatTypeId[] = ['rowboat', 'motorSkiff', 'trawler'];

/**
 * The Old Pier starts with 2 berths (GDD 6.6, 07). Each boat takes one. Pier extensions add
 * berths up to 5, but building them belongs to the construction phase.
 */
export const STARTING_BERTHS = 2;
