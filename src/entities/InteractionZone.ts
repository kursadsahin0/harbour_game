import Phaser from 'phaser';
import { DEPTH } from '../render/lighting';
import { tileAt, toScreen, type TileRect } from '../render/iso';
import type { Point } from '../types';

/**
 * A tappable area on the water, drawn as an isometric diamond outline. The prototype
 * only highlights it and reports a tap. Real fishing starts here in a later phase
 * (GDD 3); this class only provides the hit area.
 */
export class InteractionZone {
  private readonly graphics: Phaser.GameObjects.Graphics;
  private readonly area: TileRect;
  private highlighted = false;

  constructor(scene: Phaser.Scene, area: TileRect) {
    this.area = area;
    this.graphics = scene.add.graphics().setDepth(DEPTH.flat);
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
    const { tx0, ty0, tx1, ty1 } = this.area;
    const corners = [
      toScreen(tx0, ty0),
      toScreen(tx1 + 1, ty0),
      toScreen(tx1 + 1, ty1 + 1),
      toScreen(tx0, ty1 + 1),
    ];
    const g = this.graphics;
    g.clear();
    g.fillStyle(0xffffff, this.highlighted ? 0.16 : 0.05);
    g.lineStyle(1, this.highlighted ? 0xf2b33d : 0xd8f3f1, this.highlighted ? 1 : 0.6);
    g.beginPath();
    g.moveTo(corners[0].x, corners[0].y);
    for (const p of corners.slice(1)) {
      g.lineTo(p.x, p.y);
    }
    g.closePath();
    g.fillPath();
    g.strokePath();
  }
}
