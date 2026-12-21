import type { BoatTypeId } from '../data/boats';
import type { BuildingId } from '../data/buildings';
import { STATE_OBJECTIVES, type ObjectiveDef } from '../data/quests';
import type { RegionId } from '../data/seaRegions';
import { speciesOf } from './FishInventory';
import type { GameEvent } from './gameEvents';

/**
 * How objectives move (GDD 16.2), shared by story and daily quests. Pure functions: counted
 * objectives read one game event, state objectives read the harbor through QuestWorld.
 */
export interface QuestWorld {
  harborLevel(): number;
  buildingLevel(id: BuildingId): number;
  boatsOwned(typeId: BoatTypeId): number;
  hasLicense(regionId: RegionId): boolean;
}

export function isStateObjective(objective: ObjectiveDef): boolean {
  return STATE_OBJECTIVES.has(objective.kind);
}

/** What one event adds to a counted objective (0 when it does not apply). */
export function eventAmount(objective: ObjectiveDef, event: GameEvent): number {
  const f = objective.filter ?? {};
  switch (objective.kind) {
    case 'catch': {
      if (event.type !== 'fish-caught') return 0;
      if (f.source && event.source !== f.source) return 0;
      // Exactly that rarity: the GDD's "1 Rare balık tut" names the Rare tier (16.4).
      if (f.rarity && speciesOf(event.speciesId).rarity !== f.rarity) return 0;
      return event.count;
    }
    case 'sell': {
      if (event.type !== 'fish-sold') return 0;
      if (f.fishOfTheDay && !event.fishOfTheDay) return 0;
      if (f.channel && event.channel !== f.channel) return 0;
      return event.quantity;
    }
    case 'sellAt':
      return event.type === 'fish-sold' && event.channel === objective.target ? event.quantity : 0;
    case 'earn':
      if (f.channel) {
        return event.type === 'fish-sold' && event.channel === f.channel ? event.earned : 0;
      }
      return event.type === 'coins-earned' ? event.amount : 0;
    case 'trip':
      return event.type === 'trip-completed' ? 1 : 0;
    case 'perfectHit':
      return event.type === 'perfect-fishing-hit' ? 1 : 0;
    case 'deliver':
      return event.type === 'order-delivered' ? 1 : 0;
    default:
      return 0;
  }
}

/** Where a state objective stands now. */
export function stateAmount(objective: ObjectiveDef, world: QuestWorld): number {
  switch (objective.kind) {
    case 'build':
    case 'upgrade':
      return world.buildingLevel(objective.target as BuildingId);
    case 'buy':
      return world.boatsOwned(objective.target as BoatTypeId);
    case 'reachLevel':
      return world.harborLevel();
    case 'license':
      return world.hasLicense(objective.target as RegionId) ? 1 : 0;
    default:
      return 0;
  }
}

/** Progress after an event, capped at the objective's amount. */
export function advance(objectives: readonly ObjectiveDef[], progress: readonly number[], event: GameEvent | null, world: QuestWorld): number[] {
  return objectives.map((o, i) => {
    const now = progress[i] ?? 0;
    const next = isStateObjective(o) ? stateAmount(o, world) : now + (event ? eventAmount(o, event) : 0);
    return Math.max(0, Math.min(o.amount, next));
  });
}

export function allMet(objectives: readonly ObjectiveDef[], progress: readonly number[]): boolean {
  return objectives.every((o, i) => (progress[i] ?? 0) >= o.amount);
}

/** 0..1 over all objectives, for a single progress bar. */
export function fractionDone(objectives: readonly ObjectiveDef[], progress: readonly number[]): number {
  if (objectives.length === 0) return 1;
  const sum = objectives.reduce((s, o, i) => s + Math.min(1, (progress[i] ?? 0) / Math.max(1, o.amount)), 0);
  return sum / objectives.length;
}
