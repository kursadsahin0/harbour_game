/**
 * Harbor levels and reputation (★), from docs/game-design/10-quests-and-progression.md
 * (17.2–17.4) and 05-economy.md (7.1). Tuning v0.1: change numbers here, never in the systems.
 *
 * Reputation is never spent and never goes down (GDD 7.1, AC-20). It only decides the harbor
 * level, which unlocks boats, zones and buildings.
 */

export interface HarborLevelDef {
  readonly level: number;
  /** Cumulative reputation needed (GDD 17.3). */
  readonly stars: number;
}

/** MVP harbor levels (GDD 17.3). Level 5 is the end of the MVP. */
export const HARBOR_LEVELS: readonly HarborLevelDef[] = [
  { level: 1, stars: 0 },
  { level: 2, stars: 200 },
  { level: 3, stars: 600 },
  { level: 4, stars: 1500 },
  { level: 5, stars: 3500 },
];

export const MAX_HARBOR_LEVEL = HARBOR_LEVELS[HARBOR_LEVELS.length - 1].level;

/**
 * Reputation sources (GDD 17.2). Rates are "coins per star": 1 ★ for every N ₵.
 * The wholesaler gives none, on purpose (the easy way gives no progress). Quests give fixed
 * amounts from their own tables, which come with the quest system.
 */
export const REPUTATION_RATES = {
  /** Fish stall sales: 1 ★ / 10 ₵. */
  stallCoinsPerStar: 10,
  /** Order deliveries: 1 ★ / 5 ₵ (the order board, P09). */
  orderCoinsPerStar: 5,
  /** Building construction and upgrades: 1 ★ / 20 ₵ spent. Boats do not count. */
  constructionCoinsPerStar: 20,
} as const;

/**
 * GDD 17.3 unlocks that are not in the game yet, so the level-up card can name them honestly
 * as "later". Unlocks that exist (buildings, boats, zones) are read from their own data.
 */
export const LATER_UNLOCKS: Readonly<Record<number, readonly string[]>> = {
  1: [],
  2: ['Fiberglas olta', 'Ambar/Kürek yükseltmeleri'],
  3: ['Çırak/Usta çalışan adayları'],
  4: ['Karbon olta'],
  5: ['MVP sonu · Faz 2: Bölge 3 lisansı, Buzhane'],
};
