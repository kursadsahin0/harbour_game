import { BOAT_TYPES, STARTING_BERTHS, type BoatTypeId } from '../data/boats';
import { STARTING_HARBOR_LEVEL } from '../data/economy';
import { SEA_REGIONS, type RegionId } from '../data/seaRegions';
import { sortCounts, unitsOf, type FishCount } from './boatCatch';
import type { WalletResult } from './EconomySystem';
import { speciesOf } from './FishInventory';

/**
 * The fleet: which boats the player owns and what each one is doing. This is the one place boat
 * state lives; the screens and the harbor sprites only read it. Pure TypeScript, no Phaser.
 *
 * States (GDD 6.2, without crew and the day clock, which come later):
 *
 *   docked ──startTrip──▶ at-sea ──arrive──▶ unloading ──unload──▶ returned ──acknowledge──▶ docked
 *                                                  │                  ▲
 *                                                  └▶ waiting-storage ┘  (depot full; retries)
 *
 * A boat can sail again from `docked` or `returned`. Trip timing and the catch are decided by
 * ExpeditionSystem; this class only checks that each step is allowed from the current state.
 */
export type BoatStatus = 'docked' | 'at-sea' | 'unloading' | 'waiting-storage' | 'returned';

export const BOAT_STATUS_TR: Readonly<Record<BoatStatus, string>> = {
  docked: 'Limanda',
  'at-sea': 'Seferde',
  unloading: 'Boşaltılıyor',
  'waiting-storage': 'Depo bekleniyor',
  returned: 'Dönüş yaptı',
};

export interface Trip {
  readonly regionId: RegionId;
  readonly startedAt: number;
  /** Back at the pier; the catch is decided now. */
  readonly returnsAt: number;
  /** Unloading done; the fish go into the depot now. */
  readonly unloadEndsAt: number;
  readonly fuelPaid: number;
}

export interface TripReport {
  readonly regionId: RegionId;
  /** Everything caught on the trip. */
  readonly caught: readonly FishCount[];
  readonly units: number;
  /** Game time when the last fish reached the depot. */
  readonly finishedAt: number;
}

export interface Boat {
  readonly id: string;
  readonly typeId: BoatTypeId;
  /** "Kayık 1", "Kayık 2"… numbered per type. */
  readonly name: string;
  /** Berth index on the pier, from 0. */
  readonly berth: number;
  readonly status: BoatStatus;
  readonly trip: Trip | null;
  /** Fish still in the hold: set on arrival, emptied into the depot. */
  readonly cargo: readonly FishCount[];
  /** The last finished trip, for the result screen. */
  readonly lastReport: TripReport | null;
  readonly tripsCompleted: number;
}

export type PurchaseFailure =
  | 'unknown-boat'
  | 'boat-locked'
  | 'no-berth'
  | 'insufficient-funds'
  | 'stale-quote'
  | 'busy'
  | 'payment-failed';

export const PURCHASE_FAILURE_TR: Readonly<Record<PurchaseFailure, string>> = {
  'unknown-boat': 'Böyle bir tekne yok.',
  'boat-locked': 'Bu tekne daha yüksek liman seviyesinde açılır.',
  'no-berth': 'İskele dolu: boş yanaşma yeri yok.',
  'insufficient-funds': 'Yetersiz bakiye.',
  'stale-quote': 'Bilgi değişti, yeniden dene.',
  busy: 'Önceki işlem sürüyor.',
  'payment-failed': 'Ödeme alınamadı.',
};

export interface PurchaseQuote {
  readonly ok: boolean;
  readonly reason: PurchaseFailure | null;
  readonly typeId: BoatTypeId;
  readonly price: number;
  /** The fleet as it was when quoted. A purchase with an older quote is refused. */
  readonly fleetVersion: number;
}

export type PurchaseResult =
  | { readonly ok: true; readonly boat: Boat; readonly price: number; readonly balance: number }
  | { readonly ok: false; readonly reason: PurchaseFailure };

/** Who pays. EconomySystem fits this, and tests can pass a fake. */
export interface Payer {
  readonly balance: number;
  spend(amount: number): WalletResult;
}

/** Where unloaded fish go. FishInventory fits this. */
export interface FishStore {
  add(speciesId: string, amount: number): { readonly accepted: number; readonly rejected: number };
  /** Free depot units. A waiting boat tries again only when this grows (FishInventory has it). */
  readonly freeUnits?: number;
}

export interface UnloadOutcome {
  readonly moved: readonly FishCount[];
  /** True once the hold is empty and the boat is `returned`. */
  readonly done: boolean;
}

interface BoatRecord {
  id: string;
  typeId: BoatTypeId;
  name: string;
  berth: number;
  status: BoatStatus;
  trip: Trip | null;
  cargo: FishCount[];
  lastReport: TripReport | null;
  tripsCompleted: number;
  caught: FishCount[];
}

/** One boat as saved (P11): plain data, including the fish still in its hold. */
export interface BoatSnapshot extends Boat {
  /** Everything the current trip caught (the report is built from it once the hold is empty). */
  readonly caught: readonly FishCount[];
}

export interface FleetSnapshot {
  /** Last boat id number, so a boat bought after a load never reuses an id. */
  readonly serial: number;
  readonly boats: readonly BoatSnapshot[];
}

const STATUSES: readonly BoatStatus[] = ['docked', 'at-sea', 'unloading', 'waiting-storage', 'returned'];

export interface BoatSystemOptions {
  readonly harborLevel?: number;
  readonly berths?: number;
  /**
   * P15 (GDD 21 §21.8): the hold of one boat in units, after hold upgrades and its fisher. Left
   * out, every boat holds its type's capacity, exactly as before.
   */
  readonly capacityOf?: (boatId: string, typeId: BoatTypeId) => number;
}

function validTrip(trip: Trip): void {
  const times = [trip.startedAt, trip.returnsAt, trip.unloadEndsAt];
  if (
    !(trip.regionId in SEA_REGIONS) ||
    !times.every((t) => typeof t === 'number' && Number.isFinite(t) && t >= 0) ||
    trip.returnsAt < trip.startedAt ||
    trip.unloadEndsAt < trip.returnsAt ||
    !Number.isSafeInteger(trip.fuelPaid) ||
    trip.fuelPaid < 0
  ) {
    throw new Error('Saved trip is invalid');
  }
}

/** Saved fish counts: known species, positive whole counts. Zero counts are dropped. */
function validCounts(list: readonly FishCount[]): FishCount[] {
  if (!Array.isArray(list)) throw new Error('Saved fish list is invalid');
  const out: FishCount[] = [];
  for (const f of list) {
    speciesOf(f.speciesId);
    if (!Number.isSafeInteger(f.count) || f.count < 0) throw new Error(`Saved count of ${f.speciesId} is invalid`);
    if (f.count > 0) out.push({ speciesId: f.speciesId, count: f.count });
  }
  return out;
}

export function isAvailable(boat: Pick<Boat, 'status'>): boolean {
  return boat.status === 'docked' || boat.status === 'returned';
}

export class BoatSystem {
  private readonly records: BoatRecord[] = [];
  private level: number;
  private berthCount: number;
  private changes = 0;
  private serial = 0;
  private busy = false;
  private readonly capacityOf: (boatId: string, typeId: BoatTypeId) => number;

  constructor(options: BoatSystemOptions = {}) {
    this.level = options.harborLevel ?? STARTING_HARBOR_LEVEL;
    this.berthCount = options.berths ?? STARTING_BERTHS;
    this.capacityOf = options.capacityOf ?? ((_id, typeId) => BOAT_TYPES[typeId].capacityUnits);
  }

  /** The hold of a boat in units (type capacity unless upgrades change it). Never below the type's. */
  holdOf(id: string, typeId: BoatTypeId): number {
    const base = BOAT_TYPES[typeId].capacityUnits;
    const c = this.capacityOf(id, typeId);
    return Number.isFinite(c) ? Math.max(base, Math.floor(c)) : base;
  }

  get harborLevel(): number {
    return this.level;
  }

  /** Raises the harbor level (unlocks Motorbot at 3, Trawler at 4). Never lowers it. */
  setHarborLevel(level: number): void {
    if (Number.isInteger(level) && level > this.level) {
      this.level = level;
      this.changes++;
    }
  }

  /** Sets the berth count from the pier extensions. Never below the boats already moored. */
  setBerths(count: number): void {
    const next = Math.max(this.records.length, Math.floor(count));
    if (Number.isInteger(next) && next !== this.berthCount) {
      this.berthCount = next;
      this.changes++;
    }
  }

  /** Grows on every change, so views redraw only when needed and old quotes go stale. */
  get version(): number {
    return this.changes;
  }

  get berths(): number {
    return this.berthCount;
  }

  get freeBerths(): number {
    return this.berthCount - this.records.length;
  }

  /** Owned boats, in purchase order. */
  get boats(): readonly Boat[] {
    return this.records;
  }

  get(id: string): Boat | undefined {
    return this.records.find((b) => b.id === id);
  }

  owns(id: string): boolean {
    return this.get(id) !== undefined;
  }

  count(typeId: BoatTypeId): number {
    return this.records.filter((b) => b.typeId === typeId).length;
  }

  /** Price and checks, without changing anything. The screen shows this before buying. */
  quotePurchase(typeId: BoatTypeId, balance: number): PurchaseQuote {
    const type = BOAT_TYPES[typeId];
    const base = { typeId, price: type?.price ?? 0, fleetVersion: this.changes };
    const reason = !type
      ? 'unknown-boat'
      : this.level < type.unlockHarborLevel
        ? 'boat-locked'
        : this.freeBerths <= 0
          ? 'no-berth'
          : balance < type.price
            ? 'insufficient-funds'
            : null;
    return { ...base, ok: reason === null, reason };
  }

  /**
   * Buys the boat in the quote. Refused if anything changed since the quote (so a double tap
   * buys once), or if a purchase is already running. Coins are taken first; the boat is added
   * only after the payment succeeds, so coins and ownership never disagree.
   */
  buy(quote: PurchaseQuote, payer: Payer): PurchaseResult {
    if (this.busy) {
      return { ok: false, reason: 'busy' };
    }
    if (quote.fleetVersion !== this.changes) {
      return { ok: false, reason: 'stale-quote' };
    }
    const fresh = this.quotePurchase(quote.typeId, payer.balance);
    if (!fresh.ok) {
      return { ok: false, reason: fresh.reason ?? 'unknown-boat' };
    }
    if (fresh.price !== quote.price) {
      return { ok: false, reason: 'stale-quote' };
    }
    this.busy = true;
    try {
      const paid = payer.spend(fresh.price);
      if (!paid.ok) {
        return { ok: false, reason: paid.reason === 'insufficient-funds' ? 'insufficient-funds' : 'payment-failed' };
      }
      const type = BOAT_TYPES[fresh.typeId];
      const record: BoatRecord = {
        id: `boat-${++this.serial}`,
        typeId: type.id,
        name: `${type.nameTr} ${this.count(type.id) + 1}`,
        berth: this.firstFreeBerth(),
        status: 'docked',
        trip: null,
        cargo: [],
        lastReport: null,
        tripsCompleted: 0,
        caught: [],
      };
      this.records.push(record);
      this.changes++;
      return { ok: true, boat: record, price: fresh.price, balance: paid.balance };
    } finally {
      this.busy = false;
    }
  }

  /** docked/returned → at-sea. False if the boat is unknown or not available. */
  startTrip(id: string, trip: Trip): boolean {
    const b = this.record(id);
    if (!b || !isAvailable(b)) {
      return false;
    }
    b.status = 'at-sea';
    b.trip = trip;
    b.cargo = [];
    b.caught = [];
    this.changes++;
    return true;
  }

  /** at-sea → unloading, with the catch in the hold. Happens once per trip. */
  arrive(id: string, catchList: readonly FishCount[]): boolean {
    const b = this.record(id);
    if (!b || b.status !== 'at-sea' || !b.trip) {
      return false;
    }
    const capacity = this.holdOf(b.id, b.typeId);
    if (unitsOf(catchList) > capacity) {
      throw new Error(`${b.name}: catch of ${unitsOf(catchList)} units exceeds the hold (${capacity})`);
    }
    b.status = 'unloading';
    b.cargo = catchList.filter((f) => f.count > 0).map((f) => ({ ...f }));
    b.caught = b.cargo.map((f) => ({ ...f }));
    this.changes++;
    return true;
  }

  /**
   * unloading/waiting-storage: moves as much of the hold as fits into the store. What does not
   * fit stays on the boat (`waiting-storage`) and is tried again later, so no fish is ever lost.
   * When the hold is empty the boat is `returned` and the trip report is kept.
   */
  unload(id: string, store: FishStore, now: number): UnloadOutcome {
    const b = this.record(id);
    if (!b || (b.status !== 'unloading' && b.status !== 'waiting-storage') || !b.trip) {
      return { moved: [], done: false };
    }
    const moved = new Map<string, number>();
    const left = new Map<string, number>();
    for (const f of b.cargo) {
      const { accepted } = f.count > 0 ? store.add(f.speciesId, f.count) : { accepted: 0 };
      if (accepted > 0) {
        moved.set(f.speciesId, accepted);
      }
      if (f.count - accepted > 0) {
        left.set(f.speciesId, f.count - accepted);
      }
    }
    const before = b.status;
    b.cargo = sortCounts(left);
    if (b.cargo.length === 0) {
      b.status = 'returned';
      b.lastReport = { regionId: b.trip.regionId, caught: b.caught, units: unitsOf(b.caught), finishedAt: now };
      b.trip = null;
      b.tripsCompleted++;
    } else {
      b.status = 'waiting-storage';
    }
    if (moved.size > 0 || b.status !== before) {
      this.changes++;
    }
    return { moved: sortCounts(moved), done: b.status === 'returned' };
  }

  /** returned → docked, once the player has seen the result. */
  acknowledge(id: string): boolean {
    const b = this.record(id);
    if (!b || b.status !== 'returned') {
      return false;
    }
    b.status = 'docked';
    this.changes++;
    return true;
  }

  snapshot(): FleetSnapshot {
    const copy = (list: readonly FishCount[]): FishCount[] => list.map((f) => ({ speciesId: f.speciesId, count: f.count }));
    return {
      serial: this.serial,
      boats: this.records.map((b) => ({
        id: b.id,
        typeId: b.typeId,
        name: b.name,
        berth: b.berth,
        status: b.status,
        trip: b.trip ? { ...b.trip } : null,
        cargo: copy(b.cargo),
        lastReport: b.lastReport ? { ...b.lastReport, caught: copy(b.lastReport.caught) } : null,
        tripsCompleted: b.tripsCompleted,
        caught: copy(b.caught),
      })),
    };
  }

  /**
   * Loads the saved fleet (P11), boats in the middle of a trip and fish waiting in a hold included.
   * All or nothing: throws, changing nothing, for an unknown boat type or region, a state that
   * does not match its trip, a hold over capacity, or two boats sharing an id or a berth.
   */
  restoreSnapshot(save: FleetSnapshot): void {
    if (!Number.isSafeInteger(save.serial) || save.serial < 0) throw new Error('Saved boat serial is invalid');
    const ids = new Set<string>();
    const berths = new Set<number>();
    const records: BoatRecord[] = save.boats.map((b) => {
      const type = BOAT_TYPES[b.typeId];
      if (!type || typeof b.id !== 'string' || b.id === '' || ids.has(b.id)) throw new Error('Saved boat id or type is invalid');
      if (!Number.isInteger(b.berth) || b.berth < 0 || berths.has(b.berth)) throw new Error(`Saved berth of ${b.id} is invalid`);
      if (!STATUSES.includes(b.status) || !Number.isSafeInteger(b.tripsCompleted) || b.tripsCompleted < 0) throw new Error(`Saved state of ${b.id} is invalid`);
      const busy = b.status === 'at-sea' || b.status === 'unloading' || b.status === 'waiting-storage';
      if (busy !== (b.trip !== null)) throw new Error(`Saved trip of ${b.id} does not match its state`);
      if (b.trip) validTrip(b.trip);
      const cargo = validCounts(b.cargo);
      const caught = validCounts(b.caught);
      if (b.status === 'at-sea' && cargo.length > 0) throw new Error(`${b.id} is at sea with fish in its hold`);
      if ((b.status === 'unloading' || b.status === 'waiting-storage') && cargo.length === 0) throw new Error(`${b.id} is unloading an empty hold`);
      const hold = this.holdOf(b.id, b.typeId);
      if (unitsOf(cargo) > hold || unitsOf(caught) > hold) throw new Error(`${b.id}: saved hold exceeds capacity`);
      const report = b.lastReport ? { ...b.lastReport, caught: validCounts(b.lastReport.caught) } : null;
      if (report && (!(report.regionId in SEA_REGIONS) || !Number.isFinite(report.finishedAt) || !Number.isFinite(report.units))) {
        throw new Error(`Saved trip report of ${b.id} is invalid`);
      }
      ids.add(b.id);
      berths.add(b.berth);
      return {
        id: b.id,
        typeId: b.typeId,
        name: typeof b.name === 'string' && b.name !== '' ? b.name : type.nameTr,
        berth: b.berth,
        status: b.status,
        trip: b.trip ? { ...b.trip } : null,
        cargo,
        lastReport: report,
        tripsCompleted: b.tripsCompleted,
        caught,
      };
    });
    const maxSerial = Math.max(save.serial, ...records.map((r) => Number(/^boat-(\d+)$/.exec(r.id)?.[1] ?? 0)));
    this.records.length = 0;
    this.records.push(...records);
    this.serial = maxSerial;
    this.berthCount = Math.max(this.berthCount, records.length);
    this.changes++;
  }

  private record(id: string): BoatRecord | undefined {
    return this.records.find((b) => b.id === id);
  }

  private firstFreeBerth(): number {
    for (let i = 0; i < this.berthCount; i++) {
      if (!this.records.some((b) => b.berth === i)) {
        return i;
      }
    }
    return this.records.length;
  }
}
