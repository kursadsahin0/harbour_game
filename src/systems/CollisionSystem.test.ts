import { describe, expect, it } from 'vitest';
import { PLAYER } from '../data/player';
import { HARBOR_LAYOUT, PIER_RECTS } from '../data/harborLayout';
import { INTERACTABLES, NPC_SOLID_TILES, TOBIAS_SPOT } from '../data/interactions';
import { type TilePoint } from '../render/iso';
import { HARBOR_COLS, HARBOR_ROWS, inHarbor } from '../world/worldGrid';
import { CollisionSystem, solidTilesFrom, tileKey } from './CollisionSystem';

const collision = CollisionSystem.forHarbor();
const R = PLAYER.feetRadiusTiles;

/** Breadth-first search over walkable tiles, starting from the spawn tile. */
function reachableTiles(start: TilePoint): Set<string> {
  const seen = new Set<string>([tileKey(Math.floor(start.tx), Math.floor(start.ty))]);
  const queue: Array<[number, number]> = [[Math.floor(start.tx), Math.floor(start.ty)]];
  while (queue.length > 0) {
    const [tx, ty] = queue.shift() as [number, number];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = tx + dx;
      const ny = ty + dy;
      const key = tileKey(nx, ny);
      if (!seen.has(key) && collision.isWalkableTile(nx, ny)) {
        seen.add(key);
        queue.push([nx, ny]);
      }
    }
  }
  return seen;
}

describe('CollisionSystem: tiles', () => {
  it('allows land and deck, blocks water and everything outside the grid', () => {
    expect(collision.isWalkableTile(1, 8)).toBe(true); // open land
    expect(collision.isWalkableTile(12, 11)).toBe(true); // main pier
    expect(collision.isWalkableTile(30, 25)).toBe(false); // open water
    expect(collision.isWalkableTile(-1, 3)).toBe(true); // the mainland behind the harbor (P13.3)
    expect(collision.isWalkableTile(-65, 3)).toBe(false); // outside the world
    expect(collision.isWalkableTile(-50, 3)).toBe(false); // inland rock
    expect(collision.isWalkableTile(HARBOR_COLS, 3)).toBe(false);
  });

  it('blocks solid decor footprints, but not the tiles next to them', () => {
    expect(collision.isWalkableTile(11, 10)).toBe(false); // fish crate
    expect(collision.isWalkableTile(12, 10)).toBe(true);
    expect(collision.isWalkableTile(2, 6)).toBe(false); // shed, top-left tile
    expect(collision.isWalkableTile(3, 7)).toBe(false); // shed, bottom-right tile
    expect(collision.isWalkableTile(4, 7)).toBe(true);
  });

  it('builds the solid set from the decor list and its footprints', () => {
    const solid = solidTilesFrom([{ kind: 'shed', tx: 2, ty: 6 }]);
    expect(solid.size).toBe(4);
  });
});

describe('CollisionSystem: feet box', () => {
  it('lets the feet stand on the spawn point', () => {
    expect(collision.canStand(PLAYER.spawn, R)).toBe(true);
  });

  it('rejects a position whose feet box reaches into water', () => {
    // South edge of the main pier at tx 16: the tile below is open water.
    expect(collision.canStand({ tx: 16.5, ty: 12.85 }, R)).toBe(false);
  });

  it('uses the small feet box, not the visual sprite size', () => {
    // A quarter tile away from the deck edge is fine for the feet box.
    expect(collision.canStand({ tx: 12.5, ty: 12.5 }, R)).toBe(true);
  });
});

describe('CollisionSystem: movement', () => {
  it('stops at the water edge instead of walking onto the water', () => {
    const from = { tx: 17.5, ty: 11.5 };
    const to = collision.tryMove(from, { tx: 0, ty: 2 }, R);
    expect(collision.canStand(to, R)).toBe(true);
    expect(to.ty).toBeLessThan(12.75);
  });

  it('slides along a wall when only one axis is blocked', () => {
    // From the pier's top edge, a diagonal step into the water still moves along the edge.
    const from = { tx: 12.5, ty: 10.5 };
    const to = collision.tryMove(from, { tx: 0.4, ty: -0.4 }, R);
    expect(to.tx).toBeCloseTo(12.9, 5);
    expect(to.ty).toBeCloseTo(10.5, 5);
  });

  it('never leaves the walkable area over a long random walk', () => {
    let seed = 7;
    const rand = (): number => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    let pos: TilePoint = PLAYER.spawn;
    for (let i = 0; i < 4000; i++) {
      const angle = rand() * Math.PI * 2;
      pos = collision.tryMove(pos, { tx: Math.cos(angle) * 0.25, ty: Math.sin(angle) * 0.25 }, R);
      expect(collision.canStand(pos, R)).toBe(true);
      expect(inHarbor(Math.floor(pos.tx), Math.floor(pos.ty))).toBe(true);
    }
  });
});

describe('CollisionSystem: reachability', () => {
  it('lets the player walk to a tile beside every interactable', () => {
    const reachable = reachableTiles(PLAYER.spawn);
    for (const target of INTERACTABLES) {
      const near = [...reachable].some((key) => {
        const [tx, ty] = key.split(',').map(Number) as [number, number];
        return Math.hypot(tx + 0.5 - target.tx, ty + 0.5 - target.ty) <= PLAYER.interactRadiusTiles;
      });
      expect(near, `${target.id} must be reachable`).toBe(true);
    }
  });

  it('keeps every pier tile reachable from the spawn', () => {
    const reachable = reachableTiles(PLAYER.spawn);
    for (const r of PIER_RECTS) {
      for (let ty = r.ty0; ty <= r.ty1; ty++) {
        for (let tx = r.tx0; tx <= r.tx1; tx++) {
          const solid = HARBOR_LAYOUT.decor.some((d) => d.tx === tx && d.ty === ty) || NPC_SOLID_TILES.some((n) => n.tx === tx && n.ty === ty);
          if (!solid) {
            expect(reachable.has(tileKey(tx, ty)), `deck tile ${tx},${ty}`).toBe(true);
          }
        }
      }
    }
  });
});

describe('Tobias blocks the player (P09.1)', () => {
  it('his tile is solid, but he is still talked to from the deck in front of him', () => {
    expect(collision.isWalkableTile(9, 12)).toBe(false);
    expect(collision.canStand(TOBIAS_SPOT, R)).toBe(false);
    // The deck row in front of him stays walkable, inside the interact radius.
    const front = { tx: 9.5, ty: 11.5 };
    expect(collision.canStand(front, R)).toBe(true);
    expect(Math.hypot(front.tx - TOBIAS_SPOT.tx, front.ty - TOBIAS_SPOT.ty)).toBeLessThan(PLAYER.interactRadiusTiles);
    // Walking into him stops at his tile's edge instead of passing through.
    let at = front;
    for (let i = 0; i < 40; i++) at = collision.tryMove(at, { tx: 0, ty: 0.05 }, R);
    expect(Math.floor(at.ty + R)).toBe(11);
  });

  it('blocks no path: every other tile stays reachable from the spawn', () => {
    const before = new CollisionSystem(solidTilesFrom(HARBOR_LAYOUT.decor));
    const walkable = (c: CollisionSystem): number => {
      let n = 0;
      for (let ty = 0; ty < HARBOR_ROWS; ty++) for (let tx = 0; tx < HARBOR_COLS; tx++) if (c.isWalkableTile(tx, ty)) n++;
      return n;
    };
    expect(walkable(collision)).toBe(walkable(before) - 1);
    // Every walkable tile is still connected to the spawn.
    const reachable = reachableTiles(PLAYER.spawn);
    const beforeReach = new Set<string>();
    for (let ty = 0; ty < HARBOR_ROWS; ty++) for (let tx = 0; tx < HARBOR_COLS; tx++) if (collision.isWalkableTile(tx, ty) && reachable.has(tileKey(tx, ty))) beforeReach.add(tileKey(tx, ty));
    let walkableNow = 0;
    for (let ty = 0; ty < HARBOR_ROWS; ty++) for (let tx = 0; tx < HARBOR_COLS; tx++) if (collision.isWalkableTile(tx, ty)) walkableNow++;
    expect(beforeReach.size).toBe(walkableNow);
  });
});

describe('collision with buildings and pier extensions', () => {
  it('blocks building tiles and opens built pier extensions', async () => {
    const { CollisionSystem: C } = await import('./CollisionSystem');
    const c = C.forHarbor();
    expect(c.isWalkableTile(2, 18)).toBe(true);
    c.setBuildingTiles(new Set(['2,18']));
    expect(c.isWalkableTile(2, 18)).toBe(false);
    expect(c.isWalkableTile(21, 11)).toBe(false);
    c.setPierExtensions(1);
    expect(c.isWalkableTile(21, 11)).toBe(true);
    expect(c.isWalkableTile(23, 11)).toBe(false);
  });
});
