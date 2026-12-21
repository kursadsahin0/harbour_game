import { describe, expect, it } from 'vitest';
import {
  CHUNK_CACHE_CAPACITY,
  CHUNK_MARGIN_PX,
  CHUNK_PENDING,
  CHUNK_SIZE,
  ChunkStreamer,
  chunkKey,
  chunkOf,
  chunkRect,
  chunkSceneBounds,
  chunksInView,
  inWorldChunks,
  localCell,
  rectsOverlap,
  WORLD_CHUNKS,
  type ChunkCoord,
} from './chunks';
import { HARBOR_SCENE_BOUNDS, WORLD_RECT } from './worldGrid';
import { sceneBoundsOf, toTile } from '../render/iso';

describe('chunk coordinates (P13.2)', () => {
  it('cuts the world into 32 x 32 cell chunks', () => {
    expect(CHUNK_SIZE).toBe(32);
    const r = chunkRect({ cx: 1, cy: 2 });
    expect(r).toEqual({ tx0: 32, ty0: 64, tx1: 63, ty1: 95 });
    expect(r.tx1 - r.tx0 + 1).toBe(32);
  });

  it('floors negative cells into negative chunks, never towards zero', () => {
    expect(chunkOf(0, 0)).toEqual({ cx: 0, cy: 0 });
    expect(chunkOf(31, 31)).toEqual({ cx: 0, cy: 0 });
    expect(chunkOf(32, 0)).toEqual({ cx: 1, cy: 0 });
    expect(chunkOf(-1, -1)).toEqual({ cx: -1, cy: -1 });
    expect(chunkOf(-32, -33)).toEqual({ cx: -1, cy: -2 });
    expect(chunkOf(-64, -64)).toEqual({ cx: -2, cy: -2 });
    // Fractional positions: the cell is the floor first (-0.5 is cell -1).
    expect(chunkOf(-0.5, 0.5)).toEqual({ cx: -1, cy: 0 });
    expect(chunkOf(31.99, -0.01)).toEqual({ cx: 0, cy: -1 });
  });

  it('keeps local cells in 0..31 and round-trips every world cell', () => {
    for (let ty = WORLD_RECT.ty0; ty <= WORLD_RECT.ty1; ty += 7) {
      for (let tx = WORLD_RECT.tx0; tx <= WORLD_RECT.tx1; tx++) {
        const c = chunkOf(tx, ty);
        const l = localCell(tx, ty);
        expect(l.lx >= 0 && l.lx < 32 && l.ly >= 0 && l.ly < 32).toBe(true);
        expect(c.cx * 32 + l.lx).toBe(tx);
        expect(c.cy * 32 + l.ly).toBe(ty);
      }
    }
    expect(localCell(-1, -32)).toEqual({ lx: 31, ly: 0 });
  });

  it('covers the 256 x 256 world grid with 8 x 8 chunks from -2 to 5', () => {
    expect(WORLD_CHUNKS).toEqual({ cx0: -2, cy0: -2, cx1: 5, cy1: 5 });
    expect(inWorldChunks({ cx: -2, cy: 5 })).toBe(true);
    expect(inWorldChunks({ cx: -3, cy: 0 })).toBe(false);
    expect(inWorldChunks({ cx: 0, cy: 6 })).toBe(false);
  });

  it('places a chunk in the scene through the one world transform (no second system)', () => {
    const c = { cx: -1, cy: 2 };
    expect(chunkSceneBounds(c)).toEqual(sceneBoundsOf(chunkRect(c)));
    expect(chunkSceneBounds({ cx: 0, cy: 0 })).toEqual({ x: -32, y: 48, width: 1024, height: 512 });
    expect(chunkKey(c)).toBe('-1,2');
  });
});

describe('chunksInView', () => {
  it('returns exactly the chunks whose diamond meets the view (sampled every 4 px)', () => {
    const views = [
      HARBOR_SCENE_BOUNDS,
      { x: 192, y: 108, width: 640, height: 360 },
      { x: -3000, y: -900, width: 640, height: 360 }, // far up-left: negative chunks
      { x: 3500, y: 2500, width: 1280, height: 720 },
    ];
    for (const view of views) {
      for (const margin of [0, CHUNK_MARGIN_PX]) {
        const got = new Set(chunksInView(view, margin).map(chunkKey));
        const grown = { x: view.x - margin, y: view.y - margin, width: view.width + 2 * margin, height: view.height + 2 * margin };
        const seen = new Set<string>();
        for (let y = grown.y; y <= grown.y + grown.height; y += 4) {
          for (let x = grown.x; x <= grown.x + grown.width; x += 4) {
            const t = toTile({ x, y });
            const c = chunkOf(t.tx, t.ty);
            if (inWorldChunks(c)) seen.add(chunkKey(c));
          }
        }
        // Every chunk under the view is listed; nothing listed is outside it.
        for (const k of seen) expect(got.has(k), k).toBe(true);
        for (const k of got) expect(seen.has(k), k).toBe(true);
        for (const c of chunksInView(view, margin)) expect(rectsOverlap(chunkSceneBounds(c), grown)).toBe(true);
      }
    }
  });

  it('finds negative chunks for a view over negative world cells', () => {
    const view = { x: -400, y: -300, width: 640, height: 360 };
    const centre = toTile({ x: view.x + 320, y: view.y + 180 });
    expect(centre.tx < 0 || centre.ty < 0).toBe(true);
    const keys = chunksInView(view, 0).map(chunkKey);
    expect(keys).toContain(chunkKey(chunkOf(centre.tx, centre.ty)));
    expect(keys.some((k) => k.includes('-'))).toBe(true);
  });

  it('lists the chunk under the view centre first and the margin ring later', () => {
    const view = { x: 192, y: 108, width: 640, height: 360 };
    const list = chunksInView(view, 256);
    const c = toTile({ x: 512, y: 288 });
    expect(list[0]).toEqual(chunkOf(c.tx, c.ty));
    expect(list.length).toBeGreaterThan(chunksInView(view, 0).length - 1);
  });

  it('stays inside the cache: any view up to 1280 x 720 needs at most 15 chunks with the margin', () => {
    let most = 0;
    for (const [w, h] of [[640, 360], [1056, 576], [1280, 720]] as const) {
      for (let x = -3600; x < 4500; x += 37) {
        for (let y = -1000; y < 3100; y += 29) {
          most = Math.max(most, chunksInView({ x, y, width: w, height: h }, CHUNK_MARGIN_PX).length);
        }
      }
    }
    expect(most).toBeLessThanOrEqual(15);
    expect(most).toBeLessThan(CHUNK_CACHE_CAPACITY);
  });
});

/** A streamer whose drawings are plain records, to watch what the Phaser layer would do. */
function harness(capacity: number, emptyKeys: string[] = []) {
  const log: string[] = [];
  const live = new Map<string, { key: string; visible: boolean }>();
  const s = new ChunkStreamer<{ key: string; visible: boolean }>(
    {
      build: (c) => {
        const key = chunkKey(c);
        log.push(`build ${key}`);
        if (emptyKeys.includes(key)) return null;
        const d = { key, visible: false };
        live.set(key, d);
        return d;
      },
      show: (d) => {
        d.visible = true;
      },
      hide: (d) => {
        d.visible = false;
      },
      dispose: (d) => {
        log.push(`dispose ${d.key}`);
        live.delete(d.key);
      },
    },
    capacity,
  );
  return { s, log, live };
}

const cs = (...pairs: Array<[number, number]>): ChunkCoord[] => pairs.map(([cx, cy]) => ({ cx, cy }));

describe('ChunkStreamer', () => {
  it('builds a chunk once and never again while it stays cached', () => {
    const { s, log } = harness(8);
    s.update(cs([0, 0], [1, 0]));
    s.update(cs([0, 0], [1, 0]));
    s.update(cs([1, 0], [2, 0])); // camera moved right
    s.update(cs([0, 0], [1, 0])); // and back
    expect(log.filter((l) => l.startsWith('build'))).toEqual(['build 0,0', 'build 1,0', 'build 2,0']);
    expect(s.buildCount).toBe(3);
  });

  it('shows what is in view and hides what left it (camera move updates the set)', () => {
    const { s, live } = harness(8);
    s.update(cs([0, 0], [1, 0]));
    const r = s.update(cs([1, 0], [-1, -1]));
    expect(r).toMatchObject({ built: 1, hidden: 1, shown: 1 });
    expect(live.get('0,0')?.visible).toBe(false);
    expect(live.get('1,0')?.visible).toBe(true);
    expect(live.get('-1,-1')?.visible).toBe(true);
    expect(s.activeCount).toBe(2);
    expect(s.drawnCount).toBe(3);
  });

  it('evicts the least recently seen hidden chunks beyond the cap, never a visible one', () => {
    const { s, log } = harness(3);
    s.update(cs([0, 0]));
    s.update(cs([1, 0]));
    s.update(cs([2, 0]));
    s.update(cs([3, 0])); // 4 drawn > 3: drop 0,0 (oldest)
    expect(log).toContain('dispose 0,0');
    expect(s.drawnCount).toBe(3);
    s.update(cs([4, 0], [5, 0], [6, 0], [7, 0])); // more visible than the cap
    expect(s.drawnCount).toBe(4);
    expect(s.activeCount).toBe(4);
    for (const k of ['4,0', '5,0', '6,0', '7,0']) expect(log).not.toContain(`dispose ${k}`);
  });

  it('touching a cached chunk makes it recent, so it outlives older ones', () => {
    const { s, log } = harness(2);
    s.update(cs([0, 0]));
    s.update(cs([1, 0]));
    s.update(cs([0, 0])); // 0,0 seen again
    s.update(cs([2, 0])); // over the cap: 1,0 is the oldest now
    expect(log).toContain('dispose 1,0');
    expect(log).not.toContain('dispose 0,0');
  });

  it('remembers chunks with nothing to draw and does not try them again', () => {
    const { s, log } = harness(4, ['5,5']);
    s.update(cs([5, 5]));
    s.update(cs([5, 5], [0, 0]));
    expect(log.filter((l) => l === 'build 5,5')).toHaveLength(1);
    expect(s.emptyCount).toBe(1);
    expect(s.drawnCount).toBe(1);
  });

  it('spreads building over frames when asked, nearest first', () => {
    const { s, log } = harness(8);
    const r1 = s.update(cs([0, 0], [1, 0], [2, 0]), 1);
    expect(r1).toMatchObject({ built: 1, pending: 2 });
    const r2 = s.update(cs([0, 0], [1, 0], [2, 0]), 1);
    expect(r2).toMatchObject({ built: 1, pending: 1 });
    s.update(cs([0, 0], [1, 0], [2, 0]), 1);
    expect(log).toEqual(['build 0,0', 'build 1,0', 'build 2,0']);
  });

  it('disposes everything on clear', () => {
    const { s, live } = harness(4);
    s.update(cs([0, 0], [1, 1]));
    s.clear();
    expect(live.size).toBe(0);
    expect(s.drawnCount).toBe(0);
  });

  it('refuses a cache with no room', () => {
    expect(() => harness(0)).toThrow();
  });
});

describe('chunk streamer with builds spread over frames (P13.4)', () => {
  it('a pending build is neither drawn nor empty, and is asked again next update', () => {
    let ready = false;
    const asked: string[] = [];
    const s = new ChunkStreamer<string>(
      {
        build: (c) => {
          asked.push(chunkKey(c));
          return ready ? chunkKey(c) : CHUNK_PENDING;
        },
        show: () => {},
        hide: () => {},
        dispose: () => {},
      },
      4,
    );
    const a = { cx: 0, cy: 0 };
    expect(s.update([a])).toMatchObject({ built: 0, pending: 1 });
    expect(s.isDrawn(a)).toBe(false);
    expect(s.isEmpty(a)).toBe(false);
    expect(s.buildCount).toBe(0);
    ready = true;
    expect(s.update([a])).toMatchObject({ built: 1, shown: 1, pending: 0 });
    expect(s.isDrawn(a)).toBe(true);
    expect(asked).toEqual(['0,0', '0,0']);
  });

  it('a pending chunk does not use up the build allowance of the frame', () => {
    const s = new ChunkStreamer<string>(
      { build: (c) => (c.cx === 0 ? CHUNK_PENDING : chunkKey(c)), show: () => {}, hide: () => {}, dispose: () => {} },
      4,
    );
    expect(s.update([{ cx: 0, cy: 0 }, { cx: 1, cy: 0 }], 1)).toMatchObject({ built: 1, pending: 1 });
  });
});
