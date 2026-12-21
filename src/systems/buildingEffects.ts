import { BUILDINGS, LIGHTHOUSE_RARITY_MULTIPLIER, PIER_BASE_BERTHS, PIER_MAX_BERTHS, type BuildingId } from '../data/buildings';
import { STALL_CAPACITY_BY_LEVEL } from '../data/economy';
import { DEPOT_CAPACITY_BY_LEVEL } from '../data/inventory';

/**
 * What the buildings do, as one pure function of their levels (GDD 19.1). The game applies
 * the result to the depot, the market, the fleet and fishing. Because the effects are always
 * recomputed from the levels, and never added step by step, a bonus can never count twice.
 */
export interface BuildingEffects {
  /** Depot capacity in units: Dock Shed 60 + Warehouse (GDD 14). */
  readonly depotCapacity: number;
  /** Fish Stall level 1–3: daily capacity 80 / 135 / 215 units. */
  readonly stallLevel: number;
  readonly stallCapacity: number;
  /** Berths on the Old Pier: 2 + one per extension, at most 5. */
  readonly berths: number;
  /** Rarity multiplier on Uncommon+ fish: ×1.10 with the restored lighthouse (GDD 13.3). */
  readonly rarityMultiplier: number;
  /** Net upgrades are offered (Net Workshop). The upgrades themselves come in a later phase. */
  readonly netUpgradesOpen: boolean;
  /** The order board is repaired (Notice Board). */
  readonly orderBoardOpen: boolean;
}

export type BuildingLevels = Readonly<Record<BuildingId, number>>;

export function startingLevels(): Record<BuildingId, number> {
  const out = {} as Record<BuildingId, number>;
  for (const id of Object.keys(BUILDINGS) as BuildingId[]) {
    out[id] = BUILDINGS[id].startLevel;
  }
  return out;
}

function clampIndex(values: readonly number[], index: number): number {
  return values[Math.max(0, Math.min(values.length - 1, index))];
}

export function buildingEffects(levels: BuildingLevels): BuildingEffects {
  const stallLevel = Math.max(1, levels.stall);
  return {
    depotCapacity: clampIndex(DEPOT_CAPACITY_BY_LEVEL, levels.warehouse),
    stallLevel,
    stallCapacity: clampIndex(STALL_CAPACITY_BY_LEVEL, stallLevel - 1),
    berths: Math.min(PIER_MAX_BERTHS, PIER_BASE_BERTHS + Math.max(0, levels.pier)),
    rarityMultiplier: levels.lighthouse >= 1 ? LIGHTHOUSE_RARITY_MULTIPLIER : 1,
    netUpgradesOpen: levels.netWorkshop >= 1,
    orderBoardOpen: levels.noticeBoard >= 1,
  };
}
