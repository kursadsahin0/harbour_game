import type { Rarity } from './fishing';

/**
 * Economy data, from docs/game-design/05-economy.md (7.2–7.4), 06-trading.md (8.1) and
 * 07-harbor-construction.md. Tuning v0.1: change numbers here, never in the systems.
 *
 * Sale price (GDD 7.2, the single source):
 *   price = base price(species) × channel multiplier × demand multiplier × event multiplier
 */

/** Starting capital, GDD 7.4. */
export const STARTING_COINS = 150;

/** Harbor level at the start (GDD 10). Levels are earned through progression, a later phase. */
export const STARTING_HARBOR_LEVEL = 1;

export type ChannelId = 'stall' | 'wholesaler' | 'orders';

export interface ChannelDef {
  readonly id: ChannelId;
  readonly nameTr: string;
  /** Channel multiplier. Orders use a per-contract premium instead (see ORDER_RULES). */
  readonly multiplier: number;
  /** The daily demand curve applies (stall only, GDD 7.2). */
  readonly usesDemand: boolean;
  /** Event multipliers such as Fish of the Day apply (stall only, GDD 7.2). */
  readonly usesEvents: boolean;
  /** Units the channel can take per day, or null when unlimited. */
  readonly dailyCapacityUnits: number | null;
  /** Harbor level needed to use the channel. */
  readonly unlockHarborLevel: number;
}

/** Stall capacity in units per day by stall level 1/2/3 (GDD 7.3, 07). */
export const STALL_CAPACITY_BY_LEVEL: readonly number[] = [80, 135, 215];

export const CHANNELS: Readonly<Record<ChannelId, ChannelDef>> = {
  stall: {
    id: 'stall',
    nameTr: 'Balık Tezgâhı',
    multiplier: 1.0,
    usesDemand: true,
    usesEvents: true,
    dailyCapacityUnits: STALL_CAPACITY_BY_LEVEL[0],
    unlockHarborLevel: 1,
  },
  wholesaler: {
    id: 'wholesaler',
    nameTr: 'Toptancı',
    multiplier: 0.6,
    usesDemand: false,
    usesEvents: false,
    dailyCapacityUnits: null,
    unlockHarborLevel: 1,
  },
  orders: {
    id: 'orders',
    nameTr: 'Sipariş Panosu',
    multiplier: 1.0,
    usesDemand: false,
    usesEvents: false,
    dailyCapacityUnits: null,
    unlockHarborLevel: 3,
  },
};

/** Channels in the order the sale screen shows them. */
export const CHANNEL_ORDER: readonly ChannelId[] = ['stall', 'wholesaler', 'orders'];

/** Daily stall demand D per species, by rarity (GDD 13.1 and 7.2). */
export const DAILY_DEMAND_BY_RARITY: Readonly<Record<Rarity, number>> = {
  common: 40,
  uncommon: 25,
  rare: 10,
  epic: 3,
  legendary: 1,
};

/**
 * Demand curve (GDD 7.2): full price up to D sold today, then linear down to the floor at
 * 2D, and the floor after that. The floor equals the wholesaler multiplier, so the stall is
 * never worse than the wholesaler.
 */
export const DEMAND_FLOOR = 0.6;

/** Fish of the Day (GDD 7.2): a common or uncommon species, ×1.30 at the stall, D ×2. */
export const FISH_OF_THE_DAY = {
  priceMultiplier: 1.3,
  demandMultiplier: 2,
  rarities: ['common', 'uncommon'] as readonly Rarity[],
} as const;

/** Order contracts (GDD 8.1). Generation needs boats and harbor levels, a later phase. */
export const ORDER_RULES = {
  premiumMin: 1.2,
  premiumMax: 1.5,
  maxActive: 3,
  maxLines: 2,
  minDays: 1,
  maxDays: 3,
} as const;
