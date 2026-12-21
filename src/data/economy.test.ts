import { describe, expect, it } from 'vitest';
import {
  CHANNELS,
  DAILY_DEMAND_BY_RARITY,
  DEMAND_FLOOR,
  FISH_OF_THE_DAY,
  ORDER_RULES,
  STALL_CAPACITY_BY_LEVEL,
  STARTING_COINS,
} from './economy';

describe('economy data matches the GDD', () => {
  it('starts with 150 ₵ (GDD 7.4)', () => {
    expect(STARTING_COINS).toBe(150);
  });

  it('uses the GDD 7.2 channel multipliers', () => {
    expect(CHANNELS.stall.multiplier).toBe(1);
    expect(CHANNELS.wholesaler.multiplier).toBe(0.6);
    expect(ORDER_RULES.premiumMin).toBe(1.2);
    expect(ORDER_RULES.premiumMax).toBe(1.5);
  });

  it('applies demand and events only at the stall', () => {
    expect(CHANNELS.stall.usesDemand && CHANNELS.stall.usesEvents).toBe(true);
    expect(CHANNELS.wholesaler.usesDemand || CHANNELS.wholesaler.usesEvents).toBe(false);
  });

  it('gives the wholesaler no limit and the stall 80 / 135 / 215 units a day', () => {
    expect(CHANNELS.wholesaler.dailyCapacityUnits).toBeNull();
    expect(STALL_CAPACITY_BY_LEVEL).toEqual([80, 135, 215]);
    expect(CHANNELS.stall.dailyCapacityUnits).toBe(80);
  });

  it('opens the order board at harbor level 3', () => {
    expect(CHANNELS.orders.unlockHarborLevel).toBe(3);
  });

  it('uses the daily demand D by rarity (GDD 13.1)', () => {
    expect(DAILY_DEMAND_BY_RARITY).toEqual({ common: 40, uncommon: 25, rare: 10, epic: 3, legendary: 1 });
  });

  it('keeps the demand floor equal to the wholesaler price, so the stall is never worse', () => {
    expect(DEMAND_FLOOR).toBe(CHANNELS.wholesaler.multiplier);
  });

  it('uses Fish of the Day ×1.30 and D ×2 on common and uncommon species', () => {
    expect(FISH_OF_THE_DAY.priceMultiplier).toBe(1.3);
    expect(FISH_OF_THE_DAY.demandMultiplier).toBe(2);
    expect([...FISH_OF_THE_DAY.rarities]).toEqual(['common', 'uncommon']);
  });
});
