import { describe, expect, it } from 'vitest';
import { EXT_TOUCH, extLayout, rowsPerPage } from './extLayout';
import type { Rect } from './depotLayout';

const SIZES: Array<[number, number]> = [
  [1280, 720],
  [667, 375],
  [568, 320],
  [375, 667],
  [360, 640],
  [320, 480],
];

const inside = (r: Rect, p: Rect): boolean => r.x >= p.x && r.y >= p.y && r.x + r.w <= p.x + p.w && r.y + r.h <= p.y + p.h;
const overlap = (a: Rect, b: Rect): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

describe('P15 screen layout (GDD 21, GDD 12 touch rules)', () => {
  for (const [w, h] of SIZES) {
    for (const [tabs, chips, info] of [
      [7, 5, 1],
      [0, 0, 3],
      [4, 0, 2],
    ] as const) {
      it(`${w}×${h} with ${tabs} tabs, ${chips} chips: everything on the panel, panel on screen`, () => {
        const L = extLayout(w, h, tabs, chips, info);
        expect(inside(L.panel, { x: 0, y: 0, w, h })).toBe(true);
        for (const r of [L.close, ...L.tabs, ...L.chips, L.prev, L.next]) expect(inside(r, L.panel)).toBe(true);
        const per = rowsPerPage(L, 999);
        expect(per).toBeGreaterThanOrEqual(1);
        // The rows shown with the pager never reach it.
        for (const r of L.rows.slice(0, per)) {
          expect(inside(r, L.panel)).toBe(true);
          expect(overlap(r, L.prev)).toBe(false);
        }
        for (const a of L.actions) expect(a.h).toBeGreaterThanOrEqual(EXT_TOUCH);
        expect(L.close.h).toBeGreaterThanOrEqual(EXT_TOUCH);
        for (let i = 1; i < L.tabs.length; i++) for (let j = 0; j < i; j++) expect(overlap(L.tabs[i], L.tabs[j])).toBe(false);
      });
    }
  }

  for (const [w, h] of SIZES) {
    it(`${w}×${h}: the search button never covers a chip`, () => {
      const L = extLayout(w, h, 7, 6, 1, 48);
      expect(inside(L.search, L.panel)).toBe(true);
      for (const c of L.chips) expect(overlap(c, L.search)).toBe(false);
    });
  }

  it('shows every row without a pager when they fit', () => {
    const L = extLayout(1280, 720, 0, 0, 0);
    expect(rowsPerPage(L, 3)).toBe(L.rows.length);
  });
});
