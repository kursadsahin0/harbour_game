import { PixelGrid } from '../pixel/grid';

/**
 * "Interact" marker: a small cream speech bubble with a pixel E. Anchor is the tail
 * tip, so the marker sits right above the object it belongs to.
 */
export function buildPromptBubble(): PixelGrid {
  const g = new PixelGrid(11, 11);
  g.anchorX = 5;
  g.anchorY = 10;
  g.fillRect(1, 0, 9, 8, 'cabin');
  g.fillRect(4, 8, 3, 1, 'cabin');
  g.set(5, 9, 'cabin');
  // Pixel E, 3 wide and 5 tall, centred in the bubble.
  g.fillRect(4, 2, 3, 1, 'hullRed');
  g.fillRect(4, 2, 1, 5, 'hullRed');
  g.fillRect(4, 4, 2, 1, 'hullRed');
  g.fillRect(4, 6, 3, 1, 'hullRed');
  g.outline();
  return g;
}
