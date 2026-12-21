import { CHANNELS, DAILY_DEMAND_BY_RARITY, DEMAND_FLOOR, FISH_OF_THE_DAY, type ChannelId } from '../data/economy';
import type { SpeciesDef } from '../data/fishing';

/**
 * The price formula (GDD 7.2), as pure functions:
 *   unit price = base × channel × demand × event
 * Demand moves with every unit sold, so a sale of n units prices each unit on its own.
 * The total is rounded down once per sale, so splitting a sale never earns more.
 */

/** Small tolerance so 3 × 0.6 = 1.7999999… still counts as 1.8 before rounding down. */
const EPSILON = 1e-6;

/** Daily demand D for a species, doubled when it is the Fish of the Day. */
export function dailyDemand(species: SpeciesDef, fishOfTheDay: string | null): number {
  const base = DAILY_DEMAND_BY_RARITY[species.rarity];
  return species.id === fishOfTheDay ? base * FISH_OF_THE_DAY.demandMultiplier : base;
}

/**
 * Demand multiplier for the n-th unit of a species sold today (n starts at 1).
 * n ≤ D → 1.00; D < n ≤ 2D → linear 1.00 → 0.60; n > 2D → 0.60.
 */
export function demandMultiplier(n: number, demand: number): number {
  if (n <= demand) {
    return 1;
  }
  if (n <= 2 * demand) {
    return 1 - (1 - DEMAND_FLOOR) * ((n - demand) / demand);
  }
  return DEMAND_FLOOR;
}

/** Event multiplier for a species on a channel. Only the stall has events (Fish of the Day). */
export function eventMultiplier(species: SpeciesDef, channel: ChannelId, fishOfTheDay: string | null): number {
  if (!CHANNELS[channel].usesEvents) {
    return 1;
  }
  return species.id === fishOfTheDay ? FISH_OF_THE_DAY.priceMultiplier : 1;
}

export interface PriceContext {
  readonly channel: ChannelId;
  /** Units of this species already sold today on this channel. */
  readonly soldToday: number;
  readonly fishOfTheDay: string | null;
}

export interface PriceBreakdown {
  readonly base: number;
  readonly channel: number;
  /** Demand multiplier of each unit, in sale order. */
  readonly demand: readonly number[];
  readonly event: number;
  /** Exact price of each unit, before rounding. */
  readonly unitPrices: readonly number[];
  /** Coins paid: the exact sum, rounded down once. */
  readonly total: number;
}

/** Prices `quantity` units of a species. Pure: nothing is sold here. */
export function priceSale(species: SpeciesDef, quantity: number, ctx: PriceContext): PriceBreakdown {
  const def = CHANNELS[ctx.channel];
  const demandD = dailyDemand(species, ctx.fishOfTheDay);
  const event = eventMultiplier(species, ctx.channel, ctx.fishOfTheDay);
  const demand: number[] = [];
  const unitPrices: number[] = [];
  let sum = 0;
  for (let i = 1; i <= quantity; i++) {
    const d = def.usesDemand ? demandMultiplier(ctx.soldToday + i, demandD) : 1;
    const price = species.baseValue * def.multiplier * d * event;
    demand.push(d);
    unitPrices.push(price);
    sum += price;
  }
  return {
    base: species.baseValue,
    channel: def.multiplier,
    demand,
    event,
    unitPrices,
    total: Math.floor(sum + EPSILON),
  };
}
