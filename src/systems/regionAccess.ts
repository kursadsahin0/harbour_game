import {
  ACCESS_AREAS,
  accessArea,
  accessAreaAt,
  BOAT_CLASS_NAME_TR,
  BOAT_CLASS_ORDER,
  BOAT_CLASSES_IN_GAME,
  type AccessArea,
  type AccessAreaId,
  type AccessRequirement,
  type BoatClassId,
} from '../data/world/regionAccess';
import { REGIONS, type RegionId } from '../data/world/regions';
import { MAX_HARBOR_LEVEL } from '../data/progression';

/**
 * Region access (P13.6): the one place that decides who may sail where. Pure: it reads the harbor
 * level and the boats owned, both already in the save, so access is never stored and never cached
 * stale (it is worked out again from the live values on every call). The sea collision, docking,
 * the sea map and its travel button all ask here; the UI never decides by itself.
 */
export interface AccessContext {
  readonly harborLevel: number;
  /** Best class among the boats owned (index in BOAT_CLASS_ORDER), or -1 with no boat. */
  readonly bestClass: number;
}

/** The context from the live game values: the harbor level and the fleet's boat types. */
export function accessContext(harborLevel: number, fleet: ReadonlyArray<{ readonly typeId: string }>): AccessContext {
  let best = -1;
  for (const b of fleet) best = Math.max(best, BOAT_CLASS_ORDER.indexOf(b.typeId as BoatClassId));
  return { harborLevel, bestClass: best };
}

/** A short key that changes exactly when some access may change (for redraws and notices). */
export function accessKey(ctx: AccessContext): string {
  return `${ctx.harborLevel}|${ctx.bestClass}`;
}

export function meetsRequirement(req: AccessRequirement, ctx: AccessContext): boolean {
  const levelOk = req.harborLevel === null || ctx.harborLevel >= req.harborLevel;
  const classOk = req.boatClass === null || ctx.bestClass >= BOAT_CLASS_ORDER.indexOf(req.boatClass);
  return levelOk && classOk;
}

export function canAccessArea(id: AccessAreaId, ctx: AccessContext): boolean {
  return meetsRequirement(accessArea(id).requirement, ctx);
}

/** The region as a whole (its main area; the Z5 strip of C has its own, stricter lock). */
export function canAccessRegion(id: RegionId, ctx: AccessContext): boolean {
  return canAccessArea(id, ctx);
}

export function getRegionAccessRequirements(id: RegionId): AccessRequirement {
  return accessArea(id).requirement;
}

export function getAccessibleRegions(ctx: AccessContext): RegionId[] {
  return REGIONS.map((r) => r.id).filter((id) => canAccessRegion(id, ctx));
}

/** "Liman Sv.3 · Motorbot", or "Yok" for the start region. */
export function requirementText(req: AccessRequirement): string {
  const parts: string[] = [];
  if (req.harborLevel !== null) parts.push(`Liman Sv.${req.harborLevel}`);
  if (req.boatClass !== null) parts.push(BOAT_CLASS_NAME_TR[req.boatClass]);
  return parts.length > 0 ? parts.join(' · ') : 'Yok (başlangıç bölgesi)';
}

/** Every unmet condition, written out (P13.0 §10: "kilit nedeni her zaman yazılı"). Empty when open. */
export function getAreaLockReasons(id: AccessAreaId, ctx: AccessContext): string[] {
  const req = accessArea(id).requirement;
  const reasons: string[] = [];
  if (req.harborLevel !== null && ctx.harborLevel < req.harborLevel) {
    const cap = req.harborLevel > MAX_HARBOR_LEVEL ? ` — bu sürümde en yüksek Sv.${MAX_HARBOR_LEVEL}` : '';
    reasons.push(`Liman Sv.${req.harborLevel} gerekir (şu an Sv.${ctx.harborLevel}${cap})`);
  }
  if (req.boatClass !== null && ctx.bestClass < BOAT_CLASS_ORDER.indexOf(req.boatClass)) {
    const have = ctx.bestClass >= 0 ? `en iyi teknen: ${BOAT_CLASS_NAME_TR[BOAT_CLASS_ORDER[ctx.bestClass]]}` : 'henüz teknen yok';
    const later = BOAT_CLASSES_IN_GAME.includes(req.boatClass) ? '' : ' — Faz 2 teknesi, henüz oyunda yok';
    reasons.push(`${BOAT_CLASS_NAME_TR[req.boatClass]} gerekir (${have}${later})`);
  }
  return reasons;
}

export function getRegionLockReasons(id: RegionId, ctx: AccessContext): string[] {
  return getAreaLockReasons(id, ctx);
}

/** The one-line message shown when the boat meets a locked area at sea (P13.0 §6.4). */
export function lockedWaterMessage(area: AccessArea): string {
  return `⛔ ${area.name}: bu sular için ${requirementText(area.requirement)} gerekir`;
}

/**
 * The locked area a cell lies in, for a boat that is now in `currentArea`, or null when the cell
 * may be entered. A boat already inside a locked area (an old or edited save) is never trapped:
 * its own area stays open to it, so it can sail out, but it cannot come back once it has left.
 */
export function blockingAreaAt(tx: number, ty: number, ctx: AccessContext, currentArea: AccessAreaId | null): AccessArea | null {
  const area = accessAreaAt(tx, ty);
  if (!area || area.id === currentArea) return null;
  return meetsRequirement(area.requirement, ctx) ? null : area;
}

export { ACCESS_AREAS };
