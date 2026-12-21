import { BUILDINGS, PLOT_ACCEPTS, plotById, plotTiles, type BuildingId, type PlotDef } from '../data/buildings';
import { HARBOR_LAYOUT, LEVEL_DECOR } from '../data/harborLayout';
import { WORLD_TERRAIN } from '../data/world/harborTerrain';
import { INTERACTABLES } from '../data/interactions';
import { PLAYER } from '../data/player';
import type { TilePoint } from '../render/iso';
import { npcSolidTiles, solidTilesFrom, tileKey } from './CollisionSystem';
import { walkFrom } from '../world/reachability';

/**
 * Where a building may stand (GDD 9.1, AC-19). Pure TypeScript.
 *
 * Buildings go on hand-placed plots, and each plot takes only some kinds. On top of that,
 * every footprint is checked against the map, so a bad plot in the data is caught too:
 * inside the map, on land (never water or the pier), clear of objects and other buildings,
 * not on the player, and the harbor must stay walkable: from the spawn the player can still
 * reach every interactable and the fishing edge.
 */
export type PlacementFailure =
  | 'unknown-plot'
  | 'wrong-plot'
  | 'plot-occupied'
  | 'out-of-map'
  | 'on-water'
  | 'on-pier'
  | 'blocks-object'
  | 'overlaps-building'
  | 'blocks-path'
  | 'player-inside';

export const PLACEMENT_FAILURE_TR: Readonly<Record<PlacementFailure, string>> = {
  'unknown-plot': 'Böyle bir arsa yok.',
  'wrong-plot': 'Bu yapı bu arsaya kurulamaz.',
  'plot-occupied': 'Arsa dolu.',
  'out-of-map': 'Harita dışına yapı kurulamaz.',
  'on-water': 'Suya yapı kurulamaz.',
  'on-pier': 'İskelenin üstüne yapı kurulamaz.',
  'blocks-object': 'Bir nesneyi ya da etkileşim noktasını kapatıyor.',
  'overlaps-building': 'Başka bir yapıyla çakışıyor.',
  'blocks-path': 'Yolu kapatıyor: bazı yerlere artık yürünemez.',
  'player-inside': 'Arsanın üstünde duruyorsun; biraz kenara çekil.',
};

/** What the checks need to know about the harbor. Built from the layout by default. */
export interface PlacementWorld {
  /** The cell has authored terrain (not Unknown): it is on the map. */
  inMap(tx: number, ty: number): boolean;
  isLand(tx: number, ty: number): boolean;
  isDeck(tx: number, ty: number): boolean;
  /**
   * The central walkability rule for terrain (TerrainView.isWalkable, P13.3): rock and water
   * block, sand, grass and deck do not. Reachability uses only this, never its own reading of
   * land and deck.
   */
  isWalkable(tx: number, ty: number): boolean;
  /** Tiles blocked by decor. */
  readonly solid: ReadonlySet<string>;
  /** Tiles covered by buildings (built, ruined or under construction). */
  readonly buildingTiles: ReadonlySet<string>;
  /** Where reachability is measured from. */
  readonly start: TilePoint;
  /** Points the player must still be able to reach (within `reachRadius` tiles). */
  readonly mustReach: readonly TilePoint[];
  readonly reachRadius: number;
  /** Footprints may not come this close (tiles) to an interaction point. */
  readonly keepClearRadius: number;
}

/** The fishing edge: the west jetty deck beside the fishing water (GDD 5.2). */
const FISHING_EDGE: TilePoint = { tx: 14.5, ty: 17.5 };

export function harborPlacementWorld(buildingTiles: ReadonlySet<string> = new Set()): PlacementWorld {
  return {
    inMap: (tx, ty) => WORLD_TERRAIN.kindAt(tx, ty) !== 'Unknown',
    isLand: (tx, ty) => WORLD_TERRAIN.isLand(tx, ty),
    isDeck: (tx, ty) => WORLD_TERRAIN.kindAt(tx, ty) === 'Dock',
    isWalkable: (tx, ty) => WORLD_TERRAIN.isWalkable(tx, ty),
    // Level decor counts from the start, so a plot stays valid whatever the level.
    solid: new Set([...solidTilesFrom([...HARBOR_LAYOUT.decor, ...Object.values(LEVEL_DECOR).flat()]), ...npcSolidTiles()]),
    buildingTiles,
    start: PLAYER.spawn,
    mustReach: [...INTERACTABLES.map((i) => ({ tx: i.tx, ty: i.ty })), FISHING_EDGE],
    reachRadius: PLAYER.interactRadiusTiles,
    keepClearRadius: 1,
  };
}

/** The footprint checks, in order. Null when the footprint is fine. */
export function checkFootprint(tiles: readonly TilePoint[], world: PlacementWorld, player?: TilePoint): PlacementFailure | null {
  if (tiles.length === 0) {
    return 'unknown-plot';
  }
  for (const t of tiles) {
    if (!world.inMap(t.tx, t.ty)) return 'out-of-map';
  }
  for (const t of tiles) {
    if (world.isDeck(t.tx, t.ty)) return 'on-pier';
    if (!world.isLand(t.tx, t.ty)) return 'on-water';
  }
  for (const t of tiles) {
    if (world.buildingTiles.has(tileKey(t.tx, t.ty))) return 'overlaps-building';
  }
  for (const t of tiles) {
    if (world.solid.has(tileKey(t.tx, t.ty))) return 'blocks-object';
    const centre = { tx: t.tx + 0.5, ty: t.ty + 0.5 };
    if (world.mustReach.some((p) => Math.hypot(p.tx - centre.tx, p.ty - centre.ty) < world.keepClearRadius)) {
      return 'blocks-object';
    }
  }
  if (player && feetTouch(player, tiles)) {
    return 'player-inside';
  }
  const blocked = new Set([...world.buildingTiles, ...tiles.map((t) => tileKey(t.tx, t.ty))]);
  if (!allReachable(world, blocked)) {
    return 'blocks-path';
  }
  return null;
}

/** Whether `buildingId` may be placed on `plotId`, given which plots are taken. */
export function checkPlot(
  buildingId: BuildingId,
  plotId: string,
  occupied: ReadonlyMap<string, BuildingId>,
  world: PlacementWorld,
  player?: TilePoint,
): PlacementFailure | null {
  const plot = plotById(plotId);
  if (!plot) return 'unknown-plot';
  const kind = BUILDINGS[buildingId].plotKind;
  if (kind === null || plot.kind !== kind || !PLOT_ACCEPTS[plot.kind].includes(buildingId)) return 'wrong-plot';
  if (occupied.has(plotId)) return 'plot-occupied';
  return checkFootprint(plotTiles(plot), world, player);
}

/** Plots of the right kind for a building, in data order. */
export function candidatePlots(buildingId: BuildingId, plots: readonly PlotDef[]): PlotDef[] {
  const kind = BUILDINGS[buildingId].plotKind;
  return plots.filter((p) => p.kind === kind && PLOT_ACCEPTS[p.kind].includes(buildingId));
}

/** The player's feet box (see CollisionSystem) touches one of the tiles. */
function feetTouch(player: TilePoint, tiles: readonly TilePoint[]): boolean {
  const r = PLAYER.feetRadiusTiles;
  const keys = new Set(tiles.map((t) => tileKey(t.tx, t.ty)));
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      if (keys.has(tileKey(Math.floor(player.tx + sx * r), Math.floor(player.ty + sy * r)))) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Every must-reach point has a walkable tile in range that connects to the start. The walk is the
 * shared one (world/reachability.ts) over the central terrain rule minus decor and buildings, and
 * it stops as soon as every point is reached, so a big mainland costs no more than the harbor.
 */
function allReachable(world: PlacementWorld, blocked: ReadonlySet<string>): boolean {
  const walkable = (tx: number, ty: number): boolean =>
    world.isWalkable(tx, ty) && !world.solid.has(tileKey(tx, ty)) && !blocked.has(tileKey(tx, ty));

  const left = new Set(world.mustReach.keys());
  const r2 = world.reachRadius * world.reachRadius;
  walkFrom(world.start, walkable, (x, y) => {
    for (const k of left) {
      const p = world.mustReach[k];
      const dx = x + 0.5 - p.tx;
      const dy = y + 0.5 - p.ty;
      if (dx * dx + dy * dy <= r2) left.delete(k);
    }
    return left.size === 0;
  });
  return left.size === 0;
}
