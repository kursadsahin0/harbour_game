import { describe, expect, it } from 'vitest';
import { HARBOR_LEVEL_1_SPECIES } from '../data/fishing';
import { interactHitZone, joystickHitZone, type Circle } from './controlLayout';
import { DEPOT_UI, depotLayout, type Rect } from './depotLayout';

/** Desktop and common phones in landscape (CSS px). */
const SCREENS: Array<[string, number, number]> = [
  ['iPhone SE landscape', 568, 320],
  ['small Android landscape', 640, 360],
  ['iPhone 8 landscape', 667, 375],
  ['iPhone 14 landscape', 844, 390],
  ['large phone landscape', 932, 430],
  ['tablet', 1024, 768],
  ['desktop', 1280, 720],
];
// Every species the player can hold at harbor level 1. Zone 2–3 fish need paging (see P07 report).
const ALL = HARBOR_LEVEL_1_SPECIES.length;

const inside = (r: Rect, outer: Rect): boolean =>
  r.x >= outer.x && r.y >= outer.y && r.x + r.w <= outer.x + outer.w && r.y + r.h <= outer.y + outer.h;

const overlapsCircle = (r: Rect, c: Circle): boolean => {
  const nx = Math.max(r.x, Math.min(c.x, r.x + r.w));
  const ny = Math.max(r.y, Math.min(c.y, r.y + r.h));
  return Math.hypot(nx - c.x, ny - c.y) < c.radius;
};

describe('depot layout on mobile and desktop', () => {
  for (const [name, w, h] of SCREENS) {
    describe(`${name} (${w}×${h})`, () => {
      const screen = { x: 0, y: 0, w, h };
      const full = depotLayout(w, h, ALL);

      it('keeps the panel on screen with every species shown', () => {
        expect(inside(full.panel, screen)).toBe(true);
        expect(full.cards).toHaveLength(ALL);
      });

      it('keeps every card inside the panel, without overlaps', () => {
        for (const c of full.cards) {
          expect(inside(c, full.panel)).toBe(true);
          expect(c.w).toBeGreaterThanOrEqual(DEPOT_UI.minCardW - 1);
        }
        for (let i = 0; i < full.cards.length; i++) {
          for (let j = i + 1; j < full.cards.length; j++) {
            const a = full.cards[i];
            const b = full.cards[j];
            const apart = a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;
            expect(apart).toBe(true);
          }
        }
      });

      it('has a close button of at least 44 px, inside the panel and clear of the touch controls', () => {
        const c = full.closeButton;
        expect(c.w).toBeGreaterThanOrEqual(44);
        expect(c.h).toBeGreaterThanOrEqual(44);
        expect(inside(c, full.panel)).toBe(true);
        expect(overlapsCircle(c, joystickHitZone(w, h))).toBe(false);
        expect(overlapsCircle(c, interactHitZone(w, h))).toBe(false);
      });

      it('keeps the capacity bar and texts inside the panel', () => {
        expect(inside(full.capacityBar, full.panel)).toBe(true);
        expect(full.hintText.y).toBeLessThan(full.panel.y + full.panel.h);
        expect(full.statusText.y).toBeGreaterThan(full.cards[full.cards.length - 1].y);
      });
    });
  }

  it('keeps the same panel size for an empty depot, so the empty view has room', () => {
    const empty = depotLayout(844, 390, 0);
    expect(empty.cards).toHaveLength(0);
    expect(empty.panel.h).toBe(depotLayout(844, 390, 1).panel.h);
  });

  it('uses fewer columns on narrow screens and more on short ones', () => {
    expect(depotLayout(1280, 720, ALL).columns).toBe(3);
    expect(depotLayout(568, 320, ALL).columns).toBe(4);
  });
});
