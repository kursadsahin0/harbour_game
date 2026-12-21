import { PixelGrid, type Material } from '../pixel/grid';

/**
 * World ambience art (P13.7), drawn in code like every other sprite.
 *
 * Two families:
 * - atlas frames (AMBIENT_FRAMES): small pieces stamped many times by Phaser Blitters, all in
 *   one texture ('ph-ambient'): sea glints, rain rings, wake puffs, rain streaks and flat ground
 *   details (pebbles, shells, tufts, seaweed, coral), all at ground-block scale (one art pixel per
 *   2 x 2 px block, so they sit on the ground's own grid), and distant birds (1 px, like sprites);
 * - standing props (registered like other sprites): a basalt boulder, a stone cairn, a beacon
 *   post and the weathered and bleached jetty planks of the island ports.
 *
 * Flat details lie on the ground and never read as obstacles; anything that stands is put only
 * where the terrain already blocks walking and sailing (Rock), so what looks solid is solid.
 */

type Rows = readonly string[];

function grid(rows: Rows, map: Readonly<Record<string, Material>>, anchorX = 0, anchorY = 0): PixelGrid {
  const g = PixelGrid.fromRows(rows, { '.': null, ...map });
  g.anchorX = anchorX;
  g.anchorY = anchorY;
  return g;
}

/** One frame of the ambience atlas: its art and the scale it is drawn at (2 = ground blocks). */
export interface AmbientFrame {
  readonly name: string;
  readonly build: () => PixelGrid;
  /** Texels per art pixel in the atlas: 2 for ground-block art (default), 1 for sprite-scale art. */
  readonly scale?: 1 | 2;
}

const C = { c: 'crest', f: 'foam' } as const;

/** Sea glints: a short bright crest that grows and fades (block scale). */
const GLINTS: AmbientFrame[] = [
  { name: 'glint-0', build: () => grid(['cc'], C) },
  { name: 'glint-1', build: () => grid(['.cc.', 'cffc'], C) },
  { name: 'glint-2', build: () => grid(['..cc..', 'cffffc'], C) },
];

/** Rain rings on water (block scale): a drop, a ring, a wider faint ring. */
const SPLASHES: AmbientFrame[] = [
  { name: 'splash-0', build: () => grid(['f'], C) },
  { name: 'splash-1', build: () => grid(['.c.', 'c.c'], C) },
  { name: 'splash-2', build: () => grid(['.cc.', 'c..c', '.cc.'], C) },
];

/** Wake puffs, freshest first (block scale). */
const WAKES: AmbientFrame[] = [
  { name: 'wake-0', build: () => grid(['.ff.', 'fffc', '.cc.'], C) },
  { name: 'wake-1', build: () => grid(['fc.', '.cf'], C) },
  { name: 'wake-2', build: () => grid(['cc'], C) },
  { name: 'wake-3', build: () => grid(['c'], C) },
];

/** A rain streak (1 px art), slanted with the wind like the drops' drift. */
const RAIN: AmbientFrame[] = [{ name: 'rain', build: () => grid(['.r', '.r', 'r.', 'r.', 'r.'], { r: 'rain' }) }];

/** A distant gull: gliding and with wings up, facing left (0, 1) and right (2, 3). */
const BIRD_ROWS: Record<'glide' | 'flap', Rows> = {
  glide: ['.......', 'kwwwwwk', '...w...'],
  flap: ['k.....k', '.wwwww.', '...w...'],
};
const BIRD_MAP = { k: 'stone-', w: 'cloth2' } as const;
const BIRDS: AmbientFrame[] = [
  { name: 'bird-0', build: () => grid(BIRD_ROWS.glide, BIRD_MAP), scale: 1 },
  { name: 'bird-1', build: () => grid(BIRD_ROWS.flap, BIRD_MAP), scale: 1 },
  { name: 'bird-2', build: () => grid(BIRD_ROWS.glide, BIRD_MAP), scale: 1 },
  { name: 'bird-3', build: () => grid(BIRD_ROWS.flap, BIRD_MAP), scale: 1 },
];

/** Flat ground details (block scale, like the ground they lie on). Anchors are the patch centre. */
export type GroundDetail =
  | 'pebbles'
  | 'shells'
  | 'driftwood'
  | 'tuft-coast'
  | 'tuft-lagoon'
  | 'tuft-cold'
  | 'tuft-far'
  | 'flowers'
  | 'heather'
  | 'seaweed-0'
  | 'seaweed-1'
  | 'coral';

const DETAILS: Record<GroundDetail, () => PixelGrid> = {
  pebbles: () => grid(['.a..b.', 'aAs.bB', '.s...s'], { a: 'stone+', A: 'stone', s: 'stone-', b: 'stone', B: 'stone-' }, 3, 1),
  shells: () => grid(['.p...', 'pPq.w', '.q.wW'], { p: 'skin+', P: 'skin', q: 'skin-', w: 'cloth2', W: 'cloth2-' }, 2, 1),
  driftwood: () =>
    grid(['..llll.....', '.lwwwwwwl..', 'lwwddwwwwwl', '.ddddddddl.'], { l: 'wood+', w: 'wood', d: 'woodDark-' }, 5, 2),
  'tuft-coast': () => grid(['.l.l.', 'lg.gl', '.ggg.'], { l: 'grass+', g: 'grass-' }, 2, 2),
  'tuft-lagoon': () => grid(['l..l.l', '.lg.g.', '.ggggg'], { l: 'grassLush+', g: 'grassLush-' }, 3, 2),
  'tuft-cold': () => grid(['.l.l.', 'lh.hl', '.hhh.'], { l: 'heath+', h: 'heath-' }, 2, 2),
  'tuft-far': () => grid(['.l..', 'lml.', '.mmm'], { l: 'moss+', m: 'moss-' }, 2, 2),
  flowers: () => grid(['.y...', 'yGy.w', '.g.wG'], { y: 'fishGold+', w: 'cloth2', G: 'grass-', g: 'grass' }, 2, 1),
  heather: () => grid(['.h.h.', 'hHhHh', '.g.g.'], { h: 'heather', H: 'heather+', g: 'heath-' }, 2, 1),
  'seaweed-0': () => grid(['.k..k.', 'k.kk.k', '.k..k.'], { k: 'weed' }, 3, 1),
  'seaweed-1': () => grid(['k..k..', '.kk.kk', 'k..k..'], { k: 'weed' }, 3, 1),
  coral: () => grid(['.o.p.', 'oOp.p', '.o...'], { o: 'coral', O: 'coral+', p: 'cloth2-' }, 2, 1),
};

export const GROUND_DETAILS = Object.keys(DETAILS) as GroundDetail[];

/**
 * Every atlas frame, in packing order. Block-scale frames are painted into the atlas at 2 texels
 * per art pixel (Phaser 4's Blitter does not scale its bobs), so they match the ground's blocks.
 */
export const AMBIENT_FRAMES: readonly AmbientFrame[] = [
  ...GLINTS,
  ...SPLASHES,
  ...WAKES,
  ...RAIN,
  ...BIRDS,
  ...GROUND_DETAILS.map((name): AmbientFrame => ({ name, build: DETAILS[name] })),
];

/** Standing basalt boulder (Grey Wind's dark rock), anchor at the ground contact. */
export function buildBoulder(material: 'stone' | 'basalt'): PixelGrid {
  const g = new PixelGrid(22, 16);
  g.anchorX = 11;
  g.anchorY = 12;
  g.fillEllipse(11, 10, 9, 4.5, material);
  g.fillEllipse(8, 7, 5, 4, material);
  g.fillEllipse(14, 8, 4, 3.5, material);
  g.outline();
  g.bevel();
  return g;
}

/** A waymark cairn of stacked flat stones (Crowhead's sign on the rocks). */
export function buildCairn(): PixelGrid {
  const g = new PixelGrid(14, 22);
  g.anchorX = 7;
  g.anchorY = 19;
  g.fillEllipse(7, 17, 6, 2.5, 'basalt');
  g.fillEllipse(7, 13, 5, 2.2, 'stone');
  g.fillEllipse(6.5, 9.5, 4, 2, 'basalt');
  g.fillEllipse(7, 6.5, 3, 1.8, 'stone');
  g.fillEllipse(7, 4, 2, 1.4, 'basalt');
  g.outline();
  g.bevel();
  return g;
}

/** A harbor beacon: a post with a lantern cage (lit at night like the harbor lamps). */
export function buildBeacon(): PixelGrid {
  const g = new PixelGrid(10, 30);
  g.anchorX = 5;
  g.anchorY = 28;
  g.fillRect(4, 10, 2, 18, 'woodDark');
  g.fillRect(4, 10, 1, 18, 'woodDark+');
  g.fillRect(2, 26, 6, 2, 'stone');
  g.fillRect(2, 3, 6, 7, 'metal-');
  g.fillRect(3, 4, 4, 5, 'fishGold+');
  g.fillRect(3, 4, 1, 5, 'fishGold');
  g.fillRect(1, 1, 8, 2, 'roof');
  g.outline();
  return g;
}

/**
 * A drifting cloud's shadow (P13.7), replacing the old blurred radial gradient: a few overlapping
 * lumps, solid in the middle with a checkerboard-dithered rim, so it stays pixel art. Drawn at
 * 2 px per art pixel like the ground. `seed` varies the lumps between clouds.
 */
export function buildCloudShadow(seed: number): PixelGrid {
  const w = 128;
  const h = 56;
  const g = new PixelGrid(w, h);
  const lumps: Array<[number, number, number, number]> = [];
  let s = seed * 9301 + 49297;
  const rnd = (): number => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
  for (let i = 0; i < 6; i++) {
    lumps.push([20 + i * 17 + rnd() * 6, 26 + (rnd() - 0.5) * 12, 14 + rnd() * 9, 9 + rnd() * 7]);
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let best = 9;
      for (const [cx, cy, rx, ry] of lumps) best = Math.min(best, ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2);
      if (best <= 0.7 || (best <= 1 && (x + y) % 2 === 0)) g.set(x, y, 'cloud');
    }
  }
  return g;
}
