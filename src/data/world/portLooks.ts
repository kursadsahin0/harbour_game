import type { TilePoint } from '../../render/iso';
import type { DockId } from './ports';

/**
 * How each active port looks (P13.7). Looks only: berths, landing spots, decks, props and their
 * collision stay as ports.ts defines them.
 *
 * - Last Harbor: the authored P13.3 pier, unchanged (the reference look).
 * - Sandpiper: sun-bleached jetty planks in the turquoise lagoon.
 * - Crowhead: tarred, weathered planks and a beacon lantern on the rocks above the landing.
 * - Saltmere: the stone trade quay; its lamps now glow at night like the harbor's.
 *
 * A beacon stands on a Rock cell, which is neither walked nor sailed, so adding it changes no path.
 */
export interface PortLook {
  /** Deck plank wood of a wooden jetty ('plank' is the harbor's own). */
  readonly wood: 'plank' | 'bleach' | 'tarred';
  /** Beacon lanterns on the rocks, lit at dusk and night. */
  readonly beacons: readonly TilePoint[];
}

export const PORT_LOOKS: Readonly<Record<DockId, PortLook>> = {
  lastHarbor: { wood: 'plank', beacons: [] },
  sandpiper: { wood: 'bleach', beacons: [] },
  crowhead: { wood: 'tarred', beacons: [{ tx: 86.5, ty: -42.5 }] },
  saltmere: { wood: 'plank', beacons: [] },
};
