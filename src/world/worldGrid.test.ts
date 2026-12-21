import { describe, expect, it } from 'vitest';
import { toScreen } from '../render/iso';
import {
  cellIndex,
  clipToWorld,
  HARBOR_REGION,
  HARBOR_SCENE_BOUNDS,
  inHarbor,
  inWorld,
  WORLD_GRID,
  WORLD_RECT,
  WORLD_SCENE_BOUNDS,
} from './worldGrid';

describe('world grid (P13.1)', () => {
  it('is 256 x 256 cells from -64 to 191 on both axes', () => {
    expect(WORLD_GRID.cols).toBe(256);
    expect(WORLD_GRID.rows).toBe(256);
    expect(WORLD_RECT).toEqual({ tx0: -64, ty0: -64, tx1: 191, ty1: 191 });
  });

  it('keeps the Last Harbor at (0, 0)..(35, 29), inside the world', () => {
    expect(HARBOR_REGION).toEqual({ tx0: 0, ty0: 0, tx1: 35, ty1: 29 });
    expect(inWorld(HARBOR_REGION.tx0, HARBOR_REGION.ty0)).toBe(true);
    expect(inWorld(HARBOR_REGION.tx1, HARBOR_REGION.ty1)).toBe(true);
    expect(inHarbor(0, 0)).toBe(true);
    expect(inHarbor(35, 29)).toBe(true);
    expect(inHarbor(36, 29)).toBe(false);
    expect(inHarbor(-1, 0)).toBe(false);
  });

  it('accepts zero, negative and positive cells up to the edges, and nothing past them', () => {
    expect(inWorld(0, 0)).toBe(true);
    expect(inWorld(-64, -64)).toBe(true);
    expect(inWorld(191, 191)).toBe(true);
    expect(inWorld(-64, 191)).toBe(true);
    expect(inWorld(-65, 0)).toBe(false);
    expect(inWorld(0, -65)).toBe(false);
    expect(inWorld(192, 0)).toBe(false);
    expect(inWorld(0, 192)).toBe(false);
  });

  it('floors fractional positions to their cell, negatives included', () => {
    expect(inWorld(-63.5, 0)).toBe(true); // cell -64
    expect(inWorld(-64.01, 0)).toBe(false); // cell -65
    expect(inWorld(191.99, 0)).toBe(true); // cell 191
    expect(inWorld(192, 0)).toBe(false);
  });

  it('rejects non-finite coordinates', () => {
    expect(inWorld(Number.NaN, 0)).toBe(false);
    expect(inWorld(0, Number.POSITIVE_INFINITY)).toBe(false);
    expect(cellIndex(Number.NaN, 0)).toBe(-1);
  });

  it('gives every cell its own array index, row-major from the top-left corner', () => {
    expect(cellIndex(-64, -64)).toBe(0);
    expect(cellIndex(-63, -64)).toBe(1);
    expect(cellIndex(-64, -63)).toBe(256);
    expect(cellIndex(191, 191)).toBe(256 * 256 - 1);
    expect(cellIndex(0, 0)).toBe(64 * 256 + 64);
    expect(cellIndex(-0.5, 0)).toBe(cellIndex(-1, 0));
    expect(cellIndex(192, 0)).toBe(-1);
    expect(cellIndex(-65, 0)).toBe(-1);
  });

  it('clips rectangles to the world', () => {
    expect(clipToWorld({ tx0: -100, ty0: 10, tx1: -60, ty1: 300 })).toEqual({ tx0: -64, ty0: 10, tx1: -60, ty1: 191 });
    expect(clipToWorld({ tx0: 200, ty0: 0, tx1: 210, ty1: 5 })).toBeNull();
    expect(clipToWorld(HARBOR_REGION)).toEqual(HARBOR_REGION);
  });

  it('has scene bounds that enclose every corner of the world grid', () => {
    expect(WORLD_SCENE_BOUNDS).toEqual({ x: -3616, y: -1024, width: 8192, height: 4144 });
    for (const [tx, ty] of [[-64, -64], [192, -64], [-64, 192], [192, 192]]) {
      const p = toScreen(tx, ty);
      expect(p.x).toBeGreaterThanOrEqual(WORLD_SCENE_BOUNDS.x);
      expect(p.x).toBeLessThanOrEqual(WORLD_SCENE_BOUNDS.x + WORLD_SCENE_BOUNDS.width);
      expect(p.y).toBeGreaterThanOrEqual(WORLD_SCENE_BOUNDS.y);
      expect(p.y).toBeLessThanOrEqual(WORLD_SCENE_BOUNDS.y + WORLD_SCENE_BOUNDS.height);
    }
  });

  it('keeps the harbor scene bounds inside the world scene bounds', () => {
    const h = HARBOR_SCENE_BOUNDS;
    const w = WORLD_SCENE_BOUNDS;
    expect(h.x).toBeGreaterThanOrEqual(w.x);
    expect(h.y).toBeGreaterThanOrEqual(w.y);
    expect(h.x + h.width).toBeLessThanOrEqual(w.x + w.width);
    expect(h.y + h.height).toBeLessThanOrEqual(w.y + w.height);
  });
});
