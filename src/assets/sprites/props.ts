import { PixelGrid, type Material } from '../pixel/grid';

type Pt = readonly [number, number];

interface Faces {
  readonly top: Material;
  readonly left: Material;
  readonly right: Material;
}

/**
 * A box standing on a diamond footprint centred at (cx, baseY). Light comes from
 * the top-left, so the top face is lit, the left face is mid-tone, the right face is shaded.
 */
function isoBlock(g: PixelGrid, cx: number, baseY: number, hw: number, hh: number, h: number, faces: Faces): void {
  const front: Pt = [cx, baseY + hh];
  const right: Pt = [cx + hw, baseY];
  const left: Pt = [cx - hw, baseY];
  const back: Pt = [cx, baseY - hh];
  const lift = ([x, y]: Pt): Pt => [x, y - h];

  g.fillPolygon([left, front, lift(front), lift(left)], faces.left);
  g.fillPolygon([front, right, lift(right), lift(front)], faces.right);
  g.fillPolygon([lift(back), lift(right), lift(front), lift(left)], faces.top);
}

export type BoatColour = 'Red' | 'Blue' | 'Green';

/** Small open fishing boat seen from above at an angle, bow to the right. */
export function buildSmallBoat(colour: BoatColour): PixelGrid {
  const hull = `hull${colour}`;
  const g = new PixelGrid(40, 28);
  g.anchorX = 20;
  g.anchorY = 21;
  g.fillPolygon([[4, 14], [36, 14], [30, 23], [10, 23]], (_x, y) =>
    y <= 16 ? `${hull}+` : y <= 19 ? hull : `${hull}-`,
  );
  g.fillPolygon([[6, 13], [34, 13], [30, 15], [10, 15]], 'deck');
  g.fillRect(14, 7, 12, 6, 'cabin');
  g.fillRect(13, 5, 14, 2, 'roof');
  g.fillRect(16, 8, 2, 2, 'glass');
  g.fillRect(22, 8, 2, 2, 'glass');
  g.outline();
  g.bevel();
  return g;
}

/** Two-masted sailing boat with striped sails. `stripe` is the colour alternating with cream. */
export function buildSailBoat(hullFamily: 'hullRed' | 'hullGreen', stripe: string): PixelGrid {
  const g = new PixelGrid(60, 64);
  g.anchorX = 30;
  g.anchorY = 48;
  g.fillPolygon([[6, 42], [54, 42], [46, 54], [14, 54]], (_x, y) =>
    y <= 45 ? `${hullFamily}+` : y <= 49 ? hullFamily : `${hullFamily}-`,
  );
  g.fillPolygon([[10, 40], [50, 40], [45, 44], [15, 44]], 'deck');
  g.fillRect(29, 4, 2, 38, 'metal');
  const banded = (_x: number, y: number): Material => (Math.floor((y - 6) / 5) % 2 === 0 ? stripe : 'cloth2');
  g.fillPolygon([[27, 6], [27, 38], [9, 38]], banded);
  g.fillPolygon([[31, 12], [31, 38], [49, 38]], banded);
  g.outline();
  g.bevel();
  return g;
}

/** Rock cluster. Anchor is the ground contact centre. */
export function buildRock(size: 'large' | 'small'): PixelGrid {
  if (size === 'small') {
    const g = new PixelGrid(18, 13);
    g.anchorX = 9;
    g.anchorY = 9;
    g.fillEllipse(9, 8, 7, 4, 'stone');
    g.fillEllipse(5, 7, 3, 3, 'stone');
    g.outline();
    g.bevel();
    return g;
  }
  const g = new PixelGrid(36, 26);
  g.anchorX = 18;
  g.anchorY = 19;
  g.fillEllipse(18, 15, 15, 8, 'stone');
  g.fillEllipse(10, 12, 7, 6, 'stone');
  g.fillEllipse(26, 11, 7, 7, 'stone');
  g.outline();
  g.bevel();
  return g;
}

/** Wooden barrel with two iron bands. */
export function buildBarrel(): PixelGrid {
  const g = new PixelGrid(12, 16);
  g.anchorX = 6;
  g.anchorY = 12;
  g.fillRect(1, 4, 10, 8, 'wood');
  g.fillEllipse(6, 4, 5, 2.5, 'wood+');
  g.fillEllipse(6, 12, 5, 2.5, 'wood-');
  g.fillRect(1, 6, 10, 1, 'metal');
  g.fillRect(1, 10, 10, 1, 'metal');
  g.outline();
  g.bevel();
  return g;
}

/** Plank crate on a diamond footprint. */
export function buildCrate(): PixelGrid {
  const g = new PixelGrid(22, 22);
  g.anchorX = 11;
  g.anchorY = 16;
  isoBlock(g, 11, 16, 10, 5, 9, { top: 'wood+', left: 'wood', right: 'wood-' });
  g.outline();
  return g;
}

/** Open fish crate with silver and orange fish on top. */
export function buildFishCrate(): PixelGrid {
  const g = new PixelGrid(24, 22);
  g.anchorX = 12;
  g.anchorY = 16;
  isoBlock(g, 12, 16, 10, 5, 6, { top: 'plank+', left: 'plank', right: 'plank-' });
  g.fillEllipse(9, 10, 2, 1, 'fish');
  g.fillEllipse(13, 10, 2, 1, 'fishOrange');
  g.fillEllipse(11, 9, 1.5, 1, 'fish');
  g.outline();
  return g;
}

/** Folded fishing net with two buoys on top. */
export function buildNetPile(): PixelGrid {
  const g = new PixelGrid(24, 20);
  g.anchorX = 12;
  g.anchorY = 13;
  isoBlock(g, 12, 13, 10, 5, 4, { top: 'net+', left: 'net', right: 'net-' });
  g.fillRect(8, 6, 2, 2, 'buoy');
  g.fillRect(14, 7, 2, 2, 'buoy');
  g.outline();
  return g;
}

/** Round float buoy with a white band. */
export function buildBuoy(): PixelGrid {
  const g = new PixelGrid(8, 8);
  g.fillEllipse(4, 4, 3, 3, 'buoy');
  g.fillRect(1, 3, 6, 2, 'cabin');
  g.outline();
  g.bevel();
  return g;
}

/** Coiled mooring rope, flattened for the isometric view. */
export function buildRopeCoil(): PixelGrid {
  const g = new PixelGrid(12, 8);
  g.anchorX = 6;
  g.anchorY = 4;
  g.fillEllipse(6, 4, 5, 3, 'rope');
  g.fillEllipse(6, 4, 1.5, 0.8, null);
  g.outline();
  g.bevel();
  return g;
}

/** Mooring post standing in the water; anchor is its base. */
export function buildPile(): PixelGrid {
  const g = new PixelGrid(8, 16);
  g.anchorX = 4;
  g.anchorY = 14;
  g.fillRect(3, 5, 2, 10, 'pile');
  g.fillPolygon([[4, 2], [7, 4], [4, 6], [1, 4]], 'plank+');
  g.outline();
  return g;
}

/** Fishing shed on the shore: plank walls, tiled roof, a door and a window. */
export function buildShed(): PixelGrid {
  const g = new PixelGrid(60, 58);
  g.anchorX = 30;
  g.anchorY = 44;
  isoBlock(g, 30, 44, 24, 12, 22, { top: 'plank+', left: 'plank', right: 'plank-' });
  isoBlock(g, 30, 22, 27, 13, 8, { top: 'roofTile+', left: 'roofTile', right: 'roofTile-' });
  // Door on the left wall: wall runs from (6, 44) to (30, 56).
  const onLeft = (t: number, lift: number): Pt => [6 + 24 * t, 44 + 12 * t - lift];
  g.fillPolygon([onLeft(0.3, 0), onLeft(0.55, 0), onLeft(0.55, 10), onLeft(0.3, 10)], 'woodDark');
  // Window on the right wall: runs from (30, 56) to (54, 44).
  const onRight = (t: number, lift: number): Pt => [30 + 24 * t, 56 - 12 * t - lift];
  g.fillPolygon([onRight(0.25, 6), onRight(0.45, 6), onRight(0.45, 14), onRight(0.25, 14)], 'glass');
  g.outline();
  return g;
}

/** Iron lamp post with a glass lantern. Anchor is the base; the lantern sits 12 px above it. */
export function buildLamp(): PixelGrid {
  const g = new PixelGrid(8, 18);
  g.anchorX = 4;
  g.anchorY = 16;
  g.fillRect(3, 6, 2, 10, 'metal');
  g.fillRect(1, 15, 6, 2, 'metal');
  g.fillRect(1, 2, 6, 4, 'glass');
  g.fillRect(2, 0, 4, 2, 'metal');
  g.outline();
  g.bevel();
  return g;
}

/** Seagull silhouettes, two wing positions. */
export function buildGull(frame: 0 | 1): PixelGrid {
  const rows =
    frame === 0
      ? ['C.......C', '.CC.O.CC.', '..CCCCC..', '...CCC...', '....O....']
      : ['...CCC...', '..CCCCC..', '.CC.O.CC.', 'C.......C', '.........'];
  return PixelGrid.fromRows(rows, { C: 'cabin', O: 'outline', '.': null });
}
