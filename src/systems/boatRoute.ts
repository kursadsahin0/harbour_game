import type { TilePoint } from '../render/iso';
import type { BoatStatus, Trip } from './BoatSystem';

/**
 * Where a boat is drawn in the harbor, as a pure function of its state and the clock
 * (GDD 6.2, 6.7): moored at its berth, sailing out along the route at the start of a trip,
 * waiting at the route's end (its fishing station) for the middle of the trip, and sailing
 * back at the end. A boat on a trip is always drawn: the route's end is open water inside the
 * world since P13.1, so hiding it there made it vanish in view. Only the picture follows this;
 * the trip time itself is fixed by ExpeditionSystem.
 */
export interface BoatPose {
  readonly tx: number;
  readonly ty: number;
  readonly visible: boolean;
  readonly moving: boolean;
  /** The sprites face left (bow on the left); true means draw mirrored. */
  readonly flip: boolean;
  /** Fish on deck: on the way home and until unloaded. */
  readonly loaded: boolean;
}

/** Sailing out or back takes this share of the trip, but never longer than LEG_MAX_MS. */
export const LEG_SHARE = 0.2;
export const LEG_MAX_MS = 8000;

export function legDuration(totalMs: number): number {
  return Math.max(0, Math.min(LEG_MAX_MS, totalMs * LEG_SHARE));
}

/** A point `t` (0–1) of the way along a polyline, by length, and whether that segment heads right on screen. */
export function alongPath(path: readonly TilePoint[], t: number): { tx: number; ty: number; headingRight: boolean } {
  const lengths: number[] = [];
  let total = 0;
  for (let i = 1; i < path.length; i++) {
    const l = Math.hypot(path[i].tx - path[i - 1].tx, path[i].ty - path[i - 1].ty);
    lengths.push(l);
    total += l;
  }
  let d = Math.max(0, Math.min(1, t)) * total;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1];
    const b = path[i];
    const l = lengths[i - 1];
    // Screen x grows with tx - ty (render/iso.ts).
    const headingRight = b.tx - b.ty - (a.tx - a.ty) > 0;
    if (d <= l || i === path.length - 1) {
      const k = l > 0 ? Math.min(1, d / l) : 1;
      return { tx: a.tx + (b.tx - a.tx) * k, ty: a.ty + (b.ty - a.ty) * k, headingRight };
    }
    d -= l;
  }
  const last = path[path.length - 1];
  return { tx: last.tx, ty: last.ty, headingRight: false };
}

export function boatPose(
  status: BoatStatus,
  trip: Trip | null,
  now: number,
  berth: TilePoint,
  seaExit: readonly TilePoint[],
): BoatPose {
  const moored = { tx: berth.tx, ty: berth.ty, visible: true, moving: false, flip: false };
  if (status !== 'at-sea' || !trip) {
    return { ...moored, loaded: status === 'unloading' || status === 'waiting-storage' };
  }
  const total = trip.returnsAt - trip.startedAt;
  const leg = legDuration(total);
  const elapsed = now - trip.startedAt;
  const remaining = trip.returnsAt - now;
  const route = [berth, ...seaExit];
  if (leg > 0 && elapsed < leg) {
    const p = alongPath(route, elapsed / leg);
    return { tx: p.tx, ty: p.ty, visible: true, moving: true, flip: p.headingRight, loaded: false };
  }
  if (leg > 0 && remaining < leg) {
    const back = [...route].reverse();
    const p = alongPath(back, 1 - Math.max(0, remaining) / leg);
    return { tx: p.tx, ty: p.ty, visible: true, moving: true, flip: p.headingRight, loaded: true };
  }
  // Mid-trip: at the station (the route's end), facing the way it arrived; same spot both legs meet.
  const station = alongPath(route, 1);
  return { tx: station.tx, ty: station.ty, visible: true, moving: false, flip: station.headingRight, loaded: false };
}
