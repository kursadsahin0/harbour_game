import { PixelGrid } from '../pixel/grid';

/**
 * Old Tobias (GDD 08: retired fisherman, the grandfather's friend, mentor): flat cap, white
 * beard, dark pea coat, a hand on a walking stick. Same size and light as the market seller.
 * Frame 1 lifts the free hand, for a greeting.
 */
export const TOBIAS_W = 16;
export const TOBIAS_H = 24;

export function buildTobias(frame: 0 | 1): PixelGrid {
  const g = new PixelGrid(TOBIAS_W, TOBIAS_H);
  g.anchorX = 8;
  g.anchorY = TOBIAS_H - 1;
  // Flat cap with a short peak.
  g.fillRect(4, 1, 8, 3, 'roof');
  g.fillRect(3, 3, 10, 1, 'roof-');
  // Face, grey sideburns, white beard.
  g.fillRect(5, 4, 6, 5, 'skin');
  g.fillRect(4, 4, 1, 4, 'fishGrey');
  g.fillRect(11, 4, 1, 4, 'fishGrey');
  g.set(6, 6, 'outline');
  g.set(9, 6, 'outline');
  g.fillRect(5, 8, 6, 3, 'cloth2');
  g.fillRect(6, 11, 4, 1, 'cloth2-');
  // Pea coat with a row of buttons; a little stooped.
  g.fillRect(4, 11, 8, 9, 'net');
  g.fillRect(7, 12, 1, 7, 'net-');
  g.set(8, 13, 'fishGold');
  g.set(8, 16, 'fishGold');
  // Left arm down to the stick.
  g.fillRect(2, 12, 2, 6, 'net');
  g.fillRect(2, 18, 2, 1, 'skin');
  g.fillRect(1, 14, 1, 9, 'woodDark');
  if (frame === 0) {
    g.fillRect(12, 12, 2, 6, 'net');
    g.fillRect(12, 18, 2, 1, 'skin');
  } else {
    g.fillRect(12, 8, 2, 5, 'net');
    g.fillRect(12, 6, 2, 2, 'skin');
  }
  // Trousers and boots.
  g.fillRect(5, 20, 2, 2, 'roof-');
  g.fillRect(9, 20, 2, 2, 'roof-');
  g.fillRect(5, 22, 2, 1, 'woodDark');
  g.fillRect(9, 22, 2, 1, 'woodDark');
  g.outline();
  g.bevel();
  return g;
}

/** Quest marker above Tobias: "!" a quest to take, "?" a finished quest to hand in. */
export function buildQuestMark(kind: 'offer' | 'done'): PixelGrid {
  const g = new PixelGrid(9, 13);
  g.anchorX = 4;
  g.anchorY = 12;
  const m = kind === 'offer' ? 'fishGold' : 'cloth2';
  if (kind === 'offer') {
    g.fillRect(3, 1, 3, 7, m);
    g.fillRect(3, 9, 3, 3, m);
  } else {
    g.fillRect(2, 1, 5, 2, m);
    g.fillRect(5, 3, 2, 2, m);
    g.fillRect(3, 5, 3, 2, m);
    g.fillRect(3, 7, 2, 1, m);
    g.fillRect(3, 9, 3, 3, m);
  }
  g.outline();
  return g;
}

/** A villager's clothes and features (data/ext/npcs.ts), palette materials only. */
export interface VillagerLook {
  readonly hat: 'cap' | 'scarf' | 'beanie' | 'tricorn' | 'none';
  readonly hair: string;
  readonly coat: string;
  readonly legs: string;
  readonly beard: boolean;
  readonly apron: boolean;
}

/**
 * The P15 townsfolk (GDD 21 §21.5): Tobias's build, own clothes. Frames 0/1 swing the arms for
 * walking; frame 2 lifts a hand to greet.
 */
export function buildVillager(look: VillagerLook, frame: 0 | 1 | 2): PixelGrid {
  const g = new PixelGrid(TOBIAS_W, TOBIAS_H);
  g.anchorX = 8;
  g.anchorY = TOBIAS_H - 1;
  // Head and hair.
  g.fillRect(5, 3, 6, 6, 'skin');
  g.fillRect(4, 2, 8, 2, look.hair);
  g.fillRect(4, 4, 1, 3, look.hair);
  g.fillRect(11, 4, 1, 3, look.hair);
  g.set(6, 6, 'outline');
  g.set(9, 6, 'outline');
  switch (look.hat) {
    case 'cap':
      g.fillRect(4, 1, 8, 2, 'roof');
      g.fillRect(3, 3, 10, 1, 'roof-');
      break;
    case 'scarf':
      g.fillRect(4, 1, 8, 2, look.coat === 'coral' ? 'cloth2' : 'cloth');
      g.fillRect(3, 3, 2, 4, look.coat === 'coral' ? 'cloth2' : 'cloth');
      break;
    case 'beanie':
      g.fillRect(4, 0, 8, 3, 'hullRed');
      g.set(8, 0, 'cloth2');
      break;
    case 'tricorn':
      g.fillRect(3, 1, 10, 2, 'woodDark');
      g.fillRect(5, 0, 6, 1, 'woodDark');
      g.set(8, 1, 'fishGold');
      break;
    default:
      break;
  }
  if (look.beard) g.fillRect(5, 8, 6, 2, look.hair);
  // Body.
  g.fillRect(4, 10, 8, 10, look.coat);
  g.fillRect(7, 11, 1, 8, `${look.coat}-`);
  if (look.apron) g.fillRect(5, 13, 6, 7, 'cloth2');
  // Arms.
  const swing = frame === 1 ? 1 : 0;
  g.fillRect(2, 11 + swing, 2, 6, look.coat);
  g.fillRect(2, 17 + swing, 2, 1, 'skin');
  if (frame === 2) {
    g.fillRect(12, 7, 2, 5, look.coat);
    g.fillRect(12, 5, 2, 2, 'skin');
  } else {
    g.fillRect(12, 11 + (1 - swing), 2, 6, look.coat);
    g.fillRect(12, 17 + (1 - swing), 2, 1, 'skin');
  }
  // Legs and boots; walking frames step.
  const step = frame === 1 ? 1 : 0;
  g.fillRect(5, 20, 2, 2 - step, look.legs);
  g.fillRect(9, 20, 2, 2 - (1 - step) * (frame === 0 ? 0 : 1), look.legs);
  g.fillRect(5, 22 - step, 2, 1, 'woodDark');
  g.fillRect(9, 22, 2, 1, 'woodDark');
  g.outline();
  g.bevel();
  return g;
}
