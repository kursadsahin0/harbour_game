import { ALL_SPECIES, type SpeciesDef } from '../../data/fishing';
import { PixelGrid } from '../pixel/grid';

/**
 * Rod kinds. Left and right are separate frames instead of a flip, so the grip stays on
 * the hand. Down is toward the viewer, up is away.
 */
export type RodKind = 'side-right' | 'side-left' | 'down' | 'up';
export const ROD_KINDS: readonly RodKind[] = ['side-right', 'side-left', 'down', 'up'];

const ROD_W = 24;
const ROD_H = 16;
/** Grip (the hand) in every rod frame. The sprite is anchored here. */
export const ROD_GRIP = { x: 12, y: 13 } as const;
/** Rod tip relative to the grip, in pixels. Must match the lines drawn in buildRod. */
export const ROD_TIP: Readonly<Record<RodKind, { x: number; y: number }>> = {
  'side-right': { x: 11, y: -12 },
  'side-left': { x: -11, y: -12 },
  down: { x: 10, y: 2 },
  up: { x: 9, y: -12 },
};

export function buildRod(kind: RodKind): PixelGrid {
  const g = new PixelGrid(ROD_W, ROD_H);
  g.anchorX = ROD_GRIP.x;
  g.anchorY = ROD_GRIP.y;
  const tip = ROD_TIP[kind];
  line(g, ROD_GRIP.x, ROD_GRIP.y, ROD_GRIP.x + tip.x, ROD_GRIP.y + tip.y, 'wood');
  g.set(ROD_GRIP.x, ROD_GRIP.y, 'rope');
  g.set(ROD_GRIP.x, ROD_GRIP.y - 1, 'rope');
  return g;
}

/** Floating bobber: red top, pale bottom. */
export function buildBobber(): PixelGrid {
  const g = new PixelGrid(3, 4);
  g.fillRect(0, 0, 3, 2, 'hullRed');
  g.fillRect(0, 2, 3, 2, 'cloth2');
  g.bevel();
  return g;
}

/** "!" above the bobber when a fish bites. Anchored at the bottom of the mark. */
export function buildBite(): PixelGrid {
  const g = new PixelGrid(5, 11);
  g.anchorX = 2;
  g.anchorY = 10;
  g.fillRect(1, 1, 3, 6, 'cloth');
  g.fillRect(1, 8, 3, 2, 'cloth');
  g.outline();
  return g;
}

/** Light ring on the water when the bobber lands or the fish bites. */
export function buildRipple(): PixelGrid {
  const g = new PixelGrid(12, 5);
  g.fillEllipse(5.5, 2, 5.5, 2.5, 'glass+');
  g.fillEllipse(5.5, 2, 3.5, 1.2, null);
  return g;
}

/** Side-view fish with its head to the left, or a crab for the blue crab. */
export function buildFish(id: string): PixelGrid {
  const spec = FISH_SPRITES[id];
  if (!spec) {
    throw new Error(`No fish sprite for species "${id}"`);
  }
  if (spec.kind !== 'fish') {
    return spec.kind === 'crab' ? buildCrab(spec.material) : spec.kind === 'octopus' ? buildOctopus(spec.material) : buildLobster(spec.material);
  }
  const { w, h, material } = spec;
  const g = new PixelGrid(w, h);
  // A billed fish has a shorter body set back, leaving room for the bill in front.
  const cx = spec.bill ? w * 0.52 : w * 0.42;
  const cy = (h - 1) / 2;
  const rx = spec.bill ? w * 0.28 : w * 0.36;
  const ry = (h - 2) / 2;
  g.fillEllipse(cx, cy, rx, ry, material);
  g.fillPolygon(
    [
      [cx + rx * 0.6, cy],
      [w - 1, 0],
      [w - 1, h - 1],
    ],
    material,
  );
  if (spec.bill) {
    // Swordfish: a long bill in front of the head.
    for (let x = 0; x < Math.round(cx - rx); x++) {
      g.set(x, Math.round(cy), material);
    }
  }
  g.set(Math.round(cx - rx * 0.45), Math.round(cy - 1), 'outline');
  g.outline();
  g.bevel();
  return g;
}

function buildOctopus(material: string): PixelGrid {
  const g = new PixelGrid(9, 9);
  g.fillEllipse(4, 3, 3, 2.5, material);
  for (const x of [1, 3, 5, 7]) {
    g.set(x, 6, material);
    g.set(x + (x < 4 ? -1 : 1), 7, material);
  }
  g.set(3, 3, 'outline');
  g.set(5, 3, 'outline');
  g.outline();
  g.bevel();
  return g;
}

function buildLobster(material: string): PixelGrid {
  const g = new PixelGrid(13, 6);
  g.fillEllipse(6, 3, 4, 1.5, material);
  g.fillRect(10, 2, 2, 2, material);
  g.fillEllipse(1.5, 1.5, 1.5, 1.2, material);
  g.fillEllipse(1.5, 4.5, 1.5, 1.2, material);
  g.set(3, 2, material);
  g.set(3, 4, material);
  g.set(5, 2, 'outline');
  g.outline();
  g.bevel();
  return g;
}

function buildCrab(material: string): PixelGrid {
  const g = new PixelGrid(7, 6);
  g.fillEllipse(3, 3, 3, 2, material);
  g.set(0, 2, material);
  g.set(6, 2, material);
  g.set(1, 5, 'outline');
  g.set(3, 5, 'outline');
  g.set(5, 5, 'outline');
  g.set(2, 1, 'outline');
  g.set(4, 1, 'outline');
  g.outline();
  g.bevel();
  return g;
}

type FishSprite =
  | { kind: 'fish'; w: number; h: number; material: string; bill?: boolean }
  | { kind: 'crab' | 'octopus' | 'lobster'; material: string };

const FISH_SPRITES: Readonly<Record<string, FishSprite>> = {
  anchovy: { kind: 'fish', w: 10, h: 4, material: 'fish' },
  sardine: { kind: 'fish', w: 11, h: 5, material: 'fishBlue' },
  'horse-mackerel': { kind: 'fish', w: 13, h: 6, material: 'hullBlue' },
  'red-mullet': { kind: 'fish', w: 12, h: 5, material: 'fishRed' },
  'blue-crab': { kind: 'crab', material: 'fishBlue' },
  'golden-goby': { kind: 'fish', w: 9, h: 5, material: 'fishGold' },
  'old-gray': { kind: 'fish', w: 16, h: 9, material: 'fishGrey' },
  mackerel: { kind: 'fish', w: 13, h: 5, material: 'hullGreen' },
  'sea-bream': { kind: 'fish', w: 12, h: 7, material: 'fish' },
  'sea-bass': { kind: 'fish', w: 15, h: 6, material: 'fishGrey' },
  octopus: { kind: 'octopus', material: 'fishOrange' },
  lobster: { kind: 'lobster', material: 'fishRed' },
  'moonscale-snapper': { kind: 'fish', w: 13, h: 7, material: 'fishOrange' },
  bonito: { kind: 'fish', w: 15, h: 6, material: 'hullBlueDark' },
  bluefish: { kind: 'fish', w: 15, h: 5, material: 'fishBlue' },
  swordfish: { kind: 'fish', w: 20, h: 6, material: 'roof', bill: true },
  'bluefin-tuna': { kind: 'fish', w: 18, h: 9, material: 'hullBlueDark' },
  garfish: { kind: 'fish', w: 16, h: 4, material: 'hullGreen', bill: true },
  scorpionfish: { kind: 'fish', w: 11, h: 7, material: 'fishRed' },
  conger: { kind: 'fish', w: 20, h: 4, material: 'fishGrey' },
  cuttlefish: { kind: 'octopus', material: 'sandPale' },
  'sand-smelt': { kind: 'fish', w: 9, h: 4, material: 'bleach' },
  sole: { kind: 'fish', w: 12, h: 7, material: 'sand' },
  'striped-bream': { kind: 'fish', w: 12, h: 6, material: 'shingle' },
  cockle: { kind: 'crab', material: 'sandPale' },
  parrotfish: { kind: 'fish', w: 13, h: 7, material: 'coral' },
  'sea-turtle-carp': { kind: 'fish', w: 16, h: 9, material: 'heather' },
  cod: { kind: 'fish', w: 14, h: 6, material: 'cliff' },
  pollock: { kind: 'fish', w: 13, h: 5, material: 'basalt' },
  wolffish: { kind: 'fish', w: 16, h: 6, material: 'stone' },
  monkfish: { kind: 'fish', w: 14, h: 9, material: 'woodDark' },
  'spider-crab': { kind: 'crab', material: 'fishOrange' },
  halibut: { kind: 'fish', w: 17, h: 9, material: 'heath' },
  'grey-mullet': { kind: 'fish', w: 13, h: 5, material: 'fishGrey' },
  eel: { kind: 'fish', w: 18, h: 3, material: 'moss' },
  flounder: { kind: 'fish', w: 12, h: 8, material: 'sand' },
  shrimp: { kind: 'lobster', material: 'skin' },
  sturgeon: { kind: 'fish', w: 20, h: 6, material: 'hullBlueDark', bill: true },
  'glass-ray': { kind: 'fish', w: 16, h: 10, material: 'glass' },
  'iron-jaw': { kind: 'fish', w: 19, h: 9, material: 'metal' },
  'salt-king': { kind: 'fish', w: 20, h: 10, material: 'bleach' },
};

/** Bresenham line in pixels, for the rod shafts. */
function line(g: PixelGrid, x0: number, y0: number, x1: number, y1: number, material: string): void {
  let x = x0;
  let y = y0;
  const dx = Math.abs(x1 - x0);
  const dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  for (;;) {
    g.set(x, y, material);
    if (x === x1 && y === y1) {
      break;
    }
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y += sy;
    }
  }
}

/** Species that have a fish sprite. Every species in the table has one. */
export const FISH_SPECIES_WITH_SPRITE: readonly SpeciesDef[] = ALL_SPECIES.filter((s) => s.id in FISH_SPRITES);
