import Phaser from 'phaser';
import { ambientAnchor, originOf, TEXTURE_KEYS } from '../assets/textures';
import { toScreen, type SceneRect } from '../render/iso';
import { DEPTH } from '../render/lighting';
import { CHUNK_MARGIN_PX, chunkKey, chunkSceneBounds, chunksInView, expandRect, rectsOverlap, type ChunkCoord } from '../world/chunks';
import { chunkDetails, type StandingPiece } from '../world/scatter';
import type { TerrainView } from '../world/terrain';
import { sameRect } from '../world/viewArea';

/** Seaweed sways between its two frames on this beat (ms), slower than the water. */
const SWAY_MS = 620;

const STANDING_KEY: Readonly<Record<StandingPiece, string>> = {
  'boulder-stone': TEXTURE_KEYS.boulder('stone'),
  'boulder-basalt': TEXTURE_KEYS.boulder('basalt'),
  cairn: TEXTURE_KEYS.cairn,
};

interface ChunkPieces {
  readonly coord: ChunkCoord;
  shown: boolean;
  readonly bobs: Phaser.GameObjects.Bob[];
  readonly weed: Phaser.GameObjects.Bob[];
  readonly images: Phaser.GameObjects.Image[];
}

/**
 * Environmental details (P13.7) for the chunks in view, from world/scatter.ts. Flat details are
 * bobs of one Blitter on the ambience atlas, just above the ground; standing pieces are images
 * depth-sorted with everything else by their base line. A chunk's pieces are made when it comes
 * into view (with the ground's margin) and freed when it leaves, so the cost follows the view,
 * not the world. Nothing here touches collision.
 */
export class WorldDetails {
  private readonly flat: Phaser.GameObjects.Blitter;
  private readonly chunks = new Map<string, ChunkPieces>();
  /** The scatter of chunks seen before (plain data, a few KB): coming back costs no recompute. */
  private readonly scatter = new Map<string, ReturnType<typeof chunkDetails>>();
  private lastView: SceneRect | null = null;
  /** Chunks wanted but not built yet, built one per frame. */
  private pending: ChunkCoord[] = [];
  private swayMs = 0;
  private sway = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly terrain: TerrainView,
  ) {
    this.flat = scene.add.blitter(0, 0, TEXTURE_KEYS.ambient).setDepth(DEPTH.ground + 1);
  }

  /** Numbers for the performance report. */
  get stats(): { chunks: number; flat: number; standing: number } {
    let flat = 0;
    let standing = 0;
    for (const c of this.chunks.values()) {
      flat += c.bobs.length;
      standing += c.images.length;
    }
    return { chunks: this.chunks.size, flat, standing };
  }

  update(view: SceneRect, deltaMs: number): void {
    if (!this.lastView || !sameRect(view, this.lastView)) {
      this.lastView = { ...view };
      this.stream(view);
    }
    // One new chunk per frame: a fast pan spreads the work instead of building several at once
    // (chunks are wanted a margin ahead of the view, so they are ready before they show).
    const next = this.pending.shift();
    if (next && !this.chunks.has(chunkKey(next))) {
      const pieces = this.build(next);
      this.chunks.set(chunkKey(next), pieces);
      this.showIfSeen(pieces, view);
    }
    this.swayMs += deltaMs;
    if (this.swayMs >= SWAY_MS) {
      this.swayMs %= SWAY_MS;
      this.sway ^= 1;
      for (const c of this.chunks.values()) {
        for (const b of c.weed) b.setFrame(`seaweed-${this.sway}`);
      }
    }
  }

  private stream(view: SceneRect): void {
    const wanted = new Map<string, ChunkCoord>();
    for (const c of chunksInView(view, CHUNK_MARGIN_PX)) wanted.set(chunkKey(c), c);
    for (const [key, pieces] of this.chunks) {
      if (wanted.has(key)) continue;
      for (const b of pieces.bobs) b.destroy();
      for (const i of pieces.images) i.destroy();
      this.chunks.delete(key);
    }
    this.pending = [...wanted.entries()].filter(([key]) => !this.chunks.has(key)).map(([, c]) => c);
    // The first time (nothing built yet) the view's chunks are built at once, so the world never
    // opens bare.
    if (this.chunks.size === 0) {
      for (const c of this.pending) this.chunks.set(chunkKey(c), this.build(c));
      this.pending = [];
    }
    for (const pieces of this.chunks.values()) this.showIfSeen(pieces, view);
  }

  /**
   * Chunks are kept a margin ahead of the view so they are ready, but only those the camera
   * actually shows are drawn: the Blitter skips hidden bobs.
   */
  private showIfSeen(pieces: ChunkPieces, view: SceneRect): void {
    const shown = rectsOverlap(chunkSceneBounds(pieces.coord), expandRect(view, 32));
    if (shown === pieces.shown) return;
    pieces.shown = shown;
    for (const b of pieces.bobs) b.setVisible(shown);
    for (const i of pieces.images) i.setVisible(shown);
  }

  private build(c: ChunkCoord): ChunkPieces {
    const pieces: ChunkPieces = { coord: c, shown: true, bobs: [], weed: [], images: [] };
    const key = chunkKey(c);
    let list = this.scatter.get(key);
    if (!list) {
      list = chunkDetails(c, this.terrain);
      this.scatter.set(key, list);
    }
    for (const d of list) {
      const p = toScreen(d.tx, d.ty);
      if (d.standing) {
        const key = STANDING_KEY[d.kind as StandingPiece];
        const o = originOf(key);
        const img = this.scene.add.image(Math.round(p.x), Math.round(p.y), key).setOrigin(o.x, o.y).setDepth(p.y);
        pieces.images.push(img);
        continue;
      }
      const frame = d.kind === 'seaweed-0' || d.kind === 'seaweed-1' ? `seaweed-${this.sway}` : d.kind;
      const a = ambientAnchor(d.kind);
      // Flat details belong to the ground, so they snap to its 2 x 2 px blocks.
      const bob = this.flat.create(Math.round((p.x - a.x) / 2) * 2, Math.round((p.y - a.y) / 2) * 2, frame);
      pieces.bobs.push(bob);
      if (frame.startsWith('seaweed')) pieces.weed.push(bob);
    }
    return pieces;
  }
}
