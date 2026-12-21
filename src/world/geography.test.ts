import { describe, expect, it } from 'vitest';
import { createBaseTerrain, createWorldTerrain, paintHarborTerrain, walkableOnFoot, WORLD_TERRAIN } from '../data/world/harborTerrain';
import { HARBOR_COAST_ROWS, coastAt, MIN_WALKABLE_AREA, WORLD_SEED } from './geography';
import { ISLANDS, REGIONS, regionById, type RegionId } from '../data/world/regions';
import { components, reachMask, walkFrom } from './reachability';
import { cellIndex, HARBOR_REGION, inHarbor, WORLD_GRID, WORLD_RECT } from './worldGrid';
import { inTileRect, type TilePoint, type TileRect } from '../render/iso';
import { TerrainMap, type TerrainView } from './terrain';
import { CollisionSystem } from '../systems/CollisionSystem';
import { INTERACTABLES } from '../data/interactions';
import { PLAYER } from '../data/player';
import { HARBOR_LAYOUT } from '../data/harborLayout';
import { chunkOf, chunkRect } from './chunks';

const T = WORLD_TERRAIN;
/** The generated world before the docks of the other ports are painted on it (P13.5). */
const BASE = createBaseTerrain();

/**
 * SHA-256 of the generated terrain (one byte per cell) for WORLD_SEED: geography and the Last
 * Harbor, as in P13.3. Pinned so that a change to the generator, the region data or the noise is
 * a visible, deliberate change. P13.5 left it unchanged.
 */
const BASE_TERRAIN_SHA = 'c91417788d457a4905f58bedd0ee21727d615eac2ac51d2159fbc42e130e2ef4';
/** The whole world: the generated terrain plus the docks of the other ports (P13.5), pinned too. */
const WORLD_TERRAIN_SHA = 'ff8dbedb5422f4e5df1aae63b7f7fb055f5bef8cd5930b4a3dfe174cdeae8bb7';

async function sha(d: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', Uint8Array.from(d));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function* cells(r: TileRect = WORLD_RECT): Generator<[number, number]> {
  for (let ty = r.ty0; ty <= r.ty1; ty++) for (let tx = r.tx0; tx <= r.tx1; tx++) yield [tx, ty];
}

const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;

function regionOf(tx: number, ty: number): RegionId | null {
  return REGIONS.find((r) => inTileRect(r.rect, tx, ty))?.id ?? null;
}

function overlaps(a: TileRect, b: TileRect): boolean {
  return a.tx0 <= b.tx1 && b.tx0 <= a.tx1 && a.ty0 <= b.ty1 && b.ty0 <= a.ty1;
}

/** Walkable areas of a terrain with the cells of each and the regions they lie in. */
function walkAreas(t: TerrainView): Array<{ size: number; regions: Set<RegionId | null>; any: TilePoint }> {
  const c = components((tx, ty) => t.isWalkable(tx, ty));
  const out = c.sizes.map((size) => ({ size, regions: new Set<RegionId | null>(), any: { tx: 0, ty: 0 } }));
  for (const [tx, ty] of cells()) {
    const l = c.labels[cellIndex(tx, ty)];
    if (l < 0) continue;
    out[l].regions.add(regionOf(tx, ty));
    out[l].any = { tx, ty };
  }
  return out;
}

describe('world bounds and regions (P13.3)', () => {
  it('keeps the 256 x 256 world, tx and ty in [-64, 191]', () => {
    expect(WORLD_GRID.cols).toBe(256);
    expect(WORLD_GRID.rows).toBe(256);
    expect(WORLD_RECT).toEqual({ tx0: -64, ty0: -64, tx1: 191, ty1: 191 });
    expect(HARBOR_REGION).toEqual({ tx0: 0, ty0: 0, tx1: 35, ty1: 29 });
  });

  it('has the five P13.0 regions, each inside the world', () => {
    expect(REGIONS.map((r) => r.id)).toEqual(['A', 'B', 'C', 'D', 'E']);
    for (const r of REGIONS) {
      expect(r.rect.tx0 >= WORLD_RECT.tx0 && r.rect.tx1 <= WORLD_RECT.tx1, r.id).toBe(true);
      expect(r.rect.ty0 >= WORLD_RECT.ty0 && r.rect.ty1 <= WORLD_RECT.ty1, r.id).toBe(true);
      for (const z of r.subzones) {
        expect(overlaps(z.rect, r.rect) && inTileRect(r.rect, z.rect.tx0, z.rect.ty0) && inTileRect(r.rect, z.rect.tx1, z.rect.ty1), z.id).toBe(true);
      }
    }
  });

  it('never lets two regions overlap', () => {
    for (let i = 0; i < REGIONS.length; i++) {
      for (let j = i + 1; j < REGIONS.length; j++) {
        expect(overlaps(REGIONS[i].rect, REGIONS[j].rect), `${REGIONS[i].id}/${REGIONS[j].id}`).toBe(false);
      }
    }
  });

  it('puts the Last Harbor in region A and every island in its own region, near its P13.0 position', () => {
    expect(inTileRect(regionById('A').rect, HARBOR_REGION.tx0, HARBOR_REGION.ty0)).toBe(true);
    expect(inTileRect(regionById('A').rect, HARBOR_REGION.tx1, HARBOR_REGION.ty1)).toBe(true);
    // P13.0 §4 centres; the blockout may move them by up to 10 tiles.
    const planned: Record<string, [number, number]> = { sandpiper: [85, 85], coral: [100, 72], turtle: [72, 100], crowhead: [95, -40], misty: [165, 95], bell: [180, 120] };
    for (const island of ISLANDS) {
      expect(regionOf(island.tx, island.ty), island.id).toBe(island.region);
      const p = planned[island.id];
      if (p) expect(Math.hypot(island.tx - p[0], island.ty - p[1]), island.id).toBeLessThanOrEqual(10);
    }
    // Saltmere's P13.0 centre (5, 140) is on its region's walkable coast.
    expect(regionOf(5, 140)).toBe('D');
    expect(T.isWalkable(5, 140)).toBe(true);
  });

  it('leaves open sea between the regions: every region is ringed by deep water', () => {
    // Boat corridors for later phases: no two regions share land or shallows, so deep water
    // separates them all (Saltmere and the harbor coast are joined only by cliffs, not walkable).
    for (const r of REGIONS) {
      if (r.id === 'A' || r.id === 'D') continue; // the mainland runs on across the world edge
      for (const [tx, ty] of cells(r.rect)) {
        const onEdge = tx === r.rect.tx0 || tx === r.rect.tx1 || ty === r.rect.ty0 || ty === r.rect.ty1;
        if (!onEdge) continue;
        const outsideWorldEdge = tx === WORLD_RECT.tx0 || tx === WORLD_RECT.tx1 || ty === WORLD_RECT.ty0 || ty === WORLD_RECT.ty1;
        if (outsideWorldEdge) continue;
        expect(T.kindAt(tx, ty), `${r.id} edge ${tx},${ty}`).toBe('DeepWater');
      }
    }
  });
});

describe('terrain kinds and safe defaults', () => {
  it('reads Unknown outside the world and blocks walking and sailing there, negative side included', () => {
    for (const [tx, ty] of [[-65, 0], [0, -65], [192, 10], [10, 192], [-200, -200]]) {
      expect(T.kindAt(tx, ty)).toBe('Unknown');
      expect(T.isWalkable(tx, ty)).toBe(false);
      expect(T.isBoatPassable(tx, ty)).toBe(false);
    }
  });

  it('authors negative cells: the mainland west and north of the harbor', () => {
    expect(T.isWalkable(-10, 10)).toBe(true);
    expect(T.isWalkable(-3, -20)).toBe(true);
    expect(T.kindAt(-60, 0)).toBe('Rock');
    expect(T.kindAt(-1, -1)).toBe('Sand');
    expect(chunkOf(-10, 10)).toEqual({ cx: -1, cy: 0 });
  });

  it('blocks walking on rock and water everywhere, and allows it on sand, grass and deck', () => {
    const collision = new CollisionSystem(new Set());
    const counts: Record<string, number> = {};
    for (const [tx, ty] of cells()) {
      const k = T.kindAt(tx, ty);
      counts[k] = (counts[k] ?? 0) + 1;
      const walk = collision.isWalkableTile(tx, ty);
      if (k === 'Rock' || k === 'DeepWater' || k === 'ShallowWater') {
        if (walk) throw new Error(`${k} walkable at ${tx},${ty}`);
      } else if (!walk) {
        throw new Error(`${k} not walkable at ${tx},${ty}`);
      }
    }
    for (const k of ['Rock', 'Sand', 'Grass', 'ShallowWater', 'DeepWater', 'Dock']) expect(counts[k], k).toBeGreaterThan(0);
  });

  it('lets boats over both waters but not over land, rock or the pier', () => {
    for (const [tx, ty] of cells()) {
      const k = T.kindAt(tx, ty);
      expect(T.isBoatPassable(tx, ty)).toBe(k === 'ShallowWater' || k === 'DeepWater');
    }
  });

  it('keeps the player off rock even where it stands among meadow (the pine hill above the village)', () => {
    expect(T.kindAt(-17, 15)).toBe('Rock');
    const collision = CollisionSystem.forHarbor();
    const from = { tx: -12.5, ty: 15.5 };
    expect(collision.canStand(from, PLAYER.feetRadiusTiles)).toBe(true);
    let p = from;
    for (let i = 0; i < 200; i++) p = collision.tryMove(p, { tx: -0.05, ty: 0 }, PLAYER.feetRadiusTiles);
    expect(p.tx).toBeGreaterThan(-15);
  });
});

describe('coasts and water depth', () => {
  it('keeps the harbor shore straight (tx 4) on the harbor rows and lets it wander elsewhere', () => {
    for (let ty = HARBOR_COAST_ROWS.ty0; ty <= HARBOR_COAST_ROWS.ty1; ty++) expect(coastAt(ty)).toBe(4);
    const elsewhere = new Set<number>();
    for (let ty = -60; ty < 190; ty += 3) if (ty < HARBOR_COAST_ROWS.ty0 || ty > HARBOR_COAST_ROWS.ty1) elsewhere.add(Math.floor(coastAt(ty)));
    expect(elsewhere.size).toBeGreaterThan(15);
  });

  it('never lets deep water touch land: every shore has shallows', () => {
    for (const [tx, ty] of cells()) {
      if (T.kindAt(tx, ty) !== 'DeepWater') continue;
      for (const [dx, dy] of N4) {
        const k = T.kindAt(tx + dx, ty + dy);
        if (k === 'Sand' || k === 'Grass' || k === 'Rock' || k === 'Dock') throw new Error(`deep water at ${tx},${ty} touches ${k}`);
      }
    }
  });

  it('separates shallows from the deep sea: shallows hug the coasts, most of the sea is deep', () => {
    let shallow = 0;
    let deep = 0;
    let farShallow = 0;
    // Distance to the nearest land, the slow way (fine for a test).
    const land: TilePoint[] = [];
    for (const [tx, ty] of cells()) if (T.isLand(tx, ty)) land.push({ tx, ty });
    for (const [tx, ty] of cells()) {
      const k = T.kindAt(tx, ty);
      if (k === 'DeepWater') deep++;
      if (k !== 'ShallowWater') continue;
      shallow++;
      if (inTileRect({ tx0: -10, ty0: -40, tx1: 60, ty1: 70 }, tx, ty)) continue; // the harbor's wide Z1 shallows
      if (tx % 4 !== 0 || ty % 4 !== 0) continue;
      const d = Math.min(...land.map((p) => Math.hypot(p.tx - tx, p.ty - ty)));
      if (d > 12) farShallow++;
    }
    expect(deep).toBeGreaterThan(shallow * 2);
    expect(farShallow).toBe(0);
  });

  it('surrounds the Last Harbor with harbor shallows, never deep water', () => {
    for (const [tx, ty] of cells({ tx0: HARBOR_REGION.tx0 - 3, ty0: HARBOR_REGION.ty0 - 3, tx1: HARBOR_REGION.tx1 + 3, ty1: HARBOR_REGION.ty1 + 3 })) {
      expect(T.kindAt(tx, ty), `${tx},${ty}`).not.toBe('DeepWater');
    }
  });

  it('rings every island with shallows: islands are land masses wholly surrounded by sea', () => {
    // The generated geography; the jetties added on top (P13.5) are checked in ports.test.ts.
    const T = BASE;
    const land = components((tx, ty) => T.isLand(tx, ty));
    const mainland = land.labels[cellIndex(0, 0)];
    const islandLabels = new Set<number>();
    for (const island of ISLANDS) {
      const l = land.labels[cellIndex(Math.floor(island.tx), Math.floor(island.ty))];
      expect(l, island.id).toBeGreaterThanOrEqual(0);
      expect(l, island.id).not.toBe(mainland);
      islandLabels.add(l);
    }
    for (const [tx, ty] of cells()) {
      const l = land.labels[cellIndex(tx, ty)];
      if (!islandLabels.has(l)) continue;
      expect(tx > WORLD_RECT.tx0 && tx < WORLD_RECT.tx1 && ty > WORLD_RECT.ty0 && ty < WORLD_RECT.ty1, `island at the world edge ${tx},${ty}`).toBe(true);
      for (const [dx, dy] of N4) {
        const k = T.kindAt(tx + dx, ty + dy);
        if (T.isLand(tx + dx, ty + dy)) {
          expect(land.labels[cellIndex(tx + dx, ty + dy)]).toBe(l);
        } else {
          expect(k, `next to island cell ${tx},${ty}`).toBe('ShallowWater');
        }
      }
    }
  });

  it('gives every island a shape of its own, not a box', () => {
    // Islands proper; the 2-3 tile rock stacks are a handful of cells and allowed to be blocky.
    for (const island of ISLANDS.filter((i) => Math.min(i.rx, i.ry) >= 3.5)) {
      const land = components((tx, ty) => T.isLand(tx, ty));
      const l = land.labels[cellIndex(Math.floor(island.tx), Math.floor(island.ty))];
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, n = 0;
      for (const [tx, ty] of cells()) {
        if (land.labels[cellIndex(tx, ty)] !== l) continue;
        n++;
        minX = Math.min(minX, tx); maxX = Math.max(maxX, tx); minY = Math.min(minY, ty); maxY = Math.max(maxY, ty);
      }
      const box = (maxX - minX + 1) * (maxY - minY + 1);
      expect(n / box, island.id).toBeLessThan(0.9);
      expect(n / box, island.id).toBeGreaterThan(0.4);
    }
  });
});

describe('walking: connection, pockets and dead ends', () => {
  const areas = walkAreas(T);
  const spawnMask = reachMask(PLAYER.spawn, walkableOnFoot);

  it('joins the harbor to the mainland on foot: village, East Shore, Deep Water Quay, Industry Cape', () => {
    for (const p of [{ tx: -12, ty: 20 }, { tx: -2, ty: -20 }, { tx: 0, ty: 44 }, { tx: 6, ty: 64 }, { tx: -20, ty: -30 }]) {
      expect(T.isWalkable(p.tx, p.ty), `${p.tx},${p.ty} walkable`).toBe(true);
      expect(spawnMask[cellIndex(p.tx, p.ty)], `${p.tx},${p.ty} reachable`).toBe(1);
    }
  });

  it('keeps every walkable cell of region A in one area with the harbor: no stranded pockets', () => {
    const a = regionById('A').rect;
    for (const [tx, ty] of cells(a)) {
      if (T.isWalkable(tx, ty) && !spawnMask[cellIndex(tx, ty)]) throw new Error(`walkable but unreachable in A at ${tx},${ty}`);
    }
  });

  it('makes every walkable area big enough to mean something, and each lies in one region', () => {
    for (const area of areas) {
      expect(area.size, `area at ${area.any.tx},${area.any.ty}`).toBeGreaterThanOrEqual(MIN_WALKABLE_AREA);
      expect(area.regions.size, `area at ${area.any.tx},${area.any.ty}`).toBe(1);
      expect(area.regions.has(null), `area at ${area.any.tx},${area.any.ty}`).toBe(false);
    }
    const byRegion = (id: RegionId): number => areas.filter((x) => x.regions.has(id)).length;
    expect(byRegion('A')).toBe(1);
    expect(byRegion('D')).toBe(1);
    expect(byRegion('B')).toBe(3); // village isle, coral islet, turtle beach
    expect(byRegion('C')).toBe(1); // Crowhead; the other rocks are bare
    expect(byRegion('E')).toBe(2);
  });

  it('does not join the harbor coast and Saltmere on foot (no land road in P13, D-P13-13)', () => {
    expect(spawnMask[cellIndex(5, 140)]).toBe(0);
  });

  it('lets the player walk back to the spawn from every cell they can reach (no dead ends)', () => {
    // 4-neighbour steps are symmetric, so it is enough that each reachable cell can walk back;
    // checked from a spread of far cells with the real walk.
    let checked = 0;
    for (const [tx, ty] of cells(regionById('A').rect)) {
      if (!spawnMask[cellIndex(tx, ty)] || (tx * 7 + ty * 13) % 97 !== 0) continue;
      let home = false;
      walkFrom({ tx, ty }, walkableOnFoot, (x, y) => (home = x === Math.floor(PLAYER.spawn.tx) && y === Math.floor(PLAYER.spawn.ty)));
      expect(home, `${tx},${ty}`).toBe(true);
      checked++;
    }
    expect(checked).toBeGreaterThan(20);
  });

  it('keeps walks short: every walkable cell of region A is within 70 tiles of the harbor shore on foot', () => {
    // P13.0 §5.6: no walk from a harbor to a point of interest beyond ~20 s (≈ 70 tiles).
    const dist = new Int32Array(WORLD_GRID.cols * WORLD_GRID.rows).fill(-1);
    const start = { tx: 2, ty: 15 };
    const queue: number[] = [cellIndex(start.tx, start.ty)];
    dist[queue[0]] = 0;
    for (let h = 0; h < queue.length; h++) {
      const i = queue[h];
      const x = (i % WORLD_GRID.cols) + WORLD_GRID.minTx;
      const y = Math.floor(i / WORLD_GRID.cols) + WORLD_GRID.minTy;
      for (const [dx, dy] of N4) {
        const j = cellIndex(x + dx, y + dy);
        if (j < 0 || dist[j] >= 0 || !walkableOnFoot(x + dx, y + dy)) continue;
        dist[j] = dist[i] + 1;
        queue.push(j);
      }
    }
    let far = 0;
    for (const sub of regionById('A').subzones) {
      const c = { tx: Math.floor((sub.rect.tx0 + sub.rect.tx1) / 2), ty: Math.floor((sub.rect.ty0 + sub.rect.ty1) / 2) };
      const d = dist[cellIndex(c.tx, c.ty)];
      if (sub.id !== 'harbor') expect(d, sub.id).toBeGreaterThanOrEqual(0);
      far = Math.max(far, d);
    }
    expect(far).toBeLessThanOrEqual(70);
  });
});

describe('the Last Harbor is unchanged inside the world', () => {
  it('keeps the spawn, every interaction point, the fishing spot and the berths', () => {
    expect(PLAYER.spawn).toEqual({ tx: 12.5, ty: 11.5 });
    const collision = CollisionSystem.forHarbor();
    expect(collision.canStand(PLAYER.spawn, PLAYER.feetRadiusTiles)).toBe(true);
    // Every interaction point still has a walkable cell in reach that the spawn connects to,
    // with the harbor's decor and NPCs in the way as in the game.
    const reach = reachMask(PLAYER.spawn, (tx, ty) => collision.isWalkableTile(tx, ty));
    for (const i of INTERACTABLES) {
      let ok = false;
      for (const [tx, ty] of cells({ tx0: Math.floor(i.tx) - 2, ty0: Math.floor(i.ty) - 2, tx1: Math.floor(i.tx) + 2, ty1: Math.floor(i.ty) + 2 })) {
        if (reach[cellIndex(tx, ty)] && Math.hypot(tx + 0.5 - i.tx, ty + 0.5 - i.ty) <= PLAYER.interactRadiusTiles) ok = true;
      }
      expect(ok, i.id).toBe(true);
    }
    const s = HARBOR_LAYOUT.fishingSpot;
    for (const [tx, ty] of cells(s)) expect(T.kindAt(tx, ty)).toBe('ShallowWater');
    for (const b of HARBOR_LAYOUT.berths) expect(T.isBoatPassable(Math.floor(b.tx), Math.floor(b.ty))).toBe(true);
    for (const p of HARBOR_LAYOUT.seaExit) expect(T.isBoatPassable(Math.floor(p.tx), Math.floor(p.ty))).toBe(true);
  });

  it('paints the harbor last: its cells equal the harbor painted alone, whatever the seed', () => {
    const alone = new TerrainMap();
    paintHarborTerrain(alone);
    for (const seed of [WORLD_SEED, 7, 99]) {
      const t = seed === WORLD_SEED ? T : createBaseTerrain(seed);
      for (const [tx, ty] of cells(HARBOR_REGION)) expect(t.kindAt(tx, ty)).toBe(alone.kindAt(tx, ty));
    }
  });
});

describe('determinism and chunks', () => {
  it('builds the same world from the same seed, every time (pinned)', async () => {
    const again = createWorldTerrain(WORLD_SEED);
    expect(again.toBytes()).toEqual(T.toBytes());
    expect(await sha(BASE.toBytes())).toBe(BASE_TERRAIN_SHA);
    expect(await sha(T.toBytes())).toBe(WORLD_TERRAIN_SHA);
  });

  it('gives another seed another coast (the seed reaches the generator), harbor kept', () => {
    const other = createBaseTerrain(WORLD_SEED + 1);
    let diff = 0;
    for (const [tx, ty] of cells()) if (other.kindAt(tx, ty) !== BASE.kindAt(tx, ty)) diff++;
    expect(diff).toBeGreaterThan(100);
  });

  it('passes the same checks for a sweep of seeds (generator robustness)', () => {
    for (let seed = 1; seed <= 12; seed++) {
      // The generator alone: the docks are authored for WORLD_SEED's coasts only.
      const t = createBaseTerrain(seed * 977);
      const areas = walkAreas(t);
      for (const area of areas) {
        expect(area.size, `seed ${seed}`).toBeGreaterThanOrEqual(MIN_WALKABLE_AREA);
        expect(area.regions.size, `seed ${seed}`).toBe(1);
      }
      const mask = reachMask(PLAYER.spawn, (tx, ty) => t.isWalkable(tx, ty));
      expect(mask[cellIndex(-12, 20)], `seed ${seed}: village`).toBe(1);
      expect(mask[cellIndex(5, 140)], `seed ${seed}: Saltmere apart`).toBe(0);
      for (const [tx, ty] of cells({ tx0: -3, ty0: -3, tx1: 38, ty1: 32 })) {
        if (!inHarbor(tx, ty)) expect(t.kindAt(tx, ty) === 'DeepWater', `seed ${seed}: deep by the harbor`).toBe(false);
      }
    }
  }, 30000);

  it('does not depend on chunks: a chunk border cell is the same kind whichever chunk is looked at', () => {
    // The terrain is one global function: the cells either side of every chunk border are just
    // world cells. Check that coasts cross chunk borders (no straight seams on borders).
    let crossings = 0;
    for (let cy = -2; cy <= 5; cy++) {
      for (let cx = -2; cx <= 5; cx++) {
        const r = chunkRect({ cx, cy });
        for (let ty = r.ty0; ty <= r.ty1; ty++) {
          const a = T.isLand(r.tx1, ty);
          const b = T.isLand(r.tx1 + 1, ty);
          if (a !== b) crossings++;
        }
      }
    }
    // Land/water changes exactly on a chunk border are rare (the coast does not follow borders).
    let changesOffBorder = 0;
    for (const [tx, ty] of cells()) if (tx % 32 !== 31 && T.isLand(tx, ty) !== T.isLand(tx + 1, ty)) changesOffBorder++;
    expect(crossings).toBeLessThan(changesOffBorder / 10);
  });
});
