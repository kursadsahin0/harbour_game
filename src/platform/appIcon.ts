import { PALETTE } from '../assets/pixel/palette';
import { buildLighthouse, LIGHTHOUSE_SIZE } from '../assets/sprites/buildings';
import { SEA, SKY, SUN, SUN_CORE } from '../assets/titlePalette';

/**
 * The home-screen icon of the web app (local / Netlify build, see webApp.ts): the title screen's
 * dusk sky and sea with the game's own restored lighthouse sprite in the middle, at a whole-pixel
 * scale. Painted at build time into a square RGBA buffer (no image file in the repository).
 */
export function renderAppIcon(size: number): Uint8Array {
  const px = new Uint8Array(size * size * 4);
  const put = (x: number, y: number, rgb: number, a = 1): void => {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    const i = (y * size + x) * 4;
    const r = (rgb >> 16) & 0xff;
    const g = (rgb >> 8) & 0xff;
    const b = rgb & 0xff;
    px[i] = Math.round(px[i] * (1 - a) + r * a);
    px[i + 1] = Math.round(px[i + 1] * (1 - a) + g * a);
    px[i + 2] = Math.round(px[i + 2] * (1 - a) + b * a);
    px[i + 3] = 255;
  };

  // Sky and sea bands, stepped like the title screen.
  const horizon = Math.round(size * 0.7);
  const skyBand = Math.ceil(horizon / SKY.length);
  const seaBand = Math.ceil((size - horizon) / SEA.length);
  for (let y = 0; y < size; y++) {
    const c = y < horizon ? SKY[Math.min(SKY.length - 1, Math.floor(y / skyBand))] : SEA[Math.min(SEA.length - 1, Math.floor((y - horizon) / seaBand))];
    for (let x = 0; x < size; x++) put(x, y, c);
  }

  // The setting sun on the left, half under the horizon.
  const unit = Math.max(1, Math.floor(size / 90));
  const sunX = Math.round(size * 0.26);
  const sunR = 11 * unit;
  for (let y = horizon - sunR; y < horizon; y++) {
    for (let x = sunX - sunR; x <= sunX + sunR; x++) {
      const d = Math.hypot(x - sunX, y - horizon);
      if (d <= sunR) put(x, y, d <= sunR - 3 * unit ? SUN_CORE : SUN);
    }
  }

  // The lighthouse, as large as a whole-pixel scale allows, standing on the horizon line.
  const grid = buildLighthouse(true);
  const scale = Math.max(1, Math.floor((size * 0.8) / LIGHTHOUSE_SIZE.h));
  const left = Math.round(size / 2 - LIGHTHOUSE_SIZE.cx * scale);
  const top = Math.round(horizon + Math.round(size * 0.08) - LIGHTHOUSE_SIZE.baseY * scale);
  for (let gy = 0; gy < grid.height; gy++) {
    for (let gx = 0; gx < grid.width; gx++) {
      const m = grid.get(gx, gy);
      if (m === null) continue;
      const colour = parseColour(PALETTE[m] ?? '#ff00ff');
      for (let dy = 0; dy < scale; dy++) for (let dx = 0; dx < scale; dx++) put(left + gx * scale + dx, top + gy * scale + dy, colour.rgb, colour.a);
    }
  }
  return px;
}

/** '#rrggbb' or 'rgba(r,g,b,a)' as a 0xrrggbb number and an alpha. */
export function parseColour(css: string): { rgb: number; a: number } {
  if (css.startsWith('#')) return { rgb: parseInt(css.slice(1, 7), 16), a: 1 };
  const m = /rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+)\s*)?\)/.exec(css);
  if (!m) throw new Error(`colour '${css}' is not #rrggbb or rgba()`);
  return { rgb: (Number(m[1]) << 16) | (Number(m[2]) << 8) | Number(m[3]), a: m[4] === undefined ? 1 : Number(m[4]) };
}
