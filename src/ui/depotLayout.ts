/**
 * Depot screen layout as plain numbers, so it can be tested without Phaser. The panel is
 * centred, at most 560 px wide, with 3 card columns (2 on narrow screens, up to 4 on short
 * screens). On a phone in landscape the full species list still fits. The close button is a 44 px
 * touch target in the top-right corner, away from the joystick and the interact button.
 */
export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** ◀ page label ▶, 44 px buttons (GDD 12). Null when every card fits on one page. */
export interface Pager {
  readonly prev: Rect;
  readonly next: Rect;
  readonly label: { readonly x: number; readonly y: number };
}

export const PAGER = { button: 44, labelW: 44 } as const;

export interface DepotLayout {
  readonly panel: Rect;
  readonly closeButton: Rect;
  readonly title: { readonly x: number; readonly y: number };
  readonly capacityBar: Rect;
  readonly capacityText: { readonly x: number; readonly y: number };
  readonly cards: readonly Rect[];
  readonly columns: number;
  /** Cards on one page. */
  readonly perPage: number;
  readonly pager: Pager | null;
  readonly statusText: { readonly x: number; readonly y: number };
  readonly hintText: { readonly x: number; readonly y: number };
}

export const DEPOT_UI = {
  maxWidth: 560,
  pad: 14,
  gap: 6,
  cardH: 56,
  /** Space above the cards: title row, then the capacity bar and its text. */
  gridTop: 96,
  /** Space below the cards: status line, hint line and padding. */
  footer: 52,
  closeSize: 44,
  narrowWidth: 440,
  maxColumns: 4,
  /** Narrowest card that still fits the icon, a long Turkish name and the amount. */
  minCardW: 112,
} as const;

export function depotLayout(screenW: number, screenH: number, cardCount: number): DepotLayout {
  const u = DEPOT_UI;
  const margin = Math.max(8, Math.min(24, Math.min(screenW, screenH) * 0.04));
  const w = Math.max(0, Math.min(screenW - 2 * margin, u.maxWidth));
  const maxH = screenH - 2 * margin;
  const widthOf = (cols: number): number => (w - 2 * u.pad - (cols - 1) * u.gap) / cols;
  const rowsFor = (cols: number): number => Math.ceil(Math.max(1, cardCount) / cols);
  const heightOf = (rows: number): number => u.gridTop + rows * u.cardH + (rows - 1) * u.gap + u.footer;
  // Short screens (phones in landscape): add a column while the panel is too tall and cards stay readable.
  let columns = w >= u.narrowWidth ? 3 : 2;
  while (heightOf(rowsFor(columns)) > maxH && columns < u.maxColumns && widthOf(columns + 1) >= u.minCardW) {
    columns++;
  }
  // Still too tall (zone 2 and 3 fish): page the cards, as many rows as fit.
  const rowsFit = Math.max(1, Math.floor((maxH - u.gridTop - u.footer + u.gap) / (u.cardH + u.gap)));
  const paged = rowsFor(columns) > rowsFit;
  const rows = paged ? rowsFit : rowsFor(columns);
  const perPage = rows * columns;
  const h = heightOf(rows);
  const gridH = h - u.gridTop - u.footer;
  const x = Math.round((screenW - w) / 2);
  const y = Math.round(Math.max(margin, (screenH - h) / 2));

  const cardW = widthOf(columns);
  const cards: Rect[] = [];
  for (let i = 0; i < Math.min(Math.max(0, cardCount), perPage); i++) {
    const col = i % columns;
    const row = Math.floor(i / columns);
    cards.push({
      x: Math.round(x + u.pad + col * (cardW + u.gap)),
      y: Math.round(y + u.gridTop + row * (u.cardH + u.gap)),
      w: Math.floor(cardW),
      h: u.cardH,
    });
  }

  const closeButton = { x: x + w - u.closeSize - 6, y: y + 4, w: u.closeSize, h: u.closeSize };
  let pager: Pager | null = null;
  if (paged) {
    // Top right, left of ✕, on the title row.
    const b = PAGER.button;
    const next = { x: closeButton.x - 8 - b, y: closeButton.y, w: b, h: b };
    const prev = { x: next.x - PAGER.labelW - b, y: closeButton.y, w: b, h: b };
    pager = { prev, next, label: { x: prev.x + b + PAGER.labelW / 2, y: closeButton.y + b / 2 } };
  }

  return {
    panel: { x, y, w, h },
    closeButton,
    title: { x: x + u.pad, y: y + 14 },
    capacityBar: { x: x + u.pad, y: y + 56, w: w - 2 * u.pad, h: 10 },
    capacityText: { x: x + u.pad, y: y + 72 },
    cards,
    columns,
    perPage,
    pager,
    statusText: { x: x + u.pad, y: y + u.gridTop + gridH + 8 },
    // 24, not 20: the hint touched the bottom frame in the play test.
    hintText: { x: x + u.pad, y: y + h - 24 },
  };
}
