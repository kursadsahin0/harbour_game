import type { AdStateSnapshot } from '../platform/AdService';
import type { GameWorld } from '../systems/GameWorld';
import { SAVE_SCHEMA_VERSION, type CaptainBoatSave, type PlayerSave, type SaveData } from './SaveData';

/**
 * Takes one save of the whole game (P11). Pure and read-only: it only calls the systems'
 * snapshot/serialize methods, so saving never changes the game (no version bump, no event).
 *
 * Award keys are compacted (GDD 13 §23.1: keep the save small). Kept are the keys that could
 * otherwise be paid again; dropped are keys whose id can never come back:
 * - `sale:N` and `order:order-N` reputation keys: sale ids and order ids only grow, and their
 *   counters (market.saleSerial, the order board serial) are saved, so new ids are always new;
 * - daily quest and daily ad keys of other days: dailies are claimed only on their own day.
 */
/** Where the player and the captain boat are (P13.4), as the scene knows it. */
export interface PositionSave {
  readonly player: PlayerSave;
  readonly captainBoat: CaptainBoatSave;
}

export function captureSave(world: GameWorld, position: PositionSave, ads: AdStateSnapshot, savedAt: number): SaveData {
  const quests = world.quests.serialize();
  const dailyDay = quests.daily.day;
  const time = world.worldTime.serialize();
  const cycle = world.cycle.serialize();
  const weather = world.weather.serialize();
  const reputation = world.reputation.snapshot();
  return {
    schemaVersion: SAVE_SCHEMA_VERSION,
    savedAt,
    world: {
      clockMs: world.clock.now(),
      day: time.day,
      cycleMs: time.cycleMs,
      lastMorning: cycle.lastMorning,
      lastNight: cycle.lastNight,
      weatherSeed: weather.seed,
      weather: weather.state ? { ...weather.state } : null,
    },
    player: { tx: position.player.tx, ty: position.player.ty, mode: position.player.mode },
    captainBoat: { tx: position.captainBoat.tx, ty: position.captainBoat.ty, dockedAt: position.captainBoat.dockedAt, lastDock: position.captainBoat.lastDock },
    coins: world.economy.balance,
    depot: world.inventory.snapshot(),
    market: world.market.snapshot(),
    reputation: { ...reputation, paidKeys: compactPaidKeys(reputation.paidKeys, dailyDay) },
    construction: world.construction.snapshot(),
    fleet: world.boats.snapshot(),
    licenses: world.expeditions.licensesHeld,
    quests: { ...quests, paid: compactPaidKeys(quests.paid, dailyDay) },
    ads: { ...ads, rewardedToday: { ...ads.rewardedToday } },
    exploration: world.exploration.snapshot(),
    ext: world.ext.snapshot(),
  };
}

const NEVER_AGAIN = [/^sale:\d+$/, /^order:order-\d+$/];
const DAY_BOUND = /^(?:quest:daily|ad:[A-Za-z0-9]+):(\d+)(?::|$)/;

/** Award keys worth saving: see captureSave. Order is kept. */
export function compactPaidKeys(keys: readonly string[], dailyDay: number | null): string[] {
  return keys.filter((k) => {
    if (NEVER_AGAIN.some((re) => re.test(k))) return false;
    const day = DAY_BOUND.exec(k);
    return !day || Number(day[1]) === dailyDay;
  });
}
