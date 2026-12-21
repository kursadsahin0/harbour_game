import { describe, expect, it } from 'vitest';
import type { Rect } from './depotLayout';
import { HARBOR_UI, harborScreenLayout, levelUpLayout, levelUpLinesShown, placementBarLayout } from './harborScreenLayout';

const SCREENS: Array<[number, number]> = [
  [1280, 720],
  [667, 375],
  [568, 320],
  [844, 390],
];

function inside(r: Rect, outer: Rect): boolean {
  return r.x >= outer.x && r.y >= outer.y && r.x + r.w <= outer.x + outer.w && r.y + r.h <= outer.y + outer.h;
}

function overlap(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

describe('harbor screen layout', () => {
  it.each(SCREENS)('fits %ix%i with 44 px buttons and no overlapping cards', (w, h) => {
    const L = harborScreenLayout(w, h, 6);
    const screen = { x: 0, y: 0, w, h };
    expect(inside(L.panel, screen)).toBe(true);
    expect(L.closeButton.w).toBeGreaterThanOrEqual(HARBOR_UI.button);
    expect(L.closeButton.h).toBeGreaterThanOrEqual(HARBOR_UI.button);
    L.cards.forEach((c, i) => {
      expect(inside(c, L.panel)).toBe(true);
      expect(inside(L.buttons[i], c)).toBe(true);
      expect(L.buttons[i].h).toBeGreaterThanOrEqual(HARBOR_UI.button);
      for (let j = i + 1; j < L.cards.length; j++) {
        expect(overlap(c, L.cards[j])).toBe(false);
      }
    });
    expect(L.status.y).toBeLessThanOrEqual(L.panel.y + L.panel.h);
    expect(L.cards[0].y).toBeGreaterThanOrEqual(L.bar.y + L.bar.h);
  });

  it('goes compact on a phone in landscape', () => {
    expect(harborScreenLayout(667, 375, 6).compact).toBe(true);
    expect(harborScreenLayout(1280, 720, 6).compact).toBe(false);
  });
});

describe('placement bar layout', () => {
  it.each(SCREENS)('keeps every button 44 px and on screen at %ix%i', (w, h) => {
    const L = placementBarLayout(w, h);
    const screen = { x: 0, y: 0, w, h };
    for (const r of [L.prev, L.next, L.cancel, L.confirm]) {
      expect(inside(r, L.bar)).toBe(true);
      expect(r.w).toBeGreaterThanOrEqual(44);
      expect(r.h).toBeGreaterThanOrEqual(44);
    }
    expect(inside(L.bar, screen)).toBe(true);
    expect(overlap(L.prev, L.next) || overlap(L.next, L.cancel) || overlap(L.cancel, L.confirm)).toBe(false);
    expect(L.info.w).toBeGreaterThan(80);
  });
});

describe('level-up layout', () => {
  it.each(SCREENS)('fits the card and its button at %ix%i', (w, h) => {
    const L = levelUpLayout(w, h, 8);
    expect(inside(L.panel, { x: 0, y: 0, w, h })).toBe(true);
    expect(inside(L.button, L.panel)).toBe(true);
    expect(L.button.h).toBeGreaterThanOrEqual(44);
    expect(levelUpLinesShown(h, 8)).toBeGreaterThanOrEqual(5);
  });
});
