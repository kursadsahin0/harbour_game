import { BOAT_TYPES, type BoatTypeId } from '../boats';

/**
 * Boat upgrades, condition and paint (GDD 04 §6.4, GDD 09 §15, GDD 21 §21.8). Costs are shares of
 * the boat's price; hold +25% per level; engine −12% trip time per level (multiplicative); net
 * Uncommon+ weights ×1.15 / ×1.30 / ×1.50 and needs the Net Workshop at the same level.
 */
export type UpgradeKind = 'hold' | 'engine' | 'net';
export const UPGRADE_KINDS: readonly UpgradeKind[] = ['hold', 'engine', 'net'];
export const MAX_UPGRADE = 3;

export const UPGRADE_COST_SHARE: Readonly<Record<UpgradeKind, readonly number[]>> = {
  hold: [0.3, 0.6, 1.0],
  engine: [0.3, 0.6, 1.0],
  net: [0.25, 0.5, 0.9],
};

/** Items needed for a level (1-based index − 1). */
export const UPGRADE_ITEMS: Readonly<Record<UpgradeKind, ReadonlyArray<Readonly<Record<string, number>>>>> = {
  hold: [{}, { timber: 4 }, { timber: 8, tar: 2 }],
  engine: [{}, { metalScrap: 4 }, { brassPropeller: 1 }],
  net: [{}, { netBundle: 1 }, { netBundle: 2 }],
};

export const HOLD_PER_LEVEL = 0.25;
export const ENGINE_PER_LEVEL = 0.12;
export const NET_MULTIPLIER: readonly number[] = [1, 1.15, 1.3, 1.5];

export const WEAR_PER_TRIP = 6;
export const WEAR_PLATED = 3;
export const LOW_CONDITION = 50;
export const LOW_CONDITION_CATCH = 0.85;
export const MIN_CONDITION_TO_SAIL = 20;
/** Repair cost per missing percent: boat price × this. */
export const REPAIR_SHARE_PER_PERCENT = 0.004;
export const REPAIR_KIT_PERCENT = 40;

export const PAINTS: ReadonlyArray<{ readonly id: string; readonly tint: number; readonly tr: string; readonly en: string }> = [
  { id: 'natural', tint: 0xffffff, tr: 'Doğal', en: 'Natural' },
  { id: 'sea', tint: 0x9fd3ff, tr: 'Deniz Mavisi', en: 'Sea Blue' },
  { id: 'moss', tint: 0xb6e3a0, tr: 'Yosun', en: 'Moss' },
  { id: 'sunset', tint: 0xffc49a, tr: 'Gün Batımı', en: 'Sunset' },
  { id: 'pearl', tint: 0xf4efe4, tr: 'İnci', en: 'Pearl' },
  { id: 'storm', tint: 0xb4b9c8, tr: 'Fırtına', en: 'Storm' },
];
export const PAINT_PRICE = 80;

export function upgradeCost(type: BoatTypeId, kind: UpgradeKind, toLevel: number): number {
  const share = UPGRADE_COST_SHARE[kind][toLevel - 1];
  return share === undefined ? Infinity : Math.round(BOAT_TYPES[type].price * share);
}

export function repairCost(type: BoatTypeId, missingPercent: number, discount = 0): number {
  return Math.max(0, Math.round(BOAT_TYPES[type].price * REPAIR_SHARE_PER_PERCENT * missingPercent * (1 - discount)));
}
