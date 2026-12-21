/**
 * Display constants. Single source for resolution and camera limits.
 *
 * - `baseWidth` x `baseHeight` is the pixel-art design resolution. Art is drawn
 *   for this size and the camera zooms it by a whole number to fill the window.
 * - The scrollable area is not here: it comes from the world grid (world/worldGrid.ts,
 *   HARBOR_SCENE_BOUNDS = 1056 x 576 scene pixels), so it can never drift from the tiles.
 */
export const DISPLAY = {
  baseWidth: 640,
  baseHeight: 360,
  backgroundColor: '#0b3d47',
  maxZoom: 4,
  /**
   * The world area the camera shows at least (D-P15-16): 576 x 324 scene pixels, about 1.11x closer
   * than the 640 x 360 design (512 x 288 was tried first and felt too close). The zoom fits this area into the window and may be fractional, so every
   * window size gets the same closeness (whole-number zoom left 640–1279 px windows at zoom 1).
   */
  viewWidth: 576,
  viewHeight: 324,
} as const;
