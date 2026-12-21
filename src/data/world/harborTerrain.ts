import { HARBOR_REGION } from '../../world/worldGrid';
import { TerrainMap } from '../../world/terrain';
import { paintGeography, WORLD_SEED } from '../../world/geography';
import { reachMask, type CellTest } from '../../world/reachability';
import { cellIndex } from '../../world/worldGrid';
import { isDeckTileWith, LAND_COLS, PIER_EXTENSION_RECTS, PIER_RECTS } from '../harborLayout';
import { PLAYER } from '../player';
import type { TilePoint, TileRect } from '../../render/iso';
import { paintDocks } from './ports';

/**
 * The Last Harbor as terrain (P13.1), built from the harbor layout so the layout stays the one
 * source of truth: the 36 x 30 region is harbor shallows (Zone 1, "Liman Sığlığı"), the shore
 * strip (tx <= LAND_COLS) is sand and the starting pier is dock.
 *
 * Pier extensions stay ShallowWater here: they are construction, not terrain, and
 * CollisionSystem adds them as deck once built.
 *
 * Since P13.3 the rest of the world is the greybox geography (world/geography.ts); the harbor is
 * painted last, on top of it, so its cells are exactly what they were.
 */
export const HARBOR_SHORE: TileRect = { tx0: HARBOR_REGION.tx0, ty0: HARBOR_REGION.ty0, tx1: LAND_COLS, ty1: HARBOR_REGION.ty1 };

export function paintHarborTerrain(map: TerrainMap): void {
  map.fillRect(HARBOR_REGION, 'ShallowWater');
  map.fillRect(HARBOR_SHORE, 'Sand');
  for (const r of PIER_RECTS) {
    map.fillRect(r, 'Dock');
  }
}

/** The geography of every region, then the Last Harbor on top (the P13.3 world). */
export function createBaseTerrain(seed = WORLD_SEED): TerrainMap {
  const map = new TerrainMap();
  paintGeography(map, seed);
  paintHarborTerrain(map);
  return map;
}

/** A fresh world terrain: the P13.3 world plus the docks of the other ports (P13.5). */
export function createWorldTerrain(seed = WORLD_SEED): TerrainMap {
  const map = createBaseTerrain(seed);
  paintDocks(map);
  return map;
}

/** The world's terrain, shared by collision, cast rules, placement and the ground renderer. */
export const WORLD_TERRAIN: TerrainMap = createWorldTerrain();

/** All pier extensions (built or not): deck the player may stand on once construction adds it. */
const ANY_EXTENSION = PIER_EXTENSION_RECTS.length;

/**
 * Cells the player can walk to from the spawn over terrain (and built pier extensions), ignoring
 * decor and buildings. Used to refuse a saved position on ground the player could never have
 * walked to (an island, Saltmere), so a bad save cannot strand them there.
 */
let footReach: Uint8Array | null = null;

export const walkableOnFoot: CellTest = (tx, ty) => WORLD_TERRAIN.isWalkable(tx, ty) || isDeckTileWith(ANY_EXTENSION, tx, ty);

export function reachableOnFoot(p: TilePoint): boolean {
  footReach ??= reachMask(PLAYER.spawn, walkableOnFoot);
  const i = cellIndex(p.tx, p.ty);
  return i >= 0 && footReach[i] === 1;
}
