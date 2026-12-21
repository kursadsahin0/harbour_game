import type { Rect } from './depotLayout';

/**
 * Layout of the P15 screens (journal, dialogue, shipyard, trade, office, workshop, plant), as
 * plain numbers so it is tested without Phaser. One panel, a title row with ✕, a row (or two) of
 * tabs, chips for filters, then list rows with an action button each, and a pager when the rows
 * do not fit. Every button is at least 40 px tall (touch); nothing leaves the screen down to
 * 320×480 portrait and 568×320 landscape.
 */
export interface ExtLayout {
  readonly panel: Rect;
  readonly close: Rect;
  readonly title: { readonly x: number; readonly y: number; readonly w: number };
  readonly tabs: readonly Rect[];
  readonly chips: readonly Rect[];
  readonly info: Rect;
  readonly rows: readonly Rect[];
  /** Action button inside each row. */
  readonly actions: readonly Rect[];
  readonly prev: Rect;
  readonly next: Rect;
  readonly page: { readonly x: number; readonly y: number };
  readonly compact: boolean;
  /** The search button right of the chips (zero size without chipReserve). */
  readonly search: Rect;
}

export const EXT_TOUCH = 40;
const MARGIN = 6;
const PAD = 10;
const GAP = 6;

/** @param chipReserve room kept free right of the chips (the search button), in px */
export function extLayout(screenW: number, screenH: number, tabCount: number, chipCount: number, infoLines: number, chipReserve = 0): ExtLayout {
  const w = Math.min(screenW - 2 * MARGIN, 860);
  const h = Math.min(screenH - 2 * MARGIN, 560);
  const panel = { x: Math.round((screenW - w) / 2), y: Math.round((screenH - h) / 2), w, h };
  const compact = h < 400 || w < 520;
  const close = { x: panel.x + panel.w - EXT_TOUCH - 6, y: panel.y + 6, w: EXT_TOUCH, h: EXT_TOUCH };
  const title = { x: panel.x + PAD + 4, y: panel.y + 14, w: close.x - panel.x - PAD - 8 };
  let y = panel.y + 6 + EXT_TOUCH + 4;
  const inner = { x: panel.x + PAD, w: panel.w - 2 * PAD };

  const tabs: Rect[] = [];
  if (tabCount > 0) {
    const minTab = compact ? 76 : 96;
    const cols = Math.max(1, Math.min(tabCount, Math.floor((inner.w + GAP) / (minTab + GAP))));
    const rowsN = Math.ceil(tabCount / cols);
    const tw = Math.floor((inner.w - (cols - 1) * GAP) / cols);
    const th = compact ? 32 : 36;
    for (let i = 0; i < tabCount; i++) {
      const r = Math.floor(i / cols);
      const c = i % cols;
      tabs.push({ x: inner.x + c * (tw + GAP), y: y + r * (th + 4), w: tw, h: th });
    }
    y += rowsN * (th + 4) + 2;
  }
  const chips: Rect[] = [];
  let search: Rect = { x: 0, y: 0, w: 0, h: 0 };
  if (chipCount > 0) {
    const room = inner.w - chipReserve;
    const cw = Math.max(36, Math.min(110, Math.floor((room - (chipCount - 1) * 4) / chipCount)));
    for (let i = 0; i < chipCount; i++) chips.push({ x: inner.x + i * (cw + 4), y, w: cw, h: 30 });
    y += 34;
    search = { x: inner.x + inner.w - chipReserve + 4, y: y - 34, w: Math.max(0, chipReserve - 4), h: 30 };
  }
  const lineH = compact ? 15 : 17;
  const info = { x: inner.x + 2, y, w: inner.w - 4, h: infoLines * lineH };
  y += info.h + (infoLines > 0 ? 4 : 0);

  const pagerH = EXT_TOUCH;
  const bottom = panel.y + panel.h - PAD;
  const rowH = compact ? 42 : 48;
  const listTop = y;
  const fitAll = Math.floor((bottom - listTop + GAP) / (rowH + GAP));
  const fitPaged = Math.max(1, Math.floor((bottom - pagerH - GAP - listTop + GAP) / (rowH + GAP)));
  const rows: Rect[] = [];
  const actions: Rect[] = [];
  const n = Math.max(1, fitAll);
  const aw = Math.min(compact ? 108 : 150, Math.floor(inner.w * 0.36));
  for (let i = 0; i < n; i++) {
    const r = { x: inner.x, y: listTop + i * (rowH + GAP), w: inner.w, h: rowH };
    rows.push(r);
    actions.push({ x: r.x + r.w - aw - 4, y: r.y + Math.round((rowH - EXT_TOUCH) / 2), w: aw, h: EXT_TOUCH });
  }
  const pagerY = bottom - pagerH;
  const pw = Math.min(110, Math.floor(inner.w / 3));
  return {
    panel,
    close,
    title,
    tabs,
    chips,
    info,
    rows,
    actions,
    prev: { x: inner.x, y: pagerY, w: pw, h: pagerH },
    next: { x: inner.x + inner.w - pw, y: pagerY, w: pw, h: pagerH },
    page: { x: inner.x + inner.w / 2, y: pagerY + pagerH / 2 },
    compact,
    search,
    ...{ pagedRows: fitPaged },
  } as ExtLayout & { pagedRows: number };
}

/** Rows per page: all fit → every row slot; else leave room for the pager. */
export function rowsPerPage(layout: ExtLayout, total: number): number {
  const paged = (layout as ExtLayout & { pagedRows: number }).pagedRows;
  return total <= layout.rows.length ? layout.rows.length : paged;
}
