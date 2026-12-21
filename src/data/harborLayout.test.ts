import { describe, expect, it } from 'vitest';
import { tileCentre, tileAt, type TileRect } from '../render/iso';
import { HARBOR_COLS, HARBOR_ROWS, inHarbor } from '../world/worldGrid';
import { berthRoute, deckTiles, HARBOR_LAYOUT, isDeckTile, isDeckTileWith, isLandTile, PIER_EXTENSION_RECTS, PIER_RECTS } from './harborLayout';

function insideRect(tx: number, ty: number, r: TileRect): boolean {
  return tx >= r.tx0 && tx <= r.tx1 && ty >= r.ty0 && ty <= r.ty1;
}

describe('HARBOR_LAYOUT', () => {
  it('keeps every pier tile inside the grid and on the water side of the shore', () => {
    for (const r of PIER_RECTS) {
      expect(inHarbor(r.tx0, r.ty0)).toBe(true);
      expect(inHarbor(r.tx1, r.ty1)).toBe(true);
    }
    for (const t of deckTiles()) {
      expect(isLandTile(t.tx, t.ty)).toBe(false);
    }
  });

  it('places the berths and every decor item inside the grid', () => {
    const { berths, decor } = HARBOR_LAYOUT;
    for (const b of berths) {
      expect(inHarbor(Math.floor(b.tx), Math.floor(b.ty))).toBe(true);
    }
    for (const d of decor) {
      expect(inHarbor(d.tx, d.ty)).toBe(true);
    }
  });

  it('has five berths (2 + 3 pier extensions) on open water, clear of the fishing spot and of each other', () => {
    const { berths, fishingSpot } = HARBOR_LAYOUT;
    expect(berths).toHaveLength(5);
    for (let i = 0; i < berths.length; i++) {
      for (let j = i + 1; j < berths.length; j++) {
        expect(Math.hypot(berths[i].tx - berths[j].tx, berths[i].ty - berths[j].ty)).toBeGreaterThanOrEqual(1.9);
      }
    }
    for (const b of berths) {
      const tx = Math.floor(b.tx);
      const ty = Math.floor(b.ty);
      expect(isLandTile(tx, ty)).toBe(false);
      expect(isDeckTile(tx, ty)).toBe(false);
      expect(insideRect(tx, ty, fishingSpot)).toBe(false);
    }
    expect(Math.hypot(berths[0].tx - berths[1].tx, berths[0].ty - berths[1].ty)).toBeGreaterThanOrEqual(2);
  });

  it.each(HARBOR_LAYOUT.berths.map((b, i) => [i, b] as const))('routes boats from berth %i over water only, past the bottom-right edge', (_i, berth) => {
    const route = [berth, ...berthRoute(berth)];
    for (let i = 1; i < route.length; i++) {
      const a = route[i - 1];
      const b = route[i];
      for (let t = 0; t <= 1; t += 0.05) {
        const tx = Math.floor(a.tx + (b.tx - a.tx) * t);
        const ty = Math.floor(a.ty + (b.ty - a.ty) * t);
        expect(isDeckTileWith(3, tx, ty), `${tx},${ty}`).toBe(false);
        expect(isLandTile(tx, ty)).toBe(false);
      }
    }
    const end = route[route.length - 1];
    expect(end.tx).toBeGreaterThanOrEqual(HARBOR_COLS);
  });

  it('keeps the fishing spot on open water, clear of the jetties and decor', () => {
    const spot = HARBOR_LAYOUT.fishingSpot;
    for (let ty = spot.ty0; ty <= spot.ty1; ty++) {
      for (let tx = spot.tx0; tx <= spot.tx1; tx++) {
        expect(isLandTile(tx, ty)).toBe(false);
        expect(isDeckTile(tx, ty)).toBe(false);
      }
    }
    for (const d of HARBOR_LAYOUT.decor) {
      expect(insideRect(d.tx, d.ty, spot)).toBe(false);
    }
  });

  it('places the pier and every decor item on a tile that the renderer can address', () => {
    for (const d of HARBOR_LAYOUT.decor) {
      const back = tileAt(tileCentre(d.tx, d.ty));
      expect(back).toEqual({ tx: d.tx, ty: d.ty });
    }
  });

  it('keeps land only in the top-left strip of the grid', () => {
    expect(isLandTile(0, HARBOR_ROWS - 1)).toBe(true);
    expect(isLandTile(HARBOR_COLS - 1, 0)).toBe(false);
  });
});

describe('pier extensions', () => {
  it('extend the main pier on water, inside the grid, each one next to the last', () => {
    let prevEnd = PIER_RECTS[0].tx1;
    for (const r of PIER_EXTENSION_RECTS) {
      expect(r.tx0).toBe(prevEnd + 1);
      expect(r.ty0).toBe(PIER_RECTS[0].ty0);
      expect(r.ty1).toBe(PIER_RECTS[0].ty1);
      expect(inHarbor(r.tx1, r.ty1)).toBe(true);
      expect(isLandTile(r.tx0, r.ty0)).toBe(false);
      prevEnd = r.tx1;
    }
  });

  it('are deck only once built', () => {
    expect(isDeckTile(21, 11)).toBe(false);
    expect(isDeckTileWith(1, 21, 11)).toBe(true);
    expect(isDeckTileWith(1, 23, 11)).toBe(false);
    expect(isDeckTileWith(3, 26, 12)).toBe(true);
  });
});

describe('level decor', () => {
  it('keeps clear of plots, berths, pier extensions and the fishing spot', async () => {
    const { LEVEL_DECOR, PIER_EXTENSION_RECTS: EXT } = await import('./harborLayout');
    const { PLOTS, plotTiles } = await import('./buildings');
    const plotKeys = new Set(PLOTS.flatMap((p) => plotTiles(p).map((t) => `${t.tx},${t.ty}`)));
    for (const item of Object.values(LEVEL_DECOR).flat()) {
      expect(plotKeys.has(`${item.tx},${item.ty}`), `${item.kind} ${item.tx},${item.ty}`).toBe(false);
      expect(insideRect(item.tx, item.ty, HARBOR_LAYOUT.fishingSpot)).toBe(false);
      expect(EXT.some((r) => insideRect(item.tx, item.ty, r))).toBe(false);
      for (const b of HARBOR_LAYOUT.berths) {
        expect(Math.hypot(b.tx - item.tx - 0.5, b.ty - item.ty - 0.5)).toBeGreaterThan(1.2);
      }
      const onWater = item.kind === 'buoy' || item.kind.startsWith('boat');
      expect(onWater ? !isLandTile(item.tx, item.ty) && !isDeckTile(item.tx, item.ty) : isLandTile(item.tx, item.ty) || isDeckTile(item.tx, item.ty)).toBe(true);
    }
  });
});
