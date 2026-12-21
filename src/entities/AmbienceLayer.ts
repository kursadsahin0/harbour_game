import Phaser from 'phaser';
import { TEXTURE_KEYS } from '../assets/textures';
import type { SceneRect } from '../render/iso';
import { DEPTH } from '../render/lighting';
import type { TerrainView } from '../world/terrain';
import { rainDrops, rainSplashes, seabirds, seaGlints, WakeTrails } from '../world/ambience';
import { expandRect } from '../world/chunks';

/** The view may move this far (px) before glints and rings are laid out again between beats. */
const RELAYOUT_PX = 32;

/** Animation tick of glints and splashes (ms): close to the ground's own 260 ms beat. */
const TICK_MS = 180;

/** A boat's stern this frame, for its wake. */
export interface Stern {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly moving: boolean;
}

/** Bobs of one Blitter reused frame after frame: no objects are made or freed while playing. */
class BobPool {
  private readonly bobs: Phaser.GameObjects.Bob[] = [];
  /** Frame name each bob shows (Bob.frame is not public in Phaser's types). */
  private readonly frames: string[] = [];
  private shown = 0;

  constructor(readonly blitter: Phaser.GameObjects.Blitter) {}

  get count(): number {
    return this.shown;
  }

  set(i: number, x: number, y: number, frame: string): void {
    const bob = this.bobs[i];
    if (bob) {
      bob.setPosition(x, y);
      if (this.frames[i] !== frame) {
        bob.setFrame(frame);
        this.frames[i] = frame;
      }
      if (!bob.visible) bob.setVisible(true);
    } else {
      this.bobs.push(this.blitter.create(x, y, frame));
      this.frames.push(frame);
    }
  }

  /** Hides every bob from `n` on (the ones not used this frame). */
  finish(n: number): void {
    for (let i = n; i < this.shown; i++) this.bobs[i].setVisible(false);
    this.shown = n;
  }
}

/**
 * The world's moving ambience (P13.7), drawn over the ground and under the night tint:
 * - sea glints (calm in the harbor, livelier at Grey Wind and in the Far Waters),
 * - foam wakes behind moving boats,
 * - rain streaks and rain rings on the water on rainy days,
 * - small flocks of distant seabirds by day.
 * Positions come from world/ambience.ts (fixed in the world, only for the view), so the camera
 * never makes them slide or jump, and nothing outside the view is worked on. Each effect is one
 * Blitter on the ambience atlas with a reused pool of bobs.
 */
export class AmbienceLayer {
  private readonly glints: BobPool;
  private readonly wakes: BobPool;
  private readonly rain: BobPool;
  private readonly splashes: BobPool;
  private readonly birds: BobPool;
  private readonly trails = new WakeTrails();
  private tick = 0;
  private tickMs = 0;
  private lastView: SceneRect | null = null;
  private lastTick = -1;
  private raining = false;

  constructor(
    scene: Phaser.Scene,
    private readonly terrain: TerrainView,
  ) {
    // Bobs are placed in scene pixels; block-scale art is already 2 texels per pixel in the atlas
    // (Phaser 4's Blitter ignores its own scale).
    const blit = (depth: number): BobPool => new BobPool(scene.add.blitter(0, 0, TEXTURE_KEYS.ambient).setDepth(depth));
    // Glints sit between the still sea and the chunk overlays, as the crests do: shallows, land
    // and docks cover them, so they only ever show on the open sea.
    this.glints = blit(DEPTH.water + 0.6);
    this.wakes = blit(DEPTH.ground + 2);
    this.splashes = blit(DEPTH.ground + 3);
    this.rain = blit(DEPTH.nightOverlay - 2);
    this.birds = blit(DEPTH.nightOverlay - 3);
    this.rain.blitter.setAlpha(0.7);
    this.splashes.blitter.setAlpha(0.8);
  }

  /** Numbers for the performance report and dev checks. */
  get stats(): { glints: number; wakes: number; rain: number; splashes: number; birds: number } {
    return { glints: this.glints.count, wakes: this.wakes.count, rain: this.rain.count, splashes: this.splashes.count, birds: this.birds.count };
  }

  /**
   * One frame. `view` is what the camera shows, `sterns` the boats that may leave a wake,
   * `raining` and `night` from the weather and the clock, `low` the reduced effects of touch
   * devices (half the rain and glints).
   */
  update(view: SceneRect, timeMs: number, deltaMs: number, sterns: readonly Stern[], raining: boolean, night: boolean, low: boolean): void {
    this.tickMs += deltaMs;
    if (this.tickMs >= TICK_MS) {
      this.tick += Math.floor(this.tickMs / TICK_MS);
      this.tickMs %= TICK_MS;
    }
    const area = expandRect(view, 16);
    // Glints and rings are laid out on their own beat, and while the camera moves only once it has
    // gone a little way (their area has a margin), so a fast pan does not redo them every frame.
    const last = this.lastView;
    const moved =
      !last || last.width !== view.width || last.height !== view.height || Math.abs(view.x - last.x) > RELAYOUT_PX || Math.abs(view.y - last.y) > RELAYOUT_PX;
    const ticked = this.tick !== this.lastTick;
    this.lastTick = this.tick;

    if (moved || ticked || raining !== this.raining) {
      this.lastView = { ...view };
      const laid = expandRect(view, 16 + RELAYOUT_PX);
      this.layoutGlints(laid, low);
      this.layoutSplashes(laid, raining, low);
    }
    this.raining = raining;

    for (const s of sterns) this.trails.track(s.id, s.x, s.y, s.moving);
    this.trails.step(deltaMs);
    let n = 0;
    for (const p of this.trails.puffs) {
      this.wakes.set(n++, p.x - 4, p.y - 2, `wake-${WakeTrails.frameOf(p.age)}`);
    }
    this.wakes.finish(n);

    if (raining) {
      const drops = rainDrops(area, timeMs, low ? 0.5 : 1);
      let k = 0;
      // Even pixels: rain on the ground's 2 x 2 px grid, like everything else in the world.
      for (let i = 0; i < drops.length; i += 2) this.rain.set(k++, drops[i] & ~1, drops[i + 1] & ~1, 'rain');
      this.rain.finish(k);
    } else {
      this.rain.finish(0);
    }

    if (!night) {
      const b = seabirds(area, timeMs);
      let k = 0;
      for (let i = 0; i < b.length; i += 3) this.birds.set(k++, b[i] - 3, b[i + 1] - 1, `bird-${b[i + 2]}`);
      this.birds.finish(k);
    } else {
      this.birds.finish(0);
    }
  }

  private layoutGlints(area: SceneRect, low: boolean): void {
    const g = seaGlints(area, this.tick, this.terrain, low ? 0.5 : 1);
    let k = 0;
    for (let i = 0; i < g.length; i += 3) this.glints.set(k++, g[i], g[i + 1], `glint-${g[i + 2]}`);
    this.glints.finish(k);
  }

  private layoutSplashes(area: SceneRect, raining: boolean, low: boolean): void {
    if (!raining) {
      this.splashes.finish(0);
      return;
    }
    const s = rainSplashes(area, this.tick, this.terrain, low ? 0.5 : 1);
    let k = 0;
    for (let i = 0; i < s.length; i += 3) this.splashes.set(k++, s[i], s[i + 1], `splash-${s[i + 2]}`);
    this.splashes.finish(k);
  }
}
