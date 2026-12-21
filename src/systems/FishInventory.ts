import { ALL_SPECIES, type SpeciesDef } from '../data/fishing';
import { DEPOT_CAPACITY_BY_LEVEL, STARTING_DEPOT_LEVEL } from '../data/inventory';

/**
 * The harbor's shared fish depot (GDD 14.1). Fish of a species form one stack. Space is
 * counted in units (count × species units), and the capacity is never exceeded: a fish
 * that does not fit is rejected, never squeezed in. Pure TypeScript, no Phaser.
 *
 * Selling, reserving for orders and freshness come in later phases.
 */
export interface AddResult {
  readonly accepted: number;
  readonly rejected: number;
}

export interface Stack {
  readonly species: SpeciesDef;
  readonly count: number;
  readonly usedUnits: number;
}

const BY_ID = new Map(ALL_SPECIES.map((s) => [s.id, s]));
/** Smallest unit size of any species: below this much free space, nothing fits. */
const MIN_UNITS = Math.min(...ALL_SPECIES.map((s) => s.units));

export function speciesOf(id: string): SpeciesDef {
  const species = BY_ID.get(id);
  if (!species) {
    throw new Error(`Unknown species "${id}"`);
  }
  return species;
}

function assertAmount(amount: number): void {
  if (!Number.isInteger(amount) || amount < 0) {
    throw new Error(`Amount must be a non-negative integer, got ${amount}`);
  }
}

export class FishInventory {
  private readonly counts = new Map<string, number>();
  private capacityUnits: number;
  private changes = 0;

  constructor(capacityUnits: number = DEPOT_CAPACITY_BY_LEVEL[STARTING_DEPOT_LEVEL]) {
    this.capacityUnits = capacityUnits;
  }

  /** Capacity in units. */
  get capacity(): number {
    return this.capacityUnits;
  }

  /** Units in use: the sum of count × units over all stacks. */
  get usedUnits(): number {
    let sum = 0;
    for (const [id, n] of this.counts) {
      sum += n * speciesOf(id).units;
    }
    return sum;
  }

  get freeUnits(): number {
    return this.capacityUnits - this.usedUnits;
  }

  /** Number of fish held, across species. */
  get total(): number {
    let sum = 0;
    for (const n of this.counts.values()) {
      sum += n;
    }
    return sum;
  }

  /** True when not even the smallest fish fits. */
  get isFull(): boolean {
    return this.freeUnits < MIN_UNITS;
  }

  /** Grows by one on every change, so views can redraw only when needed. */
  get version(): number {
    return this.changes;
  }

  count(speciesId: string): number {
    return this.counts.get(speciesId) ?? 0;
  }

  /** How many more of this species fit. */
  fitCount(speciesId: string): number {
    return Math.max(0, Math.floor(this.freeUnits / speciesOf(speciesId).units));
  }

  canAdd(speciesId: string, amount = 1): boolean {
    return this.fitCount(speciesId) >= amount;
  }

  /** Adds as many as fit. The rest is rejected and reported. */
  add(speciesId: string, amount = 1): AddResult {
    assertAmount(amount);
    const accepted = Math.min(amount, this.fitCount(speciesId));
    if (accepted > 0) {
      this.counts.set(speciesId, this.count(speciesId) + accepted);
      this.changes++;
    }
    return { accepted, rejected: amount - accepted };
  }

  /** Removes up to `amount` of a species. Returns how many were removed. */
  remove(speciesId: string, amount = 1): number {
    assertAmount(amount);
    speciesOf(speciesId);
    const removed = Math.min(amount, this.count(speciesId));
    if (removed > 0) {
      const left = this.count(speciesId) - removed;
      if (left === 0) {
        this.counts.delete(speciesId);
      } else {
        this.counts.set(speciesId, left);
      }
      this.changes++;
    }
    return removed;
  }

  /** Stacks grouped by species, in the species table order (common to legendary). */
  stacks(): Stack[] {
    return ALL_SPECIES.filter((s) => this.count(s.id) > 0).map((s) => {
      const count = this.count(s.id);
      return { species: s, count, usedUnits: count * s.units };
    });
  }

  /** Species id → count, for the save (P11). Only stacks with fish. */
  snapshot(): Record<string, number> {
    const out: Record<string, number> = {};
    for (const s of ALL_SPECIES) {
      const n = this.count(s.id);
      if (n > 0) out[s.id] = n;
    }
    return out;
  }

  /**
   * Replaces the stock with a saved one (P11). All or nothing: throws, and changes nothing, for an
   * unknown species, a count that is not a non-negative whole number, or stock that does not fit
   * the current capacity (set the capacity from the saved buildings first).
   */
  restoreStock(counts: Readonly<Record<string, number>>): void {
    let units = 0;
    const next = new Map<string, number>();
    for (const [id, n] of Object.entries(counts)) {
      const species = speciesOf(id);
      if (!Number.isSafeInteger(n) || n < 0) {
        throw new Error(`Saved count of "${id}" must be a non-negative whole number, got ${n}`);
      }
      if (n > 0) next.set(id, n);
      units += n * species.units;
    }
    if (units > this.capacityUnits) {
      throw new Error(`Saved depot holds ${units} units, more than its capacity ${this.capacityUnits}`);
    }
    this.counts.clear();
    for (const [id, n] of next) this.counts.set(id, n);
    this.changes++;
  }

  /** Changes the capacity, for warehouse levels. Refused if the stock would no longer fit. */
  setCapacity(units: number): boolean {
    if (!Number.isFinite(units) || units < 0 || units < this.usedUnits) {
      return false;
    }
    this.capacityUnits = units;
    this.changes++;
    return true;
  }
}
