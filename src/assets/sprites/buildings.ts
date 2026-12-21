import { PixelGrid, type Material } from '../pixel/grid';

/**
 * Harbor buildings (GDD 19.1, 9.3): the warehouse by level, the net workshop, the notice board
 * and the lighthouse (each ruined and restored), the construction scaffold and the empty plot
 * stakes. Same rules as every other sprite: palette materials only, light from the top-left,
 * 1 px outline, no anti-aliasing.
 *
 * Two-by-two buildings are anchored on their footprint centre (the corner shared by the four
 * tiles); one-tile ones on their tile centre.
 */

type Pt = readonly [number, number];

interface Faces {
  readonly top: Material;
  /** The +ty face (lower left on screen). */
  readonly left: Material;
  /** The +tx face (lower right on screen). */
  readonly right: Material;
}

/** An isometric box: footprint centre (cx, baseY), half sizes hw/hh, height h. */
function block(g: PixelGrid, cx: number, baseY: number, hw: number, hh: number, h: number, faces: Faces): void {
  const front: Pt = [cx, baseY + hh];
  const right: Pt = [cx + hw, baseY];
  const left: Pt = [cx - hw, baseY];
  const back: Pt = [cx, baseY - hh];
  const lift = ([x, y]: Pt): Pt => [x, y - h];
  g.fillPolygon([left, front, lift(front), lift(left)], faces.left);
  g.fillPolygon([front, right, lift(right), lift(front)], faces.right);
  g.fillPolygon([lift(back), lift(right), lift(front), lift(left)], faces.top);
}

/** Point on the left wall: t from its left end (0) to the front corner (1). */
function onLeft(cx: number, baseY: number, hw: number, hh: number, t: number, lift: number): Pt {
  return [cx - hw + hw * t, baseY + hh * t - lift];
}

/** Point on the right wall: t from the front corner (0) to its right end (1). */
function onRight(cx: number, baseY: number, hw: number, hh: number, t: number, lift: number): Pt {
  return [cx + hw * t, baseY + hh - hh * t - lift];
}

/** A gabled roof along the left wall: ridge from the back-left to the front-right edge midpoints. */
function gableRoof(g: PixelGrid, cx: number, baseY: number, hw: number, hh: number, wallH: number, rise: number, m: string): void {
  const top = baseY - wallH;
  const left: Pt = [cx - hw - 3, top + 1];
  const front: Pt = [cx, top + hh + 2];
  const right: Pt = [cx + hw + 3, top + 1];
  const back: Pt = [cx, top - hh];
  const ridgeA: Pt = [(left[0] + back[0]) / 2, (left[1] + back[1]) / 2 - rise];
  const ridgeB: Pt = [(front[0] + right[0]) / 2, (front[1] + right[1]) / 2 - rise];
  // The slope facing the viewer (left/front) is lit, the far one is in shade.
  g.fillPolygon([back, right, ridgeB, ridgeA], `${m}-`);
  g.fillPolygon([left, front, ridgeB, ridgeA], m);
  g.fillPolygon([front, right, ridgeB], `${m}+`);
}

function door(g: PixelGrid, a: Pt, b: Pt, h: number, m: Material): void {
  g.fillPolygon([a, b, [b[0], b[1] - h], [a[0], a[1] - h]], m);
}

// ── Warehouse ────────────────────────────────────────────────────────────────

export const BUILDING_2X2 = { w: 80, h: 92, cx: 40, baseY: 74 } as const;

/** Warehouse by level: 1 plank shed, 2 stone base and a hoist, 3 two storeys with a crane. */
export function buildWarehouse(level: 1 | 2 | 3): PixelGrid {
  const { w, h, cx, baseY } = BUILDING_2X2;
  const g = new PixelGrid(w, h);
  g.anchorX = cx;
  g.anchorY = baseY;
  const hw = 26;
  const hh = 13;
  const wallH = level === 1 ? 20 : level === 2 ? 24 : 34;

  if (level >= 2) {
    block(g, cx, baseY, hw + 1, hh + 1, 6, { top: 'stone+', left: 'stone', right: 'stone-' });
    block(g, cx, baseY - 6, hw, hh, wallH - 6, { top: 'plank+', left: 'plank', right: 'plank-' });
  } else {
    block(g, cx, baseY, hw, hh, wallH, { top: 'plank+', left: 'plank', right: 'plank-' });
  }
  // Vertical boards on the walls.
  for (let t = 0.12; t < 1; t += 0.16) {
    const [lx, ly] = onLeft(cx, baseY, hw, hh, t, level >= 2 ? 6 : 0);
    g.fillRect(Math.round(lx), Math.round(ly - (wallH - (level >= 2 ? 6 : 0))) + 1, 1, wallH - (level >= 2 ? 6 : 0) - 1, 'woodDark');
    const [rx, ry] = onRight(cx, baseY, hw, hh, t, level >= 2 ? 6 : 0);
    g.fillRect(Math.round(rx), Math.round(ry - (wallH - (level >= 2 ? 6 : 0))) + 1, 1, wallH - (level >= 2 ? 6 : 0) - 1, 'woodDark');
  }
  // Big double door on the right wall (towards the path), small window on the left.
  door(g, onRight(cx, baseY, hw, hh, 0.25, 0), onRight(cx, baseY, hw, hh, 0.7, 0), 15, 'woodDark');
  g.fillPolygon(
    [onRight(cx, baseY, hw, hh, 0.47, 0), onRight(cx, baseY, hw, hh, 0.49, 0), onRight(cx, baseY, hw, hh, 0.49, 15), onRight(cx, baseY, hw, hh, 0.47, 15)],
    'wood-',
  );
  door(g, onLeft(cx, baseY, hw, hh, 0.35, wallH - 12), onLeft(cx, baseY, hw, hh, 0.6, wallH - 12), 6, 'glass');
  if (level === 3) {
    door(g, onLeft(cx, baseY, hw, hh, 0.35, wallH - 26), onLeft(cx, baseY, hw, hh, 0.6, wallH - 26), 6, 'glass');
    door(g, onRight(cx, baseY, hw, hh, 0.3, wallH - 12), onRight(cx, baseY, hw, hh, 0.65, wallH - 12), 9, 'woodDark');
  }
  gableRoof(g, cx, baseY, hw, hh, wallH, level === 3 ? 12 : 10, 'roofTile');

  if (level >= 2) {
    // Hoist beam over the upper door with a rope and a crate.
    const [bx, by] = onRight(cx, baseY, hw, hh, 0.5, wallH + 2);
    g.fillRect(Math.round(bx), Math.round(by), 9, 2, 'wood');
    g.fillRect(Math.round(bx) + 7, Math.round(by) + 2, 1, level === 3 ? 10 : 7, 'rope');
    g.fillRect(Math.round(bx) + 4, Math.round(by) + (level === 3 ? 12 : 9), 7, 5, 'wood+');
  }
  // Barrels and crates by the door.
  const [fx, fy] = onRight(cx, baseY, hw, hh, 0.85, 0);
  g.fillRect(Math.round(fx) - 1, Math.round(fy) - 7, 6, 7, 'woodDark');
  g.fillRect(Math.round(fx) - 1, Math.round(fy) - 5, 6, 1, 'metal');
  g.outline();
  return g;
}

// ── Net workshop ─────────────────────────────────────────────────────────────

export function buildNetWorkshop(): PixelGrid {
  const { w, h, cx, baseY } = BUILDING_2X2;
  const g = new PixelGrid(w, h);
  g.anchorX = cx;
  g.anchorY = baseY;
  const hw = 24;
  const hh = 12;
  const wallH = 18;
  block(g, cx, baseY, hw, hh, wallH, { top: 'cabin+', left: 'cabin', right: 'cabin-' });
  // Timber frame on the walls.
  for (let t = 0; t <= 1; t += 0.5) {
    const [lx, ly] = onLeft(cx, baseY, hw, hh, t, 0);
    g.fillRect(Math.round(lx), Math.round(ly - wallH), 2, wallH, 'wood');
  }
  door(g, onRight(cx, baseY, hw, hh, 0.3, 0), onRight(cx, baseY, hw, hh, 0.6, 0), 13, 'woodDark');
  door(g, onLeft(cx, baseY, hw, hh, 0.55, 7), onLeft(cx, baseY, hw, hh, 0.8, 7), 6, 'glass');
  gableRoof(g, cx, baseY, hw, hh, wallH, 9, 'roof');
  // Drying net on a frame beside the right wall, with cork floats.
  const [nx, ny] = onRight(cx, baseY, hw, hh, 0.95, 0);
  const x0 = Math.round(nx) - 2;
  const y0 = Math.round(ny) - 20;
  g.fillRect(x0, y0, 1, 20, 'wood');
  g.fillRect(x0 + 9, y0 - 3, 1, 20, 'wood');
  g.fillPolygon([[x0 + 1, y0 + 1], [x0 + 9, y0 - 2], [x0 + 9, y0 + 12], [x0 + 1, y0 + 15]], (x, y) => ((x + y) % 2 === 0 ? 'net' : null));
  for (let i = 0; i < 4; i++) {
    g.set(x0 + 2 + i * 2, y0 + 1 - Math.round(i * 0.75), 'buoy');
  }
  g.outline();
  return g;
}

// ── Notice board (1 tile) ─────────────────────────────────────────────────────

export function buildNoticeBoard(repaired: boolean): PixelGrid {
  const g = new PixelGrid(30, 34);
  g.anchorX = 15;
  g.anchorY = 30;
  if (repaired) {
    g.fillRect(6, 10, 2, 20, 'woodDark');
    g.fillRect(22, 10, 2, 20, 'woodDark');
    g.fillRect(4, 6, 22, 15, 'wood');
    g.fillRect(3, 4, 24, 3, 'roofTile');
    // Pinned notes.
    g.fillRect(6, 9, 5, 5, 'cloth2');
    g.fillRect(13, 8, 5, 6, 'cabin');
    g.fillRect(19, 10, 5, 4, 'cloth2');
    g.fillRect(9, 15, 6, 4, 'cabin');
    g.set(8, 9, 'buoy');
    g.set(15, 8, 'buoy');
    g.set(21, 10, 'buoy');
  } else {
    // Ruin: one post standing, the board fallen at an angle, loose planks.
    g.fillRect(6, 12, 2, 18, 'woodDark');
    g.fillRect(21, 22, 2, 8, 'woodDark');
    g.fillPolygon([[5, 16], [24, 22], [23, 28], [4, 22]], 'wood-');
    g.fillRect(9, 28, 9, 2, 'plank-');
    g.fillRect(14, 19, 4, 3, 'cloth2-');
  }
  g.outline();
  g.bevel();
  return g;
}

// ── Lighthouse ───────────────────────────────────────────────────────────────

export const LIGHTHOUSE_SIZE = { w: 64, h: 132, cx: 32, baseY: 116 } as const;

/** The lighthouse on its rock: ruined (broken top, dark) or restored (striped, lit lantern). */
export function buildLighthouse(restored: boolean): PixelGrid {
  const { w, h, cx, baseY } = LIGHTHOUSE_SIZE;
  const g = new PixelGrid(w, h);
  g.anchorX = cx;
  g.anchorY = baseY;
  // Rock base.
  g.fillEllipse(cx, baseY, 27, 13, 'stone');
  g.fillEllipse(cx - 6, baseY - 4, 14, 7, 'stone+');
  g.fillEllipse(cx + 9, baseY + 4, 12, 6, 'stone-');
  // Keeper's hut at the foot.
  block(g, cx + 12, baseY + 1, 9, 5, 9, { top: 'roofTile+', left: 'cabin', right: 'cabin-' });

  const towerTop = restored ? baseY - 84 : baseY - 56;
  const bottomHalf = 12;
  const topHalf = 8;
  const towerAt = (y: number): number => bottomHalf + ((topHalf - bottomHalf) * (baseY - 4 - y)) / (baseY - 4 - (baseY - 84));
  for (let y = towerTop; y <= baseY - 4; y++) {
    const half = Math.round(towerAt(y));
    const band = Math.floor((baseY - 4 - y) / 12) % 2 === 1;
    const wall: string = restored ? (band ? 'hullRed' : 'cabin') : band ? 'roofTile' : 'stone';
    for (let x = cx - half; x < cx + half; x++) {
      g.set(x, y, x < cx - half / 2 ? `${wall}+` : x > cx + half / 2 ? `${wall}-` : wall);
    }
  }
  // Door and a window.
  g.fillRect(cx - 3, baseY - 15, 6, 10, 'woodDark');
  g.fillRect(cx - 2, baseY - 46, 4, 6, restored ? 'glass' : 'outline');

  if (restored) {
    // Gallery, lantern room with lit glass, dome and vane.
    g.fillRect(cx - 12, towerTop - 2, 24, 3, 'metal');
    g.fillRect(cx - 11, towerTop - 4, 1, 2, 'metal-');
    g.fillRect(cx + 10, towerTop - 4, 1, 2, 'metal-');
    g.fillRect(cx - 7, towerTop - 14, 14, 12, 'metal-');
    g.fillRect(cx - 5, towerTop - 13, 10, 10, 'fishGold+');
    g.fillRect(cx - 1, towerTop - 13, 2, 10, 'fishGold');
    g.fillPolygon([[cx - 9, towerTop - 14], [cx + 9, towerTop - 14], [cx, towerTop - 22]], 'hullRed');
    g.fillRect(cx, towerTop - 26, 1, 4, 'metal');
  } else {
    // Broken, jagged top and fallen stones.
    for (let x = cx - 9; x <= cx + 9; x++) {
      const notch = (x * 7) % 5;
      for (let k = 0; k < notch; k++) g.set(x, towerTop + k, null);
    }
    g.fillRect(cx - 20, baseY - 6, 4, 3, 'stone-');
    g.fillRect(cx - 14, baseY + 3, 3, 2, 'stone');
    g.fillRect(cx + 6, baseY - 60, 1, 3, 'woodDark');
  }
  g.outline();
  return g;
}

// ── Construction ─────────────────────────────────────────────────────────────

/** Wooden scaffold with a half-built frame, covering a 2×2 plot (or a 1×1 when small). */
export function buildScaffold(small: boolean): PixelGrid {
  const s = small ? 0.5 : 1;
  const w = small ? 40 : BUILDING_2X2.w;
  const h = small ? 48 : 76;
  const g = new PixelGrid(w, h);
  const cx = Math.round(w / 2);
  const baseY = h - (small ? 10 : 18);
  g.anchorX = cx;
  g.anchorY = baseY;
  const hw = Math.round(26 * s);
  const hh = Math.round(13 * s);
  // Floor of planks.
  block(g, cx, baseY, hw, hh, 2, { top: 'plank+', left: 'plank', right: 'plank-' });
  const poleH = small ? 26 : 40;
  const pole = (p: Pt): void => {
    g.fillRect(Math.round(p[0]), Math.round(p[1]) - poleH, 2, poleH, 'wood');
  };
  pole([cx - hw, baseY - 2]);
  pole([cx, baseY - hh - 2]);
  pole([cx + hw - 2, baseY - 2]);
  pole([cx - 1, baseY + hh - 2]);
  // Cross braces and two platform levels.
  for (const lift of small ? [14] : [14, 28]) {
    g.fillPolygon([[cx - hw, baseY - lift], [cx, baseY + hh - lift], [cx, baseY + hh - lift - 2], [cx - hw, baseY - lift - 2]], 'plank');
    g.fillPolygon([[cx, baseY + hh - lift], [cx + hw, baseY - lift], [cx + hw, baseY - lift - 2], [cx, baseY + hh - lift - 2]], 'plank-');
  }
  for (let i = 0; i < hw; i++) {
    g.set(cx - hw + i, baseY - 4 - Math.round((i * (poleH - 8)) / hw), 'woodDark');
  }
  // Timber stack and a bucket.
  g.fillRect(cx + Math.round(hw / 3), baseY + Math.round(hh / 2) - 4, Math.round(10 * s) + 4, 3, 'wood+');
  g.fillRect(cx + Math.round(hw / 3) + 1, baseY + Math.round(hh / 2) - 7, Math.round(10 * s) + 2, 3, 'wood');
  g.fillRect(cx - Math.round(hw / 2), baseY + 1, 4, 4, 'metal');
  g.outline();
  return g;
}

/** Corner stakes and rope marking an empty plot. */
export function buildPlotStakes(): PixelGrid {
  const g = new PixelGrid(BUILDING_2X2.w, 44);
  const cx = BUILDING_2X2.cx;
  const baseY = 24;
  g.anchorX = cx;
  g.anchorY = baseY;
  const hw = 28;
  const hh = 14;
  const corners: Pt[] = [
    [cx - hw, baseY],
    [cx, baseY + hh],
    [cx + hw, baseY],
    [cx, baseY - hh],
  ];
  for (let i = 0; i < 4; i++) {
    const a = corners[i];
    const b = corners[(i + 1) % 4];
    const steps = Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]));
    for (let k = 0; k <= steps; k++) {
      const x = Math.round(a[0] + ((b[0] - a[0]) * k) / steps);
      const y = Math.round(a[1] + ((b[1] - a[1]) * k) / steps) - 3;
      if (k % 3 !== 2) g.set(x, y, 'rope');
    }
  }
  for (const [x, y] of corners) {
    g.fillRect(Math.round(x) - 1, Math.round(y) - 7, 2, 8, 'wood');
    g.set(Math.round(x) - 1, Math.round(y) - 7, 'cloth');
  }
  g.outline();
  return g;
}

/** A small sparkle for the moment a building is finished. */
export function buildSparkle(): PixelGrid {
  const g = PixelGrid.fromRows(
    ['...Y...', '...Y...', '..YWY..', 'YYWWWYY', '..YWY..', '...Y...', '...Y...'],
    { Y: 'fishGold+', W: 'foam', '.': null },
  );
  g.anchorX = 3;
  g.anchorY = 3;
  return g;
}

// ── P15 village buildings (2×2, GDD 21 §21.9) ────────────────────────────────

export type VillageKind = 'shack' | 'harborOffice' | 'craftWorkshop' | 'processingPlant' | 'tradeHouse';

/** One builder, five looks: each keeps the harbor's walls and roofs and adds its own sign. */
export function buildVillageBuilding(kind: VillageKind): PixelGrid {
  const { w, h, cx, baseY } = BUILDING_2X2;
  const g = new PixelGrid(w, h);
  g.anchorX = cx;
  g.anchorY = baseY;
  const hw = kind === 'shack' ? 18 : 24;
  const hh = kind === 'shack' ? 9 : 12;
  const wallH = kind === 'harborOffice' ? 24 : kind === 'shack' ? 13 : 18;
  const walls =
    kind === 'shack'
      ? { top: 'plank+', left: 'plank', right: 'plank-' }
      : kind === 'harborOffice'
        ? { top: 'stone+', left: 'stone', right: 'stone-' }
        : kind === 'processingPlant'
          ? { top: 'bleach+', left: 'bleach', right: 'bleach-' }
          : kind === 'tradeHouse'
            ? { top: 'sandPale+', left: 'sandPale', right: 'sandPale-' }
            : { top: 'cabin+', left: 'cabin', right: 'cabin-' };
  block(g, cx, baseY, hw, hh, wallH, walls);
  door(g, onRight(cx, baseY, hw, hh, 0.35, 0), onRight(cx, baseY, hw, hh, 0.6, 0), Math.min(13, wallH - 4), 'woodDark');
  if (kind !== 'shack') door(g, onLeft(cx, baseY, hw, hh, 0.5, 7), onLeft(cx, baseY, hw, hh, 0.75, 7), 6, 'glass');
  const roof = kind === 'harborOffice' ? 'roofTile' : kind === 'tradeHouse' ? 'hullRed' : kind === 'processingPlant' ? 'metal' : 'roof';
  gableRoof(g, cx, baseY, hw, hh, wallH, kind === 'shack' ? 6 : 9, roof);
  const [rx, ry] = onRight(cx, baseY, hw, hh, 0.85, 0);
  const x0 = Math.round(rx);
  const y0 = Math.round(ry);
  switch (kind) {
    case 'processingPlant':
      // A brick chimney with a cap.
      g.fillRect(cx + 6, baseY - wallH - 20, 4, 12, 'hullRedDark');
      g.fillRect(cx + 5, baseY - wallH - 21, 6, 2, 'stone');
      // Barrels by the wall.
      g.fillRect(x0 - 3, y0 - 6, 4, 6, 'wood');
      g.fillRect(x0 + 2, y0 - 5, 4, 5, 'woodDark');
      break;
    case 'tradeHouse':
      // Flag pole with a pennant.
      g.fillRect(cx, baseY - wallH - 24, 1, 14, 'woodDark');
      g.fillPolygon([[cx + 1, baseY - wallH - 24], [cx + 9, baseY - wallH - 21], [cx + 1, baseY - wallH - 18]], () => 'fishGold');
      // Crates.
      g.fillRect(x0 - 4, y0 - 5, 5, 5, 'plank');
      g.fillRect(x0 + 1, y0 - 4, 4, 4, 'plank-');
      break;
    case 'harborOffice':
      // A hanging sign with an anchor.
      g.fillRect(x0 - 1, y0 - wallH + 2, 1, 6, 'metal');
      g.fillRect(x0 - 5, y0 - wallH + 8, 9, 6, 'wood');
      g.fillRect(x0 - 1, y0 - wallH + 9, 1, 4, 'metal');
      g.fillRect(x0 - 3, y0 - wallH + 12, 5, 1, 'metal');
      break;
    case 'craftWorkshop':
      // Anvil and a workbench.
      g.fillRect(x0 - 4, y0 - 4, 6, 2, 'metal');
      g.fillRect(x0 - 3, y0 - 2, 4, 2, 'stone');
      g.fillRect(x0 + 3, y0 - 6, 6, 1, 'wood');
      g.fillRect(x0 + 3, y0 - 5, 1, 5, 'woodDark');
      g.fillRect(x0 + 8, y0 - 5, 1, 5, 'woodDark');
      break;
    case 'shack':
      // A bench and a lantern.
      g.fillRect(x0 - 3, y0 - 3, 7, 1, 'wood');
      g.set(x0 + 4, y0 - 10, 'glow1');
      break;
  }
  g.outline();
  return g;
}
