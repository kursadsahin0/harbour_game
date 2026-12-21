import { hash2 } from '../assets/pixel/noise';
import type { GroundDetail } from '../assets/sprites/ambient';
import { DOCKS } from '../data/world/ports';
import { chunkRect, type ChunkCoord } from './chunks';
import { worldStyleAt, type GroundStyleId } from './groundStyle';
import type { TerrainKind, TerrainView } from './terrain';
import { inHarbor } from './worldGrid';

/**
 * Environmental details of the world (P13.7), worked out per chunk from the terrain and a hash:
 * plain data, no Phaser, the same every time for the same chunk.
 *
 * Two kinds:
 * - flat details (pebbles, shells, driftwood, grass tufts, flowers, heather, seaweed, coral) lie
 *   on the ground and are only looks: they never block walking, sailing, casting or a dock;
 * - standing pieces (boulders, cairns) stand only on Rock cells with Rock all around, ground
 *   that already blocks walking and sailing, so what looks solid is solid and no path, berth or
 *   fishing water changes. Collision is never touched.
 *
 * Nothing is placed in the Last Harbor (its look is authored and pixel-locked) or near a port's
 * deck, berth or landing spot, so ports keep their clear outline.
 */

export type StandingPiece = 'boulder-stone' | 'boulder-basalt' | 'cairn';

export interface WorldDetail {
  /** Fractional tile position of the piece's ground point. */
  readonly tx: number;
  readonly ty: number;
  readonly kind: GroundDetail | StandingPiece;
  readonly standing: boolean;
}

/** Tiles kept clear around each port's berth, landing spot and deck. */
export const PORT_CLEARANCE = 4;

function nearPort(tx: number, ty: number): boolean {
  for (const d of DOCKS) {
    if (Math.hypot(tx - d.berth.tx, ty - d.berth.ty) < PORT_CLEARANCE) return true;
    if (Math.hypot(tx - d.disembark.tx, ty - d.disembark.ty) < PORT_CLEARANCE) return true;
    for (const r of d.deck) {
      if (tx >= r.tx0 - PORT_CLEARANCE && tx <= r.tx1 + PORT_CLEARANCE && ty >= r.ty0 - PORT_CLEARANCE && ty <= r.ty1 + PORT_CLEARANCE) return true;
    }
    for (const p of d.props) {
      if (Math.hypot(tx - p.tx, ty - p.ty) < 2.5) return true;
    }
  }
  return false;
}

/** How many of the 8 neighbours are of `kind`. */
function around(t: TerrainView, tx: number, ty: number, kind: TerrainKind): number {
  let n = 0;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if ((dx || dy) && t.kindAt(tx + dx, ty + dy) === kind) n++;
    }
  }
  return n;
}

function touchesLand(t: TerrainView, tx: number, ty: number): boolean {
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      if (t.isLand(tx + dx, ty + dy)) return true;
    }
  }
  return false;
}

/** Grass tuft of each region's grass. */
const TUFT: Readonly<Record<GroundStyleId, GroundDetail>> = {
  harbor: 'tuft-coast',
  coast: 'tuft-coast',
  lagoon: 'tuft-lagoon',
  cold: 'tuft-cold',
  trade: 'tuft-coast',
  far: 'tuft-far',
};

function sandDetail(style: GroundStyleId, r: number): GroundDetail {
  if (style === 'lagoon') return r < 0.55 ? 'shells' : r < 0.8 ? 'pebbles' : 'driftwood';
  if (style === 'cold') return r < 0.7 ? 'pebbles' : 'driftwood';
  if (style === 'far') return r < 0.5 ? 'driftwood' : 'pebbles';
  return r < 0.45 ? 'pebbles' : r < 0.75 ? 'shells' : 'driftwood';
}

function grassDetail(style: GroundStyleId, r: number): GroundDetail {
  if (style === 'cold') return r < 0.55 ? 'heather' : 'tuft-cold';
  if (style === 'lagoon' || style === 'coast' || style === 'trade') return r < 0.3 ? 'flowers' : TUFT[style];
  return TUFT[style];
}

/** Chance per cell of a flat detail, by ground. */
const DENSITY = { sand: 0.1, grass: 0.12, shallow: 0.07, rock: 0.022 } as const;

/** Every detail in one chunk, in a stable order (row by row). */
export function chunkDetails(c: ChunkCoord, terrain: TerrainView): WorldDetail[] {
  const out: WorldDetail[] = [];
  const r = chunkRect(c);
  for (let ty = r.ty0; ty <= r.ty1; ty++) {
    for (let tx = r.tx0; tx <= r.tx1; tx++) {
      if (inHarbor(tx, ty)) continue;
      const kind = terrain.kindAt(tx, ty);
      if (kind === 'Unknown' || kind === 'DeepWater' || kind === 'Dock') continue;
      const roll = hash2(tx, ty, 211);
      const pick = hash2(tx, ty, 212);
      if (kind === 'Rock') {
        // Grey Wind's rocks are its identity: more boulders and cairns there than on other cliffs.
        if (roll >= DENSITY.rock * 2.5) continue;
        const style = worldStyleAt(tx, ty);
        if (roll >= (style === 'cold' ? DENSITY.rock * 2.5 : DENSITY.rock)) continue;
        if (around(terrain, tx, ty, 'Rock') < 8 || nearPort(tx, ty)) continue;
        const piece: StandingPiece =
          style === 'cold' && pick < 0.2 ? 'cairn' : style === 'cold' || style === 'far' ? 'boulder-basalt' : 'boulder-stone';
        out.push({ tx: tx + 0.5, ty: ty + 0.5, kind: piece, standing: true });
        continue;
      }
      const chance = kind === 'Sand' ? DENSITY.sand : kind === 'Grass' ? DENSITY.grass : DENSITY.shallow;
      if (roll >= chance || nearPort(tx, ty)) continue; // the cheap roll first
      const style = worldStyleAt(tx, ty);
      // A position inside the cell, kept away from its edges so a piece never pokes into the next.
      const fx = tx + 0.25 + hash2(tx, ty, 213) * 0.5;
      const fy = ty + 0.25 + hash2(tx, ty, 214) * 0.5;
      if (kind === 'Sand') {
        out.push({ tx: fx, ty: fy, kind: sandDetail(style, pick), standing: false });
      } else if (kind === 'Grass') {
        out.push({ tx: fx, ty: fy, kind: grassDetail(style, pick), standing: false });
      } else if (touchesLand(terrain, tx, ty)) {
        const coral = style === 'lagoon' && pick < 0.45;
        out.push({ tx: fx, ty: fy, kind: coral ? 'coral' : pick < 0.72 ? 'seaweed-0' : 'seaweed-1', standing: false });
      }
    }
  }
  return out;
}
