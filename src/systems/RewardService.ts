import type { QuestReward } from '../data/quests';
import type { EconomySystem } from './EconomySystem';
import type { ReputationSystem } from './ReputationSystem';

/**
 * Pays quest rewards through the existing systems: coins to EconomySystem, reputation to
 * ReputationSystem (as a fixed quest reward, GDD 17.2). Every payment has a transaction id;
 * an id is paid once, and a payment is all or nothing: if the coins cannot be added, no stars
 * are given and the id stays unpaid, so it can be tried again.
 */
export type GrantFailure = 'already-claimed' | 'busy' | 'payment-failed' | 'empty-id';

export type GrantResult =
  | { readonly ok: true; readonly txId: string; readonly coins: number; readonly stars: number }
  | { readonly ok: false; readonly reason: GrantFailure };

export class RewardService {
  private readonly paid = new Set<string>();
  private busy = false;

  constructor(
    private readonly wallet: Pick<EconomySystem, 'add'>,
    private readonly reputation: Pick<ReputationSystem, 'awardFixed' | 'hasPaid'>,
  ) {}

  isPaid(txId: string): boolean {
    return this.paid.has(txId) || this.reputation.hasPaid(txId);
  }

  grant(txId: string, reward: QuestReward): GrantResult {
    if (txId === '') return { ok: false, reason: 'empty-id' };
    if (this.busy) return { ok: false, reason: 'busy' };
    if (this.isPaid(txId)) return { ok: false, reason: 'already-claimed' };
    this.busy = true;
    try {
      const coins = Math.max(0, Math.floor(reward.coins));
      if (coins > 0 && !this.wallet.add(coins).ok) {
        return { ok: false, reason: 'payment-failed' };
      }
      this.paid.add(txId);
      const stars = reward.stars > 0 ? this.reputation.awardFixed(txId, Math.floor(reward.stars)) : 0;
      return { ok: true, txId, coins, stars };
    } finally {
      this.busy = false;
    }
  }

  /** Ids already paid, for the save data. */
  get paidIds(): string[] {
    return [...this.paid];
  }

  /** Marks ids as paid when loading a save (the rewards themselves are in the saved balances). */
  restorePaid(ids: readonly string[]): void {
    for (const id of ids) if (id) this.paid.add(id);
  }
}
