import type { BoatTypeId } from '../data/boats';
import type { BuildingId } from '../data/buildings';
import type { RegionId } from '../data/seaRegions';
import { DailyQuestSystem } from './DailyQuestSystem';
import type { EconomySystem } from './EconomySystem';
import type { FishInventory } from './FishInventory';
import { GameDay } from './GameDay';
import { GameEventBus } from './gameEvents';
import { OrderBoardSystem } from './OrderBoardSystem';
import { dailyProduction } from './orderProduction';
import { QuestSystem } from './QuestSystem';
import { QUEST_SAVE_VERSION, readQuestSave, type QuestSave } from './questSave';
import type { QuestWorld } from './questProgress';
import type { ReputationSystem } from './ReputationSystem';
import { RewardService } from './RewardService';

/**
 * Puts the quest pieces together (pure TypeScript): the event bus, reward payments, the story
 * chain, the dailies and the order board, all on one game day id. The harbor scene creates one,
 * feeds it events through GameEventBridge, calls update() each frame and shares it through the
 * registry. It reads the other systems only through the small views below.
 */
export interface QuestHubDeps {
  readonly economy: EconomySystem;
  readonly reputation: ReputationSystem;
  readonly inventory: FishInventory;
  readonly construction: { levelOf(id: BuildingId): number; allowQuestRepair(id: BuildingId): void };
  readonly boats: { readonly boats: ReadonlyArray<{ readonly typeId: BoatTypeId }> };
  readonly expeditions: { hasLicense(regionId: RegionId): boolean };
  readonly market: { readonly fishOfTheDay: string | null };
  readonly day?: GameDay;
  readonly rng?: () => number;
}

export class QuestHub {
  readonly bus = new GameEventBus();
  readonly day: GameDay;
  readonly rewards: RewardService;
  readonly story: QuestSystem;
  readonly daily: DailyQuestSystem;
  readonly orders: OrderBoardSystem;
  private refreshedKey = '';
  private readonly offs: Array<() => void> = [];

  constructor(private readonly deps: QuestHubDeps) {
    const rng = deps.rng ?? Math.random;
    this.day = deps.day ?? new GameDay();
    this.rewards = new RewardService(deps.economy, deps.reputation);
    const world: QuestWorld = {
      harborLevel: () => deps.reputation.level,
      buildingLevel: (id) => deps.construction.levelOf(id),
      boatsOwned: (typeId) => deps.boats.boats.filter((b) => b.typeId === typeId).length,
      hasLicense: (id) => deps.expeditions.hasLicense(id),
    };
    this.story = new QuestSystem(world, this.rewards, deps.construction);
    this.daily = new DailyQuestSystem(this.rewards, rng);
    this.orders = new OrderBoardSystem(deps.inventory, deps.economy, deps.reputation, this.bus, rng);
    this.offs.push(
      this.bus.on((event) => {
        this.story.handle(event);
        this.daily.handle(event);
        // A level-up, a new building, boat or license can open dailies or the board.
        if (event.type !== 'fish-caught' && event.type !== 'fish-sold' && event.type !== 'coins-earned') {
          this.refreshedKey = '';
        }
      }),
      this.day.onChange(() => (this.refreshedKey = '')),
    );
    this.update();
  }

  /** Version of everything the quest screens show. */
  get version(): number {
    return this.story.version + this.daily.version + this.orders.version + this.day.day;
  }

  get harborLevel(): number {
    return this.deps.reputation.level;
  }

  get boardLevel(): number {
    return this.deps.construction.levelOf('noticeBoard');
  }

  get boardAvailable(): boolean {
    return this.orders.isAvailable({ harborLevel: this.harborLevel, boardLevel: this.boardLevel });
  }

  /** Cheap each frame: works only when the day, the level or the harbor changed. */
  update(): void {
    const level = this.harborLevel;
    const board = this.boardLevel;
    const boats = this.deps.boats.boats.length;
    const key = `${this.day.day}|${level}|${board}|${boats}|${this.deps.market.fishOfTheDay ?? ''}`;
    if (key === this.refreshedKey) return;
    this.refreshedKey = key;
    this.story.refresh();
    this.daily.refresh(this.day.day, {
      harborLevel: level,
      ownsBoat: boats > 0,
      hasFishOfTheDay: this.deps.market.fishOfTheDay !== null,
    });
    this.orders.refresh(this.day.day, {
      harborLevel: level,
      boardLevel: board,
      production: dailyProduction({ boats: this.deps.boats.boats, harborLevel: level, hasLicense: (r) => this.deps.expeditions.hasLicense(r) }),
    });
  }

  serialize(): QuestSave {
    return {
      v: QUEST_SAVE_VERSION,
      day: this.day.day,
      story: this.story.serialize(),
      daily: this.daily.serialize(),
      orders: this.orders.serialize(),
      paid: this.rewards.paidIds,
    };
  }

  /** Loads a saved quest state. False (and nothing changed) when the data cannot be read. */
  restore(raw: unknown): boolean {
    const save = readQuestSave(raw);
    if (!save) return false;
    this.day.restore(save.day);
    this.rewards.restorePaid(save.paid);
    this.story.restore(save.story);
    this.daily.restore(save.daily);
    this.orders.restore(save.orders);
    this.refreshedKey = '';
    this.update();
    return true;
  }

  dispose(): void {
    for (const off of this.offs) off();
    this.offs.length = 0;
  }
}
