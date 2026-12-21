import type { ExplorationSave } from '../systems/Exploration';
import type { RegionId } from '../data/seaRegions';
import type { AdStateSnapshot } from '../platform/AdService';
import type { FleetSnapshot } from '../systems/BoatSystem';
import type { ConstructionSnapshot } from '../systems/ConstructionSystem';
import type { MarketSnapshot } from '../systems/MarketSystem';
import type { QuestSave } from '../systems/questSave';
import type { ReputationSnapshot } from '../systems/ReputationSystem';
import type { WeatherState } from '../systems/WeatherSystem';
import type { ExtSave } from '../systems/ext/Expansion';

/**
 * The one persistent save model of LAST HARBOR (GDD 13 §23.4, P11). Plain JSON data, no class
 * instances, no Phaser objects. Every system is saved here and nowhere else: no system writes its
 * own storage format.
 *
 * Only state that cannot be rebuilt is saved. Derived values (depot capacity, stall capacity,
 * berths, harbor level, rarity bonus, quest screens) are recomputed on load from this data, so a
 * balance change reaches old saves on its own (GDD 13 §23.4 rule). Open windows, animations and
 * the fishing mini-game in progress are not saved.
 */

/**
 * Current schema. Raise it by one for every change of shape, and add a migration (SaveMigration).
 * v1: P11. v2: P13.4 (open world: the player's mode and the captain boat's position).
 * v3: P13.5 (ports: the dock the boat is moored at and the last dock, the 22:00 return target).
 * v4: P15 (GDD 21 §21.21: the expansion block `ext` and the new buildings' levels).
 */
export const SAVE_SCHEMA_VERSION = 4;

/**
 * The fixed, known localStorage keys. GamePix syncs localStorage from inside the page and only
 * `getItem`/`setItem` on known keys see the synced data, so the game never lists or scans keys.
 */
export const SAVE_KEYS = {
  /** The current save. */
  primary: 'last-harbor.save',
  /** The previous good save (GDD 13 §23.5 `lastGood`), tried when the primary cannot be read. */
  backup: 'last-harbor.save.lastGood',
  /** A primary that could not be read, kept once for manual recovery instead of being overwritten. */
  corrupt: 'last-harbor.save.corrupt',
} as const;

/** GDD 13 §23.1: target under 20 KB, hard limit 50 KB. */
export const SAVE_TARGET_BYTES = 20 * 1024;
export const SAVE_HARD_LIMIT_BYTES = 50 * 1024;

export interface WorldSave {
  /** The shared game clock (ms of play). Trips and the building site are timed on it. */
  readonly clockMs: number;
  readonly day: number;
  /** Real ms since 06:00 of `day`. */
  readonly cycleMs: number;
  /** Last morning (06:00) and night (22:00) transitions done, so none runs twice after a load. */
  readonly lastMorning: number;
  readonly lastNight: number;
  /** World seed of the daily weather roll. */
  readonly weatherSeed: number;
  readonly weather: WeatherState | null;
}

/** Schema v1's player: feet only (the player could only walk the harbor). */
export interface PlayerSaveV1 {
  /** Feet position in tile space. Checked against collision on load; the spawn is used if blocked. */
  readonly tx: number;
  readonly ty: number;
}

/** Walking, or at the helm of the captain boat (P13.4). */
export type PlayerMode = 'onFoot' | 'aboard';

/**
 * Schema v2's player (P13.4). World tile coordinates. On foot, `tx, ty` are the feet. Aboard, the
 * player is where the captain boat is (not saved twice), and `tx, ty` keep the last safe spot
 * ashore: where they boarded. A save whose boat cannot be used puts them back there.
 */
export interface PlayerSave {
  readonly tx: number;
  readonly ty: number;
  readonly mode: PlayerMode;
}

/**
 * The captain boat's hull centre in world tile coordinates (P13.4): moored at its berth, left at
 * a coast, or under way with the player aboard. Its class is not saved: it is worked out from the
 * fleet (`fleet.boats`), which is saved already.
 */
/** Schema v2's captain boat: position only. */
export interface CaptainBoatSaveV2 {
  readonly tx: number;
  readonly ty: number;
}

/**
 * Schema v3's captain boat (P13.5): position, the dock it is moored at (null: under way or lying
 * off a coast with the player aboard) and the last dock it moored at, where the 22:00 return
 * goes. Dock ids are checked on load (an unknown or removed one falls back to the Last Harbor).
 */
export interface CaptainBoatSave {
  readonly tx: number;
  readonly ty: number;
  readonly dockedAt: string | null;
  readonly lastDock: string;
}

interface SaveBody {
  /** Wall-clock time of the save (Date.now), for diagnostics. Not used by the simulation. */
  readonly savedAt: number;
  readonly world: WorldSave;
  readonly coins: number;
  /** Species id → count in the depot. */
  readonly depot: Readonly<Record<string, number>>;
  readonly market: MarketSnapshot;
  readonly reputation: ReputationSnapshot;
  readonly construction: ConstructionSnapshot;
  /** Owned boats, trips under way and fish waiting in a hold. */
  readonly fleet: FleetSnapshot;
  /** Zone licenses bought. */
  readonly licenses: readonly RegionId[];
  /** Story chain, dailies, order board and paid reward ids. */
  readonly quests: QuestSave;
  /** Rewarded-ad limits of the day (GDD 15 §25.2: kept in `save.ads`). */
  readonly ads: AdStateSnapshot;
}

/** Schema v1 (P11), kept for the migration and its tests. */
export interface SaveDataV1 extends SaveBody {
  readonly schemaVersion: 1;
  readonly player: PlayerSaveV1;
}

/** Schema v2 (P13.4): v1 plus the player's mode and the captain boat. */
export interface SaveDataV2 extends SaveBody {
  readonly schemaVersion: 2;
  readonly player: PlayerSave;
  readonly captainBoat: CaptainBoatSaveV2;
}

/**
 * Schema v3 (P13.5): v2 plus the boat's dock and last dock.
 *
 * `exploration` (P13.6) is an optional, additive field of v3, not a new version: a save without it
 * (every v3 save written before P13.6) or with a broken one still loads, and the discoveries are
 * then rebuilt from what the save proves (Exploration.readExplorationSave). Access is never
 * saved; it is worked out from the harbor level and the fleet.
 */
export interface SaveDataV3 extends SaveBody {
  readonly schemaVersion: 3;
  readonly player: PlayerSave;
  readonly captainBoat: CaptainBoatSave;
  readonly exploration?: ExplorationSave;
}

/**
 * Schema v4 (P15, GDD 21 §21.21): v3 plus the expansion block `ext` (items, encyclopedia, rods,
 * NPC relations and quests, boat upgrades, workers, ledger, trade, exploration finds, jobs,
 * achievements, tutorial). `ext` is read leniently, section by section (Expansion.restore): a
 * broken section falls back to its default instead of refusing the whole save.
 */
export interface SaveDataV4 extends SaveBody {
  readonly schemaVersion: 4;
  readonly player: PlayerSave;
  readonly captainBoat: CaptainBoatSave;
  readonly exploration?: ExplorationSave;
  readonly ext: ExtSave;
}

export type SaveData = SaveDataV4;
