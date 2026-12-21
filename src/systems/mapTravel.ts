import { regionInfo } from '../data/world/regionAccess';
import { dockById, type DockId, type DockPoint } from '../data/world/ports';
import type { RegionId } from '../data/world/regions';
import type { HelmMode } from './seaTravel';
import { canAccessRegion, getRegionLockReasons, type AccessContext } from './regionAccess';

/**
 * Travel from the sea map (P13.6). Not a teleport: the captain boat sails there itself along a
 * safe sea route (A*, the same sea rules and region locks as steering by hand) and moors with the
 * usual docking glide. This decides only whether a trip may start; the scene re-checks it when the
 * trip starts, so a stale button can never start one.
 */
export interface TravelState {
  readonly ctx: AccessContext;
  /** The player owns a boat (the captain boat exists). */
  readonly hasBoat: boolean;
  readonly mode: HelmMode;
  readonly night: boolean;
  /** Where the boat is moored (null under way). */
  readonly dockedAt: DockId | null;
  /** The dock area the player walks in (null at sea or off any area). */
  readonly walkArea: DockId | null;
  /** A docking glide is under way. */
  readonly docking: boolean;
}

export type TravelCheck = { readonly ok: true; readonly dock: DockPoint } | { readonly ok: false; readonly reasons: readonly string[] };

export function travelCheck(region: RegionId, s: TravelState): TravelCheck {
  const info = regionInfo(region);
  const dock = info.dock ? dockById(info.dock) : null;
  if (!canAccessRegion(region, s.ctx)) return { ok: false, reasons: getRegionLockReasons(region, s.ctx) };
  if (!dock || !dock.enabled) return { ok: false, reasons: ['Bu bölgede yanaşılacak liman yok'] };
  if (!s.hasBoat) return { ok: false, reasons: ['Kaptan teknen yok: önce filoya bir tekne al'] };
  if (s.night) return { ok: false, reasons: ['Gece seyir yok: tekne sabah 06:00’ya kadar iskelede'] };
  if (s.docking) return { ok: false, reasons: ['Yanaşma sürüyor'] };
  if (s.dockedAt === dock.id && (s.mode === 'aboard' || s.walkArea === dock.id)) return { ok: false, reasons: [`Zaten ${dock.name} limanındasın`] };
  if (s.mode === 'onFoot' && (s.dockedAt === null || s.walkArea !== s.dockedAt)) {
    return { ok: false, reasons: ['Tekneye dön: seyahat teknenin bağlı olduğu limandan başlar'] };
  }
  return { ok: true, dock };
}

/**
 * What the sea map reads from the harbor scene (through the registry). Read-only views plus the
 * travel check; the scene alone starts a trip (MAP_EVENTS.travel) and re-checks it then.
 */
export interface SeaMapModel {
  readonly exploration: import('./Exploration').Exploration;
  /** The live access context (harbor level, best boat class), worked out on every call. */
  access(): AccessContext;
  /** Where the captain is: the boat when aboard, the feet ashore. */
  captain(): { readonly tx: number; readonly ty: number; readonly aboard: boolean };
  check(region: RegionId): TravelCheck;
  /** The dock a map trip is sailing to, or null. */
  travelTarget(): DockId | null;
}
