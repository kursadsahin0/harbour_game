import { BOAT_ORDER, BOAT_TYPES } from '../data/boats';
import { BUILDING_ORDER, BUILDINGS, type BuildingId } from '../data/buildings';
import { LATER_UNLOCKS } from '../data/progression';
import { DAILY_MIN_LEVEL } from '../data/quests';
import { REGION_ORDER, SEA_REGIONS } from '../data/seaRegions';
import { buildingEffects, type BuildingEffects } from './buildingEffects';
import type { ConstructionSystem } from './ConstructionSystem';
import type { ReputationSystem } from './ReputationSystem';
import type { SaleEvent } from './MarketSystem';

/**
 * The one place where harbor progress reaches the other systems (GDD 17, 19.1). Pure TypeScript.
 *
 * - Stall sales give reputation (1 ★ / 10 ₵), keyed by the sale id, so a sale counts once.
 *   The wholesaler gives none (GDD 17.2).
 * - A finished building gives reputation (1 ★ / 20 ₵ spent), keyed by building and level.
 * - A new harbor level is pushed to every system that unlocks things by level.
 * - Building effects are recomputed from the building levels and set on each system, so the
 *   same bonus can never be added twice.
 */
export interface LevelTarget {
  setHarborLevel(level: number): void;
}

export interface ProgressTargets {
  readonly market: LevelTarget & {
    setStallLevel(level: number): void;
    onSale(listener: (sale: SaleEvent) => void): () => void;
  };
  readonly boats: LevelTarget & { setBerths(count: number): void };
  readonly expeditions: LevelTarget & { setRarityMultiplier(multiplier: number): void };
  readonly depot: { setCapacity(units: number): boolean };
  /** Rod fishing, for the lighthouse bonus. Optional so tests can leave it out. */
  readonly fishing?: { setRarityBonus(multiplier: number): void };
}

export type ProgressEvent =
  | { readonly type: 'level-up'; readonly from: number; readonly to: number }
  | { readonly type: 'built'; readonly buildingId: BuildingId; readonly level: number; readonly stars: number };

export interface Unlock {
  readonly text: string;
  /** False for GDD unlocks that are not in the game yet. */
  readonly inGame: boolean;
}

/** What a harbor level opens, from the data (GDD 17.3). */
export function unlocksAt(level: number): Unlock[] {
  const out: Unlock[] = [];
  for (const id of BUILDING_ORDER) {
    for (const step of BUILDINGS[id].levels) {
      if (step.unlockHarborLevel !== level) continue;
      const name = BUILDINGS[id].nameTr;
      const label = id === 'pier' ? `İskele uzatma ${step.level}` : step.level > 1 ? `${name} Sv.${step.level}` : name;
      out.push({ text: step.viaQuest ? `${label} (Tobias'ın göreviyle)` : label, inGame: true });
    }
  }
  for (const id of BOAT_ORDER) {
    if (BOAT_TYPES[id].unlockHarborLevel === level) {
      out.push({ text: BOAT_TYPES[id].nameTr, inGame: true });
    }
  }
  for (const id of REGION_ORDER) {
    const r = SEA_REGIONS[id];
    if (r.inMvp && r.unlockHarborLevel === level && r.unlockHarborLevel > 1) {
      out.push({ text: `${r.short} ${r.nameTr}${r.needsLicense ? ' lisansı' : ''}`, inGame: true });
    }
  }
  if (level === DAILY_MIN_LEVEL) {
    out.push({ text: 'Günlük görevler', inGame: true });
  }
  for (const text of LATER_UNLOCKS[level] ?? []) {
    out.push({ text, inGame: false });
  }
  return out;
}

export class HarborProgress {
  private readonly queue: ProgressEvent[] = [];
  private readonly offs: Array<() => void> = [];
  private applied: BuildingEffects | null = null;

  constructor(
    private readonly reputation: ReputationSystem,
    private readonly construction: ConstructionSystem,
    private readonly targets: ProgressTargets,
  ) {
    this.offs.push(
      targets.market.onSale((sale) => {
        if (sale.channel === 'stall') {
          this.reputation.awardCoins('stall', `sale:${sale.saleId}`, sale.earned);
        }
      }),
      reputation.onChange((change) => {
        if (change.levelAfter > change.levelBefore) {
          this.applyLevel(change.levelAfter);
          this.queue.push({ type: 'level-up', from: change.levelBefore, to: change.levelAfter });
        }
      }),
    );
    this.applyLevel(reputation.level);
    this.applyEffects();
  }

  get effects(): BuildingEffects {
    return this.applied ?? buildingEffects(this.construction.buildingLevels);
  }

  /** Finishes due construction and returns everything that happened since the last call. */
  update(): ProgressEvent[] {
    for (const done of this.construction.update()) {
      this.applyEffects();
      const stars = this.reputation.awardCoins('construction', `build:${done.buildingId}:${done.level}`, done.price);
      // The level-up (if any) was queued by the reputation listener; the build goes first.
      const levelUps = this.queue.splice(0).filter((e) => e.type === 'level-up');
      this.queue.push({ type: 'built', buildingId: done.buildingId, level: done.level, stars }, ...levelUps);
    }
    return this.queue.splice(0);
  }

  dispose(): void {
    for (const off of this.offs) off();
    this.offs.length = 0;
  }

  private applyLevel(level: number): void {
    this.targets.market.setHarborLevel(level);
    this.targets.boats.setHarborLevel(level);
    this.targets.expeditions.setHarborLevel(level);
    this.construction.setHarborLevel(level);
  }

  private applyEffects(): void {
    const fx = buildingEffects(this.construction.buildingLevels);
    this.targets.depot.setCapacity(fx.depotCapacity);
    this.targets.market.setStallLevel(fx.stallLevel);
    this.targets.boats.setBerths(fx.berths);
    this.targets.expeditions.setRarityMultiplier(fx.rarityMultiplier);
    this.targets.fishing?.setRarityBonus(fx.rarityMultiplier);
    this.applied = fx;
  }
}
