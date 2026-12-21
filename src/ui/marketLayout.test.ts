import { describe, expect, it } from 'vitest';
import { HARBOR_LEVEL_1_SPECIES } from '../data/fishing';
import type { Rect } from './depotLayout';
import { MARKET_UI, marketLayout } from './marketLayout';

const SCREENS: Array<[string, number, number]> = [
  ['iPhone SE landscape', 568, 320],
  ['small Android landscape', 640, 360],
  ['iPhone 8 landscape', 667, 375],
  ['iPhone 14 landscape', 844, 390],
  ['large phone landscape', 932, 430],
  ['tablet', 1024, 768],
  ['desktop', 1280, 720],
  ['wide desktop', 2560, 1080],
];
// Every species the player can hold at harbor level 1. Zone 2–3 fish need paging (see P07 report).
const ALL = HARBOR_LEVEL_1_SPECIES.length;

const inside = (r: Rect, outer: Rect): boolean =>
  r.x >= outer.x && r.y >= outer.y && r.x + r.w <= outer.x + outer.w && r.y + r.h <= outer.y + outer.h;
const apart = (a: Rect, b: Rect): boolean =>
  a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;

describe('sale screen layout on mobile and desktop', () => {
  for (const [name, w, h] of SCREENS) {
    describe(`${name} (${w}×${h})`, () => {
      const L = marketLayout(w, h, ALL);
      const buttons = [L.closeButton, ...L.tabs, L.minus, L.plus, L.max, L.confirm];

      it('fits the panel on screen with every species card', () => {
        expect(inside(L.panel, { x: 0, y: 0, w, h })).toBe(true);
        expect(L.cards).toHaveLength(ALL);
        for (const c of L.cards) {
          expect(inside(c, L.panel)).toBe(true);
          expect(c.w).toBeGreaterThanOrEqual(MARKET_UI.minCardW - 1);
        }
      });

      it('gives every button a touch target of at least 44 px (GDD 12)', () => {
        for (const b of buttons) {
          expect(b.w).toBeGreaterThanOrEqual(44);
          expect(b.h).toBeGreaterThanOrEqual(44);
          expect(inside(b, L.panel)).toBe(true);
        }
        expect(L.confirm.w).toBeGreaterThanOrEqual(120);
      });

      it('never overlaps two controls', () => {
        const all = [...buttons, ...L.cards, L.quantity];
        for (let i = 0; i < all.length; i++) {
          for (let j = i + 1; j < all.length; j++) {
            expect(apart(all[i], all[j]), `${i} vs ${j}`).toBe(true);
          }
        }
      });

      it('keeps the result line inside the panel, below the buttons', () => {
        expect(L.status.y).toBeGreaterThan(L.confirm.y + L.confirm.h);
        expect(L.status.y).toBeLessThanOrEqual(L.panel.y + L.panel.h);
      });
    });
  }

  it('goes compact on short screens and drops the info line', () => {
    expect(marketLayout(568, 320, ALL).compact).toBe(true);
    expect(marketLayout(568, 320, ALL).info).toBeNull();
    expect(marketLayout(1280, 720, ALL).compact).toBe(false);
  });

  it('keeps room for the empty view when the depot is empty', () => {
    const L = marketLayout(844, 390, 0);
    expect(L.cards).toHaveLength(0);
    expect(L.gridArea.h).toBeGreaterThan(0);
  });

  it('gives the price breakdown two lines on phones in portrait (P13.8), one line elsewhere', () => {
    for (const [w, h] of [
      [360, 640],
      [375, 667],
      [375, 812],
      [414, 896],
    ]) {
      const L = marketLayout(w, h, ALL);
      // 11 px text, two lines (~28 px) above the quantity buttons.
      expect(L.minus.y - L.priceLine.y).toBeGreaterThanOrEqual(30);
      expect(inside(L.panel, { x: 0, y: 0, w, h })).toBe(true);
      for (const b of [L.minus, L.quantity, L.plus, L.max, L.confirm]) {
        expect(b.h).toBeGreaterThanOrEqual(44);
        expect(inside(b, L.panel)).toBe(true);
      }
    }
    for (const [, w, h] of SCREENS) {
      const L = marketLayout(w, h, ALL);
      expect(L.minus.y - L.priceLine.y).toBe(MARKET_UI.priceH - 3);
    }
  });
});
