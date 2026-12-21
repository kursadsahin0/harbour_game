import { PixelGrid } from '../pixel/grid';
import { hash2 } from '../pixel/noise';

/**
 * Port pieces of P13.5: the stone quay tile of Saltmere, a mooring bollard and a harbor flag.
 * Same footprint and anchors as the plank deck tile (terrain.ts), so the quay sorts and joins
 * like the harbor pier.
 */

/** Stone quay tile: dressed blocks in staggered courses on a diamond, with a stone front face. */
export function buildQuayTile(seed = 11): PixelGrid {
  const g = new PixelGrid(32, 24);
  g.anchorX = 16;
  g.anchorY = 8;
  for (let y = 0; y < 24; y++) {
    for (let x = 0; x < 32; x++) {
      const cx = x + 0.5;
      const cy = y + 0.5;
      const u = (cx - 16) / 16;
      const v = (cy - 8) / 8;
      const d = Math.abs(u) + Math.abs(v);
      if (d <= 1) {
        if (d > 0.93) {
          g.set(x, y, 'stone-');
          continue;
        }
        // Courses run along one tile axis, blocks along the other, every other course offset.
        const a = ((v - u) / 2 + 1) * 2.5;
        const b = ((v + u) / 2 + 1) * 2;
        const course = Math.floor(a);
        const block = Math.floor(b + (course % 2) * 0.5);
        const fa = a - course;
        const fb = b + (course % 2) * 0.5 - block;
        if (fa < 0.1 || fb < 0.08) {
          g.set(x, y, 'stone-');
          continue;
        }
        const r = hash2(course, block, seed);
        g.set(x, y, r > 0.75 ? 'stone+' : r < 0.12 ? 'cliff' : 'stone');
      } else {
        const edge = 8 + (cx <= 16 ? cx : 32 - cx) / 2;
        if (cy > edge && cy <= edge + 8) {
          const row = Math.floor(cy - edge);
          if (row === 3 || row === 7) g.set(x, y, 'stone-');
          else g.set(x, y, cx <= 16 ? 'stone' : 'cliff-');
        }
      }
    }
  }
  return g;
}

/** Iron mooring bollard with a rope turn; anchor is its base. */
export function buildBollard(): PixelGrid {
  const g = new PixelGrid(10, 12);
  g.anchorX = 5;
  g.anchorY = 10;
  g.fillRect(3, 4, 4, 6, 'metal-');
  g.fillRect(3, 4, 2, 6, 'metal');
  g.fillRect(2, 2, 6, 2, 'metal');
  g.fillRect(2, 2, 3, 1, 'metal+');
  g.fillRect(3, 6, 4, 1, 'rope');
  g.outline();
  return g;
}

/** Harbor flag on a pole: navy with a brick-red stripe (Saltmere's colours, P13.0). */
export function buildPortFlag(): PixelGrid {
  const g = new PixelGrid(16, 34);
  g.anchorX = 3;
  g.anchorY = 32;
  g.fillRect(2, 2, 2, 31, 'metal');
  g.fillRect(2, 2, 1, 31, 'metal+');
  g.fillRect(1, 1, 4, 2, 'metal+');
  for (let y = 0; y < 9; y++) {
    for (let x = 0; x < 10; x++) {
      const wave = Math.round(Math.sin((x / 10) * Math.PI) * 1.2);
      const px = 4 + x;
      const py = 4 + y + wave;
      g.set(px, py, y >= 3 && y <= 5 ? 'cloth' : x < 2 ? 'roof+' : 'roof');
    }
  }
  g.outline();
  return g;
}
