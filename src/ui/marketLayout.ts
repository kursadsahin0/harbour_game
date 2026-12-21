import { PAGER, type Pager, type Rect } from './depotLayout';

/**
 * Sale screen layout as plain numbers, so it can be tested without Phaser.
 *
 *   ┌ title · Coin balance ··················· [✕] ┐
 *   │ [ Tezgâh ] [ Toptancı ] [ Sipariş 🔒 ]          │
 *   │ Fish of the Day line (hidden on short screens)  │
 *   │ [fish][fish][fish][fish]                        │
 *   │ [fish][fish][fish]                              │
 *   │ unit price · demand · stall capacity            │
 *   │ [−] qty [+] [Maks]              [ Sat · 72 ₵ ]  │
 *   └ result or reason line ─────────────────────────┘
 *
 * Every button is at least 44 px (GDD 12). Short screens (phones in landscape) drop the
 * info line and use lower cards, so the whole screen still fits without scrolling.
 */
export interface MarketLayout {
  readonly panel: Rect;
  readonly compact: boolean;
  readonly title: { readonly x: number; readonly y: number };
  readonly balance: { readonly x: number; readonly y: number };
  readonly closeButton: Rect;
  readonly tabs: readonly Rect[];
  readonly info: { readonly x: number; readonly y: number } | null;
  readonly cards: readonly Rect[];
  readonly gridArea: Rect;
  readonly columns: number;
  /** Cards on one page. */
  readonly perPage: number;
  /** ◀ n/m ▶ at the end of the tab row, when the stock does not fit on one page. */
  readonly pager: Pager | null;
  readonly priceLine: { readonly x: number; readonly y: number };
  readonly minus: Rect;
  readonly quantity: Rect;
  readonly plus: Rect;
  readonly max: Rect;
  readonly confirm: Rect;
  readonly status: { readonly x: number; readonly y: number };
}

export const MARKET_UI = {
  maxWidth: 600,
  pad: 14,
  gap: 6,
  headerH: 48,
  tabH: 44,
  infoH: 20,
  cardH: 48,
  compactCardH: 40,
  priceH: 22,
  /** Two lines for the price breakdown on narrow panels (P13.8: it wrapped onto the buttons at 375 px). */
  priceH2: 36,
  /** Below this inner width the price breakdown gets two lines. */
  twoLinePriceBelow: 420,
  controlsH: 50,
  statusH: 18,
  button: 44,
  quantityW: 56,
  maxW: 64,
  /** Below this screen height the layout goes compact. */
  compactBelow: 340,
  minCardW: 104,
} as const;

export function marketLayout(screenW: number, screenH: number, cardCount: number): MarketLayout {
  const u = MARKET_UI;
  const margin = Math.max(8, Math.min(24, Math.min(screenW, screenH) * 0.04));
  const w = Math.max(0, Math.min(screenW - 2 * margin, u.maxWidth));
  const compact = screenH < u.compactBelow;
  const inner = w - 2 * u.pad;

  let columns = 4;
  while (columns > 2 && (inner - (columns - 1) * u.gap) / columns < u.minCardW) {
    columns--;
  }
  const cardH = compact ? u.compactCardH : u.cardH;
  const infoH = compact ? 0 : u.infoH;
  const priceH = inner < u.twoLinePriceBelow ? u.priceH2 : u.priceH;
  const fixedH = u.headerH + u.tabH + u.gap + infoH + u.gap + priceH + u.controlsH + u.statusH + u.pad;
  const rowsNeeded = Math.max(1, Math.ceil(cardCount / columns));
  // As many rows as fit on the screen; the rest goes to further pages.
  const rowsFit = Math.max(1, Math.floor((screenH - 2 * margin - fixedH + u.gap) / (cardH + u.gap)));
  const paged = rowsNeeded > rowsFit;
  const rows = paged ? rowsFit : rowsNeeded;
  const perPage = rows * columns;
  const gridH = rows * cardH + (rows - 1) * u.gap;
  const h = fixedH + gridH;

  const x = Math.round((screenW - w) / 2);
  const y = Math.round(Math.max(margin, (screenH - h) / 2));
  const left = x + u.pad;

  const tabsY = y + u.headerH;
  const pagerW = paged ? 2 * PAGER.button + PAGER.labelW : 0;
  const tabW = (inner - 2 * u.gap - (paged ? pagerW + u.gap : 0)) / 3;
  const tabs: Rect[] = [0, 1, 2].map((i) => ({
    x: Math.round(left + i * (tabW + u.gap)),
    y: tabsY,
    w: Math.floor(tabW),
    h: u.tabH,
  }));

  const infoY = tabsY + u.tabH + u.gap;
  const gridY = infoY + infoH;
  const cardW = (inner - (columns - 1) * u.gap) / columns;
  const cards: Rect[] = [];
  for (let i = 0; i < Math.min(Math.max(0, cardCount), perPage); i++) {
    const col = i % columns;
    const row = Math.floor(i / columns);
    cards.push({
      x: Math.round(left + col * (cardW + u.gap)),
      y: Math.round(gridY + row * (cardH + u.gap)),
      w: Math.floor(cardW),
      h: cardH,
    });
  }

  let pager: Pager | null = null;
  if (paged) {
    const b = PAGER.button;
    const next = { x: left + inner - b, y: tabsY, w: b, h: b };
    const prev = { x: next.x - PAGER.labelW - b, y: tabsY, w: b, h: b };
    pager = { prev, next, label: { x: prev.x + b + PAGER.labelW / 2, y: tabsY + b / 2 } };
  }

  const priceY = gridY + gridH + u.gap;
  const controlsY = priceY + priceH;
  const b = u.button;
  const minus = { x: left, y: controlsY, w: b, h: b };
  const quantity = { x: minus.x + b + 4, y: controlsY, w: u.quantityW, h: b };
  const plus = { x: quantity.x + u.quantityW + 4, y: controlsY, w: b, h: b };
  const max = { x: plus.x + b + 8, y: controlsY, w: u.maxW, h: b };
  const confirmX = max.x + u.maxW + 12;
  const confirm = { x: confirmX, y: controlsY, w: x + w - u.pad - confirmX, h: b };

  return {
    panel: { x, y, w, h },
    compact,
    title: { x: left, y: y + 14 },
    balance: { x: x + w - u.pad - b - 12, y: y + 24 },
    closeButton: { x: x + w - b - 6, y: y + 4, w: b, h: b },
    tabs,
    info: compact ? null : { x: left, y: infoY + 2 },
    cards,
    gridArea: { x: left, y: gridY, w: inner, h: gridH },
    columns,
    perPage,
    pager,
    priceLine: { x: left, y: priceY + 3 },
    minus,
    quantity,
    plus,
    max,
    confirm,
    // Bottom of the result line, below the buttons.
    status: { x: left, y: controlsY + u.controlsH + u.statusH - 2 },
  };
}
