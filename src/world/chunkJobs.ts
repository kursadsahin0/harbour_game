import type { SceneRect } from '../render/iso';
import type { Point } from '../types';
import { CHUNK_MARGIN_PX, chunkKey, chunksInView, expandRect, type ChunkCoord } from './chunks';
import { clipRect } from './groundClip';

/**
 * Chunk building spread over frames (P13.4). Pure TypeScript.
 *
 * Building a chunk overlay costs 12 ms on average and up to 40 ms (P13.3 report): done in one go
 * it caused the 40-50 ms frames seen when the camera moved fast. Here each chunk is a resumable
 * job, and every frame works on the most urgent ones (missing chunks on screen first, then the
 * ones ahead of the boat) until a small time budget is used. At least one slice runs per call,
 * so work always moves on, even on a slow device.
 *
 * Finished overlays wait in a small `ready` store until the streamer takes them; the store is
 * bounded (the least urgent dropped first) so prefetching can never hold more than a few chunks
 * of pixels.
 */
export interface ResumableJob<G> {
  /** One slice of work; true once finished. */
  step(): boolean;
  readonly done: boolean;
  /** Null: nothing to draw. Valid once `done`. */
  readonly result: G | null;
}

export interface RunResult {
  /** Slices done in this call. */
  readonly steps: number;
  /** Jobs that finished in this call. */
  readonly finished: number;
  /** Chunks of `order` still neither ready nor finished when time ran out. */
  readonly left: number;
}

export class ChunkJobQueue<G> {
  private readonly jobs = new Map<string, ResumableJob<G>>();
  /** Finished overlays not yet taken, oldest first. */
  private readonly ready = new Map<string, G | null>();
  private finishedTotal = 0;

  constructor(
    private readonly start: (c: ChunkCoord) => ResumableJob<G>,
    /** Finished overlays kept waiting at most. */
    readonly maxReady = 4,
    /** Unfinished jobs kept at most (the rest are dropped when they fall out of the order). */
    readonly maxJobs = 4,
  ) {
    if (maxReady < 1 || maxJobs < 1) throw new Error('chunk job queue needs room for one job');
  }

  get readyCount(): number {
    return this.ready.size;
  }

  get jobCount(): number {
    return this.jobs.size;
  }

  get finishedCount(): number {
    return this.finishedTotal;
  }

  /** True when the chunk's overlay is finished and waiting. */
  isReady(c: ChunkCoord): boolean {
    return this.ready.has(chunkKey(c));
  }

  /**
   * Hands over a finished overlay and forgets it: the overlay (or null for plain sea), or
   * undefined when it is not finished yet.
   */
  take(c: ChunkCoord): G | null | undefined {
    const k = chunkKey(c);
    if (!this.ready.has(k)) return undefined;
    const v = this.ready.get(k) as G | null;
    this.ready.delete(k);
    return v;
  }

  /**
   * Finishes one chunk now and leaves it waiting for `take` (scene start or a jump: nothing on
   * screen may be missing in the first frame). Other waiting overlays are kept.
   */
  finishNow(c: ChunkCoord): void {
    const k = chunkKey(c);
    if (this.ready.has(k)) return;
    this.keep(k, this.runToEnd(c));
  }

  /** Builds one chunk to the end now and hands it over directly. */
  runToEnd(c: ChunkCoord): G | null {
    const k = chunkKey(c);
    if (this.ready.has(k)) return this.take(c) ?? null;
    const job = this.jobs.get(k) ?? this.start(c);
    this.jobs.delete(k);
    while (!job.step()) {
      // all slices now
    }
    this.finishedTotal++;
    return job.result;
  }

  /**
   * Works through `order` (most urgent first) until `outOfTime()` is true, checked after every
   * slice. Chunks already waiting in `ready` are skipped. Unfinished jobs that are no longer in
   * the order are dropped once more than `maxJobs` are kept.
   */
  run(order: readonly ChunkCoord[], outOfTime: () => boolean): RunResult {
    let steps = 0;
    let finished = 0;
    let left = 0;
    let stopped = false;
    const rank = new Map<string, number>();
    order.forEach((c, i) => {
      const k = chunkKey(c);
      if (!rank.has(k)) rank.set(k, i);
    });
    // Finished overlays nobody wants any more (the view turned away) make room.
    for (const k of [...this.ready.keys()]) if (!rank.has(k)) this.ready.delete(k);
    for (const c of order) {
      const k = chunkKey(c);
      if (this.ready.has(k)) continue;
      if (stopped || !this.makeRoom(rank, rank.get(k) as number)) {
        stopped = true;
        left++;
        continue;
      }
      let job = this.jobs.get(k);
      if (!job) {
        job = this.start(c);
        this.jobs.set(k, job);
      }
      for (;;) {
        steps++;
        if (job.step()) {
          this.jobs.delete(k);
          this.keep(k, job.result);
          finished++;
          this.finishedTotal++;
          break;
        }
        if (outOfTime()) {
          stopped = true;
          left++;
          break;
        }
      }
      if (!stopped && outOfTime()) stopped = true;
    }
    this.prune(new Set(order.map(chunkKey)));
    return { steps, finished, left };
  }

  /** Forgets everything (scene shutdown). */
  clear(): void {
    this.jobs.clear();
    this.ready.clear();
  }

  private keep(k: string, value: G | null): void {
    this.ready.set(k, value);
  }

  /**
   * Room in `ready` for one more overlay of urgency `need` (lower is more urgent): when full, the
   * least urgent waiting overlay is dropped if it is less urgent than the new one. False when
   * everything waiting is more urgent (then prefetching pauses until the streamer takes some).
   */
  private makeRoom(rank: ReadonlyMap<string, number>, need: number): boolean {
    if (this.ready.size < this.maxReady) return true;
    let worst: string | null = null;
    let worstRank = -1;
    for (const k of this.ready.keys()) {
      const r = rank.get(k) ?? Number.POSITIVE_INFINITY;
      if (r > worstRank) {
        worst = k;
        worstRank = r;
      }
    }
    if (worst === null || worstRank <= need) return false;
    this.ready.delete(worst);
    return true;
  }

  private prune(wanted: ReadonlySet<string>): void {
    if (this.jobs.size <= this.maxJobs) return;
    for (const k of [...this.jobs.keys()]) {
      if (this.jobs.size <= this.maxJobs) break;
      if (!wanted.has(k)) this.jobs.delete(k);
    }
  }
}

/** The chunks the ground needs for a view: on screen (with the safety margin) and ahead. */
export interface StreamPlan {
  /** The part of the view inside the limits (null: none of it). */
  readonly shown: SceneRect | null;
  /** Chunks to draw now: the view grown by CHUNK_MARGIN_PX, nearest the centre first. */
  readonly wanted: readonly ChunkCoord[];
  /** Chunks to prepare but not draw yet: the view moved `lead` pixels ahead, minus `wanted`. */
  readonly prefetch: readonly ChunkCoord[];
}

/**
 * What to draw and what to prepare for a view (P13.4). `lead` is where the view is heading
 * (scene pixels, e.g. the boat's velocity times a few seconds); null or zero prefetches nothing.
 */
export function streamPlan(view: SceneRect, limits: SceneRect, lead: Point | null): StreamPlan {
  const shown = clipRect(view, limits);
  if (!shown) return { shown, wanted: [], prefetch: [] };
  const wanted = chunksInView(clipRect(expandRect(shown, CHUNK_MARGIN_PX), limits) ?? shown, 0);
  if (!lead || (lead.x === 0 && lead.y === 0)) return { shown, wanted, prefetch: [] };
  const ahead = clipRect({ x: view.x + lead.x, y: view.y + lead.y, width: view.width, height: view.height }, limits);
  if (!ahead) return { shown, wanted, prefetch: [] };
  const have = new Set(wanted.map(chunkKey));
  // Nearest the heading first: the chunks the view reaches soonest are prepared first.
  const prefetch = chunksInView(clipRect(expandRect(ahead, CHUNK_MARGIN_PX), limits) ?? ahead, 0).filter((c) => !have.has(chunkKey(c)));
  return { shown, wanted, prefetch };
}
