import Phaser from 'phaser';
import { CHUNK_JOB_ROWS, GROUND_BLOCK, GROUND_FRAME_COUNT, SEA_PERIOD, seaCrestBlocks, startChunkGround, type ChunkGround } from '../assets/sprites/ground';
import { WORLD_TERRAIN } from '../data/world/harborTerrain';
import { WORLD_GROUND } from '../world/groundStyle';
import { TEXTURE_KEYS } from '../assets/textures';
import type { SceneRect } from '../render/iso';
import { DEPTH } from '../render/lighting';
import { CHUNK_CACHE_CAPACITY, CHUNK_PENDING, ChunkStreamer, type ChunkCoord, type StreamResult } from '../world/chunks';
import { ChunkJobQueue, streamPlan } from '../world/chunkJobs';
import type { Point } from '../types';
import { sameRect } from '../world/viewArea';
import { cropInTexels } from '../world/groundClip';

const FRAME_MS = 260;
/**
 * Finished chunk overlays turned into textures per frame after the first (one upload is a few
 * ms at most). The pixel work itself runs as jobs within JOB_BUDGET_MS (P13.4).
 */
const UPLOADS_PER_FRAME = 1;
/** Time per frame for building chunk overlays (ms). At least one slice runs every frame. */
const JOB_BUDGET_MS = 4;

/** Sea repeat in scene pixels. */
const SEA_W = SEA_PERIOD.x * GROUND_BLOCK;
const SEA_H = SEA_PERIOD.y * GROUND_BLOCK;

interface ChunkDrawing {
  readonly ground: ChunkGround;
  readonly image: Phaser.GameObjects.Image;
  readonly keys: readonly string[];
}

/**
 * The ground under everything (P13.2), replacing the single harbor image:
 * - the sea: copies of one repeating texture laid edge to edge under the view, independent of
 *   chunks, so no water picture ever grows with the world;
 * - chunk overlays: sand, surf and deck shadows for the 32 x 32 chunks near the view, built on
 *   demand, cached, and dropped when the cache is full.
 * Both are one texel per 2 x 2 pixel block, drawn at scale 2 on even pixels, so with pixelArt
 * (nearest sampling) and whole-number zoom the picture is the old one pixel for pixel.
 * The four animation frames are swapped together on one timer, as before.
 *
 * Nothing is drawn outside `limits` (the area the camera may show): a window larger than that
 * area shows the background colour around it, exactly as around the old single image.
 */
export class GroundLayer {
  private readonly sea: Phaser.GameObjects.Image[] = [];
  /** The open sea's moving crests, one 2 x 2 px bob per crest block (P13.3). */
  private readonly crests: Phaser.GameObjects.Blitter;
  private crestBobs: Phaser.GameObjects.Bob[] = [];
  private crestsShown = 0;
  private seaShown: SceneRect | null = null;
  private readonly streamer: ChunkStreamer<ChunkDrawing>;
  private frame = 0;
  private lastView: SceneRect | null = null;
  private lastResult: StreamResult | null = null;
  private seaUsed = 0;
  /** Chunk overlays built a slice at a time, visible ones first, then those ahead (P13.4). */
  private readonly jobs = new ChunkJobQueue<ChunkGround>((c) => startChunkGround(c, 31, WORLD_TERRAIN, CHUNK_JOB_ROWS, WORLD_GROUND));
  /** Chunks ahead still waiting to be prepared: work goes on even while the view stands still. */
  private prefetchLeft = 0;
  private lastJobMs = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    private limits: SceneRect,
  ) {
    this.streamer = new ChunkStreamer<ChunkDrawing>(
      {
        build: (c) => this.takeChunk(c),
        show: (d) => d.image.setVisible(true),
        hide: (d) => d.image.setVisible(false),
        dispose: (d) => this.disposeChunk(d),
      },
      CHUNK_CACHE_CAPACITY,
    );
    // Above the still sea, below the chunk overlays: overlays cover the crests wherever the
    // water is not open sea, exactly as the four sea frames did before.
    this.crests = scene.add.blitter(0, 0, TEXTURE_KEYS.seaCrest).setDepth(DEPTH.water + 0.5);
    scene.time.addEvent({
      delay: FRAME_MS,
      loop: true,
      callback: () => this.nextFrame(),
    });
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.streamer.clear();
      this.jobs.clear();
    });
  }

  /** Numbers for the performance report and dev checks. `texels` counts every chunk texture. */
  get stats(): {
    active: number;
    cached: number;
    empty: number;
    builds: number;
    sea: number;
    crests: number;
    texels: number;
    textures: number;
    last: StreamResult | null;
    /** Overlays finished and waiting (prefetched), unfinished jobs, prefetch still to do. */
    ready: number;
    jobs: number;
    prefetchLeft: number;
    /** Time spent on chunk jobs in the last update (ms). */
    jobMs: number;
  } {
    let texels = 0;
    let textures = 0;
    this.streamer.forEachDrawn((d) => {
      texels += d.ground.width * d.ground.height * d.keys.length;
      textures += d.keys.length;
    });
    return {
      active: this.streamer.activeCount,
      cached: this.streamer.drawnCount,
      empty: this.streamer.emptyCount,
      builds: this.streamer.buildCount,
      sea: this.seaUsed,
      crests: this.crestsShown,
      texels,
      textures,
      last: this.lastResult,
      ready: this.jobs.readyCount,
      jobs: this.jobs.jobCount,
      prefetchLeft: this.prefetchLeft,
      jobMs: this.lastJobMs,
    };
  }

  /**
   * Changes the area the camera may show (P13.3: dev checks of other regions). Drawn chunks are
   * kept (their pixels do not depend on the limits); only their crops are redone.
   */
  setLimits(limits: SceneRect): void {
    this.limits = { ...limits };
    this.streamer.forEachDrawn((d) => this.cropChunk(d.ground, d.image));
    this.lastView = null;
  }

  /**
   * Brings the ground in line with the view. Cheap when the view did not move and nothing is
   * waiting. `firstFill` builds every visible chunk at once (scene start, a load or a jump: nothing
   * may be missing on the first frame). `lead` (scene pixels) is where the view is heading: the
   * chunks there are prepared ahead of time (P13.4), so travelling never waits for the ground.
   */
  update(view: SceneRect, firstFill = false, lead: Point | null = null): void {
    const idle = (this.lastResult?.pending ?? 0) === 0 && this.prefetchLeft === 0;
    if (!firstFill && this.lastView && sameRect(view, this.lastView) && idle && !lead) {
      return;
    }
    this.lastView = { ...view };
    const plan = streamPlan(view, this.limits, lead);
    this.layoutSea(plan.shown);
    const todo = (list: readonly ChunkCoord[]): ChunkCoord[] => list.filter((c) => !this.streamer.isDrawn(c) && !this.streamer.isEmpty(c));
    const missing = todo(plan.wanted);
    const t0 = performance.now();
    if (firstFill) {
      // Scene start or a jump: every chunk on screen now, in one go.
      for (const c of missing) this.jobs.finishNow(c);
      this.prefetchLeft = todo(plan.prefetch).length;
    } else {
      const order = [...missing, ...todo(plan.prefetch)];
      const deadline = t0 + JOB_BUDGET_MS;
      const r = order.length > 0 ? this.jobs.run(order, () => performance.now() >= deadline) : { left: 0 };
      this.prefetchLeft = r.left;
    }
    this.lastJobMs = performance.now() - t0;
    this.lastResult = this.streamer.update(plan.wanted, firstFill ? Number.POSITIVE_INFINITY : UPLOADS_PER_FRAME);
  }

  /** The streamer asks for a chunk's drawing: the finished overlay as a texture, or not yet. */
  private takeChunk(c: ChunkCoord): ChunkDrawing | null | typeof CHUNK_PENDING {
    const ground = this.jobs.take(c);
    if (ground === undefined) return CHUNK_PENDING;
    return this.buildChunk(ground);
  }

  /**
   * The crests over the part of the sea on screen, for the current frame. Only whole blocks
   * inside the shown area (itself inside the limits) are stamped, as the cropped sea showed.
   */
  private layoutCrests(): void {
    const blocks = this.seaShown ? seaCrestBlocks(this.seaShown, this.frame) : [];
    const n = blocks.length / 2;
    for (let i = 0; i < n; i++) {
      const x = blocks[2 * i] * GROUND_BLOCK;
      const y = blocks[2 * i + 1] * GROUND_BLOCK;
      const bob = this.crestBobs[i];
      if (bob) {
        bob.setPosition(x, y);
        if (!bob.visible) bob.setVisible(true);
      } else {
        this.crestBobs.push(this.crests.create(x, y));
      }
    }
    for (let i = n; i < this.crestsShown; i++) this.crestBobs[i].setVisible(false);
    this.crestsShown = n;
  }

  /** Sea copies covering the view, each aligned to the repeat so the pattern is world-fixed. */
  private layoutSea(view: SceneRect | null): void {
    this.seaShown = view ? { ...view } : null;
    this.layoutCrests();
    if (!view) {
      for (const img of this.sea) img.setVisible(false);
      this.seaUsed = 0;
      return;
    }
    const i0 = Math.floor(view.x / SEA_W);
    const i1 = Math.floor((view.x + view.width) / SEA_W);
    const j0 = Math.floor(view.y / SEA_H);
    const j1 = Math.floor((view.y + view.height) / SEA_H);
    let n = 0;
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const img = this.sea[n] ?? this.makeSeaImage();
        img.setPosition(i * SEA_W, j * SEA_H).setVisible(true);
        const crop = cropInTexels({ x: i * SEA_W, y: j * SEA_H, width: SEA_W, height: SEA_H }, this.limits, GROUND_BLOCK);
        if (crop) img.setCrop(crop.x, crop.y, crop.width, crop.height);
        else img.setCrop();
        n++;
      }
    }
    for (let k = n; k < this.sea.length; k++) this.sea[k].setVisible(false);
    this.seaUsed = n;
  }

  private makeSeaImage(): Phaser.GameObjects.Image {
    const img = this.scene.add
      .image(0, 0, TEXTURE_KEYS.sea(0))
      .setOrigin(0, 0)
      .setScale(GROUND_BLOCK)
      .setDepth(DEPTH.water);
    this.sea.push(img);
    return img;
  }

  private buildChunk(ground: ChunkGround | null): ChunkDrawing | null {
    if (!ground) return null;
    const keys: string[] = [];
    // A chunk that looks the same in every frame (land only) gets one texture, not four.
    for (let f = 0; f < (ground.animated ? GROUND_FRAME_COUNT : 1); f++) {
      const key = TEXTURE_KEYS.groundChunk(ground.key, f);
      if (this.scene.textures.exists(key)) this.scene.textures.remove(key);
      const canvas = this.scene.textures.createCanvas(key, ground.width, ground.height);
      if (!canvas) throw new Error(`could not create texture '${key}'`);
      const ctx = canvas.getContext();
      const data = ctx.createImageData(ground.width, ground.height);
      data.data.set(ground.frames[f]);
      ctx.putImageData(data, 0, 0);
      canvas.refresh();
      keys.push(key);
    }
    const image = this.scene.add
      .image(ground.x, ground.y, keys[this.frame % keys.length])
      .setOrigin(0, 0)
      .setScale(GROUND_BLOCK)
      // Above the sea, below every other ground layer, exactly where the old image was.
      .setDepth(DEPTH.water + 1);
    this.cropChunk(ground, image);
    return { ground, image, keys };
  }

  private cropChunk(ground: ChunkGround, image: Phaser.GameObjects.Image): void {
    const crop = cropInTexels({ x: ground.x, y: ground.y, width: ground.width * GROUND_BLOCK, height: ground.height * GROUND_BLOCK }, this.limits, GROUND_BLOCK);
    if (crop) image.setCrop(crop.x, crop.y, crop.width, crop.height);
    else image.setCrop();
  }

  private disposeChunk(d: ChunkDrawing): void {
    d.image.destroy();
    for (const key of d.keys) {
      if (this.scene.textures.exists(key)) this.scene.textures.remove(key);
    }
  }

  private nextFrame(): void {
    this.frame = (this.frame + 1) % GROUND_FRAME_COUNT;
    this.layoutCrests();
    this.streamer.forEachDrawn((d) => {
      if (d.keys.length > 1) d.image.setTexture(d.keys[this.frame]);
    });
  }
}
