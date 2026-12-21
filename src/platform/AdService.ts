import { INTERSTITIAL_RULES, REWARDED_OFFERS, type RewardedOfferId } from '../data/ads';
import type { AdFailure, AdOutcome } from './PlatformAdapter';

/**
 * Ad rules of the game on top of the platform adapter (GDD 15, P11). Pure TypeScript.
 *
 * Rewarded ads:
 * - only from a button the player pressed (the caller), one at a time;
 * - the reward is granted once, and only when the platform says the ad was completed
 *   (`success === true`); a failed, closed or missing ad grants nothing and does not use up the
 *   day's limit (GDD 15 §25.2);
 * - limits per game day, reset with the day, kept in the save (`save.ads`).
 *
 * Interstitials: the GDD rules (tutorial done, 2 game days apart, 3 min after a rewarded ad, never
 * at a level-up, legendary catch or lighthouse moment, never while something is running) are
 * checked here. No pause is added around an ad: the GamePix SDK calls the game's pause/resume
 * handlers itself.
 */
export interface AdPlatform {
  readonly hasSdk: boolean;
  /**
   * True when the platform decides how often ads play and forbids game-side ad timers (Poki,
   * D-P15-14). The game's own timing rules (days apart, minutes after a rewarded ad) are then
   * skipped; the tutorial and "never while something is running" rules still apply.
   */
  readonly managesAdFrequency?: boolean;
  showRewarded(): Promise<AdOutcome>;
  showInterstitial(): Promise<AdOutcome>;
}

export interface AdStateSnapshot {
  /** The game day the counts belong to. */
  readonly day: number;
  readonly rewardedToday: Readonly<Partial<Record<RewardedOfferId, number>>>;
  /** Game day of the last interstitial shown, or null. */
  readonly lastInterstitialDay: number | null;
  /** Game clock (ms of play) of the last completed rewarded ad, or null. */
  readonly lastRewardedClockMs: number | null;
}

export type RewardedFailure = AdFailure | 'limit' | 'offer-unavailable' | 'grant-failed';

export type RewardedResult = { readonly ok: true } | { readonly ok: false; readonly reason: RewardedFailure };

export interface InterstitialContext {
  readonly day: number;
  /** Story quests claimed so far. */
  readonly storyClaimed: number;
  /**
   * True at a moment the GDD forbids (level-up, legendary catch, lighthouse) or while play is
   * running (fishing, a sale, a trip or a building site under way).
   */
  readonly blocked: boolean;
}

export type InterstitialBlock = 'no-sdk' | 'busy' | 'tutorial' | 'too-soon' | 'after-rewarded' | 'blocked';

/**
 * Reward id of a rewarded offer for one game day. RewardService pays an id once, so a reward can
 * never be paid twice, even across a save and load. The save keeps only today's ids.
 */
export function rewardTxId(offer: RewardedOfferId, day: number): string {
  return `ad:${offer}:${day}`;
}

const OFFER_IDS = Object.keys(REWARDED_OFFERS) as RewardedOfferId[];

export class AdService {
  private day = 1;
  private counts = new Map<RewardedOfferId, number>();
  private lastInterstitialDay: number | null = null;
  private lastRewardedClockMs: number | null = null;
  private busy = false;

  constructor(
    private readonly platform: AdPlatform,
    private readonly clockNow: () => number,
  ) {}

  get isBusy(): boolean {
    return this.busy;
  }

  /** Rewarded ads of an offer still allowed on `day`. */
  remaining(offer: RewardedOfferId, day: number): number {
    const def = REWARDED_OFFERS[offer];
    const used = day === this.day ? (this.counts.get(offer) ?? 0) : 0;
    return Math.max(0, def.dailyLimit - used);
  }

  /** True when the offer's button may be shown: an SDK is present, the offer exists in game and has uses left. */
  canOffer(offer: RewardedOfferId, day: number): boolean {
    return this.platform.hasSdk && REWARDED_OFFERS[offer].inGame && this.remaining(offer, day) > 0;
  }

  /**
   * Plays a rewarded ad the player chose, then calls `grant` once if — and only if — it was
   * completed. `grant` returns false when the reward could not be paid (then the limit is not used).
   */
  async playRewarded(offer: RewardedOfferId, day: number, grant: () => boolean): Promise<RewardedResult> {
    if (this.busy) return { ok: false, reason: 'busy' };
    if (!REWARDED_OFFERS[offer]?.inGame) return { ok: false, reason: 'offer-unavailable' };
    if (this.remaining(offer, day) <= 0) return { ok: false, reason: 'limit' };
    this.busy = true;
    try {
      const outcome = await this.platform.showRewarded();
      if (!outcome.ok) return { ok: false, reason: outcome.reason };
      if (!grant()) return { ok: false, reason: 'grant-failed' };
      this.rollDay(day);
      this.counts.set(offer, (this.counts.get(offer) ?? 0) + 1);
      this.lastRewardedClockMs = this.clockNow();
      return { ok: true };
    } finally {
      this.busy = false;
    }
  }

  /** Why an interstitial may not be shown now, or null when it may. */
  interstitialBlock(ctx: InterstitialContext): InterstitialBlock | null {
    if (!this.platform.hasSdk) return 'no-sdk';
    if (this.busy) return 'busy';
    if (ctx.blocked) return 'blocked';
    if (ctx.storyClaimed < INTERSTITIAL_RULES.tutorialStoryQuests) return 'tutorial';
    if (this.platform.managesAdFrequency === true) return null;
    if (this.lastInterstitialDay !== null && ctx.day - this.lastInterstitialDay < INTERSTITIAL_RULES.minDaysBetween) return 'too-soon';
    if (this.lastRewardedClockMs !== null && this.clockNow() - this.lastRewardedClockMs < INTERSTITIAL_RULES.minMsAfterRewarded) {
      return 'after-rewarded';
    }
    return null;
  }

  /**
   * Shows an interstitial when the rules allow it. Resolves true when one was shown. The caller
   * continues its flow either way; a failed ad never blocks the game.
   */
  async playInterstitial(ctx: InterstitialContext): Promise<boolean> {
    if (this.interstitialBlock(ctx) !== null) return false;
    this.busy = true;
    try {
      const outcome = await this.platform.showInterstitial();
      if (outcome.ok) this.lastInterstitialDay = ctx.day;
      return outcome.ok;
    } finally {
      this.busy = false;
    }
  }

  snapshot(): AdStateSnapshot {
    const rewardedToday: Partial<Record<RewardedOfferId, number>> = {};
    for (const [id, n] of this.counts) if (n > 0) rewardedToday[id] = n;
    return { day: this.day, rewardedToday, lastInterstitialDay: this.lastInterstitialDay, lastRewardedClockMs: this.lastRewardedClockMs };
  }

  /** Loads saved limits. Throws, changing nothing, on an unknown offer or bad numbers. */
  restore(save: AdStateSnapshot): void {
    const count = (n: unknown): n is number => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0;
    if (!Number.isInteger(save.day) || save.day < 1) throw new Error('Saved ad day is invalid');
    const counts = new Map<RewardedOfferId, number>();
    for (const [id, n] of Object.entries(save.rewardedToday)) {
      if (!OFFER_IDS.includes(id as RewardedOfferId) || !count(n)) throw new Error(`Saved ad count is invalid: ${id}`);
      counts.set(id as RewardedOfferId, n);
    }
    if (save.lastInterstitialDay !== null && !count(save.lastInterstitialDay)) throw new Error('Saved interstitial day is invalid');
    if (save.lastRewardedClockMs !== null && (typeof save.lastRewardedClockMs !== 'number' || !Number.isFinite(save.lastRewardedClockMs))) {
      throw new Error('Saved rewarded time is invalid');
    }
    this.day = save.day;
    this.counts = counts;
    this.lastInterstitialDay = save.lastInterstitialDay;
    this.lastRewardedClockMs = save.lastRewardedClockMs;
  }

  private rollDay(day: number): void {
    if (day !== this.day) {
      this.day = day;
      this.counts = new Map();
    }
  }
}
