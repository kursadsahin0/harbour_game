import { describe, expect, it } from 'vitest';
import { cellOf, isoToTile, sceneBoundsOf, sceneDeltaToTile, SCENE_ORIGIN, tileAt, tileCentre, tileToIso, toScreen, toTile } from './iso';

/** World coordinates across the whole 256 x 256 grid: zero, negative, positive, fractional. */
const SAMPLES: ReadonlyArray<readonly [number, number]> = [
  [0, 0],
  [1, 0],
  [0, 1],
  [12.5, 11.5],
  [-1, 0],
  [0, -1],
  [-64, -64],
  [-64, 191],
  [191, -64],
  [191, 191],
  [-30.25, 17.75],
  [100.4, -50.6],
];

describe('iso projection across the world (P13.1)', () => {
  it('maps tile (0, 0) to iso (0, 0) and to the scene origin', () => {
    expect(tileToIso(0, 0)).toEqual({ x: 0, y: 0 });
    expect(toScreen(0, 0)).toEqual(SCENE_ORIGIN);
    expect(SCENE_ORIGIN).toEqual({ x: 480, y: 48 });
  });

  it('uses the 32 x 16 diamond: one tile along tx is +16, +8; along ty is -16, +8', () => {
    expect(tileToIso(1, 0)).toEqual({ x: 16, y: 8 });
    expect(tileToIso(0, 1)).toEqual({ x: -16, y: 8 });
    expect(tileToIso(-1, 0)).toEqual({ x: -16, y: -8 });
    expect(tileToIso(0, -1)).toEqual({ x: 16, y: -8 });
  });

  it('scene = iso + origin, everywhere', () => {
    for (const [tx, ty] of SAMPLES) {
      const iso = tileToIso(tx, ty);
      expect(toScreen(tx, ty)).toEqual({ x: iso.x + SCENE_ORIGIN.x, y: iso.y + SCENE_ORIGIN.y });
    }
  });

  it('round-trips world -> iso -> world and world -> scene -> world, negatives included', () => {
    for (const [tx, ty] of SAMPLES) {
      const a = isoToTile(tileToIso(tx, ty));
      expect(a.tx).toBeCloseTo(tx, 9);
      expect(a.ty).toBeCloseTo(ty, 9);
      const b = toTile(toScreen(tx, ty));
      expect(b.tx).toBeCloseTo(tx, 9);
      expect(b.ty).toBeCloseTo(ty, 9);
    }
  });

  it('puts every cell centre back in its own cell, negatives included', () => {
    for (const [tx, ty] of [[0, 0], [-1, -1], [-64, 191], [191, -64], [-17, 40], [5, -33]]) {
      expect(tileAt(tileCentre(tx, ty))).toEqual({ tx, ty });
    }
  });

  it('assigns cell edges consistently: an edge belongs to the cell on its positive side', () => {
    expect(cellOf({ tx: 0, ty: 0 })).toEqual({ tx: 0, ty: 0 });
    expect(cellOf({ tx: 1, ty: 1 })).toEqual({ tx: 1, ty: 1 });
    expect(cellOf({ tx: -1, ty: -1 })).toEqual({ tx: -1, ty: -1 });
    expect(cellOf({ tx: 0.999, ty: 0.999 })).toEqual({ tx: 0, ty: 0 });
    // Rounding towards zero would put -0.5 in cell 0; flooring puts it in cell -1.
    expect(cellOf({ tx: -0.5, ty: -0.001 })).toEqual({ tx: -1, ty: -1 });
    expect(cellOf({ tx: -63.9, ty: 190.5 })).toEqual({ tx: -64, ty: 190 });
  });

  it('a corner shared by four cells resolves to one cell from the scene too', () => {
    expect(tileAt(toScreen(3, 4))).toEqual({ tx: 3, ty: 4 });
    expect(tileAt(toScreen(-3, -4))).toEqual({ tx: -3, ty: -4 });
  });

  it('turns scene displacements into tile displacements that match the full projection', () => {
    for (const [tx, ty] of SAMPLES) {
      const from = toScreen(tx, ty);
      const d = sceneDeltaToTile(37, -11);
      const to = toTile({ x: from.x + 37, y: from.y - 11 });
      expect(to.tx - tx).toBeCloseTo(d.tx, 9);
      expect(to.ty - ty).toBeCloseTo(d.ty, 9);
    }
  });

  it('encloses a region of diamonds in scene bounds, with optional headroom', () => {
    expect(sceneBoundsOf({ tx0: 0, ty0: 0, tx1: 0, ty1: 0 })).toEqual({ x: 464, y: 48, width: 32, height: 16 });
    expect(sceneBoundsOf({ tx0: -2, ty0: -2, tx1: -2, ty1: -2 }, 10)).toEqual({ x: 464, y: 6, width: 32, height: 26 });
  });
});
