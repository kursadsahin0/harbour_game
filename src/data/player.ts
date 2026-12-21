/**
 * Player tuning in one place. Speed is in screen pixels per second, so it feels the
 * same at every zoom level. Tile distances are in tiles (see render/iso.ts).
 */
export const PLAYER = {
  /** Walking speed, in world pixels per second. */
  moveSpeedPx: 60,
  /** Half-size of the feet's collision box, in tiles. */
  feetRadiusTiles: 0.3,
  /** Maximum distance from the player's feet to an object to interact with it, in tiles. */
  interactRadiusTiles: 1.8,
  /** Spawn on the main pier, clear of the decor. */
  spawn: { tx: 12.5, ty: 11.5 },
} as const;
