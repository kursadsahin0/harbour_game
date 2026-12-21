import { sceneBoundsOf, type SceneRect, type TileRect } from '../../render/iso';
import { SCENE_HEADROOM } from '../../world/worldGrid';

/**
 * The five regions of the open world (P13.0 §3–§4, P13.3), as plain data. Positions are world
 * tiles; the Last Harbor keeps (0, 0)..(35, 29). Names are the working names from P13.0 (D-P13-15
 * is still open) and are not shown in the game: there is no region UI in P13.3.
 *
 * Direction words follow the P13.0 sketch: "north" is towards -ty, "south" towards +ty, the
 * mainland lies west (-tx) and the open sea east (+tx). Regions never overlap; open sea between
 * them is left for future boat routes.
 */
export type RegionId = 'A' | 'B' | 'C' | 'D' | 'E';

export interface SubZone {
  readonly id: string;
  readonly name: string;
  readonly rect: TileRect;
}

export interface WorldRegion {
  readonly id: RegionId;
  readonly name: string;
  /** What the region is for (design intent; no gameplay in P13.3). */
  readonly purpose: string;
  /** Inclusive tile rectangle the region's land and shallows lie in. */
  readonly rect: TileRect;
  /** Fishing zone of the GDD that the region is the physical home of, if any. */
  readonly zone: string | null;
  readonly subzones: readonly SubZone[];
}

export const REGIONS: readonly WorldRegion[] = [
  {
    id: 'A',
    name: 'Last Harbor & Grey Coast',
    purpose: 'Start harbor and its walkable mainland: harbor village, East Shore, Deep Water Quay, Industry Cape',
    rect: { tx0: -64, ty0: -64, tx1: 47, ty1: 75 },
    zone: 'z1',
    subzones: [
      { id: 'harbor', name: 'Last Harbor', rect: { tx0: 0, ty0: 0, tx1: 35, ty1: 29 } },
      { id: 'village', name: 'Harbor Village', rect: { tx0: -20, ty0: 0, tx1: -1, ty1: 29 } },
      { id: 'eastShore', name: 'East Shore', rect: { tx0: -8, ty0: -28, tx1: 6, ty1: -1 } },
      { id: 'deepQuay', name: 'Deep Water Quay', rect: { tx0: -6, ty0: 32, tx1: 8, ty1: 50 } },
    ],
  },
  {
    id: 'B',
    name: 'Sandpiper Islands',
    purpose: 'Z2 Coastal Reef islands: the village island, a coral islet and a turtle beach',
    rect: { tx0: 56, ty0: 56, tx1: 120, ty1: 118 },
    zone: 'z2',
    subzones: [],
  },
  {
    id: 'C',
    name: 'Grey Wind Rocks',
    purpose: 'Rocky northern islands around Crowhead; the far north is the locked Z5 water',
    rect: { tx0: 64, ty0: -64, tx1: 160, ty1: -12 },
    zone: 'z3',
    subzones: [{ id: 'z5North', name: 'Northern Ice Waters (Z5, locked)', rect: { tx0: 104, ty0: -64, tx1: 160, ty1: -52 } }],
  },
  {
    id: 'D',
    name: 'Saltmere',
    purpose: 'Planned trade port on the southern mainland coast (no trade in P13)',
    rect: { tx0: -64, ty0: 100, tx1: 40, ty1: 191 },
    zone: null,
    subzones: [],
  },
  {
    id: 'E',
    name: 'Far Waters',
    purpose: 'Z4 far islands behind the deep trench, opened later',
    rect: { tx0: 140, ty0: 76, tx1: 191, ty1: 150 },
    zone: 'z4',
    subzones: [],
  },
];

export function regionById(id: RegionId): WorldRegion {
  const r = REGIONS.find((x) => x.id === id);
  if (!r) throw new Error(`unknown region ${id}`);
  return r;
}

/**
 * The area the camera may show while the player is on foot (P13.3): region A, the Last Harbor
 * and the mainland around it. Other regions are reached by boat (P13.4+); the camera does not
 * wander there yet.
 */
export const PLAY_AREA_SCENE_BOUNDS: SceneRect = sceneBoundsOf(REGIONS[0].rect, SCENE_HEADROOM);

/** How an island's land is made up, from rim to centre. */
export type IslandStyle =
  /** Sand rim, meadow inside. */
  | 'meadow'
  /** All beach. */
  | 'beach'
  /** Sand with reef rocks along the rim (coral islet). */
  | 'reef'
  /** Cliff rim with one landing beach, meadow plateau inside (walkable). */
  | 'highland'
  /** Bare rock: no walkable ground. */
  | 'rock';

/** One island (or islet) as a noisy, rotated ellipse. */
export interface IslandDef {
  readonly id: string;
  readonly name: string;
  readonly region: RegionId;
  readonly tx: number;
  readonly ty: number;
  /** Radii in tiles along the island's own axes. */
  readonly rx: number;
  readonly ry: number;
  /** Rotation of the axes, radians. */
  readonly angle: number;
  /** How ragged the coast is (0 = clean ellipse). */
  readonly rough: number;
  readonly style: IslandStyle;
  /** Shallow water ring width in tiles. */
  readonly shallows: number;
  /** For 'highland': direction (radians, tile space) of the landing beach. */
  readonly landing?: number;
}

/**
 * Island centres follow P13.0 §4 (allowed to move up to 10 tiles in the blockout). Sizes are the
 * table's walkable sizes as ellipse diameters.
 */
export const ISLANDS: readonly IslandDef[] = [
  // B: Sandpiper Islands (Z2).
  { id: 'sandpiper', name: 'Sandpiper Village Isle', region: 'B', tx: 85, ty: 85, rx: 14, ry: 11, angle: 0.35, rough: 0.16, style: 'meadow', shallows: 5 },
  { id: 'coral', name: 'Coral Islet', region: 'B', tx: 102, ty: 69, rx: 5, ry: 4, angle: -0.4, rough: 0.2, style: 'reef', shallows: 7 },
  { id: 'turtle', name: 'Turtle Beach', region: 'B', tx: 70, ty: 102, rx: 4.5, ry: 3.5, angle: 0.8, rough: 0.12, style: 'beach', shallows: 4 },
  // C: Grey Wind Rocks (Z3, Z5 to the north).
  { id: 'crowhead', name: 'Crowhead', region: 'C', tx: 95, ty: -40, rx: 10, ry: 8, angle: -0.25, rough: 0.2, style: 'highland', shallows: 3, landing: Math.PI * 0.85 },
  { id: 'rock1', name: 'Seal Rock', region: 'C', tx: 114, ty: -29, rx: 3, ry: 2, angle: 0.5, rough: 0.25, style: 'rock', shallows: 2 },
  { id: 'rock2', name: 'Buoy Line Rock', region: 'C', tx: 122, ty: -41, rx: 4, ry: 3, angle: -0.6, rough: 0.25, style: 'rock', shallows: 2 },
  { id: 'rock3', name: 'Grey Stack', region: 'C', tx: 132, ty: -33, rx: 2.5, ry: 2, angle: 0.2, rough: 0.2, style: 'rock', shallows: 2 },
  { id: 'rock4', name: 'North Teeth', region: 'C', tx: 118, ty: -55, rx: 2.5, ry: 2.5, angle: 0, rough: 0.25, style: 'rock', shallows: 2 },
  { id: 'rock5', name: 'Old Light Rock', region: 'C', tx: 130, ty: -51, rx: 3, ry: 2.5, angle: 1.1, rough: 0.25, style: 'rock', shallows: 2 },
  { id: 'ice1', name: 'Ice Rock West', region: 'C', tx: 145, ty: -58, rx: 2.5, ry: 2, angle: 0.3, rough: 0.25, style: 'rock', shallows: 2 },
  { id: 'ice2', name: 'Ice Rock East', region: 'C', tx: 154, ty: -57, rx: 2, ry: 2, angle: 0, rough: 0.25, style: 'rock', shallows: 2 },
  // E: Far Waters (Z4).
  { id: 'misty', name: 'Misty Isle', region: 'E', tx: 165, ty: 95, rx: 9, ry: 7, angle: 0.5, rough: 0.18, style: 'meadow', shallows: 4 },
  { id: 'bell', name: 'Sunken Bell Isle', region: 'E', tx: 180, ty: 120, rx: 5, ry: 4, angle: -0.3, rough: 0.2, style: 'reef', shallows: 3 },
];

/**
 * The mainland coast: the last land column (tx) for a given row (ty), as control points that are
 * joined smoothly. Between ty -8 and 37 it is exactly the harbor's shore (tx 4) so the Last Harbor
 * sits on the mainland unchanged. Bulges: East Shore (north), Deep Water Quay and Industry Cape
 * (south of the harbor), the Saltmere coast further south.
 */
export const COAST_POINTS: ReadonlyArray<readonly [ty: number, tx: number]> = [
  [-64, -14],
  [-52, -8],
  [-40, -2],
  [-30, 6],
  [-16, 7],
  [-8, 4],
  [37, 4],
  [44, 8],
  [52, 8],
  [57, 6],
  [63, 13],
  [69, 13],
  [76, 4],
  [88, -8],
  [100, -2],
  [114, 8],
  [128, 14],
  [150, 14],
  [162, 8],
  [176, -2],
  [191, -12],
];

/**
 * Rows of the mainland that have walkable ground behind the beach, and how far inland it goes
 * (tx of the rocky ridge). Outside these spans the coast is cliff all the way to the sea, so the
 * harbor coast (A) and Saltmere (D) are not joined on foot (P13.0 D-P13-13: no land road).
 */
export interface WalkSpan {
  readonly region: RegionId;
  readonly ty0: number;
  readonly ty1: number;
  /** Inland edge of the walkable ground (rock beyond). */
  readonly ridgeTx: number;
  /** Rows over which the walkable ground narrows to the coast at each end. */
  readonly taper: number;
}

export const WALK_SPANS: readonly WalkSpan[] = [
  { region: 'A', ty0: -46, ty1: 74, ridgeTx: -26, taper: 10 },
  { region: 'D', ty0: 104, ty1: 178, ridgeTx: -28, taper: 10 },
];

/** Rocky outcrops on the mainland and offshore stacks: landmarks and navigation hazards. */
export const ROCK_SPOTS: ReadonlyArray<{ readonly tx: number; readonly ty: number; readonly r: number }> = [
  { tx: -5, ty: -35, r: 3 }, // lighthouse rock at the north end of East Shore
  { tx: -17, ty: 15, r: 2.5 }, // pine hill above the village
  { tx: 9, ty: 47, r: 2 }, // Deep Water Quay point
  { tx: 13, ty: 67, r: 2.5 }, // Industry Cape tip
  { tx: 21, ty: -21, r: 1.5 }, // stack off East Shore
  { tx: 19, ty: 55, r: 1.5 }, // stack off the cape
  { tx: -12, ty: 128, r: 3 }, // Saltmere hill
  { tx: 15, ty: 158, r: 2 }, // Saltmere south point
  { tx: 24, ty: 122, r: 1.5 }, // stack off Saltmere
];

/**
 * The harbor shallows (Z1 "Liman Sığlığı"): an oval of shallow water around the harbor, wider
 * than the 36 x 30 map so the harbor water never borders deep sea.
 */
export const HARBOR_SHALLOWS = { tx: 20, ty: 15, rx: 34, ry: 30 } as const;
