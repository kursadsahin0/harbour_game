import { sceneBoundsOf, type SceneRect, type TilePoint, type TileRect } from '../../render/iso';
import { reachMask } from '../../world/reachability';
import { cellIndex, SCENE_HEADROOM, WORLD_GRID } from '../../world/worldGrid';
import { reachableOnFoot, walkableOnFoot } from './harborTerrain';
import { DOCKS, dockById, type DockId, type DockPoint } from './ports';
import { PLAY_AREA_SCENE_BOUNDS } from './regions';

/**
 * Where the player can walk after stepping ashore at a dock (P13.5): the walkable area that the
 * dock's disembark point belongs to, found with the shared breadth-first walk (reachability.ts).
 * The Last Harbor's area is the P13.3 one (`reachableOnFoot`, from the spawn). Pure TypeScript.
 *
 * Areas never touch each other (islands are ringed by sea; the harbor coast and Saltmere are
 * joined only by cliffs), so a walking player always stays in the area of the dock they landed
 * at, and can always walk back to it.
 */
const masks = new Map<DockId, Uint8Array>();

function maskOf(d: DockPoint): Uint8Array | null {
  if (d.id === 'lastHarbor') return null; // reachableOnFoot covers it
  let m = masks.get(d.id);
  if (!m) {
    m = reachMask(d.disembark, walkableOnFoot);
    masks.set(d.id, m);
  }
  return m;
}

/** The cell is in the walkable area of this dock. */
export function inDockArea(d: DockPoint, p: TilePoint): boolean {
  if (!Number.isFinite(p.tx) || !Number.isFinite(p.ty)) return false;
  const m = maskOf(d);
  if (!m) return reachableOnFoot(p);
  const i = cellIndex(p.tx, p.ty);
  return i >= 0 && m[i] === 1;
}

/** The dock whose walkable area holds `p` (enabled docks only), or null. */
export function dockAreaOf(p: TilePoint): DockId | null {
  for (const d of DOCKS) if (d.enabled && inDockArea(d, p)) return d.id;
  return null;
}

/** The player could have walked here from some dock: the Last Harbor area or a port's. */
export function reachableFromDock(p: TilePoint): boolean {
  return dockAreaOf(p) !== null;
}

/** Cells in a dock's area (for tests and the camera bounds). */
export function dockAreaSize(id: DockId): number {
  const d = dockById(id);
  if (!d) return 0;
  const m = maskOf(d);
  if (!m) {
    let n = 0;
    for (let i = 0; i < WORLD_GRID.cols * WORLD_GRID.rows; i++) {
      const tx = (i % WORLD_GRID.cols) + WORLD_GRID.minTx;
      const ty = Math.floor(i / WORLD_GRID.cols) + WORLD_GRID.minTy;
      if (reachableOnFoot({ tx, ty })) n++;
    }
    return n;
  }
  return m.reduce((a, b) => a + b, 0);
}

/** The tile rectangle around a dock's walkable area (null: nothing walkable). */
export function dockAreaRect(id: DockId): TileRect | null {
  const d = dockById(id);
  const m = d ? maskOf(d) : null;
  if (!m) return null;
  let tx0 = Infinity;
  let ty0 = Infinity;
  let tx1 = -Infinity;
  let ty1 = -Infinity;
  for (let i = 0; i < m.length; i++) {
    if (!m[i]) continue;
    const tx = (i % WORLD_GRID.cols) + WORLD_GRID.minTx;
    const ty = Math.floor(i / WORLD_GRID.cols) + WORLD_GRID.minTy;
    tx0 = Math.min(tx0, tx);
    ty0 = Math.min(ty0, ty);
    tx1 = Math.max(tx1, tx);
    ty1 = Math.max(ty1, ty);
  }
  return tx0 === Infinity ? null : { tx0, ty0, tx1, ty1 };
}

/** Sea shown round a port's area on foot, in tiles. */
const AREA_MARGIN = 10;
const boundsCache = new Map<DockId, SceneRect>();

/**
 * What the camera (and the ground) may show while the player walks in a dock's area: the
 * P13.3 play area at the Last Harbor, else the area's rectangle plus some sea around it.
 */
export function walkBoundsOf(id: DockId | null): SceneRect {
  if (id === null || id === 'lastHarbor') return PLAY_AREA_SCENE_BOUNDS;
  const hit = boundsCache.get(id);
  if (hit) return hit;
  const r = dockAreaRect(id);
  if (!r) return PLAY_AREA_SCENE_BOUNDS;
  const b = sceneBoundsOf({ tx0: r.tx0 - AREA_MARGIN, ty0: r.ty0 - AREA_MARGIN, tx1: r.tx1 + AREA_MARGIN, ty1: r.ty1 + AREA_MARGIN }, SCENE_HEADROOM);
  boundsCache.set(id, b);
  return b;
}
