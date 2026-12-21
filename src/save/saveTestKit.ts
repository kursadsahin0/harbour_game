import { P15_BUILDINGS } from '../data/buildings';
import type { AdStateSnapshot } from '../platform/AdService';
import { createGameWorld, type GameWorld } from '../systems/GameWorld';
import { seededRng } from '../utils/rng';
import { CAPTAIN } from '../data/captainBoat';
import { captureSave, type PositionSave } from './captureSave';
import type { SaveData } from './SaveData';
import { parseSave, serializeSave } from './SaveSerializer';

/**
 * Test helpers for the save system (P11): a world played into a rich state, and a JSON round trip.
 * Imported only by tests; not part of the game bundle.
 */
export const NO_ADS: AdStateSnapshot = { day: 1, rewardedToday: {}, lastInterstitialDay: null, lastRewardedClockMs: null };
export const PLAYER_AT = { tx: 12.5, ty: 11.5 };
/** On foot at PLAYER_AT, the captain boat at its mooring (schema v2). */
export const POSITION_AT: PositionSave = { player: { ...PLAYER_AT, mode: 'onFoot' }, captainBoat: { ...CAPTAIN.mooring, dockedAt: 'lastHarbor', lastDock: 'lastHarbor' } };

export function newWorld(seed = 7): GameWorld {
  return createGameWorld({ save: null, rng: seededRng(seed), seed: 4242 });
}

/** Steps the world like the harbor scene does each frame (without drawing). */
export function frame(world: GameWorld, ms: number): void {
  world.worldTime.advanceBy(ms);
  for (const e of world.expeditions.update()) world.bridge.expedition(e);
  for (const e of world.progress.update()) world.bridge.progress(e);
  world.bridge.update();
  world.quests.update();
}

function buyRowboat(world: GameWorld): string {
  const r = world.boats.buy(world.boats.quotePurchase('rowboat', world.economy.balance), world.economy);
  if (!r.ok) throw new Error(r.reason);
  return r.boat.id;
}

/**
 * A harbor at level 3 with: coins, a nearly full depot, two rowboats (one waiting for storage with
 * fish in its hold, one at sea), the notice board built, a pier extension under construction,
 * story and daily quest progress and an order board.
 */
export function playedWorld(seed = 7): { world: GameWorld; waitingBoat: string; seaBoat: string } {
  const world = newWorld(seed);
  world.economy.add(20_000);
  // Level 3 (600 ★) opens dailies, the board and the pier extension.
  world.reputation.awardFixed('test:boost', 600);
  frame(world, 0);
  // Story: accept the current quest and land two rod catches.
  const first = world.quests.story.current;
  if (first) world.quests.story.accept(first.def.id);
  world.inventory.add('anchovy', 2);
  world.bridge.rodCatch('anchovy', 'good');
  world.bridge.rodCatch('anchovy', 'perfect');
  // Sell a little at the stall: coins, reputation carry and today's demand.
  const sale = world.market.quote('anchovy', 2, 'stall');
  world.market.sell(sale);
  // The notice board through its quest repair (free, 10 s).
  world.construction.allowQuestRepair('noticeBoard');
  const board = world.construction.quote('noticeBoard', world.construction.plotOf('noticeBoard'), world.economy.balance);
  if (!board.ok || !world.construction.start(board, world.economy).ok) throw new Error(`board: ${board.reason}`);
  frame(world, 11_000);
  // Fleet: fill the depot to one free unit, then a trip whose catch cannot all fit.
  const waitingBoat = buyRowboat(world);
  const seaBoat = buyRowboat(world);
  world.inventory.add('sardine', world.inventory.freeUnits - 1);
  if (!world.expeditions.dispatch(waitingBoat, 'z1').ok) throw new Error('dispatch');
  frame(world, 90_000);
  if (!world.expeditions.dispatch(seaBoat, 'z1').ok) throw new Error('dispatch 2');
  frame(world, 20_000);
  // A pier extension under way (500 ₵, 10 s), saved half built.
  const pier = world.construction.quote('pier', null, world.economy.balance);
  if (!pier.ok || !world.construction.start(pier, world.economy).ok) throw new Error(`pier: ${pier.reason}`);
  frame(world, 4_000);
  return { world, waitingBoat, seaBoat };
}

export function capture(world: GameWorld, ads: AdStateSnapshot = NO_ADS, position: PositionSave = POSITION_AT): SaveData {
  return captureSave(world, position, ads, 1_765_700_000_000);
}

/** capture → JSON → parse, as the save goes through storage. */
export function roundTrip(world: GameWorld): SaveData {
  const parsed = parseSave(serializeSave(capture(world)));
  if (!parsed.ok) throw new Error(`round trip failed: ${parsed.reason} ${parsed.detail ?? ''}`);
  return parsed.data;
}

export function loadWorld(save: SaveData, seed = 99): GameWorld {
  return createGameWorld({ save, rng: seededRng(seed) });
}

/**
 * A current save as schema v3 wrote it (P13.5–P13.9): no expansion block and no levels for the
 * five P15 buildings. Older fixtures (v2, v1) are built from this, so every migration step runs
 * on data its own version could really have written.
 */
export function asV3(save: SaveData): Record<string, unknown> {
  const { ext: _ext, construction, ...rest } = save;
  const levels: Record<string, number> = { ...construction.levels };
  for (const id of P15_BUILDINGS) delete levels[id];
  return { ...rest, construction: { ...construction, levels }, schemaVersion: 3 };
}

/** A save without its expansion block, to compare what older versions carried. */
export function withoutExt<T extends { ext?: unknown }>(save: T): Omit<T, 'ext'> {
  const { ext: _ext, ...rest } = save;
  return rest;
}
