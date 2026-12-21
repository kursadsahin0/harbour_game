import { cellOf, inTileRect, sceneBoundsOf, toTile, type SceneRect, type TileRect } from '../render/iso';
import { WORLD_RECT } from './worldGrid';

/**
 * Chunks (P13.2): the world grid cut into 32 x 32 cell squares, for drawing only. A chunk is
 * not a second coordinate system: it is named by the world cell it contains, chunk (cx, cy)
 * holding cells tx in [32 cx, 32 cx + 31], ty in [32 cy, 32 cy + 31]. Negative cells floor into
 * negative chunks (cell -1 is in chunk -1, local 31).
 *
 * Pure TypeScript; the Phaser side lives in entities/GroundLayer.ts.
 */
export const CHUNK_SIZE = 32;

/**
 * Chunks this close to the view (scene pixels) are built before they scroll in. A chunk is
 * 1024 x 512 px and at most one is built per frame, so 128 px is several frames of warning even
 * at the camera's fastest pan.
 */
export const CHUNK_MARGIN_PX = 128;

/**
 * Drawn chunks kept (visible ones included). A view up to 1280 x 720 scene pixels meets at most
 * 15 chunks with the margin (chunks.test.ts), so 20 leaves room to walk back without rebuilding.
 * Only chunks with land, surf or deck shadow get textures at all; open sea costs nothing.
 */
export const CHUNK_CACHE_CAPACITY = 20;

export interface ChunkCoord {
  readonly cx: number;
  readonly cy: number;
}

/** The chunk holding a world cell (or fractional position). The one cell -> chunk conversion. */
export function chunkOf(tx: number, ty: number): ChunkCoord {
  const c = cellOf({ tx, ty });
  return { cx: Math.floor(c.tx / CHUNK_SIZE), cy: Math.floor(c.ty / CHUNK_SIZE) };
}

/** A cell's place inside its chunk: always 0..31 on both axes, negatives included. */
export function localCell(tx: number, ty: number): { readonly lx: number; readonly ly: number } {
  const c = cellOf({ tx, ty });
  const k = chunkOf(tx, ty);
  return { lx: c.tx - k.cx * CHUNK_SIZE, ly: c.ty - k.cy * CHUNK_SIZE };
}

/** The cells of a chunk as an inclusive tile rectangle. */
export function chunkRect(c: ChunkCoord): TileRect {
  const tx0 = c.cx * CHUNK_SIZE;
  const ty0 = c.cy * CHUNK_SIZE;
  return { tx0, ty0, tx1: tx0 + CHUNK_SIZE - 1, ty1: ty0 + CHUNK_SIZE - 1 };
}

export function chunkKey(c: ChunkCoord): string {
  return `${c.cx},${c.cy}`;
}

/** The chunks that cover the world grid: cx, cy in [-2, 5] (8 x 8 = 64 chunks). */
export const WORLD_CHUNKS = {
  cx0: chunkOf(WORLD_RECT.tx0, 0).cx,
  cy0: chunkOf(0, WORLD_RECT.ty0).cy,
  cx1: chunkOf(WORLD_RECT.tx1, 0).cx,
  cy1: chunkOf(0, WORLD_RECT.ty1).cy,
} as const;

export function inWorldChunks(c: ChunkCoord): boolean {
  return inTileRect({ tx0: WORLD_CHUNKS.cx0, ty0: WORLD_CHUNKS.cy0, tx1: WORLD_CHUNKS.cx1, ty1: WORLD_CHUNKS.cy1 }, c.cx, c.cy);
}

/** Scene-pixel box of a chunk's diamond (1024 x 512). Neighbouring boxes overlap; the diamonds do not. */
export function chunkSceneBounds(c: ChunkCoord): SceneRect {
  return sceneBoundsOf(chunkRect(c));
}

/** A rectangle grown by `margin` pixels on every side. */
export function expandRect(r: SceneRect, margin: number): SceneRect {
  return { x: r.x - margin, y: r.y - margin, width: r.width + 2 * margin, height: r.height + 2 * margin };
}

export function rectsOverlap(a: SceneRect, b: SceneRect): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

/**
 * The world chunks whose diamond meets the view grown by `margin` pixels, nearest to the view
 * centre first (so the ones on screen are built before the safety ring). Exact: a diamond and a
 * rectangle meet when their boxes overlap and their tile ranges overlap on both tile axes (the
 * diamond's edges run along the tile axes), which is what the range and the box test check.
 */
export function chunksInView(view: SceneRect, margin: number): ChunkCoord[] {
  const r = expandRect(view, margin);
  const corners = [
    toTile({ x: r.x, y: r.y }),
    toTile({ x: r.x + r.width, y: r.y }),
    toTile({ x: r.x, y: r.y + r.height }),
    toTile({ x: r.x + r.width, y: r.y + r.height }),
  ];
  const lo = chunkOf(Math.min(...corners.map((c) => c.tx)), Math.min(...corners.map((c) => c.ty)));
  const hi = chunkOf(Math.max(...corners.map((c) => c.tx)), Math.max(...corners.map((c) => c.ty)));
  const cx = view.x + view.width / 2;
  const cy = view.y + view.height / 2;
  const out: Array<{ c: ChunkCoord; d: number }> = [];
  for (let y = Math.max(lo.cy, WORLD_CHUNKS.cy0); y <= Math.min(hi.cy, WORLD_CHUNKS.cy1); y++) {
    for (let x = Math.max(lo.cx, WORLD_CHUNKS.cx0); x <= Math.min(hi.cx, WORLD_CHUNKS.cx1); x++) {
      const c = { cx: x, cy: y };
      const b = chunkSceneBounds(c);
      if (rectsOverlap(b, r)) {
        out.push({ c, d: Math.hypot(b.x + b.width / 2 - cx, b.y + b.height / 2 - cy) });
      }
    }
  }
  return out.sort((a, b) => a.d - b.d || a.c.cy - b.c.cy || a.c.cx - b.c.cx).map((e) => e.c);
}

/** `build` result of a chunk whose overlay is still being made (P13.4): try again next update. */
export const CHUNK_PENDING: unique symbol = Symbol('chunk-pending');

/**
 * What the streamer does to a chunk's drawing. `build` returns null for a chunk with nothing to
 * draw, or CHUNK_PENDING while its overlay is still being built over several frames.
 */
export interface ChunkHooks<T> {
  build(c: ChunkCoord): T | null | typeof CHUNK_PENDING;
  show(value: T): void;
  hide(value: T): void;
  dispose(value: T): void;
}

export interface StreamResult {
  readonly built: number;
  readonly shown: number;
  readonly hidden: number;
  readonly evicted: number;
  /** Visible chunks still waiting for their turn to be built (open sea shows meanwhile). */
  readonly pending: number;
}

/**
 * Keeps the drawn chunks in step with the view. Visible chunks are built once and shown; chunks
 * that leave the view are hidden and kept in a least-recently-used cache, so walking back does
 * not build them again. Beyond `capacity` cached drawings, the least recently seen hidden ones are
 * disposed. Chunks with nothing to draw are remembered as empty and never built again.
 */
export class ChunkStreamer<T> {
  /** Built chunks, least recently visible first (Map keeps insertion order). */
  private readonly drawn = new Map<string, T>();
  private readonly empty = new Set<string>();
  private visible = new Set<string>();
  private builds = 0;

  constructor(
    private readonly hooks: ChunkHooks<T>,
    readonly capacity: number,
  ) {
    if (capacity < 1) throw new Error('chunk cache capacity must be at least 1');
  }

  /** Total builds so far: a chunk is built at most once while it stays cached. */
  get buildCount(): number {
    return this.builds;
  }

  get drawnCount(): number {
    return this.drawn.size;
  }

  get activeCount(): number {
    let n = 0;
    for (const k of this.visible) if (this.drawn.has(k)) n++;
    return n;
  }

  get emptyCount(): number {
    return this.empty.size;
  }

  forEachDrawn(fn: (value: T) => void): void {
    for (const v of this.drawn.values()) fn(v);
  }

  isDrawn(c: ChunkCoord): boolean {
    return this.drawn.has(chunkKey(c));
  }

  /** Known to have nothing to draw. */
  isEmpty(c: ChunkCoord): boolean {
    return this.empty.has(chunkKey(c));
  }

  /**
   * Makes `wanted` (nearest first) the visible set. At most `maxBuilds` new chunks are built in
   * this call, so a frame never pays for more than that; the rest wait for the next call.
   */
  update(wanted: readonly ChunkCoord[], maxBuilds = Number.POSITIVE_INFINITY): StreamResult {
    const next = new Set(wanted.map(chunkKey));
    let hidden = 0;
    for (const k of this.visible) {
      if (!next.has(k) && this.drawn.has(k)) {
        this.hooks.hide(this.drawn.get(k) as T);
        hidden++;
      }
    }
    let built = 0;
    let shown = 0;
    let pending = 0;
    for (const c of wanted) {
      const k = chunkKey(c);
      if (this.empty.has(k)) continue;
      if (this.drawn.has(k)) {
        const v = this.drawn.get(k) as T;
        this.drawn.delete(k); // re-inserted: now the most recently visible
        this.drawn.set(k, v);
        if (!this.visible.has(k)) {
          this.hooks.show(v);
          shown++;
        }
        continue;
      }
      if (built >= maxBuilds) {
        pending++;
        continue;
      }
      const made = this.hooks.build(c);
      if (made === CHUNK_PENDING) {
        pending++;
        continue;
      }
      built++;
      this.builds++;
      if (made === null) {
        this.empty.add(k);
        continue;
      }
      this.drawn.set(k, made);
      this.hooks.show(made);
      shown++;
    }
    this.visible = next;
    return { built, shown, hidden, evicted: this.evict(), pending };
  }

  /** Disposes every drawing (scene shutdown). */
  clear(): void {
    for (const v of this.drawn.values()) this.hooks.dispose(v);
    this.drawn.clear();
    this.visible.clear();
  }

  private evict(): number {
    let evicted = 0;
    for (const [k, v] of this.drawn) {
      if (this.drawn.size <= this.capacity) break;
      if (this.visible.has(k)) continue; // never drop what is on screen
      this.hooks.dispose(v);
      this.drawn.delete(k);
      evicted++;
    }
    return evicted;
  }
}
