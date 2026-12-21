import { describe, expect, it } from 'vitest';
import { PixelGrid } from './grid';

describe('PixelGrid', () => {
  it('rejects invalid sizes', () => {
    expect(() => new PixelGrid(0, 4)).toThrow();
    expect(() => new PixelGrid(2.5, 4)).toThrow();
  });

  it('ignores writes outside the grid and reads them as transparent', () => {
    const g = new PixelGrid(3, 3);
    g.set(-1, 0, 'wood');
    g.set(3, 3, 'wood');
    expect(g.get(-1, 0)).toBeNull();
    expect(g.get(5, 5)).toBeNull();
  });

  it('builds from text rows and checks for unknown characters and ragged rows', () => {
    const g = PixelGrid.fromRows(['A.', '.A'], { A: 'wood', '.': null });
    expect(g.get(0, 0)).toBe('wood');
    expect(g.get(1, 0)).toBeNull();
    expect(() => PixelGrid.fromRows(['AB'], { A: 'wood' })).toThrow(/unknown character/);
    expect(() => PixelGrid.fromRows(['AA', 'A'], { A: 'wood' })).toThrow(/width/);
  });

  it('outline adds a rim around filled pixels, including diagonals', () => {
    const g = new PixelGrid(5, 5);
    g.fillRect(2, 2, 1, 1, 'wood');
    g.outline();
    expect(g.get(1, 1)).toBe('outline'); // diagonal neighbour
    expect(g.get(2, 1)).toBe('outline');
    expect(g.get(2, 2)).toBe('wood'); // the shape itself is untouched
    expect(g.get(0, 0)).toBeNull(); // far away stays transparent
  });

  it('bevel lights the top-left edges and shades the bottom-right edges', () => {
    const g = new PixelGrid(4, 4);
    g.fillRect(0, 0, 4, 4, 'wood');
    g.bevel();
    expect(g.get(1, 0)).toBe('wood+'); // top edge: lit
    expect(g.get(0, 1)).toBe('wood+'); // left edge: lit
    expect(g.get(2, 3)).toBe('wood-'); // bottom edge: shaded
    expect(g.get(3, 2)).toBe('wood-'); // right edge: shaded
    expect(g.get(1, 1)).toBe('wood'); // interior keeps the base tone
  });

  it('bevel ignores materials that are not ramps', () => {
    const g = new PixelGrid(3, 3);
    g.fillRect(0, 0, 3, 3, 'water0');
    g.bevel();
    expect(g.get(0, 0)).toBe('water0');
  });

  it('fillPolygon fills the interior and leaves outside pixels alone', () => {
    const g = new PixelGrid(6, 6);
    g.fillPolygon([[0, 0], [6, 0], [0, 6]], 'wood');
    expect(g.get(0, 0)).toBe('wood'); // inside the triangle
    expect(g.get(5, 5)).toBeNull(); // outside
    expect(g.get(1, 1)).toBe('wood');
  });

  it('fillPolygon accepts a per-pixel material function', () => {
    const g = new PixelGrid(4, 1);
    g.fillPolygon([[0, 0], [4, 0], [4, 1], [0, 1]], (x) => (x % 2 === 0 ? 'wood' : 'stone'));
    expect(g.get(0, 0)).toBe('wood');
    expect(g.get(1, 0)).toBe('stone');
  });

  it('overlay copies only filled pixels', () => {
    const base = new PixelGrid(4, 4);
    base.fillRect(0, 0, 4, 4, 'sand');
    const top = new PixelGrid(2, 2);
    top.set(0, 0, 'stone');
    base.overlay(top, 1, 1);
    expect(base.get(1, 1)).toBe('stone');
    expect(base.get(2, 2)).toBe('sand');
  });
});
