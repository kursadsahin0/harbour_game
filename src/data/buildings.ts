import type { TilePoint } from '../render/iso';

/**
 * Harbor buildings and build plots, from docs/game-design/07-harbor-construction.md (9, 19.1)
 * and 10-quests-and-progression.md (17.3). Tuning v0.1: change numbers here, never in the systems.
 *
 * Placement is plot based (GDD 9.1): the map has hand-placed plots, and each plot takes only
 * some building types (shore: warehouse or net workshop; square: notice board; rock: lighthouse).
 * There is no free grid placement in the MVP.
 */

export type BuildingId =
  | 'pier'
  | 'stall'
  | 'warehouse'
  | 'noticeBoard'
  | 'netWorkshop'
  | 'lighthouse'
  // P15 village buildings (GDD 21 §21.9).
  | 'shack'
  | 'harborOffice'
  | 'craftWorkshop'
  | 'processingPlant'
  | 'tradeHouse';

export type PlotKind = 'shore' | 'square' | 'rock' | 'pierHead' | 'village';

export interface BuildingLevelDef {
  /** The level this step builds (1 = first build or repair). */
  readonly level: number;
  /** Coins. 0 means free. */
  readonly price: number;
  readonly unlockHarborLevel: number;
  /** Real-time build duration (GDD 9.2). */
  readonly buildSeconds: number;
  /** Upkeep per day (GDD 7.5). Shown only: there is no day cycle yet. */
  readonly upkeepPerDay: number;
  /** What this level does, for the UI. */
  readonly effectTr: string;
  /** Built through a quest instead of coins (GDD 19.1: notice board). */
  readonly viaQuest?: boolean;
  /** P15: crafted items this step also uses (GDD 21 §21.9, D-P15-05). */
  readonly items?: Readonly<Record<string, number>>;
}

export interface BuildingDef {
  readonly id: BuildingId;
  readonly nameTr: string;
  /** Plot kind it stands on, or null when it is built in place (pier extensions). */
  readonly plotKind: PlotKind | null;
  /** Level at the start of the game. 0 = not built (or ruined, see `ruinedAtStart`). */
  readonly startLevel: number;
  /** Starts as a ruin on its plot and is restored (GDD 9.3). */
  readonly ruinedAtStart?: boolean;
  /** Plot the building starts on (ready-built or ruined). */
  readonly startPlot?: string;
  /** Levels after the start level, in order. */
  readonly levels: readonly BuildingLevelDef[];
}

/**
 * Build times (GDD 9.2): level 1 buildings 10 s, level 2 upgrades 30 s, level 3 and the
 * lighthouse 60 s. Pier extensions follow the same steps: extension 1/2/3 → 10/30/60 s.
 */
export const BUILD_SECONDS = { level1: 10, level2: 30, level3: 60, lighthouse: 60 } as const;

/** At most one construction at a time (GDD 9.2, AC-19). */
export const MAX_ACTIVE_SITES = 1;

export const BUILDINGS: Readonly<Record<BuildingId, BuildingDef>> = {
  // Old Pier: 2 berths, each extension +1 berth, max 5 (GDD 19.1).
  pier: {
    id: 'pier',
    nameTr: 'Eski İskele',
    plotKind: null,
    startLevel: 0,
    levels: [
      { level: 1, price: 500, unlockHarborLevel: 2, buildSeconds: BUILD_SECONDS.level1, upkeepPerDay: 0, effectTr: '+1 yanaşma yeri (3)' },
      { level: 2, price: 1500, unlockHarborLevel: 3, buildSeconds: BUILD_SECONDS.level2, upkeepPerDay: 0, effectTr: '+1 yanaşma yeri (4)' },
      { level: 3, price: 4000, unlockHarborLevel: 4, buildSeconds: BUILD_SECONDS.level3, upkeepPerDay: 0, effectTr: '+1 yanaşma yeri (5)' },
    ],
  },
  // Fish Stall: works from the start in this build (P06); upgrades raise its daily capacity.
  stall: {
    id: 'stall',
    nameTr: 'Balık Tezgâhı',
    plotKind: 'pierHead',
    startLevel: 1,
    startPlot: 'p_stall',
    levels: [
      { level: 2, price: 1200, unlockHarborLevel: 3, buildSeconds: BUILD_SECONDS.level2, upkeepPerDay: 10, effectTr: 'Kapasite 135 birim/gün' },
      { level: 3, price: 4000, unlockHarborLevel: 4, buildSeconds: BUILD_SECONDS.level3, upkeepPerDay: 20, effectTr: 'Kapasite 215 birim/gün' },
    ],
  },
  // Warehouse: depot total 60 → 210 / 460 / 960 units (GDD 19.1, 14).
  warehouse: {
    id: 'warehouse',
    nameTr: 'Depo',
    plotKind: 'shore',
    startLevel: 0,
    levels: [
      { level: 1, price: 800, unlockHarborLevel: 2, buildSeconds: BUILD_SECONDS.level1, upkeepPerDay: 10, effectTr: 'Depo +150 (toplam 210 birim)' },
      { level: 2, price: 2500, unlockHarborLevel: 3, buildSeconds: BUILD_SECONDS.level2, upkeepPerDay: 20, effectTr: 'Depo +400 (toplam 460 birim)' },
      { level: 3, price: 7000, unlockHarborLevel: 4, buildSeconds: BUILD_SECONDS.level3, upkeepPerDay: 40, effectTr: 'Depo +900 (toplam 960 birim)' },
    ],
  },
  // Notice Board: free, repaired through a story quest (GDD 16.3 step 9); opens the order board.
  noticeBoard: {
    id: 'noticeBoard',
    nameTr: 'İlan Panosu',
    plotKind: 'square',
    startLevel: 0,
    ruinedAtStart: true,
    startPlot: 'p_square',
    levels: [
      { level: 1, price: 0, unlockHarborLevel: 3, buildSeconds: BUILD_SECONDS.level1, upkeepPerDay: 0, effectTr: 'Sipariş Panosu', viaQuest: true },
    ],
  },
  // Net Workshop: opens the boats' net upgrades (GDD 19.1, 15).
  netWorkshop: {
    id: 'netWorkshop',
    nameTr: 'Ağ Atölyesi',
    plotKind: 'shore',
    startLevel: 0,
    levels: [
      { level: 1, price: 1500, unlockHarborLevel: 4, buildSeconds: BUILD_SECONDS.level1, upkeepPerDay: 15, effectTr: 'Ağ yükseltmesi Sv.1 · Ağ Takımı üretimi' },
      { level: 2, price: 3000, unlockHarborLevel: 4, buildSeconds: BUILD_SECONDS.level2, upkeepPerDay: 25, effectTr: 'Ağ yükseltmesi Sv.2' },
      { level: 3, price: 5000, unlockHarborLevel: 5, buildSeconds: BUILD_SECONDS.level3, upkeepPerDay: 35, effectTr: 'Ağ yükseltmesi Sv.3' },
    ],
  },
  // Lighthouse: restoration is the MVP finale; restored, it multiplies rarity by 1.10 (GDD 13.3).
  lighthouse: {
    id: 'lighthouse',
    nameTr: 'Deniz Feneri',
    plotKind: 'rock',
    startLevel: 0,
    ruinedAtStart: true,
    startPlot: 'p_rock',
    levels: [
      { level: 1, price: 10000, unlockHarborLevel: 4, buildSeconds: BUILD_SECONDS.lighthouse, upkeepPerDay: 30, effectTr: 'Nadirlik ×1.10 · MVP finali' },
    ],
  },
  // ── P15 village buildings (GDD 21 §21.9) ──
  shack: {
    id: 'shack',
    nameTr: 'Baraka',
    plotKind: 'village',
    startLevel: 0,
    levels: [
      { level: 1, price: 300, unlockHarborLevel: 1, buildSeconds: BUILD_SECONDS.level1, upkeepPerDay: 0, effectTr: 'Çalışan kapasitesi 2' },
      { level: 2, price: 900, unlockHarborLevel: 3, buildSeconds: BUILD_SECONDS.level2, upkeepPerDay: 5, effectTr: 'Çalışan kapasitesi 4' },
      { level: 3, price: 2000, unlockHarborLevel: 4, buildSeconds: BUILD_SECONDS.level3, upkeepPerDay: 10, effectTr: 'Çalışan kapasitesi 6', items: { timber: 10 } },
    ],
  },
  harborOffice: {
    id: 'harborOffice',
    nameTr: 'Liman Ofisi',
    plotKind: 'village',
    startLevel: 0,
    levels: [
      { level: 1, price: 600, unlockHarborLevel: 2, buildSeconds: BUILD_SECONDS.level1, upkeepPerDay: 5, effectTr: 'İşe alım · olta dükkânı' },
      { level: 2, price: 1800, unlockHarborLevel: 3, buildSeconds: BUILD_SECONDS.level2, upkeepPerDay: 10, effectTr: '4 aday · usta adaylar', items: { cloth: 4, timber: 6 } },
    ],
  },
  craftWorkshop: {
    id: 'craftWorkshop',
    nameTr: 'Zanaat Atölyesi',
    plotKind: 'village',
    startLevel: 0,
    levels: [
      { level: 1, price: 800, unlockHarborLevel: 2, buildSeconds: BUILD_SECONDS.level1, upkeepPerDay: 5, effectTr: 'Üretim · 1 kuyruk yuvası' },
      { level: 2, price: 2500, unlockHarborLevel: 4, buildSeconds: BUILD_SECONDS.level2, upkeepPerDay: 10, effectTr: 'Üretim · 2 kuyruk yuvası', items: { metalScrap: 8, timber: 8 } },
    ],
  },
  processingPlant: {
    id: 'processingPlant',
    nameTr: 'Balık İşleme Tesisi',
    plotKind: 'village',
    startLevel: 0,
    levels: [
      { level: 1, price: 1500, unlockHarborLevel: 3, buildSeconds: BUILD_SECONDS.level1, upkeepPerDay: 10, effectTr: 'Temizleme, fileto, kurutma, tuzlama' },
      { level: 2, price: 4000, unlockHarborLevel: 4, buildSeconds: BUILD_SECONDS.level2, upkeepPerDay: 20, effectTr: 'Tütsü ve konserve · 2 yuva', items: { barrel: 4, tin: 10 } },
    ],
  },
  tradeHouse: {
    id: 'tradeHouse',
    nameTr: 'Ticaret Merkezi',
    plotKind: 'village',
    startLevel: 0,
    levels: [
      { level: 1, price: 2000, unlockHarborLevel: 3, buildSeconds: BUILD_SECONDS.level1, upkeepPerDay: 10, effectTr: 'Liman ücreti %3 · sözleşme · kargo +40' },
      { level: 2, price: 5000, unlockHarborLevel: 5, buildSeconds: BUILD_SECONDS.level2, upkeepPerDay: 20, effectTr: 'Liman ücreti %1 · günde 2 sözleşme', items: { iceChest: 2, rope: 10 } },
    ],
  },
};

/** Order of the cards on the harbor screen. */
export const BUILDING_ORDER: readonly BuildingId[] = [
  'pier',
  'stall',
  'warehouse',
  'noticeBoard',
  'netWorkshop',
  'lighthouse',
  'shack',
  'harborOffice',
  'craftWorkshop',
  'processingPlant',
  'tradeHouse',
];

/** The buildings P15 added: an old (v3) save has no level for them, the v4 migration adds 0. */
export const P15_BUILDINGS: readonly BuildingId[] = ['shack', 'harborOffice', 'craftWorkshop', 'processingPlant', 'tradeHouse'];

/** Rarity multiplier of the restored lighthouse (GDD 13.3, 19.1). */
export const LIGHTHOUSE_RARITY_MULTIPLIER = 1.1;

/** Berths of the Old Pier before any extension (GDD 6.6, 19.1). */
export const PIER_BASE_BERTHS = 2;
export const PIER_MAX_BERTHS = 5;

// ── Build plots ────────────────────────────────────────────────────────────────

export interface PlotDef {
  readonly id: string;
  readonly kind: PlotKind;
  readonly nameTr: string;
  /** Top tile of the footprint (smallest tx and ty). */
  readonly anchor: TilePoint;
  /** Footprint size in tiles. */
  readonly w: number;
  readonly h: number;
}

/** Which buildings each plot kind takes (GDD 9.1). */
export const PLOT_ACCEPTS: Readonly<Record<PlotKind, readonly BuildingId[]>> = {
  shore: ['warehouse', 'netWorkshop'],
  square: ['noticeBoard'],
  rock: ['lighthouse'],
  pierHead: ['stall'],
  village: ['shack', 'harborOffice', 'craftWorkshop', 'processingPlant', 'tradeHouse'],
};

/**
 * Plots on the shore strip (land is tx 0–4). Every footprint keeps column tx = 4 and the
 * columns tx = 0–1 free, so the shore path from the depot to the market and beyond stays open.
 */
export const PLOTS: readonly PlotDef[] = [
  { id: 'p_rock', kind: 'rock', nameTr: 'Kayalık', anchor: { tx: 2, ty: 2 }, w: 2, h: 2 },
  { id: 'p_square', kind: 'square', nameTr: 'Meydan', anchor: { tx: 2, ty: 10 }, w: 1, h: 1 },
  { id: 'p_stall', kind: 'pierHead', nameTr: 'İskele başı', anchor: { tx: 1, ty: 13 }, w: 2, h: 2 },
  { id: 'p_shore_a', kind: 'shore', nameTr: 'Kıyı arsası A', anchor: { tx: 2, ty: 18 }, w: 2, h: 2 },
  { id: 'p_shore_b', kind: 'shore', nameTr: 'Kıyı arsası B', anchor: { tx: 2, ty: 22 }, w: 2, h: 2 },
  // P15: village plots west of the shore path (GDD 21 §21.9). Checked by BuildingPlacement tests.
  { id: 'p_village_1', kind: 'village', nameTr: 'Köy arsası 1', anchor: { tx: -7, ty: 3 }, w: 2, h: 2 },
  { id: 'p_village_2', kind: 'village', nameTr: 'Köy arsası 2', anchor: { tx: -7, ty: 7 }, w: 2, h: 2 },
  { id: 'p_village_3', kind: 'village', nameTr: 'Köy arsası 3', anchor: { tx: -7, ty: 20 }, w: 2, h: 2 },
  { id: 'p_village_4', kind: 'village', nameTr: 'Köy arsası 4', anchor: { tx: -7, ty: 24 }, w: 2, h: 2 },
  { id: 'p_village_5', kind: 'village', nameTr: 'Köy arsası 5', anchor: { tx: -11, ty: 20 }, w: 2, h: 2 },
  { id: 'p_village_6', kind: 'village', nameTr: 'Köy arsası 6', anchor: { tx: -11, ty: 24 }, w: 2, h: 2 },
];

export function plotById(id: string): PlotDef | undefined {
  return PLOTS.find((p) => p.id === id);
}

/** Tiles a plot covers. */
export function plotTiles(plot: PlotDef): TilePoint[] {
  const tiles: TilePoint[] = [];
  for (let dy = 0; dy < plot.h; dy++) {
    for (let dx = 0; dx < plot.w; dx++) {
      tiles.push({ tx: plot.anchor.tx + dx, ty: plot.anchor.ty + dy });
    }
  }
  return tiles;
}

/** The highest level a building can reach in the MVP. */
export function maxLevelOf(id: BuildingId): number {
  const def = BUILDINGS[id];
  return def.levels.length > 0 ? def.levels[def.levels.length - 1].level : def.startLevel;
}

/** The step that builds `level`, if there is one. */
export function levelDef(id: BuildingId, level: number): BuildingLevelDef | undefined {
  return BUILDINGS[id].levels.find((l) => l.level === level);
}
