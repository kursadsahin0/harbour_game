import {
  DAILY_BONUS_RATE,
  DAILY_MIN_LEVEL,
  DAILY_POOL,
  DAILY_TIERS,
  dailyReward,
  type DailyQuestDef,
  type DailyTier,
  type QuestReward,
  type QuestStatus,
} from '../data/quests';
import type { GameEvent } from './gameEvents';
import { eventAmount } from './questProgress';
import type { GrantFailure, RewardService } from './RewardService';

/**
 * Daily quests (GDD 16.4): three each morning, one easy, one medium, one hard, drawn from the
 * pool and filtered by what the player has. Level 2 and up. Rewards follow the harbor level at
 * the time they are drawn. Claimed by hand ("Topla", GDD 16.5), once each; all three claimed
 * open a bonus chest of +50%.
 *
 * The day comes from outside (a day id). The set for a day is drawn once: asking again on the
 * same day changes nothing. There is no day/night cycle yet, so the game's day id only changes
 * through the debug hook (see the P09 report).
 */
export interface DailyContext {
  readonly harborLevel: number;
  readonly ownsBoat: boolean;
  readonly hasFishOfTheDay: boolean;
}

export interface DailyQuestView {
  readonly def: DailyQuestDef;
  readonly tier: DailyTier;
  readonly reward: QuestReward;
  readonly status: QuestStatus;
  readonly progress: number;
}

export type DailyClaimResult =
  | { readonly ok: true; readonly coins: number; readonly stars: number }
  | { readonly ok: false; readonly reason: 'not-completed' | 'no-quest' | 'not-ready' | GrantFailure };

export interface DailySave {
  readonly day: number | null;
  readonly quests: ReadonlyArray<{ readonly id: string; readonly reward: QuestReward; readonly status: QuestStatus; readonly progress: number }>;
  readonly bonusClaimed: boolean;
}

interface Entry {
  readonly def: DailyQuestDef;
  readonly reward: QuestReward;
  status: QuestStatus;
  progress: number;
}

export type Rng = () => number;

export class DailyQuestSystem {
  private day: number | null = null;
  private entries: Entry[] = [];
  private bonusClaimed = false;
  private readonly handled = new Set<string>();
  private readonly listeners = new Set<(def: DailyQuestDef) => void>();
  private changes = 0;

  constructor(
    private readonly rewards: RewardService,
    private readonly rng: Rng = Math.random,
    private readonly pool: readonly DailyQuestDef[] = DAILY_POOL,
  ) {}

  get version(): number {
    return this.changes;
  }

  /** The day the current set belongs to, or null before the first set. */
  get currentDay(): number | null {
    return this.day;
  }

  get quests(): DailyQuestView[] {
    return this.entries.map((e) => ({ def: e.def, tier: e.def.tier, reward: e.reward, status: e.status, progress: e.progress }));
  }

  /** Draws the day's set if this day has none yet and the harbor is level 2+. True when drawn. */
  refresh(day: number, ctx: DailyContext): boolean {
    if (!Number.isInteger(day) || day === this.day || ctx.harborLevel < DAILY_MIN_LEVEL) {
      return false;
    }
    const drawn: Entry[] = [];
    for (const tier of DAILY_TIERS) {
      const options = this.pool.filter((d) => d.tier === tier && this.allowed(d, ctx));
      if (options.length === 0) continue;
      const def = options[Math.min(options.length - 1, Math.floor(this.rng() * options.length))];
      drawn.push({ def, reward: dailyReward(tier, ctx.harborLevel), status: 'in-progress', progress: 0 });
    }
    this.day = day;
    this.entries = drawn;
    this.bonusClaimed = false;
    this.changes++;
    return true;
  }

  onCompleted(listener: (def: DailyQuestDef) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  handle(event: GameEvent): void {
    const id = `${event.type}|${event.key}`;
    if (event.key === '' || this.handled.has(id)) return;
    this.handled.add(id);
    let changed = false;
    for (const e of this.entries) {
      if (e.status !== 'in-progress') continue;
      const add = eventAmount(e.def.objective, event);
      if (add <= 0) continue;
      e.progress = Math.min(e.def.objective.amount, e.progress + add);
      changed = true;
      if (e.progress >= e.def.objective.amount) {
        e.status = 'completed';
        for (const l of [...this.listeners]) l(e.def);
      }
    }
    if (changed) this.changes++;
  }

  claim(index: number): DailyClaimResult {
    const e = this.entries[index];
    if (!e || this.day === null) return { ok: false, reason: 'no-quest' };
    if (e.status === 'claimed') return { ok: false, reason: 'already-claimed' };
    if (e.status !== 'completed') return { ok: false, reason: 'not-completed' };
    const paid = this.rewards.grant(`quest:daily:${this.day}:${e.def.id}`, e.reward);
    if (!paid.ok) return { ok: false, reason: paid.reason };
    e.status = 'claimed';
    this.changes++;
    return { ok: true, coins: paid.coins, stars: paid.stars };
  }

  /** What the opened bonus chest paid today, or null while it is closed (the ad ×2 offer, GDD 15 §25.2). */
  get openedBonus(): QuestReward | null {
    if (!this.bonusClaimed || this.entries.length === 0) return null;
    return this.bonusFor(this.entries);
  }

  /** The bonus chest, once all three are claimed and the chest is not opened yet; else null. */
  get bonus(): QuestReward | null {
    if (this.bonusClaimed || this.entries.length < DAILY_TIERS.length || !this.entries.every((e) => e.status === 'claimed')) {
      return null;
    }
    return this.bonusFor(this.entries);
  }

  private bonusFor(entries: readonly Entry[]): QuestReward {
    const coins = entries.reduce((s, e) => s + e.reward.coins, 0);
    const stars = entries.reduce((s, e) => s + e.reward.stars, 0);
    return { coins: Math.floor(coins * DAILY_BONUS_RATE), stars: Math.floor(stars * DAILY_BONUS_RATE) };
  }

  get isBonusClaimed(): boolean {
    return this.bonusClaimed;
  }

  claimBonus(): DailyClaimResult {
    const reward = this.bonus;
    if (!reward || this.day === null) return { ok: false, reason: 'not-ready' };
    const paid = this.rewards.grant(`quest:daily:${this.day}:bonus`, reward);
    if (!paid.ok) return { ok: false, reason: paid.reason };
    this.bonusClaimed = true;
    this.changes++;
    return { ok: true, coins: paid.coins, stars: paid.stars };
  }

  serialize(): DailySave {
    return {
      day: this.day,
      quests: this.entries.map((e) => ({ id: e.def.id, reward: { ...e.reward }, status: e.status, progress: e.progress })),
      bonusClaimed: this.bonusClaimed,
    };
  }

  restore(save: DailySave): void {
    const entries: Entry[] = [];
    for (const q of save.quests) {
      const def = this.pool.find((d) => d.id === q.id);
      if (!def) continue;
      entries.push({ def, reward: { ...q.reward }, status: q.status, progress: Math.max(0, Math.min(def.objective.amount, q.progress)) });
      if (save.day !== null && q.status === 'claimed') this.rewards.restorePaid([`quest:daily:${save.day}:${q.id}`]);
    }
    this.day = save.day;
    this.entries = entries;
    this.bonusClaimed = save.bonusClaimed;
    if (save.day !== null && save.bonusClaimed) this.rewards.restorePaid([`quest:daily:${save.day}:bonus`]);
    this.changes++;
  }

  private allowed(def: DailyQuestDef, ctx: DailyContext): boolean {
    if (def.needs === 'boat') return ctx.ownsBoat;
    if (def.needs === 'fishOfTheDay') return ctx.hasFishOfTheDay;
    return true;
  }
}
