import Phaser from 'phaser';
import { DEPTH } from '../render/lighting';
import { tileAt, toScreen, type TileRect } from '../render/iso';
import type { Point } from '../types';

/** Railing height above the deck, in scene pixels. */
const POST_HEIGHT = 13;
const RAIL_TOP = 12;
const RAIL_MID = 6;
/** Length of each railing piece, in tiles, out from the pier into the channel. */
const RAIL_TILES = 1.7;

const WOOD = {
  outline: 0x2b1a10,
  post: 0x6b4426,
  rail: 0x8a5a34,
  railHot: 0xc08a4e,
  highlight: 0xb07a46,
} as const;

const RIPPLE = 0xd8f3f1;

interface Segment {
  readonly a: Point;
  readonly b: Point;
  readonly g: Phaser.GameObjects.Graphics;
}

/**
 * The rod fishing spot on the water (GDD 3): at each end of the channel between the piers, a short
 * low wooden railing at right angles to the left pier, and ripples that spread over the water in the middle, so
 * the water between them reads as the fishing spot. Each tile edge is its own Graphics sorted by its base y, like other
 * standing objects, so the player walks in front of or behind it correctly. Mouse hover warms the
 * wood (touch has no hover). Presentation only; the cast rules live in systems/ext/spotCast.ts.
 */
export class InteractionZone {
  private readonly area: TileRect;
  private readonly segments: Segment[] = [];
  private highlighted = false;

  constructor(scene: Phaser.Scene, area: TileRect) {
    this.area = area;
    const { tx0, ty0, tx1, ty1 } = area;
    const add = (a: Point, b: Point): void => {
      const g = scene.add.graphics().setDepth(Math.max(a.y, b.y));
      this.segments.push({ a, b, g });
    };
    // At both ends of the channel, a short piece at right angles to the pier on the left of the
    // screen; the rest of each end stays open.
    for (const ty of [ty0, ty1 + 1]) {
      const pieces = [
        [toScreen(tx0, ty), toScreen(tx0 + RAIL_TILES, ty)],
        [toScreen(tx1 + 1 - RAIL_TILES, ty), toScreen(tx1 + 1, ty)],
      ] as const;
      const left = pieces.reduce((best, p) => (p[0].x + p[1].x < best[0].x + best[1].x ? p : best));
      add(left[0], left[1]);
    }

    // Ripples on the water in the middle of the spot: fish are here.
    const world = [toScreen(tx0, ty0), toScreen(tx1 + 1, ty0), toScreen(tx1 + 1, ty1 + 1), toScreen(tx0, ty1 + 1)];
    const cx = world.reduce((s, p) => s + p.x, 0) / 4;
    const cy = world.reduce((s, p) => s + p.y, 0) / 4;
    const w = Math.abs(world[1].x - world[3].x);
    const h = Math.abs(world[2].y - world[0].y);
    const ripples = scene.add.graphics().setDepth(DEPTH.flat).setPosition(cx, cy);
    // Three rings, a third of a cycle apart, each growing out of the middle and fading away.
    const drawRipples = (t: number): void => {
      ripples.clear();
      for (let i = 0; i < 3; i++) {
        const phase = (t + i / 3) % 1;
        const k = 0.06 + 0.42 * phase;
        ripples.lineStyle(2, RIPPLE, 0.9 * (1 - phase));
        ripples.strokeEllipse(0, 0, w * k, h * k);
      }
    };
    drawRipples(0);
    scene.tweens.addCounter({ from: 0, to: 1, duration: 2700, repeat: -1, onUpdate: (tween) => drawRipples(tween.getValue() ?? 0) });
    this.draw();
  }

  /** True when a world-pixel point lies on one of the zone's tiles. */
  contains(worldPoint: Point): boolean {
    const t = tileAt(worldPoint);
    const { tx0, ty0, tx1, ty1 } = this.area;
    return t.tx >= tx0 && t.tx <= tx1 && t.ty >= ty0 && t.ty <= ty1;
  }

  setHighlighted(on: boolean): void {
    if (this.highlighted === on) {
      return;
    }
    this.highlighted = on;
    this.draw();
  }

  private draw(): void {
    const railColour = this.highlighted ? WOOD.railHot : WOOD.rail;
    for (const { a, b, g } of this.segments) {
      g.clear();
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      // Rails: a dark outline under a lighter plank, at two heights.
      for (const h of [RAIL_MID, RAIL_TOP]) {
        g.lineStyle(4, WOOD.outline, 1);
        g.lineBetween(a.x, a.y - h, b.x, b.y - h);
        g.lineStyle(2, railColour, 1);
        g.lineBetween(a.x, a.y - h, b.x, b.y - h);
      }
      // Posts at both ends and in the middle.
      for (const p of [a, mid, b]) {
        g.fillStyle(WOOD.outline, 1);
        g.fillRect(Math.round(p.x) - 2, Math.round(p.y) - POST_HEIGHT - 1, 4, POST_HEIGHT + 2);
        g.fillStyle(WOOD.post, 1);
        g.fillRect(Math.round(p.x) - 1, Math.round(p.y) - POST_HEIGHT, 2, POST_HEIGHT);
        g.fillStyle(WOOD.highlight, 1);
        g.fillRect(Math.round(p.x) - 1, Math.round(p.y) - POST_HEIGHT, 2, 1);
      }
    }
  }
}
