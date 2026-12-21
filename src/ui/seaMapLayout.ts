import type { TilePoint } from '../render/iso';
import type { Rect } from './depotLayout';
import { WORLD_GRID } from '../world/worldGrid';
import { QUEST_UI } from './questLayout';

/**
 * The sea map (P13.6) as plain numbers, tested without Phaser.
 *
 * The map image is the real world grid in the game's own isometric projection (render/iso:
 * screen x ∝ tx − ty, screen y ∝ tx + ty), shrunk to one image pixel per tile column: no second
 * coordinate system, so a tile, a port or the boat lands where it is in the world.
 */

/** Image size in pixels: 2 × 256 columns of tx − ty, 256 rows of (tx + ty) / 2. */
export const MAP_IMAGE = { w: WORLD_GRID.cols * 2, h: WORLD_GRID.rows } as const;

const D0 = -(WORLD_GRID.minTy + WORLD_GRID.rows - 1) + WORLD_GRID.minTx; // smallest tx − ty
const S0 = WORLD_GRID.minTx + WORLD_GRID.minTy; // smallest tx + ty

/** Image pixel of a world tile point (fractions kept). */
export function mapPoint(tx: number, ty: number): { x: number; y: number } {
  return { x: tx - ty - D0, y: (tx + ty - S0) / 2 };
}

/** The world tile point under an image pixel (inverse of mapPoint). */
export function mapToTile(x: number, y: number): TilePoint {
  const d = x + D0;
  const s = 2 * y + S0;
  return { tx: (s + d) / 2, ty: (s - d) / 2 };
}

export interface SeaMapLayout {
  readonly panel: Rect;
  readonly close: Rect;
  readonly title: { x: number; y: number };
  /** Where the map image is drawn (2:1, whole pixels kept by `scale`). */
  readonly map: Rect;
  readonly scale: number;
  /** One tab per region, 44 px tall. */
  readonly tabs: readonly Rect[];
  readonly details: Rect;
  /** The travel button, and the confirm / cancel pair in its place once pressed. */
  readonly travel: Rect;
  readonly confirm: Rect;
  readonly cancel: Rect;
  /** True when the details sit beside the map (landscape), false under it (portrait). */
  readonly wide: boolean;
}

/** Fits a phone in landscape (568×320) and portrait (360×640) and a desktop; buttons ≥ 44 px (GDD 12). */
export function seaMapLayout(screenW: number, screenH: number, regionCount = 5): SeaMapLayout {
  const u = QUEST_UI;
  const m = Math.max(8, Math.min(24, Math.min(screenW, screenH) * 0.04));
  const w = Math.max(0, Math.min(screenW - 2 * m, 1000));
  const h = Math.max(0, Math.min(screenH - 2 * m, 640));
  const panel = { x: Math.round((screenW - w) / 2), y: Math.round((screenH - h) / 2), w, h };
  const close = { x: panel.x + panel.w - u.button - 6, y: panel.y + 4, w: u.button, h: u.button };
  const top = panel.y + u.header + 4;
  const innerW = panel.w - 2 * u.pad;
  const bottom = panel.y + panel.h - u.pad;
  const wide = panel.w >= 1.25 * panel.h || panel.w >= 760;

  let mapArea: Rect;
  let details: Rect;
  if (wide) {
    const side = Math.round(Math.min(320, Math.max(200, innerW * 0.36)));
    const mapW = innerW - side - u.gap;
    mapArea = { x: panel.x + u.pad, y: top, w: mapW, h: bottom - top - u.button - u.gap };
    details = { x: mapArea.x + mapW + u.gap, y: top, w: side, h: bottom - top };
  } else {
    const mapH = Math.round(Math.min(innerW / 2, (bottom - top) * 0.42));
    mapArea = { x: panel.x + u.pad, y: top, w: innerW, h: mapH };
    const dTop = top + mapH + u.gap + u.button + u.gap;
    details = { x: panel.x + u.pad, y: dTop, w: innerW, h: bottom - dTop };
  }
  // The image keeps its 2:1 shape, centred in its area.
  const scale = Math.max(0.1, Math.min(mapArea.w / MAP_IMAGE.w, mapArea.h / MAP_IMAGE.h));
  const mw = Math.round(MAP_IMAGE.w * scale);
  const mh = Math.round(MAP_IMAGE.h * scale);
  const map = { x: mapArea.x + Math.round((mapArea.w - mw) / 2), y: mapArea.y + Math.round((mapArea.h - mh) / 2), w: mw, h: mh };

  const tabsY = wide ? mapArea.y + mapArea.h + u.gap : mapArea.y + mapArea.h + u.gap;
  const tabW = (mapArea.w - u.gap * (regionCount - 1)) / regionCount;
  const tabs = Array.from({ length: regionCount }, (_, i) => ({
    x: Math.round(mapArea.x + i * (tabW + u.gap)),
    y: tabsY,
    w: Math.floor(tabW),
    h: u.button,
  }));

  const travel = { x: details.x, y: details.y + details.h - u.button, w: details.w, h: u.button };
  const half = Math.floor((details.w - u.gap) / 2);
  return {
    panel,
    close,
    title: { x: panel.x + u.pad, y: panel.y + 13 },
    map,
    scale,
    tabs,
    details,
    travel,
    confirm: { x: details.x, y: travel.y, w: half, h: u.button },
    cancel: { x: details.x + half + u.gap, y: travel.y, w: details.w - half - u.gap, h: u.button },
    wide,
  };
}
