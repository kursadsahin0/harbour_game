import { describe, expect, it } from 'vitest';
import { toScreen } from '../render/iso';
import { MAP_IMAGE, mapPoint, mapToTile, seaMapLayout } from './seaMapLayout';

const inside = (r: { x: number; y: number; w: number; h: number }, o: { x: number; y: number; w: number; h: number }) =>
  r.x >= o.x - 0.5 && r.y >= o.y - 0.5 && r.x + r.w <= o.x + o.w + 0.5 && r.y + r.h <= o.y + o.h + 0.5;

describe('sea map projection (P13.6): the world grid in the game projection', () => {
  it('puts the world corners inside the image and is the inverse of mapToTile', () => {
    for (const [tx, ty] of [[-64, -64], [191, 191], [-64, 191], [191, -64], [12.5, 11.25]]) {
      const p = mapPoint(tx, ty);
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.x).toBeLessThan(MAP_IMAGE.w);
      expect(p.y).toBeGreaterThanOrEqual(0);
      expect(p.y).toBeLessThan(MAP_IMAGE.h);
      const back = mapToTile(p.x, p.y);
      expect(back.tx).toBeCloseTo(tx);
      expect(back.ty).toBeCloseTo(ty);
    }
  });

  it('is the game iso projection scaled down (same directions, one ratio)', () => {
    const a = toScreen(0, 0);
    const b = toScreen(40, -10);
    const pa = mapPoint(0, 0);
    const pb = mapPoint(40, -10);
    expect((b.x - a.x) / (pb.x - pa.x)).toBeCloseTo(16);
    expect((b.y - a.y) / (pb.y - pa.y)).toBeCloseTo(16);
  });
});

describe('sea map layout', () => {
  for (const [w, h] of [[1280, 720], [568, 320], [844, 390], [360, 640], [390, 844]]) {
    it(`fits ${w}×${h} with 44 px buttons and nothing outside the panel`, () => {
      const L = seaMapLayout(w, h);
      expect(inside(L.panel, { x: 0, y: 0, w, h })).toBe(true);
      for (const r of [L.close, L.map, L.details, L.travel, L.confirm, L.cancel, ...L.tabs]) expect(inside(r, L.panel)).toBe(true);
      for (const r of [L.close, L.travel, L.confirm, L.cancel, ...L.tabs]) expect(r.h).toBeGreaterThanOrEqual(44);
      expect(L.tabs).toHaveLength(5);
      expect(Math.abs(L.map.w / L.map.h - 2)).toBeLessThan(0.05);
      expect(L.map.w).toBeGreaterThan(150);
      expect(L.details.h).toBeGreaterThan(120);
    });
  }

  it('puts the details beside the map in landscape and under it in portrait', () => {
    expect(seaMapLayout(1280, 720).wide).toBe(true);
    expect(seaMapLayout(390, 844).wide).toBe(false);
  });
});
