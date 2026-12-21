import { STARTING_COINS } from '../data/economy';

/**
 * The player's Coin balance (₵), in one place. Every change is validated: amounts are
 * positive whole numbers, and the balance never goes below zero. Pure TypeScript.
 *
 * Listeners hear every change at once, so the HUD reacts to events instead of polling.
 */
export type WalletFailure = 'invalid-amount' | 'insufficient-funds';

export type WalletResult =
  | { readonly ok: true; readonly balance: number }
  | { readonly ok: false; readonly reason: WalletFailure; readonly balance: number };

export interface BalanceChange {
  readonly balance: number;
  /** Positive for income, negative for spending. */
  readonly delta: number;
}

export type BalanceListener = (change: BalanceChange) => void;

function isValidAmount(amount: number): boolean {
  return Number.isSafeInteger(amount) && amount > 0;
}

export class EconomySystem {
  private coins: number;
  private readonly listeners = new Set<BalanceListener>();

  constructor(startingCoins: number = STARTING_COINS) {
    if (!Number.isSafeInteger(startingCoins) || startingCoins < 0) {
      throw new Error(`Starting coins must be a non-negative whole number, got ${startingCoins}`);
    }
    this.coins = startingCoins;
  }

  get balance(): number {
    return this.coins;
  }

  canAfford(amount: number): boolean {
    return isValidAmount(amount) && amount <= this.coins;
  }

  /** Adds income. Refused for zero, negative, fractional or non-finite amounts. */
  add(amount: number): WalletResult {
    if (!isValidAmount(amount) || !Number.isSafeInteger(this.coins + amount)) {
      return { ok: false, reason: 'invalid-amount', balance: this.coins };
    }
    this.coins += amount;
    this.emit(amount);
    return { ok: true, balance: this.coins };
  }

  /** Spends coins. Refused when the balance would go below zero; nothing changes then. */
  spend(amount: number): WalletResult {
    if (!isValidAmount(amount)) {
      return { ok: false, reason: 'invalid-amount', balance: this.coins };
    }
    if (amount > this.coins) {
      return { ok: false, reason: 'insufficient-funds', balance: this.coins };
    }
    this.coins -= amount;
    this.emit(-amount);
    return { ok: true, balance: this.coins };
  }

  /**
   * Sets the balance from a save (P11). Silent: no listener hears it, because it is not income or
   * spending. Refused (throws) for anything but a non-negative safe whole number.
   */
  restoreBalance(coins: number): void {
    if (!Number.isSafeInteger(coins) || coins < 0) {
      throw new Error(`Saved coins must be a non-negative whole number, got ${coins}`);
    }
    this.coins = coins;
  }

  /** Subscribes to balance changes. Returns the unsubscribe function. */
  onChange(listener: BalanceListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(delta: number): void {
    const change = { balance: this.coins, delta };
    for (const listener of [...this.listeners]) {
      listener(change);
    }
  }
}
