import { BUILDINGS, plotById, type BuildingId } from '../../data/buildings';
import { DIG_SITES, POIS } from '../../data/ext/pois';
import type { NpcId } from '../../data/ext/npcs';
import { DOCKS } from '../../data/world/ports';
import type { TilePoint } from '../../render/iso';
import type { ExtRequest } from '../harborEvents';

/**
 * Everything ashore the player can use with "E" in the P15 expansion (GDD 21): the townsfolk,
 * a trade post at every port, the village buildings once built, found gathering and event
 * spots, and a dig site whose map is complete. Pure: the scene passes what it knows.
 */
export interface ExtTarget extends TilePoint {
  /** `npc:<id>`, `post:<port>`, `bld:<building>`, `poi:<id>`, `dig:<map>` */
  readonly id: string;
  readonly lift: number;
}

/** The Last Harbor's trade post stands by Mira's morning spot; the other ports' at their landing. */
export const LH_TRADE_POST: TilePoint = { tx: -1.5, ty: 9.5 };

export function tradePosts(): ExtTarget[] {
  return DOCKS.filter((d) => d.enabled).map((d) => ({
    id: `post:${d.id}`,
    ...(d.id === 'lastHarbor' ? LH_TRADE_POST : d.disembark),
    lift: 30,
  }));
}

export const VILLAGE_SCREENS: Partial<Record<BuildingId, ExtRequest>> = {
  shack: { screen: 'office', arg: 'staff' },
  harborOffice: { screen: 'office', arg: null },
  craftWorkshop: { screen: 'workshop', arg: null },
  processingPlant: { screen: 'plant', arg: null },
  tradeHouse: { screen: 'trade', arg: 'lastHarbor' },
};

export interface TargetInputs {
  readonly npcs: ReadonlyMap<NpcId, TilePoint>;
  readonly levelOf: (id: BuildingId) => number;
  readonly plotOf: (id: BuildingId) => string | null;
  readonly found: (poiId: string) => boolean;
  readonly digReady: (map: string) => boolean;
}

export function extTargets(i: TargetInputs): ExtTarget[] {
  const out: ExtTarget[] = [];
  for (const [id, p] of i.npcs) out.push({ id: `npc:${id}`, tx: p.tx, ty: p.ty, lift: 34 });
  out.push(...tradePosts());
  for (const id of Object.keys(VILLAGE_SCREENS) as BuildingId[]) {
    if (!BUILDINGS[id] || i.levelOf(id) < 1) continue;
    const plot = plotById(i.plotOf(id) ?? '');
    if (!plot) continue;
    // The front corner of the footprint, where its door is reachable.
    out.push({ id: `bld:${id}`, tx: plot.anchor.tx + plot.w + 0.3, ty: plot.anchor.ty + plot.h / 2, lift: 46 });
  }
  for (const p of POIS) {
    if ((p.kind === 'gather' || p.kind === 'event') && i.found(p.id)) out.push({ id: `poi:${p.id}`, tx: p.tx, ty: p.ty, lift: 24 });
  }
  for (const d of DIG_SITES) if (i.digReady(d.map)) out.push({ id: `dig:${d.map}`, tx: d.tx, ty: d.ty, lift: 24 });
  return out;
}

/** The nearest target within `radius` tiles, or null. */
export function nearestTarget(feet: TilePoint, targets: readonly ExtTarget[], radius: number): ExtTarget | null {
  let best: ExtTarget | null = null;
  let d0 = Infinity;
  for (const t of targets) {
    const d = Math.hypot(t.tx - feet.tx, t.ty - feet.ty);
    if (d <= radius && d < d0) {
      best = t;
      d0 = d;
    }
  }
  return best;
}
