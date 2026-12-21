import { itemDef, isKnownItem } from '../../data/ext/items';

/**
 * The item hold (GDD 21 §21.12–21.16): materials, tools, parts, relics and products. Separate
 * from the fish depot. Key items (unique) take no room and are never held twice. Pure TS.
 */
export const BASE_ITEM_CAPACITY = 60;

export interface ItemBagSave {
  readonly items: Readonly<Record<string, number>>;
}

export class ItemBag {
  private readonly counts = new Map<string, number>();
  private cap = BASE_ITEM_CAPACITY;
  private changes = 0;

  get version(): number {
    return this.changes;
  }

  get capacity(): number {
    return this.cap;
  }

  setCapacity(units: number): void {
    if (Number.isFinite(units) && units >= 0) this.cap = Math.floor(units);
  }

  count(id: string): number {
    return this.counts.get(id) ?? 0;
  }

  has(id: string, n = 1): boolean {
    return this.count(id) >= n;
  }

  get usedUnits(): number {
    let u = 0;
    for (const [id, n] of this.counts) u += (itemDef(id)?.units ?? 0) * n;
    return u;
  }

  get freeUnits(): number {
    return Math.max(0, this.cap - this.usedUnits);
  }

  /** How many of `id` fit now. */
  room(id: string): number {
    const d = itemDef(id);
    if (!d) return 0;
    if (d.unique) return this.count(id) > 0 ? 0 : 1;
    if (d.units === 0) return Number.MAX_SAFE_INTEGER;
    return Math.floor(this.freeUnits / d.units);
  }

  /** Adds up to n; returns how many went in. `force` ignores the capacity (rewards must not be lost). */
  add(id: string, n = 1, force = false): number {
    const d = itemDef(id);
    if (!d || !Number.isInteger(n) || n <= 0) return 0;
    const take = force ? (d.unique ? (this.count(id) > 0 ? 0 : 1) : n) : Math.min(n, this.room(id));
    if (take <= 0) return 0;
    this.counts.set(id, this.count(id) + take);
    this.changes++;
    return take;
  }

  remove(id: string, n = 1): boolean {
    if (!Number.isInteger(n) || n <= 0 || this.count(id) < n) return false;
    const left = this.count(id) - n;
    if (left === 0) this.counts.delete(id);
    else this.counts.set(id, left);
    this.changes++;
    return true;
  }

  /** True if every requirement is held. */
  hasAll(req: Readonly<Record<string, number>>): boolean {
    return Object.entries(req).every(([id, n]) => this.has(id, n));
  }

  /** Takes every requirement at once, or nothing. */
  removeAll(req: Readonly<Record<string, number>>): boolean {
    if (!this.hasAll(req)) return false;
    for (const [id, n] of Object.entries(req)) this.remove(id, n);
    return true;
  }

  /** Items held, in a stable order (by id). */
  list(): Array<{ id: string; count: number }> {
    return [...this.counts.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([id, count]) => ({ id, count }));
  }

  snapshot(): ItemBagSave {
    return { items: Object.fromEntries(this.list().map((e) => [e.id, e.count])) };
  }

  /** Lenient: unknown ids and bad counts are dropped (GDD 21 §21.21). */
  restore(save: unknown): void {
    this.counts.clear();
    const items = isObj(save) && isObj(save.items) ? save.items : {};
    for (const [id, n] of Object.entries(items)) {
      if (isKnownItem(id) && Number.isSafeInteger(n) && (n as number) > 0) this.counts.set(id, n as number);
    }
    this.changes++;
  }
}

export function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}
