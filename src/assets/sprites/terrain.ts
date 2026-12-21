import { PixelGrid } from '../pixel/grid';
import { hash2 } from '../pixel/noise';

/** Plank deck tile on a diamond footprint, with a visible front edge. Anchor is the tile centre. */
export function buildDeckTile(seed = 5, wood: 'plank' | 'bleach' | 'tarred' = 'plank'): PixelGrid {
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
          g.set(x, y, 'woodDark');
          continue;
        }
        // Boards run along the tile's x axis; (v - u) / 2 is the position across them.
        const across = ((v - u) / 2 + 1) * 2;
        const board = Math.min(3, Math.floor(across));
        const frac = across - board;
        if (frac < 0.12 || frac > 0.88) {
          g.set(x, y, 'woodDark');
          continue;
        }
        const r = hash2(x, board, seed);
        g.set(x, y, r > 0.82 ? `${wood}+` : r < 0.14 ? `${wood}-` : wood);
      } else {
        // Front faces: left face below the left edge, right face below the right edge.
        const edge = 8 + (cx <= 16 ? cx : 32 - cx) / 2;
        if (cy > edge && cy <= edge + 8) {
          if (cx <= 16) {
            g.set(x, y, Math.floor(cy) % 4 === 0 ? 'woodDark' : `${wood}-`);
          } else {
            g.set(x, y, 'pile');
          }
        }
      }
    }
  }
  return g;
}

/** Contact shadow: dark core, checkerboard-dithered rim. Anchor is its centre. */
export function buildShadow(rx: number, ry: number): PixelGrid {
  const width = Math.round(rx * 2) + 2;
  const height = Math.round(ry * 2) + 2;
  const grid = new PixelGrid(width, height);
  const cx = width / 2;
  const cy = height / 2;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const nx = (x + 0.5 - cx) / rx;
      const ny = (y + 0.5 - cy) / ry;
      const d = nx * nx + ny * ny;
      if (d <= 0.45) {
        grid.set(x, y, 'shadow');
      } else if (d <= 1 && (x + y) % 2 === 0) {
        grid.set(x, y, 'shadowSoft');
      }
    }
  }
  return grid;
}

/** Warm light pool for lanterns. Drawn with additive blending. */
export function buildGlow(size: number): PixelGrid {
  const grid = new PixelGrid(size, size);
  const c = size / 2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const d = Math.hypot((x + 0.5 - c) / c, (y + 0.5 - c) / c);
      if (d <= 0.3) {
        grid.set(x, y, 'glow1');
      } else if (d <= 0.6) {
        grid.set(x, y, 'glow2');
      } else if (d <= 1) {
        grid.set(x, y, (x + y) % 2 === 0 ? 'glow3' : null);
      }
    }
  }
  return grid;
}

/** Darkened screen edges. Stretched to the view and drawn over the world. */
export function buildVignette(width: number, height: number): PixelGrid {
  const grid = new PixelGrid(width, height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const dx = (x + 0.5 - width / 2) / (width / 2);
      const dy = (y + 0.5 - height / 2) / (height / 2);
      const r = Math.max(Math.abs(dx), Math.abs(dy));
      if (r > 0.92) {
        grid.set(x, y, 'vignette');
      } else if (r > 0.78 && (x + y) % 2 === 0) {
        grid.set(x, y, 'vignetteSoft');
      }
    }
  }
  return grid;
}
