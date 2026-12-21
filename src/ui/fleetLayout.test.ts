import { describe, expect, it } from 'vitest';
import { BOAT_ORDER, STARTING_BERTHS } from '../data/boats';
import { interactHitZone, joystickHitZone, type Circle } from './controlLayout';
import type { Rect } from './depotLayout';
import { fleetLayout } from './fleetLayout';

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

const inside = (r: Rect, outer: Rect): boolean =>
  r.x >= outer.x && r.y >= outer.y && r.x + r.w <= outer.x + outer.w && r.y + r.h <= outer.y + outer.h;
const apart = (a: Rect, b: Rect): boolean =>
  a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;
const overlapsCircle = (r: Rect, c: Circle): boolean => {
  const nx = Math.max(r.x, Math.min(c.x, r.x + r.w));
  const ny = Math.max(r.y, Math.min(c.y, r.y + r.h));
  return Math.hypot(nx - c.x, ny - c.y) < c.radius;
};

describe('fleet screen layout on mobile and desktop', () => {
  for (const [name, w, h] of SCREENS) {
    describe(`${name} (${w}×${h})`, () => {
      const L = fleetLayout(w, h, STARTING_BERTHS, BOAT_ORDER.length);

      it('fits on screen with a row per berth and a card per boat type', () => {
        expect(inside(L.panel, { x: 0, y: 0, w, h })).toBe(true);
        expect(L.rows).toHaveLength(STARTING_BERTHS);
        expect(L.cards).toHaveLength(BOAT_ORDER.length);
        for (const r of [...L.rows, ...L.regions, ...L.cards]) {
          expect(inside(r, L.panel)).toBe(true);
        }
      });

      it('gives every tap target at least 44 px (GDD 12)', () => {
        for (const r of [L.closeButton, ...L.tabs, ...L.rows, ...L.regions, L.send, ...L.buyButtons]) {
          expect(r.w).toBeGreaterThanOrEqual(44);
          expect(r.h).toBeGreaterThanOrEqual(44);
        }
      });

      it('never overlaps two controls of the same tab', () => {
        const fleetTab = [L.closeButton, ...L.tabs, ...L.rows, ...L.regions, L.send];
        const buyTab = [L.closeButton, ...L.tabs, ...L.cards];
        for (const set of [fleetTab, buyTab]) {
          for (let i = 0; i < set.length; i++) {
            for (let j = i + 1; j < set.length; j++) {
              expect(apart(set[i], set[j]), `${i} vs ${j}`).toBe(true);
            }
          }
        }
        L.buyButtons.forEach((b, i) => expect(inside(b, L.cards[i])).toBe(true));
      });

      it('keeps the close button clear of the joystick and E button zones', () => {
        expect(overlapsCircle(L.closeButton, joystickHitZone(w, h))).toBe(false);
        expect(overlapsCircle(L.closeButton, interactHitZone(w, h))).toBe(false);
      });

      it('keeps the zone line and the result line inside the panel, below the controls', () => {
        expect(L.regionInfo.y).toBeGreaterThan(L.send.y + L.send.h);
        expect(L.status.y).toBeGreaterThan(L.regionInfo.y);
        expect(L.status.y).toBeLessThanOrEqual(L.panel.y + L.panel.h);
      });

      it('leaves each buy card room for its stats above the button', () => {
        L.cards.forEach((c, i) => expect(L.buyButtons[i].y - c.y).toBeGreaterThanOrEqual(L.compact ? 86 : 100));
      });
    });
  }

  it('goes compact only on short screens', () => {
    expect(fleetLayout(568, 320, 2, 3).compact).toBe(true);
    expect(fleetLayout(667, 375, 2, 3).compact).toBe(false);
  });
});

describe('fleet screen on phones in portrait (P13.8)', () => {
  const PORTRAIT: Array<[number, number]> = [
    [360, 640],
    [375, 667],
    [375, 812],
    [390, 844],
    [414, 896],
  ];
  for (const [w, h] of PORTRAIT) {
    for (const berths of [STARTING_BERTHS, 3, 4]) {
      it(`${w}×${h}, ${berths} berths: narrow, inside the screen, no overlaps, 44 px targets`, () => {
        const L = fleetLayout(w, h, berths, BOAT_ORDER.length);
        expect(L.narrow).toBe(true);
        expect(inside(L.panel, { x: 0, y: 0, w, h })).toBe(true);
        const fleetTab = [L.closeButton, ...L.tabs, ...L.rows, ...L.regions, L.send];
        const buyTab = [L.closeButton, ...L.tabs, ...L.cards];
        for (const set of [fleetTab, buyTab]) {
          for (const r of set) {
            expect(inside(r, L.panel)).toBe(true);
            expect(r.w).toBeGreaterThanOrEqual(44);
            expect(r.h).toBeGreaterThanOrEqual(44);
          }
          for (let i = 0; i < set.length; i++) {
            for (let j = i + 1; j < set.length; j++) expect(apart(set[i], set[j]), `${i} vs ${j}`).toBe(true);
          }
        }
        // Two-line texts: boat detail (name + 2 lines), zone label (2 + 2 lines), card stats beside the button.
        for (const r of L.rows) expect(r.h).toBeGreaterThanOrEqual(8 + 20 + 30);
        for (const r of L.regions) expect(r.h).toBeGreaterThanOrEqual(8 + 30 + 28);
        L.cards.forEach((c, i) => {
          const b = L.buyButtons[i];
          expect(inside(b, c)).toBe(true);
          expect(b.w).toBeGreaterThanOrEqual(110);
          expect(b.x - c.x).toBeGreaterThanOrEqual(150);
        });
        expect(L.regionInfo.y).toBeGreaterThan(L.send.y + L.send.h);
        expect(L.status.y).toBeGreaterThan(L.regionInfo.y + 28);
        expect(L.status.y).toBeLessThanOrEqual(L.panel.y + L.panel.h);
      });
    }
  }

  it('landscape phones, tablets and desktops keep the side-by-side layout', () => {
    for (const [, w, h] of SCREENS) expect(fleetLayout(w, h, STARTING_BERTHS, BOAT_ORDER.length).narrow).toBe(false);
  });
});

describe('fleet berths page on short screens (P13.8)', () => {
  const ALL: Array<[number, number]> = [
    ...SCREENS.map(([, w, h]) => [w, h] as [number, number]),
    [360, 640],
    [375, 667],
    [375, 812],
  ];
  for (const [w, h] of ALL) {
    for (const berths of [2, 3, 4, 5]) {
      it(`${w}×${h}, ${berths} berths: the panel and the send button stay on screen`, () => {
        const L = fleetLayout(w, h, berths, BOAT_ORDER.length);
        const screen = { x: 0, y: 0, w, h };
        expect(inside(L.panel, screen)).toBe(true);
        expect(inside(L.send, screen)).toBe(true);
        expect(L.status.y).toBeLessThanOrEqual(L.panel.y + L.panel.h);
        expect(L.rows.length).toBeGreaterThanOrEqual(1);
        expect(L.rows.length).toBeLessThanOrEqual(berths);
        if (L.rows.length < berths) {
          expect(L.pager).not.toBeNull();
          const p = L.pager!;
          for (const b of [p.prev, p.next]) {
            expect(b.w).toBeGreaterThanOrEqual(44);
            expect(b.h).toBeGreaterThanOrEqual(44);
            expect(inside(b, L.panel)).toBe(true);
            for (const t of [...L.tabs, L.closeButton]) expect(apart(b, t)).toBe(true);
          }
          expect(apart(p.prev, p.next)).toBe(true);
        } else {
          expect(L.pager).toBeNull();
        }
        // "Filom 5/5" at 14 px is about 66 px wide.
        for (const t of L.tabs) expect(t.w).toBeGreaterThanOrEqual(72);
      });
    }
  }

  it('every berth that fits is shown as before: no pager on desktops, tablets, or with the two starting berths', () => {
    for (const berths of [2, 3, 4, 5]) {
      expect(fleetLayout(1280, 720, berths, 3).pager).toBeNull();
      expect(fleetLayout(1024, 768, berths, 3).rows).toHaveLength(berths);
    }
    for (const [, w, h] of SCREENS) expect(fleetLayout(w, h, STARTING_BERTHS, 3).pager).toBeNull();
  });
});

