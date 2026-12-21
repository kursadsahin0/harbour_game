import type { BoatTypeId } from '../data/boats';
import type { BuildingId } from '../data/buildings';
import type { ChannelId } from '../data/economy';
import type { RegionId } from '../data/seaRegions';
import type { WeatherId } from '../data/weather';
import type { HookGrade } from './fishingState';

/**
 * Game events (GDD 16.2: the quest system listens to events and never calls other systems).
 * Pure TypeScript. Every event carries a `key` that is unique for the thing that happened
 * (a sale id, a boat's trip number, a building level), so the same event is never counted twice:
 * the bus drops a key it has already delivered.
 */
export type GameEvent =
  | {
      readonly type: 'fish-caught';
      readonly key: string;
      readonly source: 'rod' | 'boat';
      readonly speciesId: string;
      readonly count: number;
      /** Hook grade for a rod catch, null for a boat catch. */
      readonly grade: HookGrade | null;
    }
  | {
      readonly type: 'fish-sold';
      readonly key: string;
      readonly speciesId: string;
      readonly channel: ChannelId;
      readonly quantity: number;
      readonly earned: number;
      /** True when the species was the Fish of the Day at the time of the sale. */
      readonly fishOfTheDay: boolean;
    }
  | { readonly type: 'order-delivered'; readonly key: string; readonly orderId: string; readonly earned: number }
  | { readonly type: 'boat-bought'; readonly key: string; readonly boatId: string; readonly typeId: BoatTypeId }
  | { readonly type: 'trip-completed'; readonly key: string; readonly boatId: string }
  | { readonly type: 'building-built'; readonly key: string; readonly buildingId: BuildingId; readonly level: number }
  | { readonly type: 'license-bought'; readonly key: string; readonly regionId: RegionId }
  | { readonly type: 'level-up'; readonly key: string; readonly level: number }
  | { readonly type: 'coins-earned'; readonly key: string; readonly amount: number; readonly source: 'sale' | 'order' }
  /**
   * perfectFishingHit: the timing mini game gave a Perfect hook (GDD 3). Sent at the hook,
   * whether or not the fish then fits in the depot; one per hook (key = the hook's number).
   */
  | { readonly type: 'perfect-fishing-hit'; readonly key: string }
  /** 06:00 of a new game day, after the morning work (P10). key = `day:N`, so a day starts once. */
  | { readonly type: 'day-started'; readonly key: string; readonly day: number }
  /** 22:00: the night transition began (P10). key = `night:N`. */
  | { readonly type: 'night-started'; readonly key: string; readonly day: number; readonly finishedWork: number }
  /** The day's weather was set (P10, GDD 21.2). key = `weather:N`. */
  | { readonly type: 'weather-changed'; readonly key: string; readonly day: number; readonly weatherId: WeatherId; readonly previousId: WeatherId | null };

export type GameEventType = GameEvent['type'];
export type GameEventListener = (event: GameEvent) => void;

export class GameEventBus {
  private readonly listeners = new Set<GameEventListener>();
  private readonly seen = new Set<string>();

  /** Delivers an event once. False (and nothing delivered) for an empty or repeated key. */
  emit(event: GameEvent): boolean {
    const id = `${event.type}|${event.key}`;
    if (event.key === '' || this.seen.has(id)) {
      return false;
    }
    this.seen.add(id);
    for (const listener of [...this.listeners]) {
      listener(event);
    }
    return true;
  }

  on(listener: GameEventListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Keys already delivered, for tests and debugging. */
  get delivered(): number {
    return this.seen.size;
  }
}
