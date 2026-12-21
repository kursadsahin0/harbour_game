import type { BoatTypeId } from '../../data/boats';
import { PixelGrid, type Material } from '../pixel/grid';

/**
 * The player's fishing boats (GDD 6.7): one sprite per boat type, empty and loaded, drawn in
 * the same 3/4 side view, outline and top-left light as the harbor's other boats. The anchor
 * is the middle of the waterline, so a boat sits on its berth tile. Flip on X to face left.
 *
 * Also the wake behind a moving boat, the dock board where the fleet screen opens, and the two
 * status bubbles shown over a boat (trip done, waiting for depot space).
 */
type Shade = (x: number, y: number) => Material;

/** Hull shading by height: lit top strake, base, shaded bottom. */
function hull(family: string, top: number, mid: number): Shade {
  return (_x, y) => (y <= top ? `${family}+` : y <= mid ? family : `${family}-`);
}

/** A few fish and a crate, for the loaded sprites. */
function cargo(g: PixelGrid, x: number, y: number, w: number): void {
  g.fillRect(x, y, w, 3, 'deck');
  g.fillRect(x, y - 1, w, 1, 'deck+');
  const fish = ['fishBlue', 'fish', 'fishRed', 'fishBlue', 'fish', 'fishGold'];
  for (let i = 0; i < w - 1; i += 2) {
    g.fillRect(x + i, y - 2, 2, 1, fish[(i / 2) % fish.length]);
  }
}

/** Kayık: a small wooden rowboat with two thwarts and oars shipped along the sides. */
export function buildRowboat(loaded: boolean, extras?: (g: PixelGrid) => void): PixelGrid {
  const g = new PixelGrid(34, 20);
  g.anchorX = 17;
  g.anchorY = 15;
  g.fillPolygon([[2, 9], [32, 9], [27, 16], [7, 16]], hull('wood', 10, 13));
  g.fillPolygon([[5, 8], [29, 8], [27, 10], [7, 10]], 'woodDark-');
  g.fillRect(4, 8, 26, 1, 'plank+');
  g.fillRect(12, 8, 2, 2, 'plank');
  g.fillRect(21, 8, 2, 2, 'plank');
  // Oars resting on the gunwale.
  for (let x = 6; x <= 28; x++) {
    g.set(x, 7, x % 11 === 0 ? 'rope' : 'wood+');
  }
  g.fillRect(4, 6, 3, 2, 'wood+');
  if (loaded) {
    cargo(g, 14, 6, 7);
  }
  extras?.(g);
  g.outline();
  g.bevel();
  return g;
}

/** Motorbot: a blue skiff with a wheelhouse aft and an outboard motor. */
export function buildMotorSkiff(loaded: boolean, extras?: (g: PixelGrid) => void): PixelGrid {
  const g = new PixelGrid(42, 28);
  g.anchorX = 21;
  g.anchorY = 22;
  g.fillPolygon([[3, 14], [37, 14], [32, 23], [8, 23]], hull('hullBlue', 16, 19));
  g.fillRect(3, 17, 34, 1, 'cloth2');
  g.fillPolygon([[5, 13], [35, 13], [32, 15], [8, 15]], 'deck');
  g.fillRect(23, 6, 10, 7, 'cabin');
  g.fillRect(22, 4, 12, 2, 'roof');
  g.fillRect(25, 8, 2, 2, 'glass');
  g.fillRect(29, 8, 2, 2, 'glass');
  // Outboard motor on the stern.
  g.fillRect(36, 11, 4, 5, 'metal');
  g.fillRect(37, 16, 2, 5, 'metal-');
  if (loaded) {
    cargo(g, 9, 11, 10);
  }
  extras?.(g);
  g.outline();
  g.bevel();
  return g;
}

/** Trol Teknesi: a red trawler with a wheelhouse, a net drum and a gantry. */
export function buildTrawler(loaded: boolean, extras?: (g: PixelGrid) => void): PixelGrid {
  const g = new PixelGrid(66, 48);
  g.anchorX = 33;
  g.anchorY = 40;
  g.fillPolygon([[3, 28], [63, 28], [55, 41], [11, 41]], hull('hullRed', 31, 36));
  g.fillRect(4, 32, 58, 1, 'cloth2');
  g.fillPolygon([[6, 27], [60, 27], [56, 29], [10, 29]], 'deck');
  g.fillRect(10, 15, 17, 12, 'cabin');
  g.fillRect(9, 12, 19, 3, 'roof');
  g.fillRect(12, 18, 3, 3, 'glass');
  g.fillRect(17, 18, 3, 3, 'glass');
  g.fillRect(22, 18, 3, 3, 'glass');
  g.fillRect(17, 6, 2, 6, 'metal');
  // Gantry and net drum aft.
  g.fillRect(47, 9, 2, 18, 'metal');
  g.fillRect(57, 9, 2, 18, 'metal');
  g.fillRect(47, 8, 12, 2, 'metal');
  g.fillRect(40, 22, 9, 5, 'net');
  g.fillRect(41, 21, 7, 1, 'net+');
  if (loaded) {
    cargo(g, 28, 24, 10);
  }
  extras?.(g);
  g.outline();
  g.bevel();
  return g;
}

export const BOAT_SPRITE_BUILDERS: Readonly<Record<BoatTypeId, (loaded: boolean, extras?: (g: PixelGrid) => void) => PixelGrid>> = {
  rowboat: buildRowboat,
  motorSkiff: buildMotorSkiff,
  trawler: buildTrawler,
};

/**
 * The captain boat (P13.4): the hull of its class, told apart from the fleet's boats by a tall
 * mast with a gold pennant. `aboard` adds the captain (the player's green cap and blue jacket) at
 * the helm; moored, the deck is empty. Same anchor, outline and light as the fleet sprites.
 */
const CAPTAIN_RIG: Readonly<Record<BoatTypeId, { readonly mastX: number; readonly mastTop: number; readonly mastFoot: number; readonly crewX: number; readonly deckY: number }>> = {
  rowboat: { mastX: 16, mastTop: 0, mastFoot: 8, crewX: 25, deckY: 8 },
  motorSkiff: { mastX: 27, mastTop: 0, mastFoot: 4, crewX: 12, deckY: 13 },
  trawler: { mastX: 17, mastTop: 0, mastFoot: 6, crewX: 33, deckY: 27 },
};

export function buildCaptainBoat(type: BoatTypeId, aboard: boolean): PixelGrid {
  const rig = CAPTAIN_RIG[type];
  return BOAT_SPRITE_BUILDERS[type](false, (g) => {
    g.fillRect(rig.mastX, rig.mastTop, 1, rig.mastFoot - rig.mastTop, 'woodDark');
    // A swallow-tailed gold pennant flying aft.
    g.fillPolygon([[rig.mastX + 1, rig.mastTop], [rig.mastX + 7, rig.mastTop + 1], [rig.mastX + 5, rig.mastTop + 2], [rig.mastX + 7, rig.mastTop + 3], [rig.mastX + 1, rig.mastTop + 3]], 'fishGold');
    if (aboard) {
      const x = rig.crewX;
      const feet = rig.deckY;
      g.fillRect(x, feet - 8, 4, 2, 'hullGreen'); // cap
      g.fillRect(x, feet - 6, 4, 2, 'skin');
      g.fillRect(x, feet - 4, 4, 4, 'hullBlue'); // jacket
    }
  });
}

/** Foam trail behind a moving boat, pointing right (the boat's stern side). Flat colours. */
export function buildWake(): PixelGrid {
  const g = new PixelGrid(26, 9);
  g.anchorX = 0;
  g.anchorY = 4;
  for (let x = 0; x < 26; x++) {
    const spread = Math.round(x / 6);
    const material = x < 10 ? 'foam' : 'crest';
    if (x % 3 !== 2 || x < 8) {
      g.set(x, 4 - spread, material);
      g.set(x, 4 + spread, material);
    }
  }
  g.fillRect(0, 3, 5, 3, 'foam');
  return g;
}

/** Dock board on the jetty: two posts and a plank sign with a little boat painted on it. */
export function buildDockBoard(): PixelGrid {
  const g = new PixelGrid(18, 28);
  g.anchorX = 9;
  g.anchorY = 25;
  g.fillRect(3, 9, 2, 17, 'woodDark');
  g.fillRect(13, 9, 2, 17, 'woodDark');
  g.fillRect(1, 2, 16, 10, 'plank');
  g.fillRect(1, 2, 16, 1, 'plank+');
  // Boat icon: hull, mast and sail.
  g.fillPolygon([[4, 8], [14, 8], [12, 10], [6, 10]], 'hullRed');
  g.fillRect(9, 3, 1, 5, 'cloth2');
  g.fillPolygon([[10, 3], [10, 7], [13, 7]], 'cloth2');
  g.outline();
  g.bevel();
  return g;
}

/**
 * Status bubble over a boat, in the style of the "E" prompt: a tick when a trip has just
 * finished, a crate when the boat waits for depot space (GDD 7.9: 📦 over the boat).
 */
export function buildStatusBubble(kind: 'done' | 'wait'): PixelGrid {
  const g = new PixelGrid(11, 11);
  g.anchorX = 5;
  g.anchorY = 10;
  g.fillRect(1, 0, 9, 8, 'cabin');
  g.fillRect(4, 8, 3, 1, 'cabin');
  g.set(5, 9, 'cabin');
  if (kind === 'done') {
    const tick: Array<[number, number]> = [[3, 4], [4, 5], [5, 6], [6, 5], [7, 4], [8, 3]];
    for (const [x, y] of tick) {
      g.set(x, y, 'hullGreen');
      g.set(x, y - 1, 'hullGreen');
    }
  } else {
    g.fillRect(3, 2, 5, 4, 'deck');
    g.fillRect(3, 3, 5, 1, 'hullRed');
    g.set(5, 2, 'deck+');
  }
  g.outline();
  return g;
}
