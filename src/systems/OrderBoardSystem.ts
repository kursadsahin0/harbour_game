import { ORDER_RULES } from '../data/economy';
import { ORDER_BOARD, ORDER_MERCHANTS, PREMIUM_DAYS_SCORE, PREMIUM_RARITY_SCORE, PREMIUM_SLOPE, PREMIUM_STEP } from '../data/orderBoard';
import type { EconomySystem } from './EconomySystem';
import { speciesOf, type FishInventory } from './FishInventory';
import type { GameEventBus } from './gameEvents';
import { deliverOrder, orderReward, validateOrder, type Order, type OrderLine } from './orders';
import type { ReputationSystem } from './ReputationSystem';

/**
 * The order board (GDD 06 §8.1). Pure TypeScript. Builds on the P04 order rules in orders.ts
 * (reward = Σ base × amount × premium, all-or-nothing delivery from the depot) and adds what the
 * board needs: generation from the player's production, at most 3 orders, empty slots filled each
 * morning, expiry after 1–3 game days, order reputation (1 ★ / 5 ₵) and the delivery record.
 */
export type OrderStatus = 'open' | 'delivered' | 'expired';

export interface BoardOrder extends Order {
  readonly status: OrderStatus;
  /** Game day the order was posted. */
  readonly createdDay: number;
  /** The order is gone once this day starts (after `days` night transitions). */
  readonly expiresDay: number;
  /** Coins it pays (Σ base × amount × premium, rounded down). */
  readonly reward: number;
  /** Day it was delivered, for the done list. */
  readonly deliveredDay: number | null;
}

export interface BoardContext {
  readonly harborLevel: number;
  /** Notice board level: 0 while it is a ruin. */
  readonly boardLevel: number;
  /** Species id → fish per day the player can bring in now (orderProduction.ts). */
  readonly production: ReadonlyMap<string, number>;
}

export type OrderQuoteFailure = 'unknown-order' | 'not-open' | 'not-enough-fish' | 'invalid-order';

export interface MissingFish {
  readonly speciesId: string;
  readonly need: number;
  readonly have: number;
}

export interface OrderQuote {
  readonly ok: boolean;
  readonly reason: OrderQuoteFailure | null;
  readonly coins: number;
  /** Stars at 1 ★ / 5 ₵ before the remainder carried by ReputationSystem. */
  readonly stars: number;
  readonly missing: readonly MissingFish[];
}

export type OrderDeliveryFailure = OrderQuoteFailure | 'busy' | 'payment-failed';

export type OrderDeliveryResult =
  | { readonly ok: true; readonly orderId: string; readonly coins: number; readonly stars: number; readonly balance: number }
  | { readonly ok: false; readonly reason: OrderDeliveryFailure };

export const ORDER_FAILURE_TR: Readonly<Record<OrderDeliveryFailure, string>> = {
  'unknown-order': 'Sipariş bulunamadı.',
  'not-open': 'Bu sipariş artık açık değil.',
  'not-enough-fish': 'Depoda yeterli balık yok. Kısmi teslim yapılmaz.',
  'invalid-order': 'Sipariş geçersiz.',
  busy: 'İşlem sürüyor.',
  'payment-failed': 'Ödeme yapılamadı.',
};

export interface OrderBoardSave {
  readonly serial: number;
  readonly filledDay: number | null;
  readonly orders: readonly BoardOrder[];
  readonly history: readonly BoardOrder[];
}

export type Rng = () => number;

/** Premium from the order's rarest species and its duration (data/orderBoard.ts). */
export function orderPremium(lines: readonly OrderLine[], days: number): number {
  const rarity = Math.max(0, ...lines.map((l) => PREMIUM_RARITY_SCORE[speciesOf(l.speciesId).rarity]));
  const time = PREMIUM_DAYS_SCORE[Math.min(3, Math.max(1, Math.round(days))) as 1 | 2 | 3];
  const raw = ORDER_RULES.premiumMin + PREMIUM_SLOPE * (rarity + time);
  const stepped = Math.round(raw / PREMIUM_STEP + 1e-9) * PREMIUM_STEP;
  return Math.round(Math.min(ORDER_RULES.premiumMax, Math.max(ORDER_RULES.premiumMin, stepped)) * 100) / 100;
}

/** The quantity range an order may ask for: 30–80% of the daily estimate, at least 1. */
export function quantityRange(perDay: number): { min: number; max: number } | null {
  const max = Math.floor(perDay * ORDER_BOARD.quantityMaxShare);
  if (max < 1) return null;
  const min = Math.max(1, Math.ceil(perDay * ORDER_BOARD.quantityMinShare));
  return { min: Math.min(min, max), max };
}

export class OrderBoardSystem {
  private open: BoardOrder[] = [];
  private done: BoardOrder[] = [];
  private filledDay: number | null = null;
  private today: number | null = null;
  private serial = 0;
  private busy = false;
  private changes = 0;

  constructor(
    private readonly inventory: FishInventory,
    private readonly wallet: EconomySystem,
    private readonly reputation: Pick<ReputationSystem, 'awardCoins' | 'previewCoins'>,
    private readonly bus: GameEventBus | null = null,
    private readonly rng: Rng = Math.random,
  ) {}

  get version(): number {
    return this.changes;
  }

  /** Open orders, oldest first. */
  get orders(): readonly BoardOrder[] {
    return this.open;
  }

  /** Delivered orders, newest first. */
  get history(): readonly BoardOrder[] {
    return this.done;
  }

  isAvailable(ctx: Pick<BoardContext, 'harborLevel' | 'boardLevel'>): boolean {
    return ctx.harborLevel >= ORDER_BOARD.minHarborLevel && ctx.boardLevel >= 1;
  }

  /**
   * Morning work for a day: drop expired orders, then fill empty slots once per day. Calling it
   * again on the same day changes nothing, so slots emptied by deliveries stay empty until the
   * next morning (GDD 8.1).
   */
  refresh(day: number, ctx: BoardContext): void {
    if (!Number.isInteger(day)) return;
    this.today = day;
    const before = this.open.length;
    this.open = this.open.filter((o) => day < o.expiresDay).map((o) => ({ ...o, daysLeft: Math.max(1, o.expiresDay - day) }));
    let changed = this.open.length !== before;
    if (this.isAvailable(ctx) && this.filledDay !== day) {
      this.filledDay = day;
      while (this.open.length < ORDER_RULES.maxActive) {
        const order = this.generate(day, ctx.production);
        if (!order) break;
        this.open.push(order);
      }
      changed = true;
    }
    if (changed) this.changes++;
  }

  /** Every check for a delivery. Changes nothing. */
  quote(orderId: string): OrderQuote {
    const order = this.find(orderId);
    const fail = (reason: OrderQuoteFailure, missing: MissingFish[] = []): OrderQuote => ({
      ok: false,
      reason,
      coins: order?.reward ?? 0,
      stars: order ? this.reputation.previewCoins('order', order.reward) : 0,
      missing,
    });
    if (!order) return fail('unknown-order');
    if (order.status !== 'open') return fail('not-open');
    if (validateOrder(order) !== null) return fail('invalid-order');
    const missing = order.lines
      .map((l) => ({ speciesId: l.speciesId, need: l.quantity, have: this.inventory.count(l.speciesId) }))
      .filter((m) => m.have < m.need);
    if (missing.length > 0) return fail('not-enough-fish', missing);
    return { ok: true, reason: null, coins: order.reward, stars: this.reputation.previewCoins('order', order.reward), missing: [] };
  }

  /** Delivers in full from the depot: fish out, coins and reputation in, once. */
  deliver(orderId: string): OrderDeliveryResult {
    if (this.busy) return { ok: false, reason: 'busy' };
    this.busy = true;
    try {
      const q = this.quote(orderId);
      if (!q.ok) return { ok: false, reason: q.reason ?? 'invalid-order' };
      const order = this.find(orderId) as BoardOrder;
      const paid = deliverOrder(order, this.inventory, this.wallet);
      if (!paid.ok) {
        return { ok: false, reason: paid.reason === 'not-enough-fish' ? 'not-enough-fish' : paid.reason === 'payment-failed' ? 'payment-failed' : 'invalid-order' };
      }
      const stars = this.reputation.awardCoins('order', `order:${order.id}`, paid.earned);
      const delivered: BoardOrder = { ...order, status: 'delivered', deliveredDay: this.today };
      this.open = this.open.filter((o) => o.id !== order.id);
      this.done = [delivered, ...this.done].slice(0, ORDER_BOARD.historySize);
      this.changes++;
      this.bus?.emit({ type: 'order-delivered', key: order.id, orderId: order.id, earned: paid.earned });
      this.bus?.emit({ type: 'coins-earned', key: `order:${order.id}`, amount: paid.earned, source: 'order' });
      return { ok: true, orderId: order.id, coins: paid.earned, stars, balance: paid.balance };
    } finally {
      this.busy = false;
    }
  }

  serialize(): OrderBoardSave {
    return { serial: this.serial, filledDay: this.filledDay, orders: this.open.map((o) => ({ ...o })), history: this.done.map((o) => ({ ...o })) };
  }

  restore(save: OrderBoardSave): void {
    this.serial = Math.max(this.serial, save.serial);
    this.filledDay = save.filledDay;
    this.open = save.orders.filter((o) => o.status === 'open' && validateOrder(o) === null).map((o) => ({ ...o }));
    this.done = save.history.map((o) => ({ ...o }));
    this.changes++;
  }

  /** One order from what the player can bring in, or null when nothing fits. */
  private generate(day: number, production: ReadonlyMap<string, number>): BoardOrder | null {
    const eligible = [...production.entries()]
      .map(([speciesId, perDay]) => ({ speciesId, range: quantityRange(perDay) }))
      .filter((e): e is { speciesId: string; range: { min: number; max: number } } => e.range !== null);
    if (eligible.length === 0) return null;

    const pick = <T>(items: readonly T[]): T => items[Math.min(items.length - 1, Math.floor(this.rng() * items.length))];
    const lineCount = eligible.length >= 2 && this.rng() < 0.5 ? 2 : 1;
    const lines: OrderLine[] = [];
    const pool = [...eligible];
    for (let i = 0; i < Math.min(lineCount, ORDER_RULES.maxLines); i++) {
      const e = pick(pool);
      pool.splice(pool.indexOf(e), 1);
      const { min, max } = e.range;
      lines.push({ speciesId: e.speciesId, quantity: min + Math.floor(this.rng() * (max - min + 1)) });
    }
    const days = ORDER_RULES.minDays + Math.floor(this.rng() * (ORDER_RULES.maxDays - ORDER_RULES.minDays + 1));
    const base: Order = {
      id: `order-${++this.serial}`,
      merchant: pick(ORDER_MERCHANTS),
      lines,
      premium: orderPremium(lines, days),
      daysLeft: days,
    };
    if (validateOrder(base) !== null) return null;
    return { ...base, status: 'open', createdDay: day, expiresDay: day + days, reward: orderReward(base), deliveredDay: null };
  }

  private find(orderId: string): BoardOrder | undefined {
    return this.open.find((o) => o.id === orderId) ?? this.done.find((o) => o.id === orderId);
  }
}
