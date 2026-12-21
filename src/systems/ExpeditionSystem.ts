import { BOAT_TYPES } from '../data/boats';
import { STARTING_HARBOR_LEVEL } from '../data/economy';
import { REGION_ORDER, SEA_REGIONS, type RegionId, type SeaRegionDef } from '../data/seaRegions';
import { boostedTable, rollBoatCatch, type FishCount } from './boatCatch';
import { isAvailable, type Boat, type BoatSystem, type FishStore, type Payer } from './BoatSystem';
import type { Clock } from './GameClock';
import type { Rng } from './fishRoll';

/**
 * Boat trips: the checks before sailing, the timer, the catch and the unloading (GDD 6.2, 5.4).
 * Pure TypeScript. Time comes from a `Clock`, randomness from an injected `Rng`, so tests are
 * exact. Boat state itself lives in BoatSystem; this class decides when it changes.
 *
 * Day cycle (P10): no launch after 21:00 or at night (`launchAllowed`), the day's weather rarity is
 * read at the moment a catch is rolled (`weather`), and `pendingDueTimes()` lets the night
 * transition finish every trip through the normal update (GDD 6.2).
 *
 * A full depot (P10.1, GDD 04 §6.2, AC-11): what fits is unloaded, the rest stays on the boat
 * ('waiting-storage'). The boat does not retry every frame: in the day it retries only when the
 * depot's free space has grown (a sale, a bigger depot); during the night transition it waits until
 * morning (`holdWaiting`), when DailyCycle calls `recheckWaiting()`. Fish are moved once, never lost.
 *
 * Not here yet, by phase: crew (workers), Auto-Trip, rarity multipliers from nets and fishers,
 * upkeep at night.
 */
export type RegionLock = 'region-unavailable' | 'region-locked' | 'license-required';

export type DispatchFailure =
  | 'not-owned'
  | 'boat-busy'
  | 'too-late'
  | 'unknown-region'
  | RegionLock
  | 'boat-not-suited'
  | 'insufficient-funds'
  | 'payment-failed'
  | 'boat-damaged';

export const DISPATCH_FAILURE_TR: Readonly<Record<DispatchFailure, string>> = {
  'not-owned': 'Bu tekne senin değil.',
  'boat-busy': 'Tekne şu an müsait değil.',
  'too-late': 'Saat 21:00\'den sonra yeni sefer başlamaz.',
  'unknown-region': 'Böyle bir bölge yok.',
  'region-unavailable': 'Bu bölge sonraki bir aşamada açılacak.',
  'region-locked': 'Bölge kilitli: liman seviyesi yetmiyor.',
  'license-required': 'Bu bölge için lisans gerekiyor.',
  'boat-not-suited': 'Bu tekne bu bölgeye gidemez.',
  'insufficient-funds': 'Yakıt için bakiye yetmiyor.',
  'payment-failed': 'Yakıt ödemesi alınamadı.',
  'boat-damaged': 'Tekne çok hasarlı: önce Tersane’de tamir et.',
};

export interface RegionStatus {
  readonly open: boolean;
  readonly reason: RegionLock | null;
}

export interface DispatchCheck {
  readonly ok: boolean;
  readonly reason: DispatchFailure | null;
  /** Trip length for this boat and zone, or 0 when the boat cannot go there. */
  readonly durationMs: number;
  readonly fuel: number;
}

export type DispatchResult =
  | { readonly ok: true; readonly boatId: string; readonly regionId: RegionId; readonly returnsAt: number }
  | { readonly ok: false; readonly reason: DispatchFailure };

export type ExpeditionEvent =
  | { readonly type: 'arrived'; readonly boatId: string; readonly caught: readonly FishCount[] }
  | { readonly type: 'waiting-storage'; readonly boatId: string; readonly left: readonly FishCount[] }
  | { readonly type: 'returned'; readonly boatId: string; readonly caught: readonly FishCount[] };

export interface TripProgress {
  readonly elapsedMs: number;
  readonly totalMs: number;
  readonly remainingMs: number;
  /** 0 at departure, 1 back at the pier. */
  readonly fraction: number;
}

export interface ExpeditionOptions {
  readonly rng: Rng;
  readonly harborLevel?: number;
  /** Zone licenses the player already holds. */
  readonly licenses?: Iterable<RegionId>;
  /** False after 21:00 and at night (WorldTime.canLaunchTrips). Default: always allowed. */
  readonly launchAllowed?: () => boolean;
  /** The current weather's rarity multiplier (WeatherSystem), read when a catch is rolled. */
  readonly weatherRarity?: () => number;
  /** True at night: a boat waiting for storage keeps its cargo until morning (GDD 04 §6.2). */
  readonly holdWaiting?: () => boolean;
  /**
   * P15 (GDD 21 §21.8, §21.10): upgrades, condition and crew of one boat. Left out, every boat
   * sails exactly as before (factors 1, always seaworthy).
   */
  readonly boatModifiers?: (boatId: string) => BoatModifiers;
}

/** Multipliers on one boat's trip. Time and fuel shrink below 1; capacity and rarity grow above 1. */
export interface BoatModifiers {
  readonly timeFactor: number;
  readonly fuelFactor: number;
  readonly capacityFactor: number;
  readonly rarityFactor: number;
  readonly canSail: boolean;
}

export const NO_MODIFIERS: BoatModifiers = { timeFactor: 1, fuelFactor: 1, capacityFactor: 1, rarityFactor: 1, canSail: true };

export type LicenseFailure =
  | 'unknown-region'
  | 'region-unavailable'
  | 'no-license-needed'
  | 'already-licensed'
  | 'region-locked'
  | 'insufficient-funds'
  | 'stale-quote'
  | 'busy'
  | 'payment-failed';

export const LICENSE_FAILURE_TR: Readonly<Record<LicenseFailure, string>> = {
  'unknown-region': 'Böyle bir bölge yok.',
  'region-unavailable': 'Bu bölge sonraki bir aşamada açılacak.',
  'no-license-needed': 'Bu bölge için lisans gerekmiyor.',
  'already-licensed': 'Bu bölgenin lisansı zaten var.',
  'region-locked': 'Lisans için liman seviyesi yetmiyor.',
  'insufficient-funds': 'Yetersiz bakiye.',
  'stale-quote': 'Durum değişti — yeniden kontrol et.',
  busy: 'Başka bir işlem sürüyor.',
  'payment-failed': 'Ödeme alınamadı.',
};

export interface LicenseQuote {
  readonly ok: boolean;
  readonly reason: LicenseFailure | null;
  readonly regionId: RegionId;
  readonly price: number;
  readonly version: number;
}

export type LicenseResult =
  | { readonly ok: true; readonly regionId: RegionId; readonly balance: number }
  | { readonly ok: false; readonly reason: LicenseFailure };

export class ExpeditionSystem {
  private readonly rng: Rng;
  private level: number;
  private readonly licenses: Set<RegionId>;
  private rarity = 1;
  private changes = 0;
  private licensing = false;
  private readonly launchAllowed: () => boolean;
  private readonly weatherRarity: () => number;
  private readonly holdWaiting: () => boolean;
  private readonly modifiers: (boatId: string) => BoatModifiers;
  /** Per waiting boat: the depot's free units after its last try. It tries again when they grow. */
  private readonly waitFree = new Map<string, number>();

  constructor(
    private readonly boats: BoatSystem,
    private readonly depot: FishStore,
    private readonly wallet: Payer,
    private readonly clock: Clock,
    options: ExpeditionOptions,
  ) {
    this.rng = options.rng;
    this.level = options.harborLevel ?? STARTING_HARBOR_LEVEL;
    this.licenses = new Set(options.licenses ?? []);
    this.launchAllowed = options.launchAllowed ?? (() => true);
    this.weatherRarity = options.weatherRarity ?? (() => 1);
    this.holdWaiting = options.holdWaiting ?? (() => false);
    this.modifiers = options.boatModifiers ?? (() => NO_MODIFIERS);
  }

  /**
   * Morning check (DailyCycle, 06:00): every boat waiting for storage tries once more on the next
   * update, whether or not space was freed during the night. Still full → it keeps waiting.
   */
  recheckWaiting(): void {
    this.waitFree.clear();
  }

  /** Grows when the harbor level, a license or the rarity bonus changes. */
  get version(): number {
    return this.changes;
  }

  get harborLevel(): number {
    return this.level;
  }

  /** Raises the harbor level (zone 2 at 3). Never lowers it. */
  setHarborLevel(level: number): void {
    if (Number.isInteger(level) && level > this.level) {
      this.level = level;
      this.changes++;
    }
  }

  /** Rarity multiplier on Uncommon+ weights for new catches (lighthouse, GDD 13.3). */
  setRarityMultiplier(multiplier: number): void {
    if (Number.isFinite(multiplier) && multiplier >= 1 && multiplier !== this.rarity) {
      this.rarity = multiplier;
      this.changes++;
    }
  }

  get rarityMultiplier(): number {
    return this.rarity;
  }

  hasLicense(regionId: RegionId): boolean {
    return this.licenses.has(regionId);
  }

  /** Zone license checks (GDD 7.5: zone 2 costs 600 ₵, once). Changes nothing. */
  quoteLicense(regionId: RegionId, balance: number): LicenseQuote {
    const region: SeaRegionDef | undefined = SEA_REGIONS[regionId];
    const price = region?.licensePrice ?? 0;
    const out = (reason: LicenseFailure | null): LicenseQuote => ({ ok: reason === null, reason, regionId, price, version: this.changes });
    if (!region) return out('unknown-region');
    if (!region.inMvp) return out('region-unavailable');
    if (!region.needsLicense) return out('no-license-needed');
    if (this.licenses.has(regionId)) return out('already-licensed');
    if (this.level < region.unlockHarborLevel) return out('region-locked');
    if (price > balance) return out('insufficient-funds');
    return out(null);
  }

  /** Buys a license from a quote. A repeated confirm of the same quote is refused. */
  buyLicense(quote: LicenseQuote): LicenseResult {
    if (this.licensing) {
      return { ok: false, reason: 'busy' };
    }
    this.licensing = true;
    try {
      if (quote.version !== this.changes) {
        return { ok: false, reason: 'stale-quote' };
      }
      const fresh = this.quoteLicense(quote.regionId, this.wallet.balance);
      if (!fresh.ok) {
        return { ok: false, reason: fresh.reason ?? 'stale-quote' };
      }
      if (fresh.price !== quote.price) {
        return { ok: false, reason: 'stale-quote' };
      }
      let balance = this.wallet.balance;
      if (fresh.price > 0) {
        const paid = this.wallet.spend(fresh.price);
        if (!paid.ok) {
          return { ok: false, reason: paid.reason === 'insufficient-funds' ? 'insufficient-funds' : 'payment-failed' };
        }
        balance = paid.balance;
      }
      this.licenses.add(fresh.regionId);
      this.changes++;
      return { ok: true, regionId: fresh.regionId, balance };
    } finally {
      this.licensing = false;
    }
  }

  /** Licenses held, in zone order, for the save (P11). */
  get licensesHeld(): RegionId[] {
    return REGION_ORDER.filter((r) => this.licenses.has(r));
  }

  /** Whether a zone is open to anyone right now, and if not, why. */
  regionStatus(regionId: RegionId): RegionStatus {
    const region: SeaRegionDef | undefined = SEA_REGIONS[regionId];
    if (!region || !region.inMvp) {
      return { open: false, reason: 'region-unavailable' };
    }
    if (this.level < region.unlockHarborLevel) {
      return { open: false, reason: 'region-locked' };
    }
    if (region.needsLicense && !this.licenses.has(regionId)) {
      return { open: false, reason: 'license-required' };
    }
    return { open: true, reason: null };
  }

  /** Every check before sailing, without changing anything. */
  checkDispatch(boatId: string, regionId: RegionId): DispatchCheck {
    const boat = this.boats.get(boatId);
    const type = boat ? BOAT_TYPES[boat.typeId] : undefined;
    const trip = type?.trips[regionId];
    const mod = boat ? this.modifiers(boatId) : NO_MODIFIERS;
    const durationMs = trip ? Math.round(trip.seconds * 1000 * clampFactor(mod.timeFactor, 0.3, 1)) : 0;
    const fuel = Math.round((type?.fuelPerTrip ?? 0) * clampFactor(mod.fuelFactor, 0, 1));
    const fail = (reason: DispatchFailure): DispatchCheck => ({ ok: false, reason, durationMs, fuel });

    if (!boat || !type) return fail('not-owned');
    if (!isAvailable(boat)) return fail('boat-busy');
    if (!this.launchAllowed()) return fail('too-late');
    if (!SEA_REGIONS[regionId]) return fail('unknown-region');
    const region = this.regionStatus(regionId);
    if (!region.open && region.reason) return fail(region.reason);
    if (!trip) return fail('boat-not-suited');
    if (!mod.canSail) return fail('boat-damaged');
    if (fuel > 0 && this.wallet.balance < fuel) return fail('insufficient-funds');
    return { ok: true, reason: null, durationMs, fuel };
  }

  /** Sends a boat out. Fuel is paid now (GDD 7.3); the catch is decided on return. */
  dispatch(boatId: string, regionId: RegionId): DispatchResult {
    const check = this.checkDispatch(boatId, regionId);
    if (!check.ok) {
      return { ok: false, reason: check.reason ?? 'not-owned' };
    }
    if (check.fuel > 0) {
      const paid = this.wallet.spend(check.fuel);
      if (!paid.ok) {
        return { ok: false, reason: paid.reason === 'insufficient-funds' ? 'insufficient-funds' : 'payment-failed' };
      }
    }
    const boat = this.boats.get(boatId) as Boat;
    const now = this.clock.now();
    const returnsAt = now + check.durationMs;
    const unloadMs = BOAT_TYPES[boat.typeId].unloadSeconds * 1000;
    this.boats.startTrip(boatId, { regionId, startedAt: now, returnsAt, unloadEndsAt: returnsAt + unloadMs, fuelPaid: check.fuel });
    return { ok: true, boatId, regionId, returnsAt };
  }

  /**
   * Advances every boat to the clock's time. Safe to call every frame: each step happens once,
   * because it moves the boat to its next state. A long gap is handled in one call, in order.
   */
  update(): ExpeditionEvent[] {
    const now = this.clock.now();
    const events: ExpeditionEvent[] = [];
    for (const boat of this.boats.boats) {
      if (boat.status === 'at-sea' && boat.trip && now >= boat.trip.returnsAt) {
        // Buildings × the weather at the moment of the catch (GDD 13.3); later weather never re-rolls it.
        const weather = this.weatherRarity();
        const mod = this.modifiers(boat.id);
        const rarity = this.rarity * (Number.isFinite(weather) && weather >= 1 ? weather : 1) * clampFactor(mod.rarityFactor, 1, 4);
        const table = boostedTable(SEA_REGIONS[boat.trip.regionId].table, rarity);
        // Hold upgrades widen the hold (BoatSystem.holdOf); a worn hull brings home less (capacityFactor < 1).
        const capacity = Math.max(1, Math.min(this.boats.holdOf(boat.id, boat.typeId), Math.floor(this.boats.holdOf(boat.id, boat.typeId) * clampFactor(mod.capacityFactor, 0.5, 1))));
        const caught = rollBoatCatch(table, capacity, this.rng);
        this.boats.arrive(boat.id, caught);
        events.push({ type: 'arrived', boatId: boat.id, caught });
      }
      const unloadDue = boat.status === 'unloading' && boat.trip !== null && now >= boat.trip.unloadEndsAt;
      if (unloadDue || (boat.status === 'waiting-storage' && this.shouldRetry(boat.id))) {
        const wasWaiting = boat.status === 'waiting-storage';
        const outcome = this.boats.unload(boat.id, this.depot, now);
        const after = this.boats.get(boat.id) as Boat;
        const free = this.depotFree();
        if (after.status === 'waiting-storage' && free !== null) this.waitFree.set(boat.id, free);
        else this.waitFree.delete(boat.id);
        if (outcome.done && after.lastReport) {
          events.push({ type: 'returned', boatId: boat.id, caught: after.lastReport.caught });
        } else if (!wasWaiting && after.status === 'waiting-storage') {
          events.push({ type: 'waiting-storage', boatId: boat.id, left: after.cargo });
        }
      }
    }
    return events;
  }

  /** A waiting boat tries again only by day, and only when the depot has more room than before. */
  private shouldRetry(boatId: string): boolean {
    if (this.holdWaiting()) return false;
    const before = this.waitFree.get(boatId);
    const free = this.depotFree();
    // A store that cannot tell its free space (a test double) is simply tried again.
    return before === undefined || free === null || free > before;
  }

  private depotFree(): number | null {
    const free = this.depot.freeUnits;
    return typeof free === 'number' && Number.isFinite(free) ? free : null;
  }

  /** Clock times when running trips are done (back and unloaded), for the night transition. */
  pendingDueTimes(): number[] {
    const due: number[] = [];
    for (const boat of this.boats.boats) {
      if ((boat.status === 'at-sea' || boat.status === 'unloading') && boat.trip) due.push(boat.trip.unloadEndsAt);
    }
    return due;
  }

  /** How far along the current trip is, or null when the boat is not at sea. */
  progress(boatId: string): TripProgress | null {
    const boat = this.boats.get(boatId);
    if (!boat || boat.status !== 'at-sea' || !boat.trip) {
      return null;
    }
    const totalMs = boat.trip.returnsAt - boat.trip.startedAt;
    const elapsedMs = Math.min(totalMs, Math.max(0, this.clock.now() - boat.trip.startedAt));
    return { elapsedMs, totalMs, remainingMs: totalMs - elapsedMs, fraction: totalMs > 0 ? elapsedMs / totalMs : 1 };
  }

  /** Unloading time left, or null. */
  unloadRemainingMs(boatId: string): number | null {
    const boat = this.boats.get(boatId);
    if (!boat || boat.status !== 'unloading' || !boat.trip) {
      return null;
    }
    return Math.max(0, boat.trip.unloadEndsAt - this.clock.now());
  }
}

function clampFactor(v: number, min: number, max: number): number {
  return Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : 1;
}
