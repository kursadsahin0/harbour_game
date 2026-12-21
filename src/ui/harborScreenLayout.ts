import type { Rect } from './depotLayout';

/**
 * Harbor screen, placement bar and level-up card layouts as plain numbers, so they can be
 * tested without Phaser.
 *
 *   ┌ Liman Yönetimi · Coin balance ················· [✕] ┐
 *   │ [Sv.3] ★ 820 / 1.500  ▓▓▓▓▓▓░░░░  680 ★ kaldı        │
 *   │        Sonraki: Trol, Depo Sv.3, …   · inşaat satırı │
 *   │ [İskele ] [Tezgâh ] [Depo   ]                        │
 *   │ [Pano   ] [Atölye ] [Fener  ]   each with a button   │
 *   └ result or reason line ───────────────────────────────┘
 *
 * Every button is at least 44 px (GDD 12). Phones in landscape get a compact layout and the
 * whole screen still fits without scrolling, down to 568×320.
 */
export interface HarborScreenLayout {
  readonly panel: Rect;
  readonly compact: boolean;
  readonly title: { readonly x: number; readonly y: number };
  readonly balance: { readonly x: number; readonly y: number };
  readonly closeButton: Rect;
  readonly levelBadge: Rect;
  readonly levelText: { readonly x: number; readonly y: number };
  readonly bar: Rect;
  readonly levelInfo: { readonly x: number; readonly y: number; readonly w: number };
  readonly cards: readonly Rect[];
  readonly buttons: readonly Rect[];
  readonly status: { readonly x: number; readonly y: number; readonly w: number };
}

export const HARBOR_UI = {
  maxWidth: 660,
  pad: 14,
  gap: 6,
  headerH: 48,
  compactHeaderH: 44,
  levelH: 52,
  compactLevelH: 40,
  cardH: 112,
  compactCardH: 90,
  statusH: 18,
  compactStatusH: 16,
  compactPad: 10,
  button: 44,
  columns: 3,
  compactBelow: 400,
} as const;

export function harborScreenLayout(screenW: number, screenH: number, cardCount: number): HarborScreenLayout {
  const u = HARBOR_UI;
  const margin = Math.max(8, Math.min(24, Math.min(screenW, screenH) * 0.04));
  const w = Math.max(0, Math.min(screenW - 2 * margin, u.maxWidth));
  const compact = screenH < u.compactBelow;
  const pad = compact ? u.compactPad : u.pad;
  const statusH = compact ? u.compactStatusH : u.statusH;
  const inner = w - 2 * u.pad;
  const headerH = compact ? u.compactHeaderH : u.headerH;
  const levelH = compact ? u.compactLevelH : u.levelH;
  const rows = Math.ceil(cardCount / u.columns);
  // Cards shrink to fit short screens, but never below a button plus two text lines.
  const room = screenH - 2 * margin - (headerH + levelH + u.gap * 2 + statusH + pad) - (rows - 1) * u.gap;
  const cardH = Math.max(u.button + 36, Math.min(compact ? u.compactCardH : u.cardH, Math.floor(room / Math.max(1, rows))));
  const h = headerH + levelH + u.gap + rows * cardH + (rows - 1) * u.gap + u.gap + statusH + pad;

  const x = Math.round((screenW - w) / 2);
  const y = Math.round(Math.max(margin, (screenH - h) / 2));
  const left = x + u.pad;

  const levelY = y + headerH;
  const badge = { x: left, y: levelY, w: u.button + 8, h: levelH - 4 };
  const textX = badge.x + badge.w + 10;
  const bar = { x: textX, y: levelY + (compact ? 20 : 24), w: Math.max(60, Math.floor((inner - badge.w - 10) * 0.45)), h: 8 };

  const cardsY = levelY + levelH + u.gap;
  const cardW = Math.floor((inner - (u.columns - 1) * u.gap) / u.columns);
  const cards: Rect[] = [];
  const buttons: Rect[] = [];
  for (let i = 0; i < cardCount; i++) {
    const col = i % u.columns;
    const row = Math.floor(i / u.columns);
    const c = { x: left + col * (cardW + u.gap), y: cardsY + row * (cardH + u.gap), w: cardW, h: cardH };
    cards.push(c);
    buttons.push({ x: c.x + 5, y: c.y + c.h - u.button - 5, w: c.w - 10, h: u.button });
  }

  return {
    panel: { x, y, w, h },
    compact,
    title: { x: left, y: y + 14 },
    balance: { x: x + w - u.pad - u.button - 12, y: y + 24 },
    closeButton: { x: x + w - u.button - 6, y: y + 4, w: u.button, h: u.button },
    levelBadge: badge,
    levelText: { x: textX, y: levelY + 2 },
    bar,
    levelInfo: { x: textX, y: bar.y + 12, w: x + w - u.pad - textX },
    cards,
    buttons,
    status: { x: left, y: y + h - pad + 4, w: inner },
  };
}

/** Bottom bar while choosing a plot: ◀ · plot and reason · ▶ · İptal · Onayla. */
export interface PlacementBarLayout {
  readonly bar: Rect;
  readonly prev: Rect;
  readonly next: Rect;
  readonly info: { readonly x: number; readonly y: number; readonly w: number };
  readonly cancel: Rect;
  readonly confirm: Rect;
}

export function placementBarLayout(screenW: number, screenH: number): PlacementBarLayout {
  const b = HARBOR_UI.button;
  const gap = 6;
  const margin = 8;
  const w = Math.min(screenW - 2 * margin, 700);
  const h = b + 2 * gap + 22;
  const x = Math.round((screenW - w) / 2);
  const y = screenH - margin - h;
  const rowY = y + h - gap - b;
  const confirmW = Math.min(150, Math.floor(w * 0.26));
  const cancelW = Math.min(100, Math.floor(w * 0.17));
  const confirm = { x: x + w - gap - confirmW, y: rowY, w: confirmW, h: b };
  const cancel = { x: confirm.x - gap - cancelW, y: rowY, w: cancelW, h: b };
  const prev = { x: x + gap, y: rowY, w: b, h: b };
  const next = { x: cancel.x - gap - b, y: rowY, w: b, h: b };
  return {
    bar: { x, y, w, h },
    prev,
    next,
    info: { x: prev.x + b + 8, y: rowY, w: next.x - (prev.x + b + 8) - 6 },
    cancel,
    confirm,
  };
}

/** Level-up card: title, unlock list, Tobias's line and a Devam button. */
export interface LevelUpLayout {
  readonly panel: Rect;
  readonly title: { readonly x: number; readonly y: number };
  readonly list: { readonly x: number; readonly y: number; readonly w: number; readonly lineH: number };
  readonly quote: { readonly x: number; readonly y: number; readonly w: number };
  readonly button: Rect;
}

export function levelUpLayout(screenW: number, screenH: number, lines: number): LevelUpLayout {
  const margin = 12;
  const w = Math.min(screenW - 2 * margin, 460);
  const compact = screenH < HARBOR_UI.compactBelow;
  const lineH = compact ? 17 : 21;
  const titleH = compact ? 40 : 52;
  const quoteH = compact ? 34 : 40;
  const maxLines = Math.max(1, Math.floor((screenH - 2 * margin - titleH - quoteH - HARBOR_UI.button - 30) / lineH));
  const shown = Math.min(lines, maxLines);
  const h = titleH + shown * lineH + quoteH + HARBOR_UI.button + 30;
  const x = Math.round((screenW - w) / 2);
  const y = Math.round(Math.max(margin, (screenH - h) / 2));
  return {
    panel: { x, y, w, h },
    title: { x: x + w / 2, y: y + (compact ? 10 : 14) },
    list: { x: x + 24, y: y + titleH, w: w - 48, lineH },
    quote: { x: x + w / 2, y: y + titleH + shown * lineH + 6, w: w - 40 },
    button: { x: x + w / 2 - 80, y: y + h - HARBOR_UI.button - 12, w: 160, h: HARBOR_UI.button },
  };
}

/** How many unlock lines fit on the level-up card. */
export function levelUpLinesShown(screenH: number, lines: number): number {
  const L = levelUpLayout(800, screenH, lines);
  return Math.round((L.quote.y - 6 - L.list.y) / L.list.lineH);
}
