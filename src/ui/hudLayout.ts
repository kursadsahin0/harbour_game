/**
 * HUD placement rules as plain numbers, tested without Phaser (P13.8).
 *
 * The fleet line ("⛵ Kayık 1 0:42 · Kayık 2 📦 depo dolu") is right-aligned under the coins. On a
 * phone in portrait the tutorial hint below the quest tracker reaches far to the right, and a
 * long fleet line grew left across it. The line now wraps into the room right of the hint, but
 * only where the two share rows on screen; elsewhere it stays one line, as before.
 */
export interface HudBox {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** Narrowest wrap for the fleet line: one boat entry still fits on a row. */
export const FLEET_LINE_MIN_W = 140;
const GAP = 8;
const EDGE = 12;

/**
 * Word-wrap width for the fleet line, or null for no wrap.
 * @param screenW HUD width
 * @param fleetTop top of the fleet line
 * @param lineH height of the fleet line as one row
 * @param hint the tutorial hint's box, or null when it is hidden
 */
export function fleetLineWrap(screenW: number, fleetTop: number, lineH: number, hint: HudBox | null): number | null {
  if (!hint || hint.w <= 0 || hint.h <= 0) return null;
  const sharesRows = fleetTop < hint.y + hint.h && fleetTop + lineH > hint.y;
  if (!sharesRows) return null;
  const room = screenW - EDGE - (hint.x + hint.w) - GAP;
  return Math.max(FLEET_LINE_MIN_W, Math.floor(room));
}
