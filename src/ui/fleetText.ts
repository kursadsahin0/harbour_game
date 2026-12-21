import { BOAT_TYPES, type BoatTypeId } from '../data/boats';
import { SEA_REGIONS, type RegionId } from '../data/seaRegions';
import { fishTotal, unitsOf, type FishCount } from '../systems/boatCatch';
import type { Boat } from '../systems/BoatSystem';
import type { TripProgress } from '../systems/ExpeditionSystem';
import { speciesOf } from '../systems/FishInventory';
import { formatCoins } from './format';

/** Short Turkish texts for the fleet screen and the harbor messages. Pure, so they can be tested. */

/** 75 000 ms → "1:15"; under a minute → "42 sn". Rounded up, so it never shows 0 too early. */
export function formatDuration(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  if (s < 60) {
    return `${s} sn`;
  }
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** "Hamsi ×5, Sardalya ×4, İstavrit ×3" — at most `limit` species, then "+N tür". */
export function catchSummary(fish: readonly FishCount[], limit = 3): string {
  if (fish.length === 0) {
    return 'boş';
  }
  const sorted = [...fish].sort((a, b) => b.count - a.count);
  const shown = sorted.slice(0, limit).map((f) => `${speciesOf(f.speciesId).nameTr} ×${f.count}`);
  const rest = sorted.length - limit;
  return rest > 0 ? `${shown.join(', ')} +${rest} tür` : shown.join(', ');
}

/** Coin value of a catch at base prices, for the result line. */
export function catchBaseValue(fish: readonly FishCount[]): number {
  return fish.reduce((sum, f) => sum + f.count * speciesOf(f.speciesId).baseValue, 0);
}

/** Zones a boat can fish, as "B1" or "B1 · B2". */
export function boatZones(type: BoatTypeId): string {
  return (Object.keys(BOAT_TYPES[type].trips) as RegionId[]).map((r) => SEA_REGIONS[r].short).join(' · ');
}

/** Trip times per zone, as "B1 75 sn" or "B2 1:40 · B3 2:30". */
export function boatTripTimes(type: BoatTypeId): string {
  return (Object.entries(BOAT_TYPES[type].trips) as Array<[RegionId, { seconds: number }]>)
    .map(([r, t]) => `${SEA_REGIONS[r].short} ${formatDuration(t.seconds * 1000)}`)
    .join(' · ');
}

export function returnedMessage(boatName: string, caught: readonly FishCount[]): string {
  return `⛵ ${boatName} döndü: ${fishTotal(caught)} balık depoya girdi (${catchSummary(caught)}).`;
}

export function waitingMessage(boatName: string, left: readonly FishCount[]): string {
  return `📦 ${boatName} bekliyor: depo dolu, ${unitsOf(left)} birim teknede. Yer açılınca (gece ise sabah) boşaltır.`;
}

/** "350 ₵" */
export function coins(amount: number): string {
  return `${formatCoins(amount)} ₵`;
}

/**
 * One HUD line for boats that are busy: "⛵ Kayık 1 0:42 · Kayık 2 📦". Empty when every
 * boat is in harbor, so the HUD stays clean.
 */
export function fleetHudLine(boats: readonly Boat[], trips: { progress(id: string): TripProgress | null }): string {
  const parts: string[] = [];
  for (const b of boats) {
    if (b.status === 'at-sea') {
      parts.push(`${b.name} ${formatDuration(trips.progress(b.id)?.remainingMs ?? 0)}`);
    } else if (b.status === 'unloading') {
      parts.push(`${b.name} boşaltıyor`);
    } else if (b.status === 'waiting-storage') {
      parts.push(`${b.name} 📦 depo dolu`);
    } else if (b.status === 'returned') {
      parts.push(`${b.name} ✓ döndü`);
    }
  }
  return parts.length > 0 ? `⛵ ${parts.join(' · ')}` : '';
}
