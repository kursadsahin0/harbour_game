import type { Rect } from './depotLayout';

/**
 * Layouts of the P09 screens as plain numbers, tested without Phaser: Tobias's dialogue card,
 * the quest panel and the order board. Every button is at least 44 px (GDD 12), every screen
 * fits a phone in landscape (568×320 and up) without scrolling.
 */
export const QUEST_UI = {
  pad: 12,
  gap: 6,
  header: 44,
  button: 44,
} as const;

function marginFor(w: number, h: number): number {
  return Math.max(8, Math.min(24, Math.min(w, h) * 0.04));
}

function place(screenW: number, screenH: number, maxW: number, h: number): Rect {
  const m = marginFor(screenW, screenH);
  const w = Math.max(0, Math.min(screenW - 2 * m, maxW));
  return { x: Math.round((screenW - w) / 2), y: Math.round(Math.max(m, (screenH - h) / 2)), w, h };
}

const closeOf = (p: Rect): Rect => ({ x: p.x + p.w - QUEST_UI.button - 6, y: p.y + 4, w: QUEST_UI.button, h: QUEST_UI.button });

// ── Tobias ────────────────────────────────────────────────────────────────────

export interface TobiasLayout {
  readonly panel: Rect;
  readonly close: Rect;
  /** Where Tobias stands (bottom centre of the portrait). */
  readonly portrait: { readonly x: number; readonly y: number };
  readonly name: { readonly x: number; readonly y: number };
  readonly speech: Rect;
  readonly title: { readonly x: number; readonly y: number };
  readonly status: { readonly x: number; readonly y: number };
  readonly description: { readonly x: number; readonly y: number; readonly w: number };
  /** One row per objective (up to two): text on top, a bar below. */
  readonly objectives: readonly Rect[];
  readonly reward: { readonly x: number; readonly y: number };
  readonly unlock: { readonly x: number; readonly y: number };
  readonly button: Rect;
}

export function tobiasLayout(screenW: number, screenH: number): TobiasLayout {
  const u = QUEST_UI;
  const portraitW = 76;
  const h = 262;
  const p = place(screenW, screenH, 560, h);
  const left = p.x + u.pad + portraitW;
  const w = p.w - 2 * u.pad - portraitW;
  const close = closeOf(p);
  const buttonW = Math.min(280, w);
  return {
    panel: p,
    close,
    portrait: { x: p.x + u.pad + portraitW / 2, y: p.y + 130 },
    name: { x: left, y: p.y + 12 },
    speech: { x: left, y: p.y + 34, w: close.x - left - 4, h: 44 },
    title: { x: left, y: p.y + 82 },
    status: { x: p.x + p.w - u.pad, y: p.y + 82 },
    description: { x: left, y: p.y + 100, w },
    objectives: [0, 1].map((i) => ({ x: left, y: p.y + 118 + i * 24, w, h: 22 })),
    reward: { x: left, y: p.y + 168 },
    unlock: { x: left, y: p.y + 186 },
    button: { x: p.x + p.w - u.pad - buttonW, y: p.y + h - u.pad - u.button, w: buttonW, h: u.button },
  };
}

// ── Quest panel ───────────────────────────────────────────────────────────────

export interface QuestPanelLayout {
  readonly panel: Rect;
  readonly close: Rect;
  readonly title: { readonly x: number; readonly y: number };
  readonly day: { readonly x: number; readonly y: number };
  /** Left column: the story quest. */
  readonly story: Rect;
  /** Right column: one row per daily, each with its claim button. */
  readonly dailyRows: readonly Rect[];
  readonly dailyButtons: readonly Rect[];
  readonly bonus: Rect;
  readonly footer: { readonly x: number; readonly y: number };
}

/**
 * Narrowest side-by-side column of the quest panel. Below it a daily row leaves its text less
 * than ~120 px next to the 78 px claim button, and the wrapped label runs into the count line
 * (seen at 375×812 portrait, P13.8); the panel then stacks the story above the dailies.
 */
export const QUEST_PANEL_MIN_COL = 200;
/** Story card height when stacked: room for two objectives, the reward and the hint. */
const STACKED_STORY_H = 186;

export function questPanelLayout(screenW: number, screenH: number): QuestPanelLayout {
  const u = QUEST_UI;
  const rowH = 50;
  const dailies = 3 * (rowH + 4) + u.button;
  const sideH = u.header + 6 + dailies + 24 + u.pad;
  const stackedH = u.header + 6 + STACKED_STORY_H + u.gap + dailies + 24 + u.pad;
  const side = place(screenW, screenH, 680, sideH);
  const sideColW = Math.floor((side.w - 2 * u.pad - u.gap * 2) / 2);
  // Stack only where two columns are too narrow and the screen is tall enough for one.
  const stacked = sideColW < QUEST_PANEL_MIN_COL && stackedH <= screenH - 2 * marginFor(screenW, screenH);
  const p = stacked ? place(screenW, screenH, 680, stackedH) : side;
  const inner = p.w - 2 * u.pad;
  const colW = stacked ? inner : sideColW;
  // Below the 44 px close button.
  const top = p.y + u.header + 6;
  const rx = stacked ? p.x + u.pad : p.x + u.pad + colW + u.gap * 2;
  const storyH = stacked ? STACKED_STORY_H : dailies;
  const dailyTop = stacked ? top + storyH + u.gap : top;
  const dailyRows = [0, 1, 2].map((i) => ({ x: rx, y: dailyTop + i * (rowH + 4), w: colW, h: rowH }));
  const bw = 78;
  return {
    panel: p,
    close: closeOf(p),
    title: { x: p.x + u.pad, y: p.y + 13 },
    day: { x: p.x + u.pad + 110, y: p.y + 17 },
    story: { x: p.x + u.pad, y: top, w: colW, h: storyH },
    dailyRows,
    dailyButtons: dailyRows.map((r) => ({ x: r.x + r.w - bw - 3, y: r.y + (r.h - u.button) / 2, w: bw, h: u.button })),
    bonus: { x: rx, y: dailyTop + 3 * (rowH + 4), w: colW, h: u.button },
    footer: { x: p.x + u.pad, y: dailyTop + dailies + 6 },
  };
}

// ── Order board ───────────────────────────────────────────────────────────────

export interface OrderBoardLayout {
  readonly panel: Rect;
  readonly close: Rect;
  readonly title: { readonly x: number; readonly y: number };
  readonly day: { readonly x: number; readonly y: number };
  readonly cards: readonly Rect[];
  readonly buttons: readonly Rect[];
  readonly history: { readonly x: number; readonly y: number };
  readonly status: { readonly x: number; readonly y: number };
}

export const ORDER_CARD_H = 152;

/**
 * Narrowest order card side by side. Below it the merchant name runs into the days-left label
 * and the reward wraps onto the button (seen at 375×812 portrait, P13.8); the cards then stack.
 */
export const ORDER_CARD_MIN_W = 150;

export function orderBoardLayout(screenW: number, screenH: number, slots = 3): OrderBoardLayout {
  const u = QUEST_UI;
  const n = Math.max(1, slots);
  const rowH = u.header + 6 + ORDER_CARD_H + 8 + 30 + 20 + u.pad;
  const stackedH = u.header + 6 + n * ORDER_CARD_H + (n - 1) * u.gap + 8 + 30 + 20 + u.pad;
  const row = place(screenW, screenH, 700, rowH);
  const rowCardW = Math.floor((row.w - 2 * u.pad - (n - 1) * u.gap) / n);
  // Stack only where the cards are too narrow side by side and the screen is tall enough.
  const stacked = n > 1 && rowCardW < ORDER_CARD_MIN_W && stackedH <= screenH - 2 * marginFor(screenW, screenH);
  const h = stacked ? stackedH : rowH;
  const p = stacked ? place(screenW, screenH, 700, stackedH) : row;
  const inner = p.w - 2 * u.pad;
  const cardW = stacked ? inner : rowCardW;
  const top = p.y + u.header + 6;
  const cards = Array.from({ length: n }, (_, i) =>
    stacked
      ? { x: p.x + u.pad, y: top + i * (ORDER_CARD_H + u.gap), w: cardW, h: ORDER_CARD_H }
      : { x: p.x + u.pad + i * (cardW + u.gap), y: top, w: cardW, h: ORDER_CARD_H },
  );
  const last = cards[cards.length - 1];
  return {
    panel: p,
    close: closeOf(p),
    title: { x: p.x + u.pad, y: p.y + 13 },
    day: { x: p.x + u.pad + 130, y: p.y + 17 },
    cards,
    buttons: cards.map((c) => ({ x: c.x + 6, y: c.y + c.h - u.button - 6, w: c.w - 12, h: u.button })),
    history: { x: p.x + u.pad, y: last.y + ORDER_CARD_H + 8 },
    status: { x: p.x + u.pad, y: p.y + h - u.pad - 4 },
  };
}

// ── HUD tracker ───────────────────────────────────────────────────────────────

export interface TrackerLayout {
  /** The whole tracker; a tap opens the quest panel. */
  readonly box: Rect;
  /** Collapse / expand toggle (GDD 16.5: collapsible). */
  readonly toggle: Rect;
}

export function trackerLayout(top: number, expanded: boolean, screenW: number): TrackerLayout {
  const w = Math.min(250, Math.max(180, Math.floor(screenW * 0.3)));
  const h = expanded ? 64 : QUEST_UI.button;
  const box = { x: 12, y: top, w, h };
  return { box, toggle: { x: box.x + box.w + 4, y: top, w: QUEST_UI.button, h: QUEST_UI.button } };
}
