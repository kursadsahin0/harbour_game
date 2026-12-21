import { PixelGrid } from '../pixel/grid';

export type PlayerDir = 'down' | 'up' | 'side';

/** Frame size of the player sprite, in pixels. Feet are on the last row. */
export const PLAYER_W = 16;
export const PLAYER_H = 24;

/**
 * One frame of the player: a red-haired harbor worker in a blue jacket and green cap.
 * `step` 0 and 1 are the two walk poses; step 0 doubles as the idle pose.
 * Art follows the harbor's light: top-left lit, right and bottom shaded.
 */
export function buildPlayerFrame(dir: PlayerDir, step: 0 | 1): PixelGrid {
  const g = new PixelGrid(PLAYER_W, PLAYER_H);
  g.anchorX = 8;
  g.anchorY = PLAYER_H - 1;

  if (dir === 'side') {
    buildSide(g, step);
  } else {
    buildFront(g, dir === 'up', step);
  }

  g.outline();
  g.bevel();
  return g;
}

/** Front (down) or back (up) view. */
function buildFront(g: PixelGrid, back: boolean, step: 0 | 1): void {
  // Cap and hair.
  g.fillRect(4, 1, 8, 3, 'hullGreen');
  g.fillRect(3, 4, 10, 1, 'hullGreen-');
  g.fillRect(4, 4, 2, 4, 'hair');
  g.fillRect(10, 4, 2, 4, 'hair');
  // Head: face from the front, all hair from the back.
  if (back) {
    g.fillRect(5, 5, 6, 6, 'hair');
  } else {
    g.fillRect(5, 5, 6, 6, 'skin');
    g.set(6, 8, 'outline');
    g.set(9, 8, 'outline');
  }
  // Jacket, arms, hands.
  g.fillRect(4, 11, 8, 7, 'hullBlue');
  g.fillRect(2, 12, 2, 5, 'hullBlue');
  g.fillRect(12, 12, 2, 5, 'hullBlue');
  g.fillRect(2, 17, 2, 1, 'skin');
  g.fillRect(12, 17, 2, 1, 'skin');
  g.fillRect(4, 16, 8, 1, 'woodDark'); // belt
  // Legs: the two poses swap which leg is lifted.
  if (step === 0) {
    g.fillRect(5, 18, 2, 4, 'net');
    g.fillRect(9, 18, 2, 4, 'net');
    g.fillRect(5, 22, 2, 1, 'woodDark');
    g.fillRect(9, 22, 2, 1, 'woodDark');
  } else {
    g.fillRect(5, 18, 2, 3, 'net');
    g.fillRect(9, 17, 2, 5, 'net');
    g.fillRect(5, 21, 2, 1, 'woodDark');
    g.fillRect(9, 22, 2, 1, 'woodDark');
  }
}

/** Profile view facing right. The left direction is this frame mirrored. */
function buildSide(g: PixelGrid, step: 0 | 1): void {
  g.fillRect(5, 1, 6, 3, 'hullGreen');
  g.fillRect(4, 4, 8, 1, 'hullGreen-');
  g.fillRect(5, 4, 2, 4, 'hair'); // hair at the back of the head
  g.fillRect(7, 5, 4, 6, 'skin');
  g.set(10, 8, 'outline'); // eye
  g.fillRect(5, 11, 6, 7, 'hullBlue');
  // Arm swings forward and back with the step.
  const armX = step === 0 ? 8 : 7;
  g.fillRect(armX, 12, 2, 5, 'hullBlue');
  g.fillRect(armX, 17, 2, 1, 'skin');
  g.fillRect(5, 16, 6, 1, 'woodDark');
  if (step === 0) {
    g.fillRect(6, 18, 2, 4, 'net');
    g.fillRect(9, 18, 2, 4, 'net');
    g.fillRect(6, 22, 3, 1, 'woodDark');
    g.fillRect(9, 22, 3, 1, 'woodDark');
  } else {
    g.fillRect(5, 18, 2, 3, 'net');
    g.fillRect(10, 18, 2, 5, 'net');
    g.fillRect(5, 21, 3, 1, 'woodDark');
    g.fillRect(10, 22, 3, 1, 'woodDark');
  }
}

/** Frame names in the sheet, in order, with the x offset of each frame. */
export const PLAYER_FRAME_NAMES: ReadonlyArray<{ name: string; dir: PlayerDir; step: 0 | 1 }> = [
  { name: 'down-0', dir: 'down', step: 0 },
  { name: 'down-1', dir: 'down', step: 1 },
  { name: 'up-0', dir: 'up', step: 0 },
  { name: 'up-1', dir: 'up', step: 1 },
  { name: 'side-0', dir: 'side', step: 0 },
  { name: 'side-1', dir: 'side', step: 1 },
];

/** All player frames packed into one sheet, side by side. */
export function buildPlayerSheet(): PixelGrid {
  const sheet = new PixelGrid(PLAYER_FRAME_NAMES.length * PLAYER_W, PLAYER_H);
  PLAYER_FRAME_NAMES.forEach((f, i) => {
    sheet.overlay(buildPlayerFrame(f.dir, f.step), i * PLAYER_W, 0);
  });
  return sheet;
}
