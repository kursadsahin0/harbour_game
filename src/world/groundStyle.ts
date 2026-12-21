import { REGIONS, type RegionId } from '../data/world/regions';
import { inHarbor } from './worldGrid';

/**
 * How the ground of a world cell is styled (P13.7): which region's water, sand, grass and rock
 * look it takes. Pure data, no Phaser.
 *
 * - `harbor`: the Last Harbor's own cells. They keep the exact pre-P13.7 drawing rules, so the
 *   harbor stays pixel for pixel the P13.3 reference (ground.test.ts).
 * - `coast`: the rest of region A (Grey Coast) and the open sea between regions.
 * - `lagoon` (B Sandpiper), `cold` (C Grey Wind Rocks), `trade` (D Saltmere), `far` (E).
 *
 * The style only changes colours and fine detail; the terrain (what can be walked or sailed) is
 * never read differently.
 */
export type GroundStyleId = 'harbor' | 'coast' | 'lagoon' | 'cold' | 'trade' | 'far';

export interface GroundStyle {
  styleAt(tx: number, ty: number): GroundStyleId;
}

/** Every cell drawn with the old rules: the ground exactly as before P13.7 (tests, references). */
export const PLAIN_GROUND: GroundStyle = { styleAt: () => 'harbor' };

const BY_REGION: Readonly<Record<RegionId, GroundStyleId>> = { A: 'coast', B: 'lagoon', C: 'cold', D: 'trade', E: 'far' };

/** Style of a cell from the region rectangles (regions.ts); the harbor's cells keep their look. */
export function worldStyleAt(tx: number, ty: number): GroundStyleId {
  if (inHarbor(tx, ty)) return 'harbor';
  for (const r of REGIONS) {
    const q = r.rect;
    if (tx >= q.tx0 && tx <= q.tx1 && ty >= q.ty0 && ty <= q.ty1) return BY_REGION[r.id];
  }
  return 'coast';
}

/** The game's ground style: region looks everywhere but in the harbor. */
export const WORLD_GROUND: GroundStyle = { styleAt: worldStyleAt };
