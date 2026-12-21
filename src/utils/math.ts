import type { Point, Rect } from '../types';

/** Clamps `value` into the closed interval [min, max]. */
export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** True when `point` lies inside `rect` (edges inclusive on the left/top, exclusive on the right/bottom). */
export function pointInRect(point: Point, rect: Rect): boolean {
  return (
    point.x >= rect.x &&
    point.x < rect.x + rect.width &&
    point.y >= rect.y &&
    point.y < rect.y + rect.height
  );
}

/**
 * Camera zoom that fits a `viewWidth` x `viewHeight` world area inside the window (D-P15-16).
 * Fractional, so the closeness is the same on every window; rounded to 1/16 so the zoom does not
 * jitter with tiny resize steps. Capped at `maxZoom`; 1 for invalid sizes.
 */
export function computeCameraZoom(windowWidth: number, windowHeight: number, viewWidth: number, viewHeight: number, maxZoom: number): number {
  if (windowWidth <= 0 || windowHeight <= 0 || viewWidth <= 0 || viewHeight <= 0) return 1;
  const fit = Math.min(windowWidth / viewWidth, windowHeight / viewHeight);
  return Math.min(maxZoom, Math.max(1 / 16, Math.floor(fit * 16) / 16));
}

/**
 * Largest whole-number zoom at which a `baseWidth` x `baseHeight` design fits
 * inside the view. Keeps pixel art crisp (no uneven pixel sizes).
 *
 * If even zoom 1 does not fit (very small window), falls back to the exact
 * fractional fit so the picture still shows completely.
 */
export function computeIntegerZoom(
  viewWidth: number,
  viewHeight: number,
  baseWidth: number,
  baseHeight: number,
): number {
  if (viewWidth <= 0 || viewHeight <= 0 || baseWidth <= 0 || baseHeight <= 0) {
    return 1;
  }
  const integer = Math.floor(Math.min(viewWidth / baseWidth, viewHeight / baseHeight));
  if (integer >= 1) {
    return integer;
  }
  return Math.min(viewWidth / baseWidth, viewHeight / baseHeight);
}

/**
 * Camera centre along one axis (world units), kept so the visible area never
 * leaves the world. When the view is at least as large as the world, the world
 * is centred. `viewSize` is the visible size in world units (window / zoom).
 */
/**
 * clampCenterAxis for an area that starts at `min` instead of 0 (world areas can start at
 * negative scene coordinates, P13.1).
 */
export function clampCenterInRange(center: number, viewSize: number, min: number, size: number): number {
  return min + clampCenterAxis(center - min, viewSize, size);
}

export function clampCenterAxis(center: number, viewSize: number, worldSize: number): number {
  if (viewSize >= worldSize) {
    return worldSize / 2;
  }
  return clamp(center, viewSize / 2, worldSize - viewSize / 2);
}

/**
 * The scene-pixel rectangle a Phaser camera shows (P13.2), from its scroll, size and zoom. Phaser
 * zooms around the camera centre (origin 0.5): the centre is scroll + size / 2 and the view is
 * size / zoom around it. Computed directly, so it is right in the same frame the camera moved.
 */
export function cameraViewRect(
  scrollX: number,
  scrollY: number,
  width: number,
  height: number,
  zoom: number,
): { x: number; y: number; width: number; height: number } {
  const w = width / zoom;
  const h = height / zoom;
  return { x: scrollX + width / 2 - w / 2, y: scrollY + height / 2 - h / 2, width: w, height: h };
}
