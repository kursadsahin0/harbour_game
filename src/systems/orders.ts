import { ORDER_RULES } from '../data/economy';
import type { EconomySystem } from './EconomySystem';
import { speciesOf, type FishInventory } from './FishInventory';

/**
 * Order contracts (GDD 8.1), the third sale channel. Only the pricing and delivery rules
 * live here: reward = Σ(base price × amount) × premium, delivered in full from the depot
 * (no partial delivery). Generating orders needs the boats' daily catch forecast and the
 * harbor levels (the board opens at level 3), so the board itself comes in a later phase.
 */
export interface OrderLine {
  readonly speciesId: string;
  readonly quantity: number;
}

export interface Order {
  readonly id: string;
  readonly merchant: string;
  readonly lines: readonly OrderLine[];
  /** Premium multiplier, 1.20–1.50. */
  readonly premium: number;
  /** Game days left (1–3). */
  readonly daysLeft: number;
}

export type OrderFailure = 'invalid-order' | 'not-enough-fish' | 'payment-failed';

export type DeliveryResult =
  | { readonly ok: true; readonly earned: number; readonly balance: number }
  | { readonly ok: false; readonly reason: OrderFailure };

/** Null when the order follows the GDD rules, else the problem. */
export function validateOrder(order: Order): string | null {
  if (order.lines.length < 1 || order.lines.length > ORDER_RULES.maxLines) {
    return 'An order has 1–2 lines.';
  }
  if (order.premium < ORDER_RULES.premiumMin || order.premium > ORDER_RULES.premiumMax) {
    return 'The premium must be between 1.20 and 1.50.';
  }
  if (!Number.isInteger(order.daysLeft) || order.daysLeft < ORDER_RULES.minDays || order.daysLeft > ORDER_RULES.maxDays) {
    return 'An order lasts 1–3 days.';
  }
  const seen = new Set<string>();
  for (const line of order.lines) {
    if (!Number.isSafeInteger(line.quantity) || line.quantity < 1) {
      return 'Each line needs a positive whole quantity.';
    }
    try {
      speciesOf(line.speciesId);
    } catch {
      return `Unknown species "${line.speciesId}".`;
    }
    if (seen.has(line.speciesId)) {
      return 'A species appears once per order.';
    }
    seen.add(line.speciesId);
  }
  return null;
}

/** Coins an order pays, rounded down once. */
export function orderReward(order: Order): number {
  const base = order.lines.reduce((sum, l) => sum + speciesOf(l.speciesId).baseValue * l.quantity, 0);
  // Nearest coin, as in the GDD's examples (06 §8.1: (165 + 160) × 1.35 = 438.75 → 439 ₵).
  return Math.round(base * order.premium + 1e-9);
}

export function canDeliver(order: Order, inventory: FishInventory): boolean {
  return validateOrder(order) === null && order.lines.every((l) => inventory.count(l.speciesId) >= l.quantity);
}

/** Delivers an order in full from the depot and pays its reward. All or nothing. */
export function deliverOrder(order: Order, inventory: FishInventory, wallet: EconomySystem): DeliveryResult {
  if (validateOrder(order) !== null) {
    return { ok: false, reason: 'invalid-order' };
  }
  if (!canDeliver(order, inventory)) {
    return { ok: false, reason: 'not-enough-fish' };
  }
  for (const line of order.lines) {
    inventory.remove(line.speciesId, line.quantity);
  }
  const paid = wallet.add(orderReward(order));
  if (!paid.ok) {
    for (const line of order.lines) {
      inventory.add(line.speciesId, line.quantity);
    }
    return { ok: false, reason: 'payment-failed' };
  }
  return { ok: true, earned: orderReward(order), balance: paid.balance };
}
