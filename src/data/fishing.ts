/**
 * Fishing data. Values come from docs/game-design/03-fishing-and-fish.md (sections 5 and 13).
 * Change numbers here, never in the systems.
 */

export type Rarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';

/** Turkish rarity labels for the UI. Shape and colour coding come with the catch card art. */
export const RARITY_LABEL_TR: Readonly<Record<Rarity, string>> = {
  common: 'Yaygın',
  uncommon: 'Az bulunan',
  rare: 'Nadir',
  epic: 'Çok nadir',
  legendary: 'Efsanevi',
};

export interface SpeciesDef {
  readonly id: string;
  readonly nameEn: string;
  readonly nameTr: string;
  readonly rarity: Rarity;
  /** Base price in Coin, GDD 13.2. */
  readonly baseValue: number;
  /** Depot and boat hold space, GDD 13.2. */
  readonly units: number;
  /**
   * Relative weight in the zone 1 table, in percent. 0 for species that live only in other
   * zones; their weights are in data/seaRegions.ts.
   */
  readonly weight: number;
}

/** Zone 1 — Harbor Shallows. Weights sum to 100. */
export const ZONE_1_SPECIES: readonly SpeciesDef[] = [
  { id: 'anchovy', nameEn: 'Anchovy', nameTr: 'Hamsi', rarity: 'common', baseValue: 3, units: 1, weight: 30 },
  { id: 'sardine', nameEn: 'Sardine', nameTr: 'Sardalya', rarity: 'common', baseValue: 4, units: 1, weight: 30 },
  { id: 'horse-mackerel', nameEn: 'Horse Mackerel', nameTr: 'İstavrit', rarity: 'common', baseValue: 5, units: 1, weight: 25 },
  { id: 'red-mullet', nameEn: 'Red Mullet', nameTr: 'Barbunya', rarity: 'uncommon', baseValue: 12, units: 1, weight: 10 },
  { id: 'blue-crab', nameEn: 'Blue Crab', nameTr: 'Mavi Yengeç', rarity: 'uncommon', baseValue: 15, units: 1, weight: 4 },
  { id: 'golden-goby', nameEn: 'Golden Goby', nameTr: 'Altın Kaya Balığı', rarity: 'rare', baseValue: 40, units: 1, weight: 1 },
];

/**
 * The Old Gray is caught only with a rod, only in rain, and only as a rare roll on a
 * successful catch. It is never in the weighted table above.
 */
export const LEGENDARY_SPECIES: SpeciesDef = {
  id: 'old-gray',
  nameEn: 'The Old Gray',
  nameTr: 'Yaşlı Boz',
  rarity: 'legendary',
  baseValue: 1000,
  units: 1,
  weight: 0,
};
export const LEGENDARY_CHANCE_PER_SUCCESS = 0.002;

/**
 * Species found only beyond the harbor shallows, from the zone 2 (Coastal Reef) and zone 3
 * (Open Sea) tables in GDD 13.2. Horse Mackerel and Mackerel appear in more than one zone; each
 * species is defined once and the zone weights live in data/seaRegions.ts.
 */
export const OFFSHORE_SPECIES: readonly SpeciesDef[] = [
  { id: 'mackerel', nameEn: 'Mackerel', nameTr: 'Uskumru', rarity: 'common', baseValue: 8, units: 1, weight: 0 },
  { id: 'sea-bream', nameEn: 'Sea Bream', nameTr: 'Çipura', rarity: 'uncommon', baseValue: 18, units: 1, weight: 0 },
  { id: 'sea-bass', nameEn: 'Sea Bass', nameTr: 'Levrek', rarity: 'uncommon', baseValue: 22, units: 2, weight: 0 },
  { id: 'octopus', nameEn: 'Octopus', nameTr: 'Ahtapot', rarity: 'rare', baseValue: 55, units: 2, weight: 0 },
  { id: 'lobster', nameEn: 'Lobster', nameTr: 'Istakoz', rarity: 'rare', baseValue: 80, units: 2, weight: 0 },
  { id: 'moonscale-snapper', nameEn: 'Moonscale Snapper', nameTr: 'Ay Pullu Mercan', rarity: 'epic', baseValue: 200, units: 1, weight: 0 },
  { id: 'bonito', nameEn: 'Bonito', nameTr: 'Palamut', rarity: 'common', baseValue: 20, units: 2, weight: 0 },
  { id: 'bluefish', nameEn: 'Bluefish', nameTr: 'Lüfer', rarity: 'uncommon', baseValue: 35, units: 2, weight: 0 },
  { id: 'swordfish', nameEn: 'Swordfish', nameTr: 'Kılıç Balığı', rarity: 'rare', baseValue: 150, units: 4, weight: 0 },
  { id: 'bluefin-tuna', nameEn: 'Bluefin Tuna', nameTr: 'Orkinos', rarity: 'epic', baseValue: 400, units: 6, weight: 0 },
];

/**
 * Regional species (P15, GDD 21 §21.3): caught with a rod at the port piers, hidden coves and
 * offshore grounds of regions A–D, and the three regional legendaries. Weight 0 here: their
 * chances live in data/ext/fishingSpots.ts, their conditions in data/ext/species.ts.
 */
export const REGIONAL_SPECIES: readonly SpeciesDef[] = [
  // A — Last Harbor waters (night, seasonal and offshore extras).
  { id: 'garfish', nameEn: 'Garfish', nameTr: 'Zargana', rarity: 'common', baseValue: 6, units: 1, weight: 0 },
  { id: 'scorpionfish', nameEn: 'Scorpionfish', nameTr: 'İskorpit', rarity: 'uncommon', baseValue: 16, units: 1, weight: 0 },
  { id: 'conger', nameEn: 'Conger Eel', nameTr: 'Mığrı', rarity: 'rare', baseValue: 60, units: 2, weight: 0 },
  { id: 'cuttlefish', nameEn: 'Cuttlefish', nameTr: 'Mürekkep Balığı', rarity: 'uncommon', baseValue: 20, units: 1, weight: 0 },
  // B — Sandpiper Isle (sandy, warm).
  { id: 'sand-smelt', nameEn: 'Sand Smelt', nameTr: 'Gümüş Balığı', rarity: 'common', baseValue: 4, units: 1, weight: 0 },
  { id: 'sole', nameEn: 'Sole', nameTr: 'Dil Balığı', rarity: 'uncommon', baseValue: 24, units: 1, weight: 0 },
  { id: 'striped-bream', nameEn: 'Striped Bream', nameTr: 'Mırmır', rarity: 'common', baseValue: 9, units: 1, weight: 0 },
  { id: 'cockle', nameEn: 'Cockle', nameTr: 'Kum Midyesi', rarity: 'common', baseValue: 5, units: 1, weight: 0 },
  { id: 'parrotfish', nameEn: 'Parrotfish', nameTr: 'Papağan Balığı', rarity: 'rare', baseValue: 70, units: 1, weight: 0 },
  { id: 'sea-turtle-carp', nameEn: 'Pearl Grouper', nameTr: 'İnci Orfozu', rarity: 'epic', baseValue: 240, units: 2, weight: 0 },
  // C — Crowhead Rocks (cold, rocky).
  { id: 'cod', nameEn: 'Cod', nameTr: 'Morina', rarity: 'common', baseValue: 10, units: 1, weight: 0 },
  { id: 'pollock', nameEn: 'Pollock', nameTr: 'Kömür Balığı', rarity: 'common', baseValue: 8, units: 1, weight: 0 },
  { id: 'wolffish', nameEn: 'Wolffish', nameTr: 'Kurt Balığı', rarity: 'uncommon', baseValue: 28, units: 2, weight: 0 },
  { id: 'monkfish', nameEn: 'Monkfish', nameTr: 'Fener Balığı', rarity: 'rare', baseValue: 85, units: 2, weight: 0 },
  { id: 'spider-crab', nameEn: 'Spider Crab', nameTr: 'Örümcek Yengeç', rarity: 'uncommon', baseValue: 26, units: 1, weight: 0 },
  { id: 'halibut', nameEn: 'Halibut', nameTr: 'Kalkan', rarity: 'epic', baseValue: 260, units: 3, weight: 0 },
  // D — Saltmere estuary (brackish, wide sky).
  { id: 'grey-mullet', nameEn: 'Grey Mullet', nameTr: 'Kefal', rarity: 'common', baseValue: 6, units: 1, weight: 0 },
  { id: 'eel', nameEn: 'Eel', nameTr: 'Yılan Balığı', rarity: 'uncommon', baseValue: 22, units: 1, weight: 0 },
  { id: 'flounder', nameEn: 'Flounder', nameTr: 'Pisi Balığı', rarity: 'common', baseValue: 9, units: 1, weight: 0 },
  { id: 'shrimp', nameEn: 'Shrimp', nameTr: 'Karides', rarity: 'common', baseValue: 7, units: 1, weight: 0 },
  { id: 'sturgeon', nameEn: 'Sturgeon', nameTr: 'Mersin Balığı', rarity: 'epic', baseValue: 320, units: 4, weight: 0 },
  // Regional legendaries.
  { id: 'glass-ray', nameEn: 'The Glass Ray', nameTr: 'Cam Vatoz', rarity: 'legendary', baseValue: 1200, units: 2, weight: 0 },
  { id: 'iron-jaw', nameEn: 'Iron Jaw', nameTr: 'Demir Çene', rarity: 'legendary', baseValue: 1400, units: 3, weight: 0 },
  { id: 'salt-king', nameEn: 'The Salt King', nameTr: 'Tuz Kralı', rarity: 'legendary', baseValue: 1600, units: 4, weight: 0 },
];

/** Every species the game knows, for sprites and lookups. Depot and market list them in this order. */
export const ALL_SPECIES: readonly SpeciesDef[] = [...ZONE_1_SPECIES, ...OFFSHORE_SPECIES, LEGENDARY_SPECIES, ...REGIONAL_SPECIES];

/**
 * Species the player can own at harbor level 1: the zone 1 table and the Old Gray. Zones 2–3
 * open with harbor levels, so the depot and market screens are laid out for this set first.
 */
export const HARBOR_LEVEL_1_SPECIES: readonly SpeciesDef[] = [...ZONE_1_SPECIES, LEGENDARY_SPECIES];

/** Uncommon-or-better weights are multiplied on a perfect hook. */
export const PERFECT_MULTIPLIER = 1.5;
/** No species's chance may grow beyond this factor, so economy cannot be broken. */
export const MAX_RARITY_MULTIPLIER = 4;

export interface RodDef {
  readonly id: string;
  readonly nameTr: string;
  /** Bite wait, in ms, chosen uniformly from [min, max]. */
  readonly waitMinMs: number;
  readonly waitMaxMs: number;
  /** Hook window after the bite. Taps up to this time catch the fish. */
  readonly goodWindowMs: number;
}

/** The starting rod. Other rods (fiberglass, carbon) come with the rod upgrade phase. */
export const BAMBOO_ROD: RodDef = {
  id: 'bamboo',
  nameTr: 'Bambu Olta',
  waitMinMs: 2000,
  waitMaxMs: 5000,
  goodWindowMs: 900,
};

export const FISHING_TIMING = {
  /** Power bar period. The cast can be released at any time. */
  powerBarPeriodMs: 1000,
  /** A hook within this many ms of the bite is "perfect". */
  perfectWindowMs: 300,
  /** Time the reel animation plays before the result. */
  reelMs: 1500,
  /** How far in front of the player the bobber lands, in tiles. */
  castDistanceTiles: 1.2,
} as const;
