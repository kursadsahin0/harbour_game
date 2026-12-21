import type { BoatTypeId } from '../data/boats';
import { REGION_ORDER, type RegionId } from '../data/seaRegions';
import type { ExpeditionEvent } from './ExpeditionSystem';
import type { HookGrade } from './fishingState';
import type { GameEventBus } from './gameEvents';
import type { ProgressEvent } from './HarborProgress';
import type { SaleEvent } from './MarketSystem';

/**
 * Turns what the existing systems report into game events on the bus, so the quest systems
 * never reach into those systems. Pure TypeScript:
 *
 * - sales come from the market's sale listener (keyed by sale id);
 * - rod catches and boat returns are handed in by the harbor scene, which already receives them;
 * - built buildings and level-ups come from HarborProgress's events;
 * - new boats and licenses are noticed by comparing the fleet and the licenses each frame
 *   (keyed by boat id and zone), so BoatSystem and ExpeditionSystem need no new hooks.
 */
export interface BridgeSources {
  readonly market: {
    onSale(listener: (sale: SaleEvent) => void): () => void;
    readonly fishOfTheDay: string | null;
  };
  readonly boats: { readonly boats: ReadonlyArray<{ readonly id: string; readonly typeId: BoatTypeId; readonly tripsCompleted: number }> };
  readonly expeditions: { hasLicense(regionId: RegionId): boolean };
}

export class GameEventBridge {
  private readonly offs: Array<() => void> = [];
  private readonly knownBoats = new Set<string>();
  private readonly knownLicenses = new Set<RegionId>();
  private rodCatches = 0;

  constructor(
    private readonly bus: GameEventBus,
    private readonly sources: BridgeSources,
  ) {
    // What the player already has at the start is not news.
    for (const b of sources.boats.boats) this.knownBoats.add(b.id);
    for (const r of REGION_ORDER) if (sources.expeditions.hasLicense(r)) this.knownLicenses.add(r);

    this.offs.push(
      sources.market.onSale((sale) => {
        const key = `sale:${sale.saleId}`;
        bus.emit({
          type: 'fish-sold',
          key,
          speciesId: sale.speciesId,
          channel: sale.channel,
          quantity: sale.quantity,
          earned: sale.earned,
          fishOfTheDay: sources.market.fishOfTheDay === sale.speciesId,
        });
        bus.emit({ type: 'coins-earned', key, amount: sale.earned, source: 'sale' });
      }),
    );
  }

  /** A fish landed with the rod and went into the depot. */
  rodCatch(speciesId: string, grade: HookGrade | null): void {
    this.bus.emit({ type: 'fish-caught', key: `rod:${++this.rodCatches}`, source: 'rod', speciesId, count: 1, grade });
  }

  /** A Perfect hook (hitId is unique per hook in this session), sent once whatever the depot holds. */
  perfectHit(hitId: number): void {
    this.bus.emit({ type: 'perfect-fishing-hit', key: `perfect:${hitId}` });
  }

  /** A boat's trip ended with the catch in the depot. */
  expedition(event: ExpeditionEvent): void {
    if (event.type !== 'returned') return;
    const boat = this.sources.boats.boats.find((b) => b.id === event.boatId);
    const trip = `${event.boatId}:${boat?.tripsCompleted ?? 0}`;
    for (const fish of event.caught) {
      this.bus.emit({ type: 'fish-caught', key: `boat:${trip}:${fish.speciesId}`, source: 'boat', speciesId: fish.speciesId, count: fish.count, grade: null });
    }
    this.bus.emit({ type: 'trip-completed', key: `trip:${trip}`, boatId: event.boatId });
  }

  progress(event: ProgressEvent): void {
    if (event.type === 'built') {
      this.bus.emit({ type: 'building-built', key: `${event.buildingId}:${event.level}`, buildingId: event.buildingId, level: event.level });
    } else {
      for (let level = event.from + 1; level <= event.to; level++) {
        this.bus.emit({ type: 'level-up', key: `level:${level}`, level });
      }
    }
  }

  /** Each frame: new boats and new licenses. */
  update(): void {
    for (const b of this.sources.boats.boats) {
      if (!this.knownBoats.has(b.id)) {
        this.knownBoats.add(b.id);
        this.bus.emit({ type: 'boat-bought', key: b.id, boatId: b.id, typeId: b.typeId });
      }
    }
    for (const r of REGION_ORDER) {
      if (!this.knownLicenses.has(r) && this.sources.expeditions.hasLicense(r)) {
        this.knownLicenses.add(r);
        this.bus.emit({ type: 'license-bought', key: r, regionId: r });
      }
    }
  }

  dispose(): void {
    for (const off of this.offs) off();
    this.offs.length = 0;
  }
}
