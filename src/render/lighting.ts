import type { Point } from '../types';

/**
 * One light and one depth rule for the whole harbor.
 *
 * Light: the sun is top-left, so every sprite is bevelled light on its top/left
 * edges and shaded on its bottom/right edges (see PixelGrid.bevel). Shadows fall
 * to the bottom-right, by the same offset.
 *
 * Depth: the view is top-down at a 3/4 angle, not true isometric. Standing things
 * are sorted by their base line (bottom y), so a boat in front of the pier covers it.
 * Flat ground layers sit below every standing object.
 */
export const SUN = {
  /** Shadow offset from an object's base point, in world pixels (down-right). */
  shadowOffsetX: 3,
  shadowOffsetY: -2,
} as const;

/**
 * Depth bands. Standing objects use their base y, which across the whole world runs from
 * WORLD_SCENE_BOUNDS.y (-1024) to its bottom (3120) (P13.1), so the ground layers sit well below
 * and the overlays well above that range. Only the bands moved; their order and the small
 * offsets between them are unchanged, so the harbor draws exactly as before.
 */
export const DEPTH = {
  water: -20000,
  foam: -19900,
  ground: -19950,
  /** Floating or ground-level decoration (pier deck, lamp glow). */
  flat: -19800,
  /** Standing objects use their base y; these must stay above any base y in the world. */
  flyingAbove: 20000,
  /** Day/night tint over the whole world (P10). Above every standing object, below markers. */
  nightOverlay: 19990,
  /** Lamp glows and the lighthouse beam: drawn over the tint so they read as light. */
  lights: 19992,
  hud: 30000,
} as const;

/** Where a ground contact shadow is centred for an object whose base point is `base`. */
export function contactShadowCentre(base: Point): Point {
  return { x: base.x + SUN.shadowOffsetX, y: base.y + SUN.shadowOffsetY };
}
