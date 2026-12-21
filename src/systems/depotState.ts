import { FILL_HIGH_RATIO, FILL_MID_RATIO } from '../data/inventory';
import type { FishInventory, Stack } from './FishInventory';

/** Fill bar colour band: low = green, mid = yellow, high = red. */
export type FillLevel = 'low' | 'mid' | 'high';

export function fillLevel(usedUnits: number, capacity: number): FillLevel {
  const ratio = capacity > 0 ? usedUnits / capacity : 1;
  if (ratio >= FILL_HIGH_RATIO) {
    return 'high';
  }
  if (ratio >= FILL_MID_RATIO) {
    return 'mid';
  }
  return 'low';
}

/** Everything the depot screen shows, computed from the inventory. No Phaser here. */
export interface DepotSummary {
  readonly stacks: readonly Stack[];
  readonly totalFish: number;
  readonly usedUnits: number;
  readonly capacity: number;
  /** 0..1 */
  readonly ratio: number;
  readonly level: FillLevel;
  readonly isEmpty: boolean;
  readonly isFull: boolean;
}

export function depotSummary(inventory: FishInventory): DepotSummary {
  const usedUnits = inventory.usedUnits;
  const capacity = inventory.capacity;
  return {
    stacks: inventory.stacks(),
    totalFish: inventory.total,
    usedUnits,
    capacity,
    ratio: capacity > 0 ? Math.min(1, usedUnits / capacity) : 1,
    level: fillLevel(usedUnits, capacity),
    isEmpty: inventory.total === 0,
    isFull: inventory.isFull,
  };
}
