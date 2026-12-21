import type { SceneRect } from '../render/iso';

/** The overlap of two rectangles, or null when they do not meet. */
export function clipRect(a: SceneRect, b: SceneRect): SceneRect | null {
  const x0 = Math.max(a.x, b.x);
  const y0 = Math.max(a.y, b.y);
  const x1 = Math.min(a.x + a.width, b.x + b.width);
  const y1 = Math.min(a.y + a.height, b.y + b.height);
  if (x1 <= x0 || y1 <= y0) return null;
  return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
}

/**
 * The part of an image (at `image`, drawn at `scale` scene pixels per texel) that lies inside
 * `limits`, in whole texels of the image's texture, or null when it is entirely inside (no crop
 * needed). An image entirely outside gets an empty crop.
 */
export function cropInTexels(image: SceneRect, limits: SceneRect, scale: number): SceneRect | null {
  const inside = clipRect(image, limits);
  if (!inside) return { x: 0, y: 0, width: 0, height: 0 };
  if (inside.width === image.width && inside.height === image.height) return null;
  const x0 = Math.ceil((inside.x - image.x) / scale);
  const y0 = Math.ceil((inside.y - image.y) / scale);
  const x1 = Math.floor((inside.x + inside.width - image.x) / scale);
  const y1 = Math.floor((inside.y + inside.height - image.y) / scale);
  return { x: x0, y: y0, width: Math.max(0, x1 - x0), height: Math.max(0, y1 - y0) };
}
