import { BOAT_TYPES, type BoatTypeId } from '../data/boats';
import { BAMBOO_ROD, FISHING_TIMING, type RodDef } from '../data/fishing';
import { ROD_ESTIMATE } from '../data/orderBoard';
import { REGION_ORDER, SEA_REGIONS, type RegionId } from '../data/seaRegions';
import { speciesOf } from './FishInventory';

/**
 * The player's daily production estimate per species (GDD 8.1: "by the player's boats and open
 * zones"). Pure. A zone counts only if it is open now (harbor level, and a license where one is
 * needed), so an order can never ask for a fish from a locked zone.
 *
 * Per boat and zone: trips per day × hold units × the species' share of the catch, where a
 * pick of species s takes s.units of the hold (expected count = units × w_s / Σ w·u).
 * A boat can fish one zone at a time, so each boat counts the zone that gives the most of that species.
 */
export interface ProductionInput {
  readonly boats: ReadonlyArray<{ readonly typeId: BoatTypeId }>;
  readonly harborLevel: number;
  hasLicense(regionId: RegionId): boolean;
  readonly rod?: RodDef;
}

export function isZoneOpen(regionId: RegionId, harborLevel: number, hasLicense: (id: RegionId) => boolean): boolean {
  const r = SEA_REGIONS[regionId];
  return r.inMvp && harborLevel >= r.unlockHarborLevel && (!r.needsLicense || hasLicense(regionId));
}

/** Expected fish of each species per unit of hold in a zone. */
function perUnit(regionId: RegionId): Map<string, number> {
  const table = SEA_REGIONS[regionId].table;
  const units = table.reduce((s, c) => s + c.weight * speciesOf(c.speciesId).units, 0);
  const out = new Map<string, number>();
  if (units <= 0) return out;
  for (const c of table) out.set(c.speciesId, (out.get(c.speciesId) ?? 0) + c.weight / units);
  return out;
}

/** Rod catches per day: the working window × time share / one cast-wait-reel cycle. */
export function rodCatchesPerDay(rod: RodDef = BAMBOO_ROD): number {
  const cycleMs = (rod.waitMinMs + rod.waitMaxMs) / 2 + FISHING_TIMING.reelMs + FISHING_TIMING.powerBarPeriodMs / 2;
  return (ROD_ESTIMATE.daySeconds * 1000 * ROD_ESTIMATE.timeShare) / cycleMs;
}

/** Species id → fish per day the player could bring in now. Only species above zero are listed. */
export function dailyProduction(input: ProductionInput): Map<string, number> {
  const out = new Map<string, number>();
  const add = (id: string, n: number): void => {
    if (n > 0) out.set(id, (out.get(id) ?? 0) + n);
  };

  // Rod: zone 1 only, one fish per catch.
  const z1 = SEA_REGIONS.z1.table;
  const weightSum = z1.reduce((s, c) => s + c.weight, 0);
  const rodPerDay = rodCatchesPerDay(input.rod);
  if (weightSum > 0) {
    for (const c of z1) add(c.speciesId, (rodPerDay * c.weight) / weightSum);
  }

  const open = REGION_ORDER.filter((id) => isZoneOpen(id, input.harborLevel, (r) => input.hasLicense(r)));
  const shares = new Map(open.map((id) => [id, perUnit(id)] as const));
  for (const boat of input.boats) {
    const type = BOAT_TYPES[boat.typeId];
    if (!type) continue;
    const best = new Map<string, number>();
    for (const id of open) {
      const trip = type.trips[id];
      if (!trip) continue;
      for (const [speciesId, share] of shares.get(id) ?? []) {
        const n = trip.perDay * type.capacityUnits * share;
        best.set(speciesId, Math.max(best.get(speciesId) ?? 0, n));
      }
    }
    for (const [speciesId, n] of best) add(speciesId, n);
  }
  return out;
}
