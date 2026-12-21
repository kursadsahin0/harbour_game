import { Exploration, readExplorationSave } from './Exploration';
import { REGION_ORDER, SEA_REGIONS, type RegionId } from '../data/seaRegions';
import type { TilePoint } from '../render/iso';
import type { SaveData } from '../save/SaveData';
import { BoatSystem } from './BoatSystem';
import { buildingEffects } from './buildingEffects';
import { ConstructionSystem } from './ConstructionSystem';
import { DailyCycle } from './DailyCycle';
import { EconomySystem } from './EconomySystem';
import { ExpeditionSystem } from './ExpeditionSystem';
import { FishInventory, speciesOf } from './FishInventory';
import type { Rng } from './fishRoll';
import { GameClock } from './GameClock';
import { GameEventBridge } from './GameEventBridge';
import { HarborProgress } from './HarborProgress';
import { MarketSystem } from './MarketSystem';
import { QuestHub } from './QuestHub';
import { ReputationSystem } from './ReputationSystem';
import { WeatherSystem } from './WeatherSystem';
import { WorldTime } from './WorldTime';
import { Expansion } from './ext/Expansion';

/**
 * Builds the game's simulation, new or from a save (P11). Pure TypeScript, no Phaser: the harbor
 * scene draws what this returns, the save system checks a save by building a throwaway copy, and
 * tests run it headless.
 *
 * The wiring is the one the harbor scene had since P10 (same systems, same options, same order of
 * listeners). A save is applied while the world is built, in an order that keeps every rule:
 * buildings before the depot (capacity comes from them), reputation and buildings before
 * HarborProgress (it pushes the derived level and effects), quests before the event bridge (so the
 * boats and licenses a save already owns are not announced as new), the day transitions before
 * `begin()` (so the loaded morning does not run again).
 *
 * Every restore step refuses data the rules cannot hold (unknown ids, fish that do not fit, a site
 * that cannot be, a hold over capacity…) by throwing. Building a throwaway world first therefore
 * proves a save is safe before the real game uses it.
 */
export interface GameWorldOptions {
  readonly save: SaveData | null;
  readonly rng?: Rng;
  /** Weather seed of a new world (a save brings its own). */
  readonly seed?: number;
  /** Where the player stands, for construction placement checks. */
  readonly playerTile?: () => TilePoint | undefined;
  /** Rod fishing, for the lighthouse bonus. Bound later by the scene. */
  readonly fishing?: { setRarityBonus(multiplier: number): void };
}

export interface GameWorld {
  readonly inventory: FishInventory;
  readonly economy: EconomySystem;
  readonly market: MarketSystem;
  readonly clock: GameClock;
  readonly worldTime: WorldTime;
  readonly weather: WeatherSystem;
  readonly boats: BoatSystem;
  readonly expeditions: ExpeditionSystem;
  readonly reputation: ReputationSystem;
  readonly construction: ConstructionSystem;
  readonly progress: HarborProgress;
  readonly quests: QuestHub;
  readonly bridge: GameEventBridge;
  readonly cycle: DailyCycle;
  /** Regions and ports discovered (P13.6). */
  readonly exploration: Exploration;
  /** The P15 expansion (GDD 21): items, rods, NPCs, workers, trade, crafting… */
  readonly ext: Expansion;
  /** Warnings of the lenient expansion restore (broken sections that fell back to defaults). */
  readonly extWarnings: readonly string[];
  dispose(): void;
}

export function createGameWorld(options: GameWorldOptions): GameWorld {
  const save = options.save;
  const rng = options.rng ?? Math.random;

  const inventory = new FishInventory();
  const economy = new EconomySystem();
  if (save) economy.restoreBalance(save.coins);
  // Market days (demand reset, Fish of the Day) start at 06:00 through DailyCycle below.
  const market = new MarketSystem(inventory, economy);

  // Game time (P10): one clock, ticked only through WorldTime. Day 1 starts at 06:00.
  const clock = new GameClock(save ? save.world.clockMs : 0);
  const worldTime = new WorldTime(clock, save ? { day: save.world.day, cycleMs: save.world.cycleMs } : {});
  const weather = new WeatherSystem(save ? save.world.weatherSeed : (options.seed ?? Math.floor(rng() * 0x7fffffff)));
  if (save) {
    if (save.world.weather !== null && save.world.weather.day > save.world.day) throw new Error('Saved weather is from a later day');
    weather.restoreState(save.world.weather);
  }

  // The expansion (P15, GDD 21). Built first: boat holds and trip modifiers come from it. Its
  // dependencies are read lazily, so systems built below are only used once the game runs.
  const weatherSeed = save ? save.world.weatherSeed : weather.seed;
  const ext: Expansion = new Expansion({
    wallet: economy,
    stars: { awardFixed: (key, stars) => reputation.awardFixed(key, stars), get level() { return reputation.level; } },
    depot: inventory,
    buildings: { levelOf: (id) => construction.levelOf(id), get buildingLevels() { return construction.buildingLevels; } },
    fleet: { get boats() { return boats.boats; } },
    now: () => clock.now(),
    day: () => worldTime.day,
    minute: () => worldTime.minuteOfDay,
    raining: () => weather.isRaining,
    seed: weatherSeed,
    onStaff: () => applyStaff(),
  });
  const extWarnings = save ? ext.restore(save.ext) : [];
  economy.onChange((c) => ext.ledger.balanceChanged(c.delta));

  // Boats and trips (P07): no launch after 21:00; the day's weather is read when a catch is rolled.
  const boats = new BoatSystem({ capacityOf: (id, typeId) => ext.holdUnits(id, typeId) });
  if (save) boats.restoreSnapshot(save.fleet);
  const expeditions = new ExpeditionSystem(boats, inventory, economy, clock, {
    rng,
    licenses: save ? savedLicenses(save.licenses) : [],
    launchAllowed: () => worldTime.canLaunchTrips,
    weatherRarity: () => weather.current.rarityMultiplier,
    holdWaiting: () => worldTime.phase === 'night',
    boatModifiers: (id) => ext.boatModifiers(id),
  });

  // Harbor progress (P08): reputation, harbor level, construction and building effects.
  const reputation = new ReputationSystem();
  const construction = new ConstructionSystem(clock, { harborLevel: reputation.level, playerTile: options.playerTile, materials: ext.items });
  if (save) {
    reputation.restoreSnapshot(save.reputation);
    construction.restoreSnapshot(save.construction);
    // Capacity is derived from the buildings, so it is set before the saved fish go in.
    const fx = buildingEffects(construction.buildingLevels);
    if (boats.boats.length > fx.berths) throw new Error(`Saved fleet (${boats.boats.length}) does not fit ${fx.berths} berths`);
    if (!inventory.setCapacity(fx.depotCapacity + ext.depotBonus())) throw new Error('Saved depot capacity is invalid');
    inventory.restoreStock(save.depot);
    market.restoreSnapshot(save.market);
  }
  const progress = new HarborProgress(reputation, construction, {
    market,
    boats,
    expeditions,
    // Porters add depot room on top of the buildings (GDD 21 §21.10).
    depot: { setCapacity: (units) => inventory.setCapacity(units + ext.depotBonus()) },
    fishing: options.fishing,
  });
  function applyStaff(): void {
    if (!construction) return;
    inventory.setCapacity(buildingEffects(construction.buildingLevels).depotCapacity + ext.depotBonus());
    market.setCapacityBonus(ext.stallBonus());
  }
  market.setCapacityBonus(ext.stallBonus());

  // Quests (P09): story chain, dailies and the order board, fed by game events.
  const quests = new QuestHub({ economy, reputation, inventory, construction, boats, expeditions, market, rng });
  if (save) {
    // Every fish named by an order (open or done) must exist, or the board screen could not show it.
    for (const order of [...save.quests.orders.orders, ...save.quests.orders.history]) for (const line of order.lines) speciesOf(line.speciesId);
    if (!quests.restore(save.quests)) throw new Error('Saved quests are invalid');
  }
  const bridge = new GameEventBridge(quests.bus, { market, boats, expeditions });
  const offExt = quests.bus.on((e) => ext.onGameEvent(e));

  // The day's transitions (P10): 06:00 morning work and the 22:00 night transition, each once.
  const cycle = new DailyCycle({
    time: worldTime,
    day: quests.day,
    weather,
    market,
    quests,
    bus: quests.bus,
    pendingDueTimes: () => [...expeditions.pendingDueTimes(), ...construction.pendingDueTimes()],
    recheckWaiting: () => expeditions.recheckWaiting(),
    rng,
  });
  if (save) cycle.restore({ lastMorning: save.world.lastMorning, lastNight: save.world.lastNight });
  cycle.begin();

  return {
    inventory,
    economy,
    market,
    clock,
    worldTime,
    weather,
    boats,
    expeditions,
    reputation,
    construction,
    progress,
    quests,
    bridge,
    cycle,
    exploration: new Exploration(save ? readExplorationSave(save.exploration, save.captainBoat) : null),
    ext,
    extWarnings,
    dispose: () => {
      offExt();
      bridge.dispose();
      cycle.dispose();
      quests.dispose();
      progress.dispose();
    },
  };
}

function savedLicenses(list: readonly string[]): RegionId[] {
  const out = new Set<RegionId>();
  for (const id of list) {
    if (!REGION_ORDER.includes(id as RegionId) || !SEA_REGIONS[id as RegionId].needsLicense) throw new Error(`Saved license is invalid: ${id}`);
    out.add(id as RegionId);
  }
  return [...out];
}
