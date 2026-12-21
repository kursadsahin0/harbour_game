import { ALL_SPECIES } from '../../data/fishing';
import { ALL_SPECIES_EXT, extOf, HOME_REGIONS, isRarePlus, type HomeRegion } from '../../data/ext/species';
import { isObj } from './ItemBag';

/**
 * Encyclopedia and collections (GDD 21 §21.4). Every catch (rod or boat) is recorded; sizes come
 * only from rod catches (boat catches have none). Rewards are claimed once each.
 */
export interface SpeciesRecord {
  readonly firstDay: number;
  readonly count: number;
  /** Longest length in cm; 0 when only caught by boat. */
  readonly maxCm: number;
  /** Heaviest weight in grams; 0 when only caught by boat. */
  readonly maxGrams: number;
}

export type CollectionId = `region:${HomeRegion}` | 'rare' | 'legendary';
export const COLLECTIONS: readonly CollectionId[] = ['region:A', 'region:B', 'region:C', 'region:D', 'rare', 'legendary'];

export interface CollectionSave {
  readonly records: Readonly<Record<string, SpeciesRecord>>;
  readonly claimed: readonly string[];
}

export interface CatchRecordResult {
  readonly first: boolean;
  readonly newRecord: boolean;
}

/** Bonus on the stall price of a completed region's fish (GDD 03 §13.5). */
export const REGION_SET_BONUS = 0.05;

export function speciesOfCollection(id: CollectionId): string[] {
  if (id === 'rare') return ALL_SPECIES_EXT.filter((s) => isRarePlus(s.rarity) && s.rarity !== 'legendary').map((s) => s.id);
  if (id === 'legendary') return ALL_SPECIES_EXT.filter((s) => s.rarity === 'legendary').map((s) => s.id);
  const region = id.slice(7) as HomeRegion;
  return ALL_SPECIES_EXT.filter((s) => extOf(s.id).home === region).map((s) => s.id);
}

export class Collection {
  private readonly records = new Map<string, SpeciesRecord>();
  private readonly claimedSet = new Set<string>();
  private changes = 0;

  get version(): number {
    return this.changes;
  }

  record(id: string): SpeciesRecord | undefined {
    return this.records.get(id);
  }

  get caughtCount(): number {
    return this.records.size;
  }

  get totalSpecies(): number {
    return ALL_SPECIES_EXT.length;
  }

  /** Records a catch. `size` only for rod catches. */
  add(id: string, day: number, count: number, size: { cm: number; grams: number } | null): CatchRecordResult {
    if (!ALL_SPECIES.some((s) => s.id === id) || count <= 0) return { first: false, newRecord: false };
    const old = this.records.get(id);
    const cm = size?.cm ?? 0;
    const grams = size?.grams ?? 0;
    const newRecord = !!old && size !== null && (cm > old.maxCm || grams > old.maxGrams);
    this.records.set(id, {
      firstDay: old?.firstDay ?? day,
      count: (old?.count ?? 0) + count,
      maxCm: Math.max(old?.maxCm ?? 0, cm),
      maxGrams: Math.max(old?.maxGrams ?? 0, grams),
    });
    this.changes++;
    return { first: !old, newRecord };
  }

  progress(id: CollectionId): { have: number; total: number } {
    const list = speciesOfCollection(id);
    return { have: list.filter((s) => this.records.has(s)).length, total: list.length };
  }

  complete(id: CollectionId): boolean {
    const p = this.progress(id);
    return p.total > 0 && p.have === p.total;
  }

  claimed(id: CollectionId): boolean {
    return this.claimedSet.has(id);
  }

  /** Marks a reward paid. False when it is not complete or already paid. */
  claim(id: CollectionId): boolean {
    if (!this.complete(id) || this.claimedSet.has(id)) return false;
    this.claimedSet.add(id);
    this.changes++;
    return true;
  }

  /** Stall price bonus of a species: +5% once its home region's collection is complete and claimed. */
  priceBonus(speciesId: string): number {
    const home = (() => {
      try {
        return extOf(speciesId).home;
      } catch {
        return null;
      }
    })();
    return home && this.claimedSet.has(`region:${home}`) ? REGION_SET_BONUS : 0;
  }

  regions(): readonly HomeRegion[] {
    return HOME_REGIONS;
  }

  snapshot(): CollectionSave {
    return { records: Object.fromEntries(this.records), claimed: [...this.claimedSet] };
  }

  restore(save: unknown): void {
    this.records.clear();
    this.claimedSet.clear();
    if (isObj(save)) {
      if (isObj(save.records)) {
        for (const [id, r] of Object.entries(save.records)) {
          if (!ALL_SPECIES.some((s) => s.id === id) || !isObj(r)) continue;
          const n = (k: string) => (Number.isFinite(r[k]) && (r[k] as number) >= 0 ? (r[k] as number) : 0);
          if (n('count') < 1) continue;
          this.records.set(id, { firstDay: Math.max(1, Math.floor(n('firstDay'))), count: Math.floor(n('count')), maxCm: n('maxCm'), maxGrams: Math.floor(n('maxGrams')) });
        }
      }
      if (Array.isArray(save.claimed)) for (const c of save.claimed) if ((COLLECTIONS as readonly unknown[]).includes(c)) this.claimedSet.add(c as string);
    }
    this.changes++;
  }
}
