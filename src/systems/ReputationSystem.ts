import { HARBOR_LEVELS, MAX_HARBOR_LEVEL, REPUTATION_RATES } from '../data/progression';

/**
 * Reputation (★) and the harbor level it decides (GDD 7.1, 17.2–17.3). Pure TypeScript.
 *
 * Rules (AC-20, AC-21):
 * - Reputation only grows. There is no method that lowers it, and invalid amounts are refused.
 * - Every award carries a key (a sale id, a building step, a quest id). A key is paid once, so
 *   the same sale or reward can never give reputation twice.
 * - Rates are "1 ★ per N ₵". Coins below a whole star are kept per source and count towards
 *   the next star, so ten 5 ₵ sales give the same 5 ★ as one 50 ₵ sale.
 * - Stall sales and construction round down (the remainder waits for the next star). Orders
 *   round to the nearest star, as the GDD's examples do (06 §8.1: 288 ₵ → 58 ★, 439 ₵ → 88 ★,
 *   702 ₵ → 140 ★); the carry then runs from −2.5 to +2.5 ₵, so several orders together still
 *   give round(total ₵ / 5).
 * - The level is derived from the total, so one big award can raise it by several levels.
 */
export type ReputationSource = 'stall' | 'order' | 'construction' | 'quest';

export interface ReputationChange {
  readonly stars: number;
  readonly delta: number;
  readonly source: ReputationSource;
  readonly levelBefore: number;
  readonly levelAfter: number;
}

export type ReputationListener = (change: ReputationChange) => void;

/** Reputation for the save (P11). The level is derived from the stars, not saved. */
export interface ReputationSnapshot {
  readonly stars: number;
  /** Coins below a whole star, per source. */
  readonly carry: Readonly<Partial<Record<ReputationSource, number>>>;
  /** Award keys already paid. */
  readonly paidKeys: readonly string[];
}

const SOURCES: readonly ReputationSource[] = ['stall', 'order', 'construction', 'quest'];

/** Harbor level for a reputation total. */
export function levelForStars(stars: number): number {
  let level = HARBOR_LEVELS[0].level;
  for (const def of HARBOR_LEVELS) {
    if (stars >= def.stars) {
      level = def.level;
    }
  }
  return level;
}

export interface LevelProgress {
  readonly level: number;
  readonly stars: number;
  /** Stars where the current level starts. */
  readonly levelStart: number;
  /** Stars needed for the next level, or null at the top. */
  readonly nextAt: number | null;
  /** Stars still missing for the next level (0 at the top). */
  readonly toNext: number;
  /** 0..1 along the current level. 1 at the top. */
  readonly fraction: number;
}

export function levelProgress(stars: number): LevelProgress {
  const level = levelForStars(stars);
  const current = HARBOR_LEVELS.find((d) => d.level === level) ?? HARBOR_LEVELS[0];
  const next = HARBOR_LEVELS.find((d) => d.level === level + 1) ?? null;
  if (!next) {
    return { level, stars, levelStart: current.stars, nextAt: null, toNext: 0, fraction: 1 };
  }
  const span = next.stars - current.stars;
  return {
    level,
    stars,
    levelStart: current.stars,
    nextAt: next.stars,
    toNext: Math.max(0, next.stars - stars),
    fraction: Math.min(1, Math.max(0, (stars - current.stars) / span)),
  };
}

const COINS_PER_STAR: Readonly<Record<Exclude<ReputationSource, 'quest'>, number>> = {
  stall: REPUTATION_RATES.stallCoinsPerStar,
  order: REPUTATION_RATES.orderCoinsPerStar,
  construction: REPUTATION_RATES.constructionCoinsPerStar,
};

/** Sources whose stars round to the nearest whole star instead of down (GDD 06 §8.1). */
const ROUNDS_TO_NEAREST: ReadonlySet<ReputationSource> = new Set<ReputationSource>(['order']);

function starsFor(source: Exclude<ReputationSource, 'quest'>, pool: number): number {
  const exact = pool / COINS_PER_STAR[source];
  return Math.max(0, ROUNDS_TO_NEAREST.has(source) ? Math.round(exact) : Math.floor(exact));
}

export class ReputationSystem {
  private total = 0;
  private readonly paidKeys = new Set<string>();
  private readonly carry = new Map<ReputationSource, number>();
  private readonly listeners = new Set<ReputationListener>();

  constructor(startingStars = 0) {
    if (!Number.isSafeInteger(startingStars) || startingStars < 0) {
      throw new Error(`Starting reputation must be a non-negative whole number, got ${startingStars}`);
    }
    this.total = startingStars;
  }

  get stars(): number {
    return this.total;
  }

  get level(): number {
    return levelForStars(this.total);
  }

  get progress(): LevelProgress {
    return levelProgress(this.total);
  }

  get isMaxLevel(): boolean {
    return this.level >= MAX_HARBOR_LEVEL;
  }

  /** True once a key has been paid. */
  hasPaid(key: string): boolean {
    return this.paidKeys.has(key);
  }

  /**
   * Reputation for coins earned or spent through a source (stall sale, order, construction).
   * Returns the stars added now (0 for a repeated key, a bad amount or a remainder below a star).
   */
  awardCoins(source: Exclude<ReputationSource, 'quest'>, key: string, coins: number): number {
    if (!this.claim(key) || !Number.isSafeInteger(coins) || coins <= 0) {
      return 0;
    }
    const pool = (this.carry.get(source) ?? 0) + coins;
    const stars = starsFor(source, pool);
    this.carry.set(source, pool - stars * COINS_PER_STAR[source]);
    return this.add(source, stars);
  }

  /** The stars awardCoins would add now for these coins (with the current carry), without paying. */
  previewCoins(source: Exclude<ReputationSource, 'quest'>, coins: number): number {
    if (!Number.isSafeInteger(coins) || coins <= 0) return 0;
    return starsFor(source, (this.carry.get(source) ?? 0) + coins);
  }

  /** A fixed reward, such as a quest's (GDD 16.3). */
  awardFixed(key: string, stars: number): number {
    if (!Number.isSafeInteger(stars) || stars <= 0 || !this.claim(key)) {
      return 0;
    }
    return this.add('quest', stars);
  }

  snapshot(): ReputationSnapshot {
    const carry: Partial<Record<ReputationSource, number>> = {};
    for (const [source, coins] of this.carry) if (coins !== 0) carry[source] = coins;
    return { stars: this.total, carry, paidKeys: [...this.paidKeys] };
  }

  /**
   * Loads saved reputation (P11). Silent: no listener hears it, so no level-up is announced again.
   * Throws, changing nothing, for bad stars, an unknown source or a non-finite carry.
   */
  restoreSnapshot(save: ReputationSnapshot): void {
    if (!Number.isSafeInteger(save.stars) || save.stars < 0) throw new Error(`Saved reputation is invalid: ${save.stars}`);
    const carry = new Map<ReputationSource, number>();
    for (const [source, coins] of Object.entries(save.carry)) {
      if (!SOURCES.includes(source as ReputationSource) || typeof coins !== 'number' || !Number.isFinite(coins)) {
        throw new Error(`Saved reputation carry is invalid: ${source}`);
      }
      carry.set(source as ReputationSource, coins);
    }
    if (!save.paidKeys.every((k) => typeof k === 'string')) throw new Error('Saved reputation keys are invalid');
    this.total = save.stars;
    this.carry.clear();
    for (const [source, coins] of carry) this.carry.set(source, coins);
    this.paidKeys.clear();
    for (const k of save.paidKeys) if (k !== '') this.paidKeys.add(k);
  }

  onChange(listener: ReputationListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Marks a key as paid. False if it was already paid or empty. */
  private claim(key: string): boolean {
    if (key === '' || this.paidKeys.has(key)) {
      return false;
    }
    this.paidKeys.add(key);
    return true;
  }

  private add(source: ReputationSource, stars: number): number {
    if (stars <= 0 || !Number.isSafeInteger(this.total + stars)) {
      return 0;
    }
    const levelBefore = this.level;
    this.total += stars;
    const change = { stars: this.total, delta: stars, source, levelBefore, levelAfter: this.level };
    for (const listener of [...this.listeners]) {
      listener(change);
    }
    return stars;
  }
}
