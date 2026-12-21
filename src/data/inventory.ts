/**
 * Depot data, from docs/game-design/09-inventory-and-upgrades.md (14) and
 * 07-harbor-construction.md. The inventory is the harbor's shared depot, measured in units.
 */

/**
 * Total depot capacity in units by warehouse level. Level 0 is the ready-built Dock Shed
 * (60 units). Levels 1–3 add the Warehouse (+150 / +400 / +900). Building the warehouse
 * belongs to the construction phase, so the game starts and stays at level 0 for now.
 */
export const DEPOT_CAPACITY_BY_LEVEL: readonly number[] = [60, 210, 460, 960];
export const STARTING_DEPOT_LEVEL = 0;

/** Fill bar colours: green below 70%, yellow below 90%, red from 90% (GDD 14.3). */
export const FILL_MID_RATIO = 0.7;
export const FILL_HIGH_RATIO = 0.9;
