import { describe, expect, it } from 'vitest';
import { buttonKind, buttonText, drawBar, drawButton, drawCard, drawWoodFrame, FILL, frameInset, INK, type Box, type Painter } from './uiTheme';

/** Records every filled rectangle. */
class Recorder implements Painter {
  rects: Box[] = [];
  fillStyle(): Painter {
    return this;
  }
  fillRect(x: number, y: number, w: number, h: number): Painter {
    this.rects.push({ x, y, w, h });
    return this;
  }
}

const inside = (r: Box, outer: Box): boolean => r.x >= outer.x && r.y >= outer.y && r.x + r.w <= outer.x + outer.w && r.y + r.h <= outer.y + outer.h;

describe('UI style: wood frame and parchment (P13.9)', () => {
  const boxes: Box[] = [
    { x: 290, y: 224, w: 700, h: 272 },
    { x: 12, y: 10, w: 180, h: 64 },
    { x: 7, y: 3, w: 151, h: 44 },
  ];

  for (const band of [2, 4, 6]) {
    it(`band ${band}: every pixel stays inside the box, and the parchment is inset by the frame`, () => {
      for (const b of boxes) {
        const g = new Recorder();
        const inner = drawWoodFrame(g, b, band);
        for (const r of g.rects) expect(inside(r, b), JSON.stringify({ r, b })).toBe(true);
        expect(inner).toEqual({ x: b.x + frameInset(band), y: b.y + frameInset(band), w: b.w - 2 * frameInset(band), h: b.h - 2 * frameInset(band) });
        for (const r of g.rects) expect(Number.isInteger(r.x) && Number.isInteger(r.y) && Number.isInteger(r.w) && Number.isInteger(r.h)).toBe(true);
      }
    });
  }

  it('cards, buttons and bars stay inside their box', () => {
    const b = { x: 40, y: 20, w: 120, h: 44 };
    for (const draw of [(g: Painter) => drawCard(g, b), (g: Painter) => drawButton(g, b, 'confirm'), (g: Painter) => drawBar(g, b, 0.4)]) {
      const g = new Recorder();
      draw(g);
      for (const r of g.rects) expect(inside(r, b)).toBe(true);
    }
  });

  it('a bar fills by its fraction and never past its end', () => {
    const b = { x: 0, y: 0, w: 102, h: 6 };
    const fill = (f: number) => {
      const g = new Recorder();
      drawBar(g, b, f);
      return g.rects.length === 3 ? g.rects[2].w : 0;
    };
    expect(fill(0)).toBe(0);
    expect(fill(0.5)).toBe(50);
    expect(fill(1)).toBe(100);
    expect(fill(3)).toBe(100);
  });

  it('picks the button kind from the old fill colours, and readable text for each', () => {
    expect(buttonKind(true, FILL.confirm)).toBe('confirm');
    expect(buttonKind(true, FILL.armed)).toBe('armed');
    expect(buttonKind(true, undefined)).toBe('wood');
    expect(buttonKind(false, FILL.confirm)).toBe('disabled');
    expect(buttonText('wood')).toBe(INK.onWood);
    expect(buttonText('disabled')).toBe(INK.dim);
  });
});
