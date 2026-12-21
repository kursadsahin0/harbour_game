import type { Point } from '../types';
import { sceneDeltaToTile, type TilePoint } from '../render/iso';

/**
 * Pure movement maths, free of Phaser so it can be tested directly.
 *
 * Input is a direction on screen (x right, y down, length at most 1). It is converted
 * into a tile offset, so "up" on the screen walks diagonally across the isometric grid.
 */

/** Clamps a 2D direction to length 1: diagonal input is not faster than straight input. */
export function clampLength(v: Point): Point {
  const len = Math.hypot(v.x, v.y);
  if (len <= 1) {
    return v;
  }
  return { x: v.x / len, y: v.y / len };
}

/**
 * Converts a screen-space displacement (world pixels) into a tile-space displacement.
 * Inverse of the linear part of toScreen(): screen = (dtx - dty) * halfW, (dtx + dty) * halfH.
 */
export function screenDeltaToTile(dx: number, dy: number): TilePoint {
  return sceneDeltaToTile(dx, dy);
}

/** Distance in world pixels for one step: direction times speed times elapsed time. */
export function stepDistancePx(direction: Point, speedPxPerSec: number, deltaMs: number): Point {
  const seconds = Math.max(0, deltaMs) / 1000;
  return { x: direction.x * speedPxPerSec * seconds, y: direction.y * speedPxPerSec * seconds };
}
