import { describe, expect, it } from 'vitest';
import { CHUNK_MARGIN_PX, CHUNK_PENDING, ChunkStreamer, chunkKey, chunkSceneBounds, chunksInView, rectsOverlap, type ChunkCoord } from './chunks';
import { ChunkJobQueue, streamPlan, type ResumableJob } from './chunkJobs';
import { WORLD_SCENE_BOUNDS } from './worldGrid';
import type { SceneRect } from '../render/iso';

/** A job that needs `steps` slices and yields `value` (null: nothing to draw). */
function fakeJob<G>(steps: number, value: G | null): ResumableJob<G> {
  let left = steps;
  return {
    step() {
      if (left > 0) left--;
      return left === 0;
    },
    get done() {
      return left === 0;
    },
    get result() {
      return left === 0 ? value : null;
    },
  };
}

const c = (cx: number, cy: number): ChunkCoord => ({ cx, cy });
/** Out of time after `n` slices. */
const slices = (n: number): (() => boolean) => {
  let used = 0;
  return () => ++used >= n;
};

describe('chunk job queue (P13.4)', () => {
  it('spreads one chunk over several frames and hands it over once finished', () => {
    const q = new ChunkJobQueue<string>((k) => fakeJob(5, chunkKey(k)));
    expect(q.run([c(0, 0)], slices(2))).toMatchObject({ finished: 0, left: 1 });
    expect(q.take(c(0, 0))).toBeUndefined();
    q.run([c(0, 0)], slices(2));
    q.run([c(0, 0)], slices(2));
    expect(q.isReady(c(0, 0))).toBe(true);
    expect(q.take(c(0, 0))).toBe('0,0');
    expect(q.take(c(0, 0))).toBeUndefined();
  });

  it('works on the most urgent chunk first', () => {
    const q = new ChunkJobQueue<string>((k) => fakeJob(2, chunkKey(k)));
    q.run([c(1, 0), c(2, 0)], slices(2));
    expect(q.isReady(c(1, 0))).toBe(true);
    expect(q.isReady(c(2, 0))).toBe(false);
  });

  it('always does at least one slice, even when the budget is already spent', () => {
    const q = new ChunkJobQueue<string>((k) => fakeJob(1, chunkKey(k)));
    expect(q.run([c(0, 0), c(1, 0)], () => true)).toMatchObject({ steps: 1, finished: 1, left: 1 });
  });

  it('keeps a plain-sea result (null) apart from "not finished"', () => {
    const q = new ChunkJobQueue<string>(() => fakeJob<string>(1, null));
    q.run([c(0, 0)], () => false);
    expect(q.take(c(0, 0))).toBeNull();
  });

  it('holds at most maxReady finished overlays, dropping the least urgent', () => {
    const q = new ChunkJobQueue<string>((k) => fakeJob(1, chunkKey(k)), 2, 4);
    const order = [c(0, 0), c(1, 0), c(2, 0), c(3, 0)];
    q.run(order, () => false);
    expect(q.readyCount).toBe(2);
    expect(q.isReady(c(0, 0)) && q.isReady(c(1, 0))).toBe(true);
    // The view turned: what is no longer wanted makes room.
    q.run([c(5, 5)], () => false);
    expect(q.isReady(c(5, 5))).toBe(true);
    expect(q.isReady(c(0, 0))).toBe(false);
  });

  it('drops unfinished jobs nobody wants once more than maxJobs are kept', () => {
    const q = new ChunkJobQueue<string>((k) => fakeJob(100, chunkKey(k)), 4, 2);
    for (let i = 0; i < 5; i++) q.run([c(i, 0)], slices(1));
    expect(q.jobCount).toBeLessThanOrEqual(2);
  });

  it('finishNow builds a chunk at once (scene start) and leaves it for take', () => {
    const q = new ChunkJobQueue<string>((k) => fakeJob(50, chunkKey(k)));
    q.finishNow(c(3, 3));
    expect(q.take(c(3, 3))).toBe('3,3');
  });
});

describe('stream plan: what to draw and what to prepare', () => {
  const view: SceneRect = { x: 0, y: 0, width: 1280, height: 720 };

  it('without a lead only the view and its margin are wanted', () => {
    const plan = streamPlan(view, WORLD_SCENE_BOUNDS, null);
    expect(plan.prefetch).toEqual([]);
    expect(plan.wanted.map(chunkKey).sort()).toEqual(chunksInView(view, CHUNK_MARGIN_PX).map(chunkKey).sort());
  });

  it('prefetches the chunks ahead of the travel direction, never those already wanted', () => {
    const plan = streamPlan(view, WORLD_SCENE_BOUNDS, { x: 900, y: 0 });
    expect(plan.prefetch.length).toBeGreaterThan(0);
    const wanted = new Set(plan.wanted.map(chunkKey));
    for (const p of plan.prefetch) {
      expect(wanted.has(chunkKey(p))).toBe(false);
      expect(chunkSceneBounds(p).x + chunkSceneBounds(p).width).toBeGreaterThan(view.x + view.width);
    }
  });

  it('a view outside the limits wants nothing', () => {
    const plan = streamPlan({ x: 1e6, y: 1e6, width: 100, height: 100 }, WORLD_SCENE_BOUNDS, { x: 10, y: 0 });
    expect(plan).toEqual({ shown: null, wanted: [], prefetch: [] });
  });
});

/**
 * The whole pipeline as the GroundLayer runs it, with every chunk costing as much as the
 * slowest real one: does a chunk on screen ever show without its ground?
 */
function simulate(opts: { speedPx: number; dir: { x: number; y: number }; seconds: number; prefetch: boolean; slicesPerFrame: number; sliceCost: number }): { missedFrames: number; frames: number; maxReady: number } {
  const q = new ChunkJobQueue<string>((k) => fakeJob(opts.sliceCost, chunkKey(k)));
  const streamer = new ChunkStreamer<string>(
    {
      build: (k) => {
        const g = q.take(k);
        return g === undefined ? CHUNK_PENDING : g;
      },
      show: () => {},
      hide: () => {},
      dispose: () => {},
    },
    20,
  );
  const limits = WORLD_SCENE_BOUNDS;
  // From the middle of the world, so every heading has room to travel.
  let view: SceneRect = { x: limits.x + limits.width / 2 - 640, y: limits.y + limits.height / 2 - 360, width: 1280, height: 720 };
  const len = Math.hypot(opts.dir.x, opts.dir.y);
  const vel = { x: (opts.dir.x / len) * opts.speedPx, y: (opts.dir.y / len) * opts.speedPx };
  // Scene start: everything on screen at once.
  const first = streamPlan(view, limits, null);
  for (const k of first.wanted) q.finishNow(k);
  streamer.update(first.wanted);
  let missedFrames = 0;
  let maxReady = 0;
  const frames = Math.round(opts.seconds * 60);
  for (let f = 0; f < frames; f++) {
    view = { ...view, x: view.x + vel.x / 60, y: view.y + vel.y / 60 };
    const lead = opts.prefetch ? { x: vel.x * 2.5, y: vel.y * 2.5 } : null;
    const plan = streamPlan(view, limits, lead);
    const todo = (l: readonly ChunkCoord[]): ChunkCoord[] => l.filter((k) => !streamer.isDrawn(k) && !streamer.isEmpty(k));
    q.run([...todo(plan.wanted), ...todo(plan.prefetch)], slices(opts.slicesPerFrame));
    streamer.update(plan.wanted, 1);
    maxReady = Math.max(maxReady, q.readyCount);
    // What the player sees: every chunk overlapping the view itself (not the margin) is drawn.
    const visible = chunksInView(view, 0).filter((k) => rectsOverlap(chunkSceneBounds(k), view));
    if (visible.some((k) => !streamer.isDrawn(k))) missedFrames++;
  }
  return { missedFrames, frames, maxReady };
}

describe('travelling never shows a chunk without its ground', () => {
  // A real chunk is ~22 slices (16 row bands, 4 frames, checks) and ~12-40 ms; 4 ms a frame is
  // about 2-7 slices. The test uses the slow end: 3 slices a frame.
  it.each([
    ['east', { x: 1, y: 0 }],
    ['south', { x: 0, y: 1 }],
    ['north-west', { x: -1, y: -1 }],
    ['south-east', { x: 2, y: 1 }],
  ])('at the fastest boat speed (90 px/s) heading %s with a 1280x720 view', (_name, dir) => {
    const r = simulate({ speedPx: 90, dir, seconds: 25, prefetch: true, slicesPerFrame: 3, sliceCost: 22 });
    expect(r.missedFrames).toBe(0);
    expect(r.maxReady).toBeLessThanOrEqual(4);
  });

  it('the margin alone is not enough when building is slow: the prefetch is what makes it safe', () => {
    const without = simulate({ speedPx: 300, dir: { x: 1, y: 0 }, seconds: 12, prefetch: false, slicesPerFrame: 1, sliceCost: 40 });
    const withLead = simulate({ speedPx: 300, dir: { x: 1, y: 0 }, seconds: 12, prefetch: true, slicesPerFrame: 1, sliceCost: 40 });
    expect(withLead.missedFrames).toBeLessThan(without.missedFrames);
  });
});
