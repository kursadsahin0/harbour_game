import { describe, expect, it } from 'vitest';
import { berthRoute, HARBOR_LAYOUT, isDeckTile, isDeckTileWith, isLandTile, PIER_EXTENSION_RECTS } from '../harborLayout';
import { INTERACTABLES, TOBIAS_SPOT } from '../interactions';
import { PLAYER } from '../player';
import { HARBOR_COLS, HARBOR_ROWS, inHarbor, WORLD_RECT } from '../../world/worldGrid';
import { TerrainMap } from '../../world/terrain';
import { CollisionSystem } from '../../systems/CollisionSystem';
import { HARBOR_CAST_PROBE } from '../../systems/castRules';
import { harborPlacementWorld } from '../../systems/BuildingPlacement';
import { createWorldTerrain, paintHarborTerrain, reachableOnFoot, WORLD_TERRAIN } from './harborTerrain';

/** The walk rule before P13.1, kept here as the reference the terrain must reproduce. */
function oldWalkableGround(extensions: number, tx: number, ty: number): boolean {
  return inHarbor(tx, ty) && (isLandTile(tx, ty) || isDeckTileWith(extensions, tx, ty));
}

/** Cells around the harbor, including some outside it on every side and negative ones. */
function* around(): Generator<[number, number]> {
  for (let ty = -8; ty < HARBOR_ROWS + 8; ty++) for (let tx = -8; tx < HARBOR_COLS + 8; tx++) yield [tx, ty];
}

describe('the Last Harbor as terrain (P13.1)', () => {
  it('imports the 36 x 30 map cell for cell: shore sand, pier dock, the rest harbor shallows', () => {
    for (let ty = 0; ty < HARBOR_ROWS; ty++) {
      for (let tx = 0; tx < HARBOR_COLS; tx++) {
        const expected = isDeckTile(tx, ty) ? 'Dock' : isLandTile(tx, ty) ? 'Sand' : 'ShallowWater';
        expect(WORLD_TERRAIN.kindAt(tx, ty), `${tx},${ty}`).toBe(expected);
      }
    }
  });

  it('paints only the harbor: on its own it leaves everything outside the harbor Unknown', () => {
    const harborOnly = new TerrainMap();
    paintHarborTerrain(harborOnly);
    for (const [tx, ty] of around()) {
      if (!inHarbor(tx, ty)) expect(harborOnly.kindAt(tx, ty), `${tx},${ty}`).toBe('Unknown');
    }
    expect(harborOnly.kindAt(WORLD_RECT.tx0, WORLD_RECT.ty0)).toBe('Unknown');
    expect(harborOnly.kindAt(WORLD_RECT.tx1, WORLD_RECT.ty1)).toBe('Unknown');
  });

  it('sits in the P13.3 geography: every world cell is authored, outside the world stays Unknown', () => {
    for (let ty = WORLD_RECT.ty0; ty <= WORLD_RECT.ty1; ty++) {
      for (let tx = WORLD_RECT.tx0; tx <= WORLD_RECT.tx1; tx++) {
        if (WORLD_TERRAIN.kindAt(tx, ty) === 'Unknown') throw new Error(`Unknown inside the world at ${tx},${ty}`);
      }
    }
    expect(WORLD_TERRAIN.kindAt(WORLD_RECT.tx0 - 1, 0)).toBe('Unknown');
    expect(WORLD_TERRAIN.kindAt(0, WORLD_RECT.ty1 + 1)).toBe('Unknown');
  });

  it('keeps unbuilt pier extensions as water: construction adds them, not terrain', () => {
    for (const r of PIER_EXTENSION_RECTS) {
      for (let ty = r.ty0; ty <= r.ty1; ty++) for (let tx = r.tx0; tx <= r.tx1; tx++) expect(WORLD_TERRAIN.kindAt(tx, ty)).toBe('ShallowWater');
    }
  });

  it('is deterministic: a fresh build equals the shared one, and the harbor equals the harbor painted alone', () => {
    const a = createWorldTerrain();
    expect(a.toBytes()).toEqual(WORLD_TERRAIN.toBytes());
    const b = new TerrainMap();
    paintHarborTerrain(b);
    for (const [tx, ty] of around()) {
      if (inHarbor(tx, ty)) expect(b.kindAt(tx, ty), `${tx},${ty}`).toBe(WORLD_TERRAIN.kindAt(tx, ty));
    }
  });

  it('lets boats over the harbor water, berths and the way out, but not over land or deck', () => {
    for (const b of HARBOR_LAYOUT.berths) expect(WORLD_TERRAIN.isBoatPassable(Math.floor(b.tx), Math.floor(b.ty))).toBe(true);
    for (const p of berthRoute(HARBOR_LAYOUT.berths[0])) {
      if (inHarbor(Math.floor(p.tx), Math.floor(p.ty))) expect(WORLD_TERRAIN.isBoatPassable(Math.floor(p.tx), Math.floor(p.ty))).toBe(true);
    }
    expect(WORLD_TERRAIN.isBoatPassable(2, 10)).toBe(false); // shore
    expect(WORLD_TERRAIN.isBoatPassable(12, 11)).toBe(false); // main pier
  });

  it('keeps the fishing spot open, castable water', () => {
    const s = HARBOR_LAYOUT.fishingSpot;
    for (let ty = s.ty0; ty <= s.ty1; ty++) {
      for (let tx = s.tx0; tx <= s.tx1; tx++) {
        expect(WORLD_TERRAIN.isWater(tx, ty)).toBe(true);
        expect(WORLD_TERRAIN.isWalkable(tx, ty)).toBe(false);
      }
    }
  });
});

describe('harbor regression after the move to terrain data (P13.1)', () => {
  it('walkable ground in the harbor is exactly the old rule, for every pier extension count', () => {
    // Outside the harbor the old rule said "nothing"; since P13.3 the mainland is there and the
    // terrain decides (geography.test.ts). Inside, every cell is as before.
    for (const ext of [0, 1, 2, 3]) {
      const open = new CollisionSystem(new Set());
      open.setPierExtensions(ext);
      for (const [tx, ty] of around()) {
        if (inHarbor(tx, ty)) expect(open.isWalkableTile(tx, ty), `ext ${ext} at ${tx},${ty}`).toBe(oldWalkableGround(ext, tx, ty));
        else expect(open.isWalkableTile(tx, ty), `ext ${ext} at ${tx},${ty}`).toBe(WORLD_TERRAIN.isWalkable(tx, ty));
      }
    }
  });

  it('the harbor keeps its walk edges: the shore joins the mainland only on land, the water side stays water', () => {
    for (let ty = 0; ty < HARBOR_ROWS; ty++) {
      expect(WORLD_TERRAIN.isWalkable(-1, ty), `west of the shore, row ${ty}`).toBe(true); // the mainland behind the beach
      expect(WORLD_TERRAIN.kindAt(HARBOR_COLS, ty), `east of the harbor, row ${ty}`).toBe('ShallowWater');
    }
    for (let tx = 0; tx < HARBOR_COLS; tx++) {
      for (const ty of [-1, HARBOR_ROWS]) {
        expect(WORLD_TERRAIN.kindAt(tx, ty), `${tx},${ty}`).toBe(isLandTile(tx, 0) ? 'Sand' : 'ShallowWater');
      }
    }
  });

  it('cast rules see the same deck, water and fishing spot as before', () => {
    for (const [tx, ty] of around()) {
      expect(HARBOR_CAST_PROBE.isDeck(tx, ty), `${tx},${ty}`).toBe(isDeckTile(tx, ty));
      if (inHarbor(tx, ty)) {
        expect(HARBOR_CAST_PROBE.isWater(tx, ty), `${tx},${ty}`).toBe(!isLandTile(tx, ty) && !isDeckTile(tx, ty));
      }
      // Where a line may land is unchanged everywhere: water inside the fishing spot only.
      const castable = HARBOR_CAST_PROBE.isWater(tx, ty) && HARBOR_CAST_PROBE.inSpot(tx, ty);
      const s = HARBOR_LAYOUT.fishingSpot;
      expect(castable, `${tx},${ty}`).toBe(tx >= s.tx0 && tx <= s.tx1 && ty >= s.ty0 && ty <= s.ty1);
    }
  });

  it('building placement sees the same land, deck and map edge as before inside the harbor', () => {
    const w = harborPlacementWorld();
    for (const [tx, ty] of around()) {
      if (inHarbor(tx, ty)) {
        expect(w.inMap(tx, ty), `${tx},${ty}`).toBe(true);
        expect(w.isLand(tx, ty), `${tx},${ty}`).toBe(isLandTile(tx, ty) && !isDeckTile(tx, ty));
        expect(w.isDeck(tx, ty), `${tx},${ty}`).toBe(isDeckTile(tx, ty));
      }
      expect(w.isWalkable(tx, ty), `${tx},${ty}`).toBe(WORLD_TERRAIN.isWalkable(tx, ty));
    }
    expect(w.inMap(WORLD_RECT.tx0 - 1, 0)).toBe(false);
  });

  it('the spawn, every interaction point and Tobias stay where they were and reachable', () => {
    const collision = CollisionSystem.forHarbor();
    expect(PLAYER.spawn).toEqual({ tx: 12.5, ty: 11.5 });
    expect(collision.canStand(PLAYER.spawn, PLAYER.feetRadiusTiles)).toBe(true);
    for (const i of INTERACTABLES) expect(inHarbor(Math.floor(i.tx), Math.floor(i.ty)), i.id).toBe(true);
    expect(collision.isWalkableTile(Math.floor(TOBIAS_SPOT.tx), Math.floor(TOBIAS_SPOT.ty))).toBe(false); // Tobias is solid
  });

  it('a saved position off walkable ground is refused, so the game falls back to the spawn', () => {
    const collision = CollisionSystem.forHarbor();
    // Deep sea, harbor water, outside the world, mainland rock.
    for (const p of [{ tx: 150.5, ty: 150.5 }, { tx: 30.5, ty: 25.5 }, { tx: 500, ty: 0 }, { tx: -50.5, ty: 10.5 }]) {
      expect(collision.canStand(p, PLAYER.feetRadiusTiles), `${p.tx},${p.ty}`).toBe(false);
    }
    // The mainland behind the harbor (P13.3) is a valid place to have saved.
    expect(collision.canStand({ tx: -10.5, ty: 5.5 }, PLAYER.feetRadiusTiles)).toBe(true);
    expect(reachableOnFoot({ tx: -10.5, ty: 5.5 })).toBe(true);
  });

  it('a saved position the player could not have walked to (an island, Saltmere) is refused', () => {
    const collision = CollisionSystem.forHarbor();
    for (const p of [{ tx: 85.5, ty: 85.5 }, { tx: 0.5, ty: 140.5 }]) {
      expect(collision.canStand(p, PLAYER.feetRadiusTiles), `${p.tx},${p.ty} stands`).toBe(true);
      expect(reachableOnFoot(p), `${p.tx},${p.ty} reachable`).toBe(false);
    }
    expect(reachableOnFoot(PLAYER.spawn)).toBe(true);
    // Built pier extensions count: a save made on one must load.
    expect(reachableOnFoot({ tx: 22.5, ty: 11.5 })).toBe(true);
  });
});
