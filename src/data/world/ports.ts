import type { TilePoint, TileRect } from '../../render/iso';
import type { TerrainMap } from '../../world/terrain';
import type { RegionId } from './regions';

/**
 * Docking points of the captain boat (P13.5), as plain data: where the boat moors, which way it
 * faces, where the player steps ashore, and the pier deck that joins the berth to the land. Pure
 * TypeScript, no Phaser.
 *
 * The Last Harbor dock is the mooring by the main pier (P13.4) and uses the harbor's own pier.
 * The other docks paint their deck into the terrain as Dock (walkable, closed to boats), always
 * over shallow water and touching the island's or the coast's walkable ground, so the shared
 * collision, reachability and ground renderer treat them like the harbor pier.
 *
 * Far Waters (E) has no dock: it is opened in P13.6. Access rules for regions are added there
 * too; `enabled` is the data switch a dock already has (all docks of P13.5 are open).
 */
export type DockId = 'lastHarbor' | 'sandpiper' | 'crowhead' | 'saltmere';

/** Look of a dock's deck: wooden planks, or the stone quay of a trade port. */
export type DockStyle = 'wood' | 'stone';

/** A small object standing on a dock or beside it (looks only; solid for walking). */
export interface DockProp extends TilePoint {
  readonly kind: 'crate' | 'barrel' | 'bollard' | 'lamp' | 'flag' | 'warehouse' | 'fishCrate';
}

export interface DockPoint {
  readonly id: DockId;
  readonly regionId: RegionId;
  readonly name: string;
  /** Hull centre of the moored captain boat (tile space). Open water, next to the deck. */
  readonly berth: TilePoint;
  /** Which way the moored boat's bow points on screen. */
  readonly facing: 'left' | 'right';
  /** Where the player stands after stepping ashore: on the deck, walkable, free of props. */
  readonly disembark: TilePoint;
  /** The boat closer than this (tiles) to the berth may dock here. */
  readonly approachRadius: number;
  /** Deck painted as Dock terrain (empty: the harbor's own pier). */
  readonly deck: readonly TileRect[];
  readonly style: DockStyle;
  readonly props: readonly DockProp[];
  readonly enabled: boolean;
}

/** Where a missing or unusable dock falls back to: the Last Harbor. */
export const HOME_DOCK: DockId = 'lastHarbor';

export const DOCKS: readonly DockPoint[] = [
  {
    id: 'lastHarbor',
    regionId: 'A',
    name: 'Last Harbor',
    // The P13.4 mooring on the north side of the main pier; boarding from the deck at (17.5, 10.45).
    berth: { tx: 17.5, ty: 8.7 },
    facing: 'left',
    disembark: { tx: 17.5, ty: 10.45 },
    approachRadius: 3.5,
    deck: [],
    style: 'wood',
    props: [],
    enabled: true,
  },
  {
    id: 'sandpiper',
    regionId: 'B',
    name: 'Sandpiper Landing',
    // A short jetty off the village isle's north beach, facing the Last Harbor.
    berth: { tx: 79.6, ty: 70.0 },
    facing: 'left',
    disembark: { tx: 81.5, ty: 70.0 },
    approachRadius: 3.5,
    deck: [{ tx0: 81, ty0: 69, tx1: 82, ty1: 72 }],
    style: 'wood',
    props: [
      { kind: 'bollard', tx: 81.5, ty: 69.15 },
      { kind: 'crate', tx: 82.6, ty: 72.5 },
      { kind: 'barrel', tx: 83.5, ty: 73.6 },
    ],
    enabled: true,
  },
  {
    id: 'crowhead',
    regionId: 'C',
    name: 'Crowhead Steps',
    // A landing stage on Crowhead's one beach; the cliffs around it stay closed.
    berth: { tx: 83.3, ty: -39.5 },
    facing: 'right',
    disembark: { tx: 84.5, ty: -39.5 },
    approachRadius: 3.5,
    deck: [{ tx0: 84, ty0: -40, tx1: 84, ty1: -39 }],
    style: 'wood',
    props: [
      { kind: 'bollard', tx: 84.3, ty: -39.85 },
      { kind: 'barrel', tx: 85.6, ty: -40.6 },
    ],
    enabled: true,
  },
  {
    id: 'saltmere',
    regionId: 'D',
    name: 'Saltmere Quay',
    // Stone quay along the sand coast and a jetty out to the berth (trade comes in a later phase).
    berth: { tx: 19.5, ty: 143.3 },
    facing: 'left',
    disembark: { tx: 19.4, ty: 141.4 },
    approachRadius: 3.5,
    deck: [
      { tx0: 14, ty0: 135, tx1: 17, ty1: 146 },
      { tx0: 18, ty0: 140, tx1: 19, ty1: 141 },
    ],
    style: 'stone',
    props: [
      { kind: 'bollard', tx: 18.3, ty: 141.85 },
      { kind: 'bollard', tx: 17.5, ty: 146.85 },
      { kind: 'flag', tx: 14.5, ty: 135.5 },
      { kind: 'flag', tx: 14.5, ty: 146.5 },
      { kind: 'lamp', tx: 16.5, ty: 139.5 },
      { kind: 'lamp', tx: 16.5, ty: 143.5 },
      { kind: 'crate', tx: 15.5, ty: 137.5 },
      { kind: 'crate', tx: 14.5, ty: 138.5 },
      { kind: 'fishCrate', tx: 15.5, ty: 144.5 },
      { kind: 'barrel', tx: 14.5, ty: 143.5 },
      { kind: 'barrel', tx: 14.5, ty: 144.5 },
      { kind: 'warehouse', tx: 9.5, ty: 137.5 },
      { kind: 'warehouse', tx: 9.5, ty: 144.5 },
    ],
    enabled: true,
  },
];

export function dockById(id: string | null | undefined): DockPoint | null {
  return DOCKS.find((d) => d.id === id) ?? null;
}

/** Docks the boat may use now. */
export function openDocks(): DockPoint[] {
  return DOCKS.filter((d) => d.enabled);
}

/** Paints every dock's deck as Dock terrain (after the geography and the harbor). */
export function paintDocks(map: TerrainMap): void {
  for (const d of DOCKS) for (const r of d.deck) map.fillRect(r, 'Dock');
}

/** Tiles that a dock prop stands on (solid for walking), as "tx,ty" keys. */
export function dockPropTiles(): Set<string> {
  const out = new Set<string>();
  for (const d of DOCKS) {
    for (const p of d.props) {
      if (p.kind === 'warehouse') {
        // A warehouse covers 2 x 2 tiles round its anchor.
        for (const [dx, dy] of [[0, 0], [-1, 0], [0, -1], [-1, -1]]) out.add(`${Math.floor(p.tx) + dx},${Math.floor(p.ty) + dy}`);
      } else if (p.kind !== 'bollard') {
        out.add(`${Math.floor(p.tx)},${Math.floor(p.ty)}`);
      }
    }
  }
  return out;
}
