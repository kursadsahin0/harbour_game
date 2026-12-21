import type { TilePoint, TileRect } from '../render/iso';

/**
 * Prototype harbor layout in tile coordinates (see render/iso.ts). Atmosphere only:
 * the real harbor layout comes with construction and is not economy data.
 *
 * Land is the top-left strip (tx <= LAND_COLS). The water starts at tx = LAND_COLS + 1.
 */
export const LAND_COLS = 4;

/** Plank decks, inclusive tile ranges. The main pier leaves the shore, two jetties branch off. */
export const PIER_RECTS: readonly TileRect[] = [
  { tx0: 5, ty0: 10, tx1: 20, ty1: 12 },
  { tx0: 12, ty0: 13, tx1: 14, ty1: 24 },
  { tx0: 18, ty0: 13, tx1: 20, ty1: 22 },
];

export function isLandTile(tx: number, _ty: number): boolean {
  return tx <= LAND_COLS;
}

/**
 * Old Pier extensions (GDD 19.1), in build order: each one lengthens the main pier eastwards
 * by two tiles and adds the berth below it. Not walkable until built.
 */
export const PIER_EXTENSION_RECTS: readonly TileRect[] = [
  { tx0: 21, ty0: 10, tx1: 22, ty1: 12 },
  { tx0: 23, ty0: 10, tx1: 24, ty1: 12 },
  { tx0: 25, ty0: 10, tx1: 26, ty1: 12 },
];

function inRect(r: TileRect, tx: number, ty: number): boolean {
  return tx >= r.tx0 && tx <= r.tx1 && ty >= r.ty0 && ty <= r.ty1;
}

/** Deck of the starting pier. Extensions are added by `isDeckTileWith`. */
export function isDeckTile(tx: number, ty: number): boolean {
  return PIER_RECTS.some((r) => inRect(r, tx, ty));
}

/** Deck including the first `extensions` pier extensions. */
export function isDeckTileWith(extensions: number, tx: number, ty: number): boolean {
  return isDeckTile(tx, ty) || PIER_EXTENSION_RECTS.slice(0, Math.max(0, extensions)).some((r) => inRect(r, tx, ty));
}

export function rectTiles(r: TileRect): TilePoint[] {
  const tiles: TilePoint[] = [];
  for (let ty = r.ty0; ty <= r.ty1; ty++) {
    for (let tx = r.tx0; tx <= r.tx1; tx++) {
      tiles.push({ tx, ty });
    }
  }
  return tiles;
}

export function deckTiles(): TilePoint[] {
  const tiles: TilePoint[] = [];
  for (const r of PIER_RECTS) {
    for (let ty = r.ty0; ty <= r.ty1; ty++) {
      for (let tx = r.tx0; tx <= r.tx1; tx++) {
        tiles.push({ tx, ty });
      }
    }
  }
  return tiles;
}

export type DecorKind =
  | 'shed'
  | 'stall'
  | 'barrel'
  | 'crate'
  | 'fishCrate'
  | 'net'
  | 'coil'
  | 'lamp'
  | 'buoy'
  | 'rockLarge'
  | 'rockSmall'
  | 'dockBoard'
  | 'boatSmallRed'
  | 'boatSmallBlue'
  | 'boatSailRed'
  | 'boatSailGreen';

export interface DecorItem extends TilePoint {
  readonly kind: DecorKind;
}

export interface BerthDef extends TilePoint {
  /** Extra route points from the berth to the open sea, before joining `seaExit` at `joinAt`. */
  readonly lane?: readonly TilePoint[];
  readonly joinAt?: number;
}

export const HARBOR_LAYOUT: {
  /**
   * Berths on the Old Pier, in order (GDD 6.6): each owned boat moors at one. The first two
   * lie beside the west jetty, clear of the fishing spot; berths 3–5 come with the pier
   * extensions and lie below them, east of the east jetty.
   */
  readonly berths: readonly BerthDef[];
  /** Where boats leave and enter the harbor: out past the bottom-right corner (GDD 18.3). */
  readonly seaExit: readonly TilePoint[];
  /**
   * Where each berth's boat waits, fishing, between sailing out and sailing back (one per berth,
   * in berth order, so boats at sea never overlap). Open shallow water just past the end of
   * `seaExit`: since the open world (P13.1) that end is no longer off the map, so a boat on a
   * trip stays in the world instead of vanishing there.
   */
  readonly seaStations: readonly TilePoint[];
  /** Where the fish market's seller stands, behind the counter (GDD 7.3, 08). */
  readonly seller: TilePoint;
  readonly fishingSpot: TileRect;
  readonly decor: readonly DecorItem[];
} = {
  berths: [
    { tx: 15, ty: 20.6 },
    { tx: 15.2, ty: 23.2 },
    { tx: 21.8, ty: 13.9, lane: [{ tx: 22.4, ty: 22.5 }], joinAt: 1 },
    { tx: 23.8, ty: 13.9, lane: [{ tx: 24.2, ty: 22.5 }], joinAt: 1 },
    { tx: 25.8, ty: 13.9, lane: [{ tx: 26, ty: 22.5 }], joinAt: 1 },
  ],
  // Out between the jetties, then east along the open water to past the map edge.
  seaExit: [
    { tx: 16.4, ty: 26 },
    { tx: 26, ty: 27.4 },
    { tx: 38, ty: 27.6 },
  ],
  seaStations: [
    { tx: 39.5, ty: 27 },
    { tx: 41.3, ty: 28.6 },
    { tx: 43.1, ty: 27 },
    { tx: 44.9, ty: 28.6 },
    { tx: 46.7, ty: 27 },
  ],
  seller: { tx: 1.55, ty: 14 },
  /** Tappable water area. Keep decor out of it. */
  fishingSpot: { tx0: 15, ty0: 15, tx1: 17, ty1: 19 },
  decor: [
    // Land
    { kind: 'shed', tx: 2, ty: 6 },
    // Fish market at the pier head: counter on (2,13)–(2,14), seller behind it, crates around.
    { kind: 'stall', tx: 2, ty: 13 },
    { kind: 'fishCrate', tx: 3, ty: 15 },
    { kind: 'crate', tx: 1, ty: 12 },
    { kind: 'barrel', tx: 1, ty: 16 },
    { kind: 'rockLarge', tx: 1, ty: 1 },
    { kind: 'rockSmall', tx: 3, ty: 26 },
    // Pier deck
    { kind: 'barrel', tx: 6, ty: 10 },
    { kind: "barrel", tx: 7, ty: 10 },
    { kind: 'crate', tx: 9, ty: 10 },
    { kind: 'crate', tx: 10, ty: 12 },
    { kind: 'fishCrate', tx: 11, ty: 10 },
    { kind: 'lamp', tx: 8, ty: 12 },
    { kind: 'net', tx: 13, ty: 12 },
    { kind: 'lamp', tx: 13, ty: 19 },
    // Dock board at the berths: E here opens the fleet screen.
    { kind: 'dockBoard', tx: 14, ty: 21 },
    { kind: 'barrel', tx: 13, ty: 22 },
    { kind: 'coil', tx: 19, ty: 16 },
    // Water
    { kind: 'boatSailRed', tx: 7, ty: 18 },
    // Moored atmosphere boats and the big rock sit clear of the pier extensions and their lanes.
    { kind: 'boatSailGreen', tx: 31, ty: 21 },
    { kind: 'boatSmallBlue', tx: 29, ty: 8 },
    { kind: 'rockSmall', tx: 6, ty: 22 },
    { kind: 'rockLarge', tx: 30, ty: 15 },
    { kind: 'buoy', tx: 9, ty: 25 },
    { kind: 'buoy', tx: 22, ty: 26 },
    { kind: 'buoy', tx: 19, ty: 27 },
  ],
};

/** The route from a berth out to sea (after the berth itself). */
export function berthRoute(berth: BerthDef): TilePoint[] {
  return [...(berth.lane ?? []), ...HARBOR_LAYOUT.seaExit.slice(berth.joinAt ?? 0)];
}

/** The fishing station of the boat at berth `index` (berth order; unknown indices use the first). */
export function seaStation(index: number): TilePoint {
  return HARBOR_LAYOUT.seaStations[index] ?? HARBOR_LAYOUT.seaStations[0];
}

/** A trip's full route after the berth: out of the harbor, then on to the berth's station. */
export function tripRoute(berth: BerthDef, index: number): TilePoint[] {
  return [...berthRoute(berth), seaStation(index)];
}

/**
 * Small touches that appear as the harbor grows (GDD 17.5: the harbor should feel livelier
 * with each level). Lamps on the pier and buoys and boats on the water; none of them stands on
 * a plot, a berth lane or the fishing spot.
 */
export const LEVEL_DECOR: Readonly<Record<number, readonly DecorItem[]>> = {
  2: [
    { kind: 'lamp', tx: 16, ty: 10 },
    { kind: 'buoy', tx: 12, ty: 27 },
  ],
  3: [
    { kind: 'lamp', tx: 20, ty: 18 },
    { kind: 'boatSmallRed', tx: 8, ty: 28 },
    { kind: 'buoy', tx: 28, ty: 24 },
  ],
  4: [
    { kind: 'lamp', tx: 5, ty: 12 },
    { kind: 'crate', tx: 19, ty: 21 },
    { kind: 'fishCrate', tx: 20, ty: 21 },
  ],
  5: [
    { kind: 'lamp', tx: 18, ty: 22 },
    { kind: 'lamp', tx: 4, ty: 9 },
  ],
};
