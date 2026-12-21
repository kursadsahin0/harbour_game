/**
 * Ad rules from the GDD (15 §25.2–25.3), in one place (GDD 17 rule 6: no magic numbers in code).
 *
 * Rewarded offers: only offers whose host screen exists in the game are `inGame`. The others are
 * listed with their GDD limits but have no button: their screens or mechanics (daily report, instant
 * return, lucky bait, rush hour) are not built yet, and P11 adds no new game content.
 */
export type RewardedOfferId = 'reportBonus' | 'instantReturn' | 'luckyBait' | 'rushHour' | 'dailyChestX2';

export interface RewardedOfferDef {
  readonly id: RewardedOfferId;
  /** Times per game day; limits reset at the night transition (GDD 15 §25.2). */
  readonly dailyLimit: number;
  /** True when the game has the screen and the reward mechanic for this offer. */
  readonly inGame: boolean;
}

export const REWARDED_OFFERS: Readonly<Record<RewardedOfferId, RewardedOfferDef>> = {
  /** Daily report: +25% of the day's net income (min 50 ₵). No daily report screen yet. */
  reportBonus: { id: 'reportBonus', dailyLimit: 1, inGame: false },
  /** Fleet panel: a boat at sea returns at once. Not built yet. */
  instantReturn: { id: 'instantReturn', dailyLimit: 3, inGame: false },
  /** Rod: next 10 casts get the Perfect multiplier. Not built yet. */
  luckyBait: { id: 'luckyBait', dailyLimit: 2, inGame: false },
  /** Stall: customer interval ÷2 for 60 s. The stall sells by daily capacity, no customer flow (D18). */
  rushHour: { id: 'rushHour', dailyLimit: 2, inGame: false },
  /** Quest panel, after the three dailies: the bonus chest reward ×2. */
  dailyChestX2: { id: 'dailyChestX2', dailyLimit: 1, inGame: true },
};

/** Interstitial rules (GDD 15 §25.3), on top of the platform's own limits. */
export const INTERSTITIAL_RULES = {
  /** Not before the tutorial: story quest 6 done (claimed). */
  tutorialStoryQuests: 6,
  /** At most one every 2 game days. */
  minDaysBetween: 2,
  /** At least 3 minutes of play after the last rewarded ad. */
  minMsAfterRewarded: 3 * 60 * 1000,
} as const;
