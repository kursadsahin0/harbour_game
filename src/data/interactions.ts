import type { TilePoint } from '../render/iso';

/** Where Old Tobias stands: on the pier, a few steps from the start, off the walking line. */
export const TOBIAS_SPOT: TilePoint = { tx: 9.5, ty: 12.45 };

/**
 * Tiles NPCs stand on: solid, so the player cannot walk through them (P09.1). Tobias's tile
 * (9,12) is a dead-end pocket of the pier, so blocking it cuts no path; he is talked to from
 * the deck row in front of him (ty 11), well inside the interact radius.
 */
export const NPC_SOLID_TILES: readonly TilePoint[] = [{ tx: Math.floor(TOBIAS_SPOT.tx), ty: Math.floor(TOBIAS_SPOT.ty) }];

/** Interactable objects. The anchor is a fractional tile point, so distances are measured in tiles. */
export type InteractableId = 'fishCrate' | 'boat' | 'depot' | 'market' | 'tobias' | 'noticeBoard';

/** What E opens: a short info panel, the depot screen, the market's sale screen or the fleet screen. */
export type InteractableKind = 'panel' | 'depot' | 'market' | 'fleet' | 'tobias' | 'orders';

export interface InteractableDef extends TilePoint {
  readonly id: InteractableId;
  readonly kind: InteractableKind;
  /** Text for the info panel. Placeholder until the mechanic exists (GDD 3, 4). Empty for the depot. */
  readonly panel: string;
  /** Height of the "E" marker above the anchor, in pixels, for tall objects. Default 34. */
  readonly promptLift?: number;
}

export const INTERACTABLES: readonly InteractableDef[] = [
  { id: 'fishCrate', kind: 'panel', tx: 11.5, ty: 10.5, panel: 'Balık kasası — Henüz boş.' },
  // The dock board beside the berths: buy boats, see the fleet, send boats out (GDD 6.7).
  { id: 'boat', kind: 'fleet', tx: 14.5, ty: 21.5, panel: '', promptLift: 36 },
  { id: 'depot', kind: 'depot', tx: 3, ty: 7, panel: '' },
  // In front of the market counter, on the pier side.
  { id: 'market', kind: 'market', tx: 3.6, ty: 14, panel: '', promptLift: 62 },
  // Old Tobias on the pier near the start (GDD 18.3: the first view shows pier, stall and Tobias).
  { id: 'tobias', kind: 'tobias', tx: TOBIAS_SPOT.tx, ty: TOBIAS_SPOT.ty, panel: '', promptLift: 40 },
  // The notice board on the square (plot p_square): the order board (GDD 8.1).
  { id: 'noticeBoard', kind: 'orders', tx: 3.6, ty: 10.6, panel: '', promptLift: 44 },
];
