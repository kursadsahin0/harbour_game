import type { SceneRect } from '../render/iso';

/**
 * Where the atmosphere effects (night tint, cloud shadows, gulls) play (P13.2): around the view
 * (one view size on every side), but never outside the area the camera may show. While the
 * camera is limited to the harbor, that is always the whole harbor, exactly as before P13.2; in a
 * larger world it follows the view instead of covering the whole world.
 */
export function effectsArea(view: SceneRect, cameraBounds: SceneRect): SceneRect {
  const x0 = Math.max(view.x - view.width, cameraBounds.x);
  const y0 = Math.max(view.y - view.height, cameraBounds.y);
  const x1 = Math.min(view.x + 2 * view.width, cameraBounds.x + cameraBounds.width);
  const y1 = Math.min(view.y + 2 * view.height, cameraBounds.y + cameraBounds.height);
  if (x1 <= x0 || y1 <= y0) return { ...view };
  return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
}

export function sameRect(a: SceneRect, b: SceneRect): boolean {
  return a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;
}
