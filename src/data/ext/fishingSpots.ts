import { HARBOR_LAYOUT } from '../harborLayout';
import { LEGENDARY_CHANCE_PER_SUCCESS } from '../fishing';
import type { Depth, HomeRegion } from './species';

/**
 * Rod fishing spots (GDD 21 §21.3). A cast is valid when the feet stand on a deck tile (or, for a
 * cove, on the shore next to it), the bobber lands on water, and the water is inside one of the
 * spot's rectangles. The Last Harbor pier keeps the exact original rectangle and the zone 1 table.
 *
 * Weights are relative within a spot. Conditions (time, season, rain, rod) come from
 * data/ext/species.ts and remove a species from the table while they are not met.
 */
export interface Rect {
  readonly tx0: number;
  readonly ty0: number;
  readonly tx1: number;
  readonly ty1: number;
}

export interface SpotDef {
  readonly id: string;
  readonly nameTr: string;
  readonly nameEn: string;
  readonly region: HomeRegion;
  readonly depth: Depth;
  readonly water: readonly Rect[];
  /** 'deck': cast from Dock terrain; 'shore': cast from any walkable tile (coves). */
  readonly from: 'deck' | 'shore';
  /** Lowest rod tier allowed to cast here. */
  readonly minRod: 0 | 1 | 2 | 3;
  /** Discovered cove POI that opens this spot; null = always open (if reachable). */
  readonly needsPoi: string | null;
  readonly table: Readonly<Record<string, number>>;
  /** Legendary of the spot: rolled first on a success when its conditions hold. */
  readonly legendary: { readonly speciesId: string; readonly chance: number } | null;
}

const LH = HARBOR_LAYOUT.fishingSpot;

export const FISHING_SPOTS: readonly SpotDef[] = [
  {
    id: 'lh-pier',
    nameTr: 'Last Harbor İskelesi',
    nameEn: 'Last Harbor Pier',
    region: 'A',
    depth: 'shallow',
    water: [{ tx0: LH.tx0, ty0: LH.ty0, tx1: LH.tx1, ty1: LH.ty1 }],
    from: 'deck',
    minRod: 0,
    needsPoi: null,
    // Zone 1 weights exactly (GDD 13.2), plus three conditional regulars at small weights.
    table: { anchovy: 30, sardine: 30, 'horse-mackerel': 25, 'red-mullet': 10, 'blue-crab': 4, 'golden-goby': 1, garfish: 3, scorpionfish: 2, cuttlefish: 2 },
    legendary: { speciesId: 'old-gray', chance: LEGENDARY_CHANCE_PER_SUCCESS },
  },
  {
    id: 'lh-outer',
    nameTr: 'Dış Mendirek',
    nameEn: 'Outer Breakwater',
    region: 'A',
    depth: 'deep',
    water: [
      { tx0: 21, ty0: 8, tx1: 23, ty1: 24 },
      { tx0: 8, ty0: 7, tx1: 23, ty1: 9 },
    ],
    from: 'deck',
    minRod: 1,
    needsPoi: null,
    table: { mackerel: 30, 'horse-mackerel': 15, 'sea-bream': 18, 'sea-bass': 12, octopus: 6, lobster: 5, conger: 4, 'moonscale-snapper': 2 },
    legendary: null,
  },
  {
    id: 'sandpiper',
    nameTr: 'Sandpiper İskelesi',
    nameEn: 'Sandpiper Jetty',
    region: 'B',
    depth: 'shallow',
    water: [{ tx0: 77, ty0: 66, tx1: 86, ty1: 72 }],
    from: 'deck',
    minRod: 0,
    needsPoi: null,
    table: { 'sand-smelt': 28, 'striped-bream': 22, cockle: 14, sole: 12, bonito: 8, bluefish: 6, parrotfish: 5, 'sea-turtle-carp': 2 },
    legendary: { speciesId: 'glass-ray', chance: 0.003 },
  },
  {
    id: 'crowhead',
    nameTr: 'Crowhead Basamakları',
    nameEn: 'Crowhead Steps',
    region: 'C',
    depth: 'deep',
    water: [{ tx0: 78, ty0: -43, tx1: 83, ty1: -36 }],
    from: 'deck',
    minRod: 0,
    needsPoi: null,
    table: { cod: 26, pollock: 26, 'spider-crab': 12, wolffish: 10, monkfish: 6, halibut: 3, swordfish: 2 },
    legendary: { speciesId: 'iron-jaw', chance: 0.003 },
  },
  {
    id: 'saltmere',
    nameTr: 'Saltmere Rıhtımı',
    nameEn: 'Saltmere Quay',
    region: 'D',
    depth: 'shallow',
    water: [
      { tx0: 18, ty0: 132, tx1: 22, ty1: 149 },
      { tx0: 13, ty0: 142, tx1: 13, ty1: 145 },
      { tx0: 14, ty0: 147, tx1: 19, ty1: 149 },
    ],
    from: 'deck',
    minRod: 0,
    needsPoi: null,
    table: { 'grey-mullet': 26, flounder: 20, shrimp: 20, eel: 12, sturgeon: 3, 'bluefin-tuna': 2 },
    legendary: { speciesId: 'salt-king', chance: 0.003 },
  },
];

/** Cove spots are created from the cove POIs (data/ext/pois.ts) with these tables. */
export const COVE_TABLES: Readonly<Record<HomeRegion, Readonly<Record<string, number>>>> = {
  A: { 'red-mullet': 20, 'golden-goby': 6, scorpionfish: 18, conger: 6, 'blue-crab': 20, cuttlefish: 20 },
  B: { parrotfish: 14, sole: 20, cockle: 30, 'striped-bream': 26, 'sea-turtle-carp': 4 },
  C: { 'spider-crab': 26, wolffish: 22, monkfish: 12, cod: 30, halibut: 4 },
  D: { eel: 30, flounder: 26, shrimp: 26, sturgeon: 6 },
};

export function inRects(rects: readonly Rect[], tx: number, ty: number): boolean {
  return rects.some((r) => tx >= r.tx0 && tx <= r.tx1 && ty >= r.ty0 && ty <= r.ty1);
}
