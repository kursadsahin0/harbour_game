import { PAGER, type Pager, type Rect } from './depotLayout';

/**
 * Fleet screen layout as plain numbers, so it can be tested without Phaser.
 *
 *   ┌ Rıhtım · Filo · Coin balance ··············· [✕] ┐
 *   │ [ Filom 1/2 ]            [ Tekne Al ]              │
 *   │ Filom:  [boat row: icon · name · status · bar]     │
 *   │         [boat row / empty berth]                   │
 *   │         [B1][B2 🔒][B3 🔒]        [ Gönder · 1:15 ] │
 *   │         zone line: fish, trip time, fuel           │
 *   │ Tekne Al: [Kayık][Motorbot][Trol] cards, each with │
 *   │           its stats and a buy button               │
 *   └ result or reason line ────────────────────────────┘
 *
 * Every button is at least 44 px (GDD 12). Phones in landscape get lower rows and the
 * whole screen still fits without scrolling.
 */
export interface FleetLayout {
  readonly panel: Rect;
  readonly compact: boolean;
  /**
   * Phones in portrait (P13.8): the zones get their own full-width row with the send button
   * below, boat rows are taller for a two-line detail, and the buy cards stack.
   */
  readonly narrow: boolean;
  readonly title: { readonly x: number; readonly y: number };
  readonly balance: { readonly x: number; readonly y: number };
  readonly closeButton: Rect;
  readonly tabs: readonly [Rect, Rect];
  /**
   * One row per berth on the page shown. All berths when they fit; on short screens (phones in
   * landscape with 3–5 berths, P13.8) fewer rows and the pager turns the berth pages.
   */
  readonly rows: readonly Rect[];
  /** ◀ n/m ▶ at the end of the tab row when the berths do not fit on one page. */
  readonly pager: Pager | null;
  readonly regions: readonly Rect[];
  readonly send: Rect;
  readonly regionInfo: { readonly x: number; readonly y: number; readonly w: number };
  /** Boat cards on the buy tab, and the buy button inside each. */
  readonly cards: readonly Rect[];
  readonly buyButtons: readonly Rect[];
  readonly status: { readonly x: number; readonly y: number; readonly w: number };
}

export const FLEET_UI = {
  maxWidth: 620,
  pad: 14,
  gap: 6,
  headerH: 48,
  tabH: 44,
  rowH: 56,
  compactRowH: 46,
  regionH: 52,
  compactRegionH: 44,
  infoH: 22,
  statusH: 18,
  button: 44,
  sendW: 150,
  /** Below this screen height the layout goes compact. */
  compactBelow: 340,
  /** Below this inner width the layout goes narrow (phones in portrait). */
  narrowBelow: 420,
  narrowRowH: 64,
  narrowRegionH: 72,
  narrowInfoH: 34,
  narrowCardH: 112,
  narrowBuyW: 124,
} as const;

export function fleetLayout(screenW: number, screenH: number, berths: number, boatTypes: number): FleetLayout {
  const u = FLEET_UI;
  const margin = Math.max(8, Math.min(24, Math.min(screenW, screenH) * 0.04));
  const w = Math.max(0, Math.min(screenW - 2 * margin, u.maxWidth));
  const compact = screenH < u.compactBelow;
  const inner = w - 2 * u.pad;
  if (!compact && inner < u.narrowBelow) return narrowFleetLayout(screenW, screenH, margin, w, inner, berths, boatTypes);
  const rowH = compact ? u.compactRowH : u.rowH;
  const regionH = compact ? u.compactRegionH : u.regionH;
  const heightFor = (n: number): number => {
    const rowsH = n * rowH + Math.max(0, n - 1) * u.gap;
    return u.headerH + u.tabH + u.gap + rowsH + u.gap + regionH + u.infoH + u.gap + u.statusH + u.pad;
  };
  const shown = rowsThatFit(berths, heightFor, screenH, margin);
  const rowsH = shown * rowH + Math.max(0, shown - 1) * u.gap;
  const bodyH = rowsH + u.gap + regionH + u.infoH;
  const h = u.headerH + u.tabH + u.gap + bodyH + u.gap + u.statusH + u.pad;

  const x = Math.round((screenW - w) / 2);
  const y = Math.round(Math.max(margin, (screenH - h) / 2));
  const left = x + u.pad;

  const tabsY = y + u.headerH;
  const pager = shown < berths ? pagerAt(left + inner, tabsY) : null;
  const tabW = Math.floor((inner - u.gap - (pager ? PAGER_W + u.gap : 0)) / 2);
  const tabs: [Rect, Rect] = [
    { x: left, y: tabsY, w: tabW, h: u.tabH },
    { x: left + tabW + u.gap, y: tabsY, w: tabW, h: u.tabH },
  ];

  const bodyY = tabsY + u.tabH + u.gap;
  const rows: Rect[] = [];
  for (let i = 0; i < shown; i++) {
    rows.push({ x: left, y: bodyY + i * (rowH + u.gap), w: inner, h: rowH });
  }

  const regionsY = bodyY + rowsH + u.gap;
  const sendW = Math.min(u.sendW, Math.floor(inner * 0.32));
  const regionCount = 3;
  const regionW = Math.floor((inner - sendW - regionCount * u.gap) / regionCount);
  const regions: Rect[] = [];
  for (let i = 0; i < regionCount; i++) {
    regions.push({ x: left + i * (regionW + u.gap), y: regionsY, w: regionW, h: regionH });
  }
  const send = { x: x + w - u.pad - sendW, y: regionsY, w: sendW, h: regionH };

  // Buy tab: one card per boat type across the same body area.
  const cardsTop = bodyY;
  const cardsH = bodyH;
  const cardW = Math.floor((inner - (boatTypes - 1) * u.gap) / Math.max(1, boatTypes));
  const cards: Rect[] = [];
  const buyButtons: Rect[] = [];
  for (let i = 0; i < boatTypes; i++) {
    const c = { x: left + i * (cardW + u.gap), y: cardsTop, w: cardW, h: cardsH };
    cards.push(c);
    buyButtons.push({ x: c.x + 6, y: c.y + c.h - u.button - 6, w: c.w - 12, h: u.button });
  }

  return {
    panel: { x, y, w, h },
    compact,
    narrow: false,
    title: { x: left, y: y + 14 },
    balance: { x: x + w - u.pad - u.button - 12, y: y + 24 },
    closeButton: { x: x + w - u.button - 6, y: y + 4, w: u.button, h: u.button },
    tabs,
    rows,
    pager,
    regions,
    send,
    regionInfo: { x: left, y: regionsY + regionH + 4, w: inner },
    cards,
    buyButtons,
    status: { x: left, y: y + h - u.pad, w: inner },
  };
}

/**
 * Phones in portrait (P13.8). Two columns of zones beside the send button left the zone labels
 * and the buy cards about 100 px wide: their text ran out of the buttons and over each other.
 *
 *   [ Filom ][ Tekne Al ]
 *   [boat row: name · status / two-line detail]  × berths
 *   [B1][B2][B3]          (full width, two-line labels)
 *   [      Gönder · 55 sn      ]
 *   zone line (two lines)
 *   Tekne Al: one full-width card per boat type, the buy button bottom right.
 */
function narrowFleetLayout(screenW: number, screenH: number, margin: number, w: number, inner: number, berths: number, boatTypes: number): FleetLayout {
  const u = FLEET_UI;
  const shopBodyH = boatTypes * u.narrowCardH + Math.max(0, boatTypes - 1) * u.gap;
  const bodyFor = (n: number): number => {
    const rowsH = n * u.narrowRowH + Math.max(0, n - 1) * u.gap;
    return Math.max(rowsH + u.gap + u.narrowRegionH + u.gap + u.button + u.narrowInfoH, shopBodyH);
  };
  const heightFor = (n: number): number => u.headerH + u.tabH + u.gap + bodyFor(n) + u.gap + u.statusH + u.pad;
  const shown = rowsThatFit(berths, heightFor, screenH, margin);
  const rowsH = shown * u.narrowRowH + Math.max(0, shown - 1) * u.gap;
  const h = heightFor(shown);

  const x = Math.round((screenW - w) / 2);
  const y = Math.round(Math.max(margin, (screenH - h) / 2));
  const left = x + u.pad;
  const tabsY = y + u.headerH;
  const pager = shown < berths ? pagerAt(left + inner, tabsY) : null;
  const tabW = Math.floor((inner - u.gap - (pager ? PAGER_W + u.gap : 0)) / 2);
  const tabs: [Rect, Rect] = [
    { x: left, y: tabsY, w: tabW, h: u.tabH },
    { x: left + tabW + u.gap, y: tabsY, w: tabW, h: u.tabH },
  ];
  const bodyY = tabsY + u.tabH + u.gap;
  const rows: Rect[] = [];
  for (let i = 0; i < shown; i++) {
    rows.push({ x: left, y: bodyY + i * (u.narrowRowH + u.gap), w: inner, h: u.narrowRowH });
  }
  const regionsY = bodyY + rowsH + u.gap;
  const regionW = Math.floor((inner - 2 * u.gap) / 3);
  const regions: Rect[] = [0, 1, 2].map((i) => ({ x: left + i * (regionW + u.gap), y: regionsY, w: regionW, h: u.narrowRegionH }));
  const send = { x: left, y: regionsY + u.narrowRegionH + u.gap, w: inner, h: u.button };

  const cards: Rect[] = [];
  const buyButtons: Rect[] = [];
  for (let i = 0; i < boatTypes; i++) {
    const c = { x: left, y: bodyY + i * (u.narrowCardH + u.gap), w: inner, h: u.narrowCardH };
    cards.push(c);
    buyButtons.push({ x: c.x + c.w - u.narrowBuyW - 6, y: c.y + c.h - u.button - 6, w: u.narrowBuyW, h: u.button });
  }

  return {
    panel: { x, y, w, h },
    compact: false,
    narrow: true,
    title: { x: left, y: y + 14 },
    balance: { x: x + w - u.pad - u.button - 12, y: y + 24 },
    closeButton: { x: x + w - u.button - 6, y: y + 4, w: u.button, h: u.button },
    tabs,
    rows,
    pager,
    regions,
    send,
    regionInfo: { x: left, y: send.y + send.h + 4, w: inner },
    cards,
    buyButtons,
    status: { x: left, y: y + h - u.pad, w: inner },
  };
}

const PAGER_W = 2 * PAGER.button + PAGER.labelW;

/** ◀ n/m ▶ right-aligned to `right` in the tab row. */
function pagerAt(right: number, y: number): Pager {
  const b = PAGER.button;
  const next = { x: right - b, y, w: b, h: b };
  const prev = { x: next.x - PAGER.labelW - b, y, w: b, h: b };
  return { prev, next, label: { x: prev.x + b + PAGER.labelW / 2, y: y + b / 2 } };
}

/**
 * How many berth rows to show: all of them when the panel then stays on screen (the P13.7
 * layout, unchanged), else the most that fit below the top margin, at least one (P13.8).
 */
function rowsThatFit(berths: number, heightFor: (rows: number) => number, screenH: number, margin: number): number {
  const fits = (n: number): boolean => Math.round(Math.max(margin, (screenH - heightFor(n)) / 2)) + heightFor(n) <= screenH;
  if (berths <= 0) return 0;
  let n = berths;
  while (n > 1 && !fits(n)) n--;
  return n;
}

