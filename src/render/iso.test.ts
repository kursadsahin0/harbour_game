import { describe, expect, it } from 'vitest';
import { HARBOR_COLS, HARBOR_ROWS, HARBOR_SCENE_BOUNDS, inHarbor } from '../world/worldGrid';
import { SCENE_ORIGIN, tileAt, tileCentre, toScreen, toTile, flatTileDepth } from './iso';

describe('isometric projection', () => {
  it('round-trips tile positions through screen space', () => {
    for (const [tx, ty] of [[0, 0], [7.25, 3.5], [35, 29], [12, 0]]) {
      const back = toTile(toScreen(tx, ty));
      expect(back.tx).toBeCloseTo(tx, 9);
      expect(back.ty).toBeCloseTo(ty, 9);
    }
  });

  it('puts a tile centre back inside the same tile', () => {
    expect(tileAt(tileCentre(3, 4))).toEqual({ tx: 3, ty: 4 });
    expect(tileAt(tileCentre(0, 29))).toEqual({ tx: 0, ty: 29 });
  });

  it('keeps the whole harbor grid inside the harbor bounds', () => {
    const corners = [
      toScreen(0, 0),
      toScreen(HARBOR_COLS, 0),
      toScreen(0, HARBOR_ROWS),
      toScreen(HARBOR_COLS, HARBOR_ROWS),
    ];
    const xs = corners.map((p) => p.x);
    const ys = corners.map((p) => p.y);
    expect(Math.min(...xs)).toBe(HARBOR_SCENE_BOUNDS.x);
    expect(Math.max(...xs)).toBe(HARBOR_SCENE_BOUNDS.x + HARBOR_SCENE_BOUNDS.width);
    expect(Math.min(...ys)).toBe(SCENE_ORIGIN.y);
    expect(Math.max(...ys)).toBe(HARBOR_SCENE_BOUNDS.y + HARBOR_SCENE_BOUNDS.height);
  });

  it('keeps the camera area the harbor always had (1056 x 576 from 0, 0)', () => {
    expect(HARBOR_SCENE_BOUNDS).toEqual({ x: 0, y: 0, width: 1056, height: 576 });
  });

  it('knows which tiles are inside the harbor grid', () => {
    expect(inHarbor(0, 0)).toBe(true);
    expect(inHarbor(HARBOR_COLS - 1, HARBOR_ROWS - 1)).toBe(true);
    expect(inHarbor(HARBOR_COLS, 0)).toBe(false);
    expect(inHarbor(-1, 3)).toBe(false);
  });
});

describe('flat deck tiles sort under whoever stands on them', () => {
  /** The player's depth: feet y + 0.6 (PlayerController). */
  const playerDepth = (tx: number, ty: number): number => toScreen(tx, ty).y + 0.6;

  it('the planks in front never cover the feet, wherever on a tile the player stands', () => {
    for (let fx = 0.05; fx < 1; fx += 0.1) {
      for (let fy = 0.05; fy < 1; fy += 0.1) {
        const feet = { tx: 10 + fx, ty: 12 + fy };
        const feetY = toScreen(feet.tx, feet.ty).y;
        const depth = playerDepth(feet.tx, feet.ty);
        // The sprite is all above its feet: only planks whose top corner is above the feet can
        // overlap it, and every one of those must draw below it.
        for (let dx = -2; dx <= 2; dx++) {
          for (let dy = -2; dy <= 2; dy++) {
            const tile = { tx: 10 + dx, ty: 12 + dy };
            if (toScreen(tile.tx, tile.ty).y < feetY) expect(flatTileDepth(tile)).toBeLessThan(depth);
          }
        }
        // In the lower half of a tile the two planks in front reach up past the feet.
        if (fx + fy > 1) {
          expect(flatTileDepth({ tx: 11, ty: 12 })).toBeLessThan(depth);
          expect(flatTileDepth({ tx: 10, ty: 13 })).toBeLessThan(depth);
        }
      }
    }
  });

  it('the old centre-based depth put the next plank over the feet (the bug)', () => {
    const feet = { tx: 10.8, ty: 12.8 };
    expect(tileCentre(11, 12).y).toBeGreaterThan(playerDepth(feet.tx, feet.ty));
  });

  it('a crate in front still covers a player standing behind it', () => {
    // Decor uses its tile centre + 1 (placeOnTile).
    const crate = tileCentre(11, 13).y + 1;
    expect(crate).toBeGreaterThan(playerDepth(10.5, 12.5));
  });
});
