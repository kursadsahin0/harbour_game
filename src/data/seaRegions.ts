import { ZONE_1_SPECIES } from './fishing';

/**
 * Fishing zones, from docs/game-design/11-world-weather-time.md (18.4), 03-fishing-and-fish.md
 * (13.2) and 05-economy.md (7.3). Zones 4–5 are Phase 2–3 and are not listed.
 *
 * The rod and the boats draw from the same zone table (GDD 2, rule 4). Zone 1's weights are the
 * ones on its species in data/fishing.ts, so they are written down once.
 */
export type RegionId = 'z1' | 'z2' | 'z3';

export interface RegionCatch {
  readonly speciesId: string;
  /** Relative weight in percent. Each zone's weights sum to 100. */
  readonly weight: number;
}

export interface SeaRegionDef {
  readonly id: RegionId;
  readonly short: string;
  readonly nameTr: string;
  readonly nameEn: string;
  readonly unlockHarborLevel: number;
  /**
   * One-off license, ₵. `null` when the zone needs no license. Zone 3 needs one, but the GDD
   * gives no price yet, so `licensePrice` is null and `needsLicense` is true.
   */
  readonly needsLicense: boolean;
  readonly licensePrice: number | null;
  /** False for zones held back for a later phase: shown on the map, never opened in the MVP. */
  readonly inMvp: boolean;
  readonly noteTr: string;
  readonly table: readonly RegionCatch[];
}

export const SEA_REGIONS: Readonly<Record<RegionId, SeaRegionDef>> = {
  z1: {
    id: 'z1',
    short: 'B1',
    nameTr: 'Liman Sığlığı',
    nameEn: 'Harbor Shallows',
    unlockHarborLevel: 1,
    needsLicense: false,
    licensePrice: null,
    inMvp: true,
    noteTr: 'Balık sürüsü olayları',
    table: ZONE_1_SPECIES.map((s) => ({ speciesId: s.id, weight: s.weight })),
  },
  z2: {
    id: 'z2',
    short: 'B2',
    nameTr: 'Kıyı Resifi',
    nameEn: 'Coastal Reef',
    unlockHarborLevel: 3,
    needsLicense: true,
    licensePrice: 600,
    inMvp: true,
    noteTr: 'Çok nadir: Ay Pullu Mercan',
    table: [
      { speciesId: 'mackerel', weight: 35 },
      { speciesId: 'horse-mackerel', weight: 10 },
      { speciesId: 'sea-bream', weight: 25 },
      { speciesId: 'sea-bass', weight: 18 },
      { speciesId: 'octopus', weight: 7 },
      { speciesId: 'lobster', weight: 4 },
      { speciesId: 'moonscale-snapper', weight: 1 },
    ],
  },
  z3: {
    id: 'z3',
    short: 'B3',
    nameTr: 'Açık Deniz',
    nameEn: 'Open Sea',
    unlockHarborLevel: 5,
    needsLicense: true,
    licensePrice: null,
    inMvp: false,
    noteTr: 'Fırtınada kapanır · Faz 2',
    table: [
      { speciesId: 'bonito', weight: 40 },
      { speciesId: 'bluefish', weight: 30 },
      { speciesId: 'mackerel', weight: 16 },
      { speciesId: 'swordfish', weight: 10 },
      { speciesId: 'bluefin-tuna', weight: 4 },
    ],
  },
};

export const REGION_ORDER: readonly RegionId[] = ['z1', 'z2', 'z3'];
