import { BUILDINGS } from './buildings';
import type { Rarity } from './fishing';

/**
 * Order board generation (GDD 06 §8.1, 10 §16.1). The pricing and delivery rules are in
 * data/economy.ts (ORDER_RULES) and systems/orders.ts, written in P04 and reused as they are.
 * Tuning v0.1: change numbers here, never in the systems.
 */
export const ORDER_BOARD = {
  /** The board's orders open at harbor level 3 (GDD 16.1), once the notice board is repaired. */
  minHarborLevel: BUILDINGS.noticeBoard.levels[0].unlockHarborLevel,
  /** Quantity = 30–80% of the species' daily production estimate (GDD 8.1). */
  quantityMinShare: 0.3,
  quantityMaxShare: 0.8,
  /** Completed orders kept on the board's "done" list. */
  historySize: 5,
} as const;

/** The two order givers the GDD names (8.1 examples). */
export const ORDER_MERCHANTS: readonly string[] = ['Corvin Hale', 'Köy Lokantası'];

/**
 * Premium (GDD 8.1): "inversely proportional to rarity and duration: short + rare → ×1.50,
 * long + common → ×1.20". The GDD gives no formula, so this one is fitted to its three
 * examples (30 Çipura 2 days ×1.30; Ahtapot + Uskumru 2 days ×1.35; 60 Sardalya 3 days ×1.20):
 *
 *   premium = 1.20 + 0.15 × (rarity score + duration score), rounded to 0.05
 *
 * Rarity score uses the order's rarest line; duration score is 1 for 1 day, 0.5 for 2, 0 for 3.
 */
export const PREMIUM_RARITY_SCORE: Readonly<Record<Rarity, number>> = {
  common: 0,
  uncommon: 0.25,
  rare: 0.5,
  epic: 1,
  legendary: 1,
};
export const PREMIUM_DAYS_SCORE: Readonly<Record<1 | 2 | 3, number>> = { 1: 1, 2: 0.5, 3: 0 };
export const PREMIUM_SLOPE = 0.15;
export const PREMIUM_STEP = 0.05;

/**
 * Rod share of the daily production estimate. The GDD estimate is "by the player's boats and
 * open zones"; the rod is added so a harbor without boats still gets orders it can fill. Values
 * come from the GDD: the day's 300 s working window (02 §3.2, the same window as the boats'
 * trips per day) and the economy table's assumption that the player fishes ~50% of the time (05 §7.8).
 */
export const ROD_ESTIMATE = {
  daySeconds: 300,
  timeShare: 0.5,
} as const;
