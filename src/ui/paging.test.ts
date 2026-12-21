import { describe, expect, it } from 'vitest';
import { ALL_SPECIES, HARBOR_LEVEL_1_SPECIES } from '../data/fishing';
import { SEA_REGIONS } from '../data/seaRegions';
import { interactHitZone, joystickHitZone, type Circle } from './controlLayout';
import { depotLayout, type Rect } from './depotLayout';
import { marketLayout } from './marketLayout';
import { clampPage, pageCount, pageLabel, pageOfIndex, pageSlice, stepPage } from './paging';
import { INITIAL_SALE_FORM, keepOnPage } from './saleForm';

/** Zone 1 (with the rain legend) and zone 1 + zone 2: every species the MVP can put in the depot. */
const B1 = HARBOR_LEVEL_1_SPECIES.map((s) => s.id);
const B1_B2 = ALL_SPECIES.map((s) => s.id).filter((id) => B1.includes(id) || SEA_REGIONS.z2.table.some((c) => c.speciesId === id));

const SCREENS: Array<[string, number, number]> = [
  ['iPhone SE landscape', 568, 320],
  ['iPhone 8 landscape', 667, 375],
  ['iPhone 14 landscape', 844, 390],
  ['tablet', 1024, 768],
  ['desktop', 1280, 720],
];

const inside = (r: Rect, outer: Rect): boolean => r.x >= outer.x && r.y >= outer.y && r.x + r.w <= outer.x + outer.w && r.y + r.h <= outer.y + outer.h;
const apart = (a: Rect, b: Rect): boolean => a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;
const hitsCircle = (r: Rect, c: Circle): boolean => {
  const nx = Math.max(r.x, Math.min(c.x, r.x + r.w));
  const ny = Math.max(r.y, Math.min(c.y, r.y + r.h));
  return Math.hypot(nx - c.x, ny - c.y) < c.radius;
};

describe('paging rules', () => {
  const items = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];

  it('splits in order and keeps the last page in range', () => {
    expect(pageCount(7, 3)).toBe(3);
    expect(pageSlice(items, 0, 3).items).toEqual(['a', 'b', 'c']);
    expect(pageSlice(items, 2, 3).items).toEqual(['g']);
    expect(pageSlice(items, 9, 3).info.page).toBe(2);
    expect(pageSlice(items, -1, 3).info.page).toBe(0);
    expect(pageSlice([], 0, 3)).toEqual({ items: [], info: { page: 0, pageCount: 1, start: 0, hasPrev: false, hasNext: false } });
  });

  it('◀ on the first page and ▶ on the last do nothing', () => {
    expect(stepPage(0, -1, 7, 3)).toBe(0);
    expect(stepPage(0, 1, 7, 3)).toBe(1);
    expect(stepPage(2, 1, 7, 3)).toBe(2);
    expect(pageSlice(items, 2, 3).info).toMatchObject({ hasPrev: true, hasNext: false });
  });

  it('follows a shrinking list back into range (fish sold)', () => {
    expect(clampPage(2, 4, 3)).toBe(1);
    expect(pageOfIndex(6, 3)).toBe(2);
    expect(pageLabel(pageSlice(items, 1, 3).info)).toBe('2/3');
    expect(pageLabel(pageSlice(items, 0, 10).info)).toBe('');
  });

  it('moves the sale choice to the new page and resets the amount', () => {
    const form = { ...INITIAL_SALE_FORM, speciesId: 'sardine', quantity: 7 };
    expect(keepOnPage(form, ['sardine', 'anchovy'])).toBe(form);
    expect(keepOnPage(form, ['octopus', 'lobster'])).toEqual({ ...form, speciesId: 'octopus', quantity: 1 });
    expect(keepOnPage(form, [])).toEqual({ ...form, speciesId: null, quantity: 1 });
  });
});

describe('depot and sale screen paging', () => {
  it('B1 + B2 has more species than B1 alone', () => {
    expect(B1).toHaveLength(7);
    expect(B1_B2.length).toBeGreaterThan(B1.length);
    expect(B1_B2).toContain('sea-bream');
    expect(B1_B2).not.toContain('bonito');
  });

  for (const [name, w, h] of SCREENS) {
    for (const [set, ids] of [
      ['B1', B1],
      ['B1+B2', B1_B2],
    ] as const) {
      it(`${name} ${w}×${h}, ${set}: every species reachable through pages, 44 px pager inside the panel`, () => {
        const screen = { x: 0, y: 0, w, h };
        for (const L of [depotLayout(w, h, ids.length), marketLayout(w, h, ids.length)]) {
          expect(inside(L.panel, screen)).toBe(true);
          expect(L.cards.length).toBe(Math.min(ids.length, L.perPage));
          for (const c of L.cards) expect(inside(c, L.panel)).toBe(true);
          const pages = pageCount(ids.length, L.perPage);
          expect(pages > 1).toBe(L.pager !== null);
          // Every species is on exactly one page.
          const seen = Array.from({ length: pages }, (_, p) => pageSlice(ids, p, L.perPage).items).flat();
          expect(seen).toEqual(ids);
          if (L.pager) {
            for (const b of [L.pager.prev, L.pager.next]) {
              expect(b.w).toBeGreaterThanOrEqual(44);
              expect(b.h).toBeGreaterThanOrEqual(44);
              expect(inside(b, L.panel)).toBe(true);
              expect(apart(b, L.closeButton)).toBe(true);
              for (const c of L.cards) expect(apart(b, c)).toBe(true);
              expect(hitsCircle(b, joystickHitZone(w, h))).toBe(false);
              expect(hitsCircle(b, interactHitZone(w, h))).toBe(false);
            }
            expect(apart(L.pager.prev, L.pager.next)).toBe(true);
          }
        }
        const m = marketLayout(w, h, ids.length);
        if (m.pager) for (const t of m.tabs) expect(apart(t, m.pager.prev)).toBe(true);
      });
    }
  }

  it('needs no pages for B1 on any screen, and pages B1 + B2 on phones', () => {
    for (const [, w, h] of SCREENS) {
      expect(depotLayout(w, h, B1.length).pager).toBeNull();
      expect(marketLayout(w, h, B1.length).pager).toBeNull();
    }
    expect(depotLayout(568, 320, B1_B2.length).pager).not.toBeNull();
    expect(marketLayout(667, 375, B1_B2.length).pager).not.toBeNull();
    expect(depotLayout(1280, 720, B1_B2.length).pager).toBeNull();
  });
});
