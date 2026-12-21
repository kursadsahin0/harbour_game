import { CHANNELS, FISH_OF_THE_DAY, STALL_CAPACITY_BY_LEVEL, STARTING_HARBOR_LEVEL, type ChannelId } from '../data/economy';
import { ZONE_1_SPECIES, type SpeciesDef } from '../data/fishing';
import type { EconomySystem } from './EconomySystem';
import type { FishInventory } from './FishInventory';
import { speciesOf } from './FishInventory';
import { dailyDemand, priceSale, type PriceBreakdown } from './pricing';
import type { Rng } from './fishRoll';

/**
 * Selling fish from the depot (GDD 7.2–7.3, 14.2). Pure TypeScript, no Phaser.
 *
 * The flow is quote → confirm: `quote()` prices a sale without changing anything, and
 * `sell(quote)` checks it again and applies it in one step (fish out, coins in, demand
 * recorded). A quote is tied to the state it was made from, so a second confirm of the
 * same quote (a double tap) is refused instead of selling twice.
 *
 * Direct sale through the order board is not offered here: orders are contracts with
 * their own delivery rule (orders.ts), and the board opens at harbor level 3.
 */
export type SaleFailure =
  | 'unknown-species'
  | 'invalid-quantity'
  | 'channel-locked'
  | 'not-enough-fish'
  | 'stall-full'
  | 'zero-value'
  | 'stale-quote'
  | 'busy'
  | 'payment-failed';

export const SALE_FAILURE_TR: Readonly<Record<SaleFailure, string>> = {
  'unknown-species': 'Bilinmeyen balık türü.',
  'invalid-quantity': 'Geçersiz miktar.',
  'channel-locked': 'Bu satış kanalı henüz açık değil.',
  'not-enough-fish': 'Depoda bu kadar balık yok.',
  'stall-full': 'Tezgâhın bugünkü kapasitesi doldu.',
  'zero-value': 'Bu satış hiç Coin getirmiyor.',
  'stale-quote': 'Fiyat değişti — teklifi yeniden kontrol et.',
  busy: 'Başka bir satış sürüyor.',
  'payment-failed': 'Ödeme yapılamadı.',
};

export interface SaleQuote {
  readonly ok: boolean;
  readonly reason: SaleFailure | null;
  readonly speciesId: string;
  readonly channel: ChannelId;
  readonly quantity: number;
  /** Coins the player would receive (0 when not ok). */
  readonly total: number;
  /** Average price per unit, before rounding. */
  readonly averageUnitPrice: number;
  /** The price formula's parts, for the UI. Null when the species is unknown. */
  readonly breakdown: PriceBreakdown | null;
  /** Most units of this species the channel takes right now. */
  readonly maxQuantity: number;
  /** State stamps; the sale is refused if either moved since the quote. */
  readonly inventoryVersion: number;
  readonly marketVersion: number;
}

export type SaleResult =
  | { readonly ok: true; readonly earned: number; readonly sold: number; readonly balance: number; readonly speciesId: string; readonly channel: ChannelId }
  | { readonly ok: false; readonly reason: SaleFailure };

export interface ChannelStatus {
  readonly open: boolean;
  readonly reason: SaleFailure | null;
}

export interface MarketOptions {
  readonly fishOfTheDay?: string | null;
  readonly harborLevel?: number;
  /** Fish Stall level 1–3 (GDD 19.1): daily capacity 80 / 135 / 215 units. */
  readonly stallLevel?: number;
}

/** A confirmed sale, heard by listeners such as reputation. `saleId` is unique per sale. */
export interface SaleEvent {
  readonly saleId: number;
  readonly speciesId: string;
  readonly channel: ChannelId;
  readonly quantity: number;
  readonly earned: number;
}

export type SaleListener = (sale: SaleEvent) => void;

/** The market's day state for the save (P11). Harbor and stall levels are derived, not saved. */
export interface MarketSnapshot {
  readonly fishOfTheDay: string | null;
  /** Species id → units sold at the stall today. */
  readonly stallSold: Readonly<Record<string, number>>;
  readonly stallUnits: number;
  /** Last sale id. Reputation keys use it, so new sales after a load never reuse an id. */
  readonly saleSerial: number;
}

/** Species that can be the Fish of the Day: common and uncommon fish of the open zones. */
export function fishOfTheDayCandidates(species: readonly SpeciesDef[] = ZONE_1_SPECIES): SpeciesDef[] {
  return species.filter((s) => FISH_OF_THE_DAY.rarities.includes(s.rarity));
}

export function pickFishOfTheDay(rng: Rng, species: readonly SpeciesDef[] = ZONE_1_SPECIES): string | null {
  const pool = fishOfTheDayCandidates(species);
  if (pool.length === 0) {
    return null;
  }
  return pool[Math.min(pool.length - 1, Math.floor(rng() * pool.length))].id;
}

export class MarketSystem {
  private readonly stallSold = new Map<string, number>();
  private stallUnits = 0;
  private dayFish: string | null;
  private level: number;
  private stallCap: number;
  private stallLvl: number;
  /** P15: sellers at the stall widen its daily capacity (GDD 21 §21.10). */
  private capBonus = 0;
  private changes = 0;
  private busy = false;
  private sales = 0;
  private readonly listeners = new Set<SaleListener>();

  constructor(
    private readonly inventory: FishInventory,
    private readonly wallet: EconomySystem,
    options: MarketOptions = {},
  ) {
    this.dayFish = options.fishOfTheDay ?? null;
    this.level = options.harborLevel ?? STARTING_HARBOR_LEVEL;
    this.stallLvl = options.stallLevel ?? 1;
    this.stallCap = stallCapacityFor(this.stallLvl);
  }

  /** Raises the harbor level (unlocks the order board at 3). Never lowers it. */
  setHarborLevel(level: number): void {
    if (Number.isInteger(level) && level > this.level) {
      this.level = level;
      this.changes++;
    }
  }

  /** Applies the Fish Stall level. Today's sales so far still count against the new capacity. */
  setStallLevel(stallLevel: number): void {
    this.stallLvl = stallLevel;
    const cap = Math.round(stallCapacityFor(stallLevel) * (1 + this.capBonus));
    if (cap !== this.stallCap) {
      this.stallCap = cap;
      this.changes++;
    }
  }

  /** P15: extra stall capacity as a fraction (sellers). 0 keeps the GDD 7.3 capacity. */
  setCapacityBonus(fraction: number): void {
    const f = Number.isFinite(fraction) && fraction > 0 ? Math.min(fraction, 1) : 0;
    if (f === this.capBonus) return;
    this.capBonus = f;
    this.setStallLevel(this.stallLvl);
  }

  /** The stall's capacity per day, in units. */
  get stallCapacity(): number {
    return this.stallCap;
  }

  /** Subscribes to confirmed sales. Returns the unsubscribe function. */
  onSale(listener: SaleListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  get fishOfTheDay(): string | null {
    return this.dayFish;
  }

  get harborLevel(): number {
    return this.level;
  }

  /** Grows on every sale and every new day. */
  get version(): number {
    return this.changes;
  }

  /** Units of a species sold at the stall today. */
  soldToday(speciesId: string): number {
    return this.stallSold.get(speciesId) ?? 0;
  }

  /** Stall units left today, or null for channels without a limit. */
  capacityLeft(channel: ChannelId): number | null {
    const cap = channel === 'stall' ? this.stallCap : CHANNELS[channel].dailyCapacityUnits;
    if (cap === null) {
      return null;
    }
    return Math.max(0, cap - (channel === 'stall' ? this.stallUnits : 0));
  }

  /** Daily demand D of a species at the stall, with the Fish of the Day bonus. */
  demandOf(speciesId: string): number {
    return dailyDemand(speciesOf(speciesId), this.dayFish);
  }

  channelStatus(channel: ChannelId): ChannelStatus {
    const def = CHANNELS[channel];
    if (channel === 'orders' || this.level < def.unlockHarborLevel) {
      // Orders are delivered as contracts (orders.ts), never sold here directly.
      return { open: false, reason: 'channel-locked' };
    }
    if (this.capacityLeft(channel) === 0) {
      return { open: false, reason: 'stall-full' };
    }
    return { open: true, reason: null };
  }

  /** The most units of a species the channel takes right now. */
  maxSellable(speciesId: string, channel: ChannelId): number {
    if (!this.channelStatus(channel).open) {
      return 0;
    }
    const units = speciesOf(speciesId).units;
    const byStock = this.inventory.count(speciesId);
    const left = this.capacityLeft(channel);
    const byCapacity = left === null ? byStock : Math.floor(left / units);
    return Math.max(0, Math.min(byStock, byCapacity));
  }

  /** Prices a sale. Changes nothing. */
  quote(speciesId: string, quantity: number, channel: ChannelId): SaleQuote {
    const stamp = { inventoryVersion: this.inventory.version, marketVersion: this.changes };
    const fail = (reason: SaleFailure, breakdown: PriceBreakdown | null = null, maxQuantity = 0): SaleQuote => ({
      ok: false,
      reason,
      speciesId,
      channel,
      quantity,
      total: 0,
      averageUnitPrice: breakdown && quantity > 0 ? sumOf(breakdown.unitPrices) / quantity : 0,
      breakdown,
      maxQuantity,
      ...stamp,
    });

    let species: SpeciesDef;
    try {
      species = speciesOf(speciesId);
    } catch {
      return fail('unknown-species');
    }
    const status = this.channelStatus(channel);
    const maxQuantity = this.maxSellable(speciesId, channel);
    // A one-unit preview is always priced, so the UI can show the unit price even when blocked.
    const preview = (n: number): PriceBreakdown =>
      priceSale(species, n, { channel, soldToday: this.soldToday(speciesId), fishOfTheDay: this.dayFish });

    if (!Number.isSafeInteger(quantity) || quantity < 1) {
      return fail('invalid-quantity', preview(1), maxQuantity);
    }
    if (!status.open) {
      return fail(status.reason ?? 'channel-locked', preview(quantity), maxQuantity);
    }
    if (quantity > this.inventory.count(speciesId)) {
      return fail('not-enough-fish', preview(quantity), maxQuantity);
    }
    if (quantity > maxQuantity) {
      return fail('stall-full', preview(quantity), maxQuantity);
    }
    const breakdown = preview(quantity);
    if (breakdown.total < 1) {
      return fail('zero-value', breakdown, maxQuantity);
    }
    return {
      ok: true,
      reason: null,
      speciesId,
      channel,
      quantity,
      total: breakdown.total,
      averageUnitPrice: sumOf(breakdown.unitPrices) / quantity,
      breakdown,
      maxQuantity,
      ...stamp,
    };
  }

  /**
   * Confirms a quote. Checks it against the current state, then removes the fish, records
   * the demand and pays, all or nothing. A sale started while another runs is refused.
   */
  sell(quote: SaleQuote): SaleResult {
    if (this.busy) {
      return { ok: false, reason: 'busy' };
    }
    this.busy = true;
    try {
      if (quote.inventoryVersion !== this.inventory.version || quote.marketVersion !== this.changes) {
        return { ok: false, reason: 'stale-quote' };
      }
      const fresh = this.quote(quote.speciesId, quote.quantity, quote.channel);
      if (!fresh.ok) {
        return { ok: false, reason: fresh.reason ?? 'stale-quote' };
      }
      if (fresh.total !== quote.total) {
        return { ok: false, reason: 'stale-quote' };
      }

      const removed = this.inventory.remove(fresh.speciesId, fresh.quantity);
      if (removed !== fresh.quantity) {
        this.restore(fresh.speciesId, removed);
        return { ok: false, reason: 'not-enough-fish' };
      }
      const units = speciesOf(fresh.speciesId).units * fresh.quantity;
      if (fresh.channel === 'stall') {
        this.stallSold.set(fresh.speciesId, this.soldToday(fresh.speciesId) + fresh.quantity);
        this.stallUnits += units;
      }
      this.changes++;

      const paid = this.wallet.add(fresh.total);
      if (!paid.ok) {
        // Undo everything, so a failed payment never loses fish.
        if (fresh.channel === 'stall') {
          this.stallSold.set(fresh.speciesId, this.soldToday(fresh.speciesId) - fresh.quantity);
          this.stallUnits -= units;
        }
        this.restore(fresh.speciesId, removed);
        this.changes++;
        return { ok: false, reason: 'payment-failed' };
      }
      this.sales++;
      const event: SaleEvent = {
        saleId: this.sales,
        speciesId: fresh.speciesId,
        channel: fresh.channel,
        quantity: fresh.quantity,
        earned: fresh.total,
      };
      for (const listener of [...this.listeners]) {
        listener(event);
      }
      return {
        ok: true,
        earned: fresh.total,
        sold: fresh.quantity,
        balance: paid.balance,
        speciesId: fresh.speciesId,
        channel: fresh.channel,
      };
    } finally {
      this.busy = false;
    }
  }

  /**
   * A new market day (GDD 7.2: demand resets at 06:00 and a new Fish of the Day is picked).
   * The day and night cycle comes later; for now the game calls this once at the start.
   */
  startNewDay(rng: Rng): void {
    this.stallSold.clear();
    this.stallUnits = 0;
    this.dayFish = pickFishOfTheDay(rng);
    this.changes++;
  }

  snapshot(): MarketSnapshot {
    const stallSold: Record<string, number> = {};
    for (const [id, n] of this.stallSold) if (n > 0) stallSold[id] = n;
    return { fishOfTheDay: this.dayFish, stallSold, stallUnits: this.stallUnits, saleSerial: this.sales };
  }

  /** Loads the saved day state (P11). Throws, changing nothing, on unknown species or bad numbers. */
  restoreSnapshot(save: MarketSnapshot): void {
    const isCount = (n: unknown): n is number => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0;
    if (save.fishOfTheDay !== null) speciesOf(save.fishOfTheDay);
    if (!isCount(save.stallUnits) || !isCount(save.saleSerial)) throw new Error('Saved market numbers are invalid');
    const sold = new Map<string, number>();
    for (const [id, n] of Object.entries(save.stallSold)) {
      speciesOf(id);
      if (!isCount(n)) throw new Error(`Saved stall sales of "${id}" are invalid`);
      if (n > 0) sold.set(id, n);
    }
    this.stallSold.clear();
    for (const [id, n] of sold) this.stallSold.set(id, n);
    this.stallUnits = save.stallUnits;
    this.dayFish = save.fishOfTheDay;
    this.sales = Math.max(this.sales, save.saleSerial);
    this.changes++;
  }

  private restore(speciesId: string, amount: number): void {
    if (amount > 0) {
      this.inventory.add(speciesId, amount);
    }
  }
}

function stallCapacityFor(stallLevel: number): number {
  const i = Math.max(1, Math.min(STALL_CAPACITY_BY_LEVEL.length, Math.floor(stallLevel))) - 1;
  return STALL_CAPACITY_BY_LEVEL[i];
}

function sumOf(values: readonly number[]): number {
  return values.reduce((a, b) => a + b, 0);
}
