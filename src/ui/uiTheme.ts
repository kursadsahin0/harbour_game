/**
 * The UI look (GDD 19.3: "Ahşap çerçeve + parşömen iç"): a pixel-art wooden frame with a parchment
 * inside, ink-coloured text, and plank buttons. Every HUD element and screen draws through these
 * helpers so the whole interface shares one style. Drawing is plain rectangles on a Graphics-like
 * target (no image files), in whole pixels, so it stays crisp at any size.
 */

/** The part of Phaser.GameObjects.Graphics the helpers use (lets tests record the calls). */
export interface Painter {
  fillStyle(color: number, alpha?: number): Painter;
  fillRect(x: number, y: number, w: number, h: number): Painter;
}

export const WOOD = {
  outline: 0x24140a,
  dark: 0x4a2c17,
  mid: 0x74482a,
  light: 0x9a6a3c,
  grain: 0x5c3820,
  rivet: 0xd6b25c,
  rivetShade: 0x8a6526,
} as const;

export const PARCHMENT = {
  base: 0xecdcb4,
  light: 0xf5e9cc,
  shade: 0xd6c08f,
  edge: 0xb39868,
  card: 0xe3cfa2,
  cardDone: 0xcfdcaa,
  cardLocked: 0xd2c3a3,
  selected: 0xf3dc9a,
} as const;

/** Text colours: ink on parchment, cream on wood. */
export const INK = {
  text: '#3a2413',
  soft: '#4f3720',
  dim: '#7a6247',
  gold: '#8f5a0c',
  good: '#2d6a34',
  bad: '#a23a24',
  onWood: '#f6e8c6',
  onWoodDim: '#d2bd92',
  onWoodGold: '#ffd76a',
} as const;

/**
 * Rarity colours (GDD 03 §13.1) darkened for parchment: the same hues (grey, green, blue, purple,
 * gold), deep enough to read on the light background.
 */
export const RARITY_ON_PARCHMENT = {
  common: 0x7d6e55,
  uncommon: 0x3f8a2e,
  rare: 0x2c64a8,
  epic: 0x7a3aac,
  legendary: 0xb07410,
} as const;

export const FILL = {
  confirm: 0x4c7a36,
  confirmEdge: 0x26431a,
  armed: 0xb2761f,
  armedEdge: 0x63400d,
  wood: 0x74482a,
  woodEdge: 0x24140a,
  disabled: 0xc4b48f,
  disabledEdge: 0x9c8a66,
  barBack: 0xb8a074,
  barEdge: 0x7a6247,
  bar: 0xc98a1e,
  barDone: 0x5c9a3c,
} as const;

export type ButtonKind = 'confirm' | 'armed' | 'wood' | 'disabled';

export interface Box {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** Frame thickness: outline (2) + plank (band) + inner outline (2). */
export function frameInset(band: number): number {
  return 4 + band;
}

/**
 * A wooden frame with a parchment inside. `band` is the plank width (6 for screens, 4 for HUD
 * plates). Returns the parchment area.
 */
export function drawWoodFrame(g: Painter, r: Box, band = 6, alpha = 1): Box {
  const x = Math.round(r.x);
  const y = Math.round(r.y);
  const w = Math.max(2 * frameInset(band) + 2, Math.round(r.w));
  const h = Math.max(2 * frameInset(band) + 2, Math.round(r.h));
  // Outer outline and the plank.
  g.fillStyle(WOOD.outline, alpha).fillRect(x, y, w, h);
  g.fillStyle(WOOD.mid, alpha).fillRect(x + 2, y + 2, w - 4, h - 4);
  // Light from the top left (GDD 19.2): lit top/left edge, dark bottom/right edge.
  g.fillStyle(WOOD.light, alpha).fillRect(x + 2, y + 2, w - 4, 2).fillRect(x + 2, y + 2, 2, h - 4);
  g.fillStyle(WOOD.dark, alpha).fillRect(x + 2, y + h - 4, w - 4, 2).fillRect(x + w - 4, y + 2, 2, h - 4);
  // Grain: short dashes along the top and bottom planks.
  if (band >= 6) {
    g.fillStyle(WOOD.grain, alpha);
    for (let gx = x + 14; gx < x + w - 18; gx += 22) {
      g.fillRect(gx, y + 5, 8, 1);
      g.fillRect(gx + 9, y + h - 6, 7, 1);
    }
  }
  // Inner outline, then the parchment.
  const ix = x + 2 + band;
  const iy = y + 2 + band;
  const iw = w - 2 * (2 + band);
  const ih = h - 2 * (2 + band);
  g.fillStyle(WOOD.outline, alpha).fillRect(ix, iy, iw, ih);
  const inner = { x: ix + 2, y: iy + 2, w: iw - 4, h: ih - 4 };
  g.fillStyle(PARCHMENT.base, alpha).fillRect(inner.x, inner.y, inner.w, inner.h);
  // The frame casts a soft shadow on the parchment (top and left).
  g.fillStyle(PARCHMENT.shade, alpha).fillRect(inner.x, inner.y, inner.w, 2).fillRect(inner.x, inner.y, 2, inner.h);
  // Brass rivets in the corners of big frames.
  if (band >= 6) {
    const c = 2 + Math.floor((band - 4) / 2);
    for (const [rx, ry] of [
      [x + c, y + c],
      [x + w - c - 4, y + c],
      [x + c, y + h - c - 4],
      [x + w - c - 4, y + h - c - 4],
    ] as const) {
      g.fillStyle(WOOD.rivet, alpha).fillRect(rx, ry, 4, 4);
      g.fillStyle(WOOD.rivetShade, alpha).fillRect(rx + 2, ry + 2, 2, 2);
    }
  }
  return inner;
}

/** A parchment card on the parchment: a slightly darker sheet with a brown edge. */
export function drawCard(g: Painter, r: Box, fill: number = PARCHMENT.card, edge: number = PARCHMENT.edge, edgeW = 1): void {
  const x = Math.round(r.x);
  const y = Math.round(r.y);
  const w = Math.round(r.w);
  const h = Math.round(r.h);
  g.fillStyle(edge, 1).fillRect(x, y, w, h);
  g.fillStyle(fill, 1).fillRect(x + edgeW, y + edgeW, w - 2 * edgeW, h - 2 * edgeW);
  // A lit top line gives the sheet a little lift.
  g.fillStyle(PARCHMENT.light, 1).fillRect(x + edgeW, y + edgeW, w - 2 * edgeW, 1);
}

const BUTTON_FILL: Record<ButtonKind, { fill: number; edge: number; lit: number; shade: number }> = {
  confirm: { fill: FILL.confirm, edge: FILL.confirmEdge, lit: 0x6e9e50, shade: 0x355a26 },
  armed: { fill: FILL.armed, edge: FILL.armedEdge, lit: 0xd49a3a, shade: 0x8a5614 },
  wood: { fill: FILL.wood, edge: FILL.woodEdge, lit: WOOD.light, shade: WOOD.dark },
  disabled: { fill: FILL.disabled, edge: FILL.disabledEdge, lit: 0xd6c8a6, shade: 0xb0a07c },
};

/** A plank button: outline, lit top, shaded bottom. */
export function drawButton(g: Painter, r: Box, kind: ButtonKind): void {
  const c = BUTTON_FILL[kind];
  const x = Math.round(r.x);
  const y = Math.round(r.y);
  const w = Math.round(r.w);
  const h = Math.round(r.h);
  g.fillStyle(c.edge, 1).fillRect(x, y, w, h);
  g.fillStyle(c.fill, 1).fillRect(x + 2, y + 2, w - 4, h - 4);
  g.fillStyle(c.lit, 1).fillRect(x + 2, y + 2, w - 4, 2);
  g.fillStyle(c.shade, 1).fillRect(x + 2, y + h - 5, w - 4, 3);
}

/** Text colour for a button of this kind. */
export function buttonText(kind: ButtonKind): string {
  return kind === 'disabled' ? INK.dim : INK.onWood;
}

/** Picks the button kind for an old fill colour (confirm / armed / anything else). */
export function buttonKind(enabled: boolean, fill: number | undefined): ButtonKind {
  if (!enabled) return 'disabled';
  if (fill === FILL.confirm) return 'confirm';
  if (fill === FILL.armed) return 'armed';
  return 'wood';
}

/** A 0..1 progress bar sunk into the parchment. */
export function drawBar(g: Painter, r: Box, fraction: number, done = false): void {
  const x = Math.round(r.x);
  const y = Math.round(r.y);
  const w = Math.round(r.w);
  const h = Math.max(3, Math.round(r.h));
  g.fillStyle(FILL.barEdge, 1).fillRect(x, y, w, h);
  g.fillStyle(FILL.barBack, 1).fillRect(x + 1, y + 1, w - 2, h - 2);
  const fw = Math.round((w - 2) * Math.max(0, Math.min(1, fraction)));
  if (fw > 0) g.fillStyle(done ? FILL.barDone : FILL.bar, 1).fillRect(x + 1, y + 1, fw, h - 2);
}
