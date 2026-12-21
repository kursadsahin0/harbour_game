import { PixelGrid, type Material } from '../pixel/grid';

/**
 * The fish market at the pier head: a plank counter with an ice display, four posts and a
 * striped awning, plus the seller NPC and the Coin icon for the UI.
 * Same light as the rest of the harbor: lit from the top-left, outlined, no anti-aliasing.
 */

type V = readonly [number, number];

/** Footprint of the counter in tiles: 1 tile along tx (towards the pier), 2 along ty. */
const W = 1;
const D = 2;

/**
 * Screen point of a footprint position. u runs along tx (−W/2..W/2), v along ty (−D/2..D/2),
 * lift raises the point. One tile step is (+16, +8) along tx and (−16, +8) along ty.
 */
function at(f: V, u: number, v: number, lift = 0): V {
  return [f[0] + 16 * u - 16 * v, f[1] + 8 * u + 8 * v - lift];
}

interface Faces {
  readonly top: Material;
  /** The +ty face (lower left on screen). */
  readonly left: Material;
  /** The +tx face (lower right on screen), the one the player stands in front of. */
  readonly right: Material;
}

/** A box on the footprint, scaled by `s`, from `base` up to `base + h`. */
function box(g: PixelGrid, f: V, s: number, base: number, h: number, faces: Faces): void {
  const u = (W / 2) * s;
  const v = (D / 2) * s;
  const low = (a: number, b: number): V => at(f, a, b, base);
  const high = (a: number, b: number): V => at(f, a, b, base + h);
  g.fillPolygon([low(-u, v), low(u, v), high(u, v), high(-u, v)], faces.left);
  g.fillPolygon([low(u, v), low(u, -v), high(u, -v), high(u, v)], faces.right);
  g.fillPolygon([high(-u, -v), high(u, -v), high(u, v), high(-u, v)], faces.top);
}

/** Size and anchor of the stall sprite. The anchor is the centre of the stall's first tile. */
export const STALL_SIZE = { w: 68, h: 78 } as const;
/** Footprint centre inside the sprite; the anchor sits half a tile up the ty axis from it. */
const F: V = [34, 62];
const COUNTER_H = 12;
const AWNING_LIFT = 36;

/** The stall by level (GDD 19.1): 2 adds crates and a price board, 3 adds pennant flags. */
export function buildMarketStall(level: 1 | 2 | 3 = 1): PixelGrid {
  const g = new PixelGrid(STALL_SIZE.w, STALL_SIZE.h);
  // Anchor = footprint centre − half a ty step, i.e. the centre of the first of the two tiles.
  g.anchorX = F[0] + 8;
  g.anchorY = F[1] - 4;

  // Back posts first, so the counter and awning overlap them.
  const post = (u: number, v: number, from: number, to: number): void => {
    const [x, y0] = at(F, u, v, to);
    const [, y1] = at(F, u, v, from);
    g.fillRect(Math.round(x) - 1, Math.round(y0), 2, Math.round(y1 - y0), 'woodDark');
  };
  post(-0.42, -0.9, 0, AWNING_LIFT);
  post(0.42, -0.9, COUNTER_H, AWNING_LIFT);
  post(-0.42, 0.9, COUNTER_H, AWNING_LIFT);

  // Counter, with vertical planks on the side facing the pier.
  box(g, F, 0.92, 0, COUNTER_H, { top: 'plank+', left: 'plank', right: 'plank-' });
  for (let v = -0.8; v <= 0.81; v += 0.4) {
    const [x, y] = at(F, 0.46, v, 0);
    g.fillRect(Math.round(x), Math.round(y - COUNTER_H + 1), 1, COUNTER_H - 1, 'woodDark');
  }
  // Rail along the counter's top edge.
  for (let v = -0.9; v <= 0.9; v += 0.05) {
    const [x, y] = at(F, 0.46, v, COUNTER_H);
    g.set(Math.round(x), Math.round(y), 'wood');
  }

  // Ice bed and fish on display.
  const ice = (a: number, b: number): V => at(F, a, b, COUNTER_H);
  g.fillPolygon([ice(-0.32, -0.8), ice(0.36, -0.8), ice(0.36, 0.8), ice(-0.32, 0.8)], 'cloth2+');
  const fish: Array<[number, number, Material]> = [
    [-0.1, -0.6, 'fish'],
    [0.15, -0.35, 'fishOrange'],
    [-0.1, -0.1, 'fishBlue'],
    [0.15, 0.15, 'fish'],
    [-0.1, 0.4, 'fishRed'],
    [0.15, 0.62, 'fishGold'],
  ];
  for (const [u, v, m] of fish) {
    const [x, y] = ice(u, v);
    g.fillEllipse(Math.round(x), Math.round(y), 2.5, 1, m);
  }

  // Front post on the near corner.
  post(0.42, 0.9, COUNTER_H, AWNING_LIFT);

  // Striped awning: red cloth with white stripes along the stall, scalloped on the open sides.
  box(g, F, 1.16, AWNING_LIFT, 3, { top: 'cloth', left: 'cloth-', right: 'cloth-' });
  const au = (W / 2) * 1.16;
  const av = (D / 2) * 1.16;
  const stripes = 6;
  for (let i = 0; i < stripes; i += 2) {
    const v0 = -av + (2 * av * i) / stripes;
    const v1 = -av + (2 * av * (i + 1)) / stripes;
    const top = (a: number, b: number): V => at(F, a, b, AWNING_LIFT + 3);
    g.fillPolygon([top(-au, v0), top(au, v0), top(au, v1), top(-au, v1)], 'cloth2');
    const side = (b: number, lift: number): V => at(F, au, b, lift);
    g.fillPolygon([side(v0, AWNING_LIFT), side(v1, AWNING_LIFT), side(v1, AWNING_LIFT + 3), side(v0, AWNING_LIFT + 3)], 'cloth2-');
  }
  // Scallops hang under the pier-side edge.
  for (let i = 0; i < stripes; i++) {
    const v = -av + (2 * av * (i + 0.5)) / stripes;
    const [x, y] = at(F, au, v, AWNING_LIFT);
    const m: Material = i % 2 === 0 ? 'cloth' : 'cloth2';
    g.fillPolygon(
      [
        [Math.round(x) - 3, Math.round(y)],
        [Math.round(x) + 3, Math.round(y) - 1],
        [Math.round(x), Math.round(y) + 3],
      ],
      m,
    );
  }

  // Hanging sign with a fish on it, under the middle of the awning's front edge.
  const [sx, sy] = at(F, au, 0, AWNING_LIFT);
  g.fillRect(Math.round(sx) - 1, Math.round(sy) + 2, 1, 3, 'rope');
  g.fillRect(Math.round(sx) - 6, Math.round(sy) + 5, 11, 6, 'wood+');
  g.fillEllipse(Math.round(sx) - 1, Math.round(sy) + 8, 3, 1, 'fishBlue');
  g.set(Math.round(sx) + 3, Math.round(sy) + 8, 'fishBlue');

  if (level >= 2) {
    // Stacked fish crates at the far end and a chalk price board leaning on the front post.
    const [cx0, cy0] = at(F, 0.1, -1.05, 0);
    g.fillRect(Math.round(cx0) - 4, Math.round(cy0) - 6, 9, 6, 'wood');
    g.fillRect(Math.round(cx0) - 3, Math.round(cy0) - 11, 8, 5, 'wood+');
    g.fillRect(Math.round(cx0) - 2, Math.round(cy0) - 10, 5, 1, 'fishBlue');
    const [bx, by] = at(F, 0.62, 0.95, 0);
    g.fillRect(Math.round(bx) - 3, Math.round(by) - 12, 7, 9, 'net-');
    g.fillRect(Math.round(bx) - 2, Math.round(by) - 10, 4, 1, 'cloth2');
    g.fillRect(Math.round(bx) - 2, Math.round(by) - 7, 3, 1, 'cloth2');
  }
  if (level >= 3) {
    // A string of pennants above the awning, from the back post to the front post.
    const [ax, ay] = at(F, -0.42, -0.9, AWNING_LIFT + 9);
    const [bx2, by2] = at(F, 0.42, 0.9, AWNING_LIFT + 9);
    const colours: Material[] = ['fishGold', 'hullBlue', 'cloth2', 'hullGreen'];
    for (let i = 0; i <= 10; i++) {
      const x = Math.round(ax + ((bx2 - ax) * i) / 10);
      const y = Math.round(ay + ((by2 - ay) * i) / 10 + Math.sin((i / 10) * Math.PI) * 3);
      g.set(x, y, 'rope');
      if (i % 2 === 1) {
        g.fillPolygon([[x - 1, y + 1], [x + 2, y + 1], [x + 1, y + 4]], colours[(i >> 1) % colours.length]);
      }
    }
  }

  g.outline();
  return g;
}

/** Seller NPC frames: 0 idle, 1 waving. Front view, 16×24 like the player. */
export const SELLER_W = 16;
export const SELLER_H = 24;

export function buildSeller(frame: 0 | 1): PixelGrid {
  const g = new PixelGrid(SELLER_W, SELLER_H);
  g.anchorX = 8;
  g.anchorY = SELLER_H - 1;
  // Headscarf, dark hair, face.
  g.fillRect(4, 1, 8, 3, 'buoy');
  g.fillRect(3, 3, 2, 3, 'buoy-');
  g.fillRect(4, 4, 2, 5, 'woodDark');
  g.fillRect(10, 4, 2, 5, 'woodDark');
  g.fillRect(5, 4, 6, 7, 'skin');
  g.set(6, 7, 'outline');
  g.set(9, 7, 'outline');
  g.fillRect(7, 9, 2, 1, 'skin-');
  // Shirt, white apron, arms.
  g.fillRect(4, 11, 8, 8, 'roof');
  g.fillRect(5, 12, 6, 8, 'cloth2');
  g.fillRect(5, 15, 6, 1, 'cloth2-');
  g.fillRect(2, 12, 2, 5, 'roof');
  g.fillRect(2, 17, 2, 1, 'skin');
  if (frame === 0) {
    g.fillRect(12, 12, 2, 5, 'roof');
    g.fillRect(12, 17, 2, 1, 'skin');
  } else {
    // Right arm up, waving.
    g.fillRect(12, 8, 2, 5, 'roof');
    g.fillRect(12, 6, 2, 2, 'skin');
  }
  // Legs and boots.
  g.fillRect(5, 20, 2, 2, 'net');
  g.fillRect(9, 20, 2, 2, 'net');
  g.fillRect(5, 22, 2, 1, 'woodDark');
  g.fillRect(9, 22, 2, 1, 'woodDark');
  g.outline();
  g.bevel();
  return g;
}

/** Coin (₵) icon for the HUD and the sale screen. */
export function buildCoin(): PixelGrid {
  const g = new PixelGrid(11, 11);
  g.anchorX = 5;
  g.anchorY = 5;
  g.fillEllipse(5, 5, 4.5, 4.5, 'fishGold');
  g.fillEllipse(5, 5, 2.5, 2.5, 'fishGold-');
  g.fillRect(4, 3, 3, 5, 'fishGold+');
  g.outline();
  return g;
}
