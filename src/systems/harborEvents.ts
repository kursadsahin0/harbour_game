/**
 * Game-wide events for the harbor screen, plot placement and level-ups. The harbor scene owns
 * the mode (movement lock, touch controls); the UI scene draws the screens.
 */
export const HARBOR_EVENTS = {
  /** The HUD badge asks to open (or close) the harbor screen. */
  request: 'harbor:request',
  open: 'harbor:open',
  close: 'harbor:close',
  /** The harbor screen asks to pick a plot for a building: payload BuildingId. */
  placeRequest: 'harbor:place-request',
  /** Placement mode is on: payload BuildingId. */
  placeStart: 'harbor:place-start',
  /** Placement ended: payload { built: boolean }. */
  placeEnd: 'harbor:place-end',
  /** The harbor level went up: payload { from, to }. */
  levelUp: 'harbor:level-up',
  levelUpClosed: 'harbor:level-up-closed',
} as const;

/** The quest panel (P09): Q or the HUD tracker asks; the harbor scene decides and locks movement. */
export const QUEST_EVENTS = {
  request: 'quests:request',
  open: 'quests:open',
  close: 'quests:close',
} as const;

/**
 * The sea map (P13.6): M or the HUD map button asks; the harbor scene decides and locks movement
 * (the boat stops). `travel` carries a RegionId: the scene re-checks access and starts the trip.
 */
export const MAP_EVENTS = {
  request: 'map:request',
  open: 'map:open',
  close: 'map:close',
  travel: 'map:travel',
} as const;

/** 'quests' is the quest panel, 'map' the sea map; Tobias and the order board are interaction screens. */
export type HarborMode = 'none' | 'screen' | 'placement' | 'quests' | 'map' | 'ext';

/**
 * The P15 screens (GDD 21): dialogue, journal, shipyard, trade, office, workshop, processing.
 * `request` carries { screen, arg }; the scene answers with `open` (same payload) or ignores it.
 */
export const EXT_EVENTS = {
  request: 'ext:request',
  open: 'ext:open',
  close: 'ext:close',
} as const;

export type ExtScreenId = 'dialogue' | 'journal' | 'shipyard' | 'trade' | 'office' | 'workshop' | 'plant';

export interface ExtRequest {
  readonly screen: ExtScreenId;
  readonly arg: string | null;
}

export interface PlaceEnd {
  readonly built: boolean;
}

export interface LevelUpPayload {
  readonly from: number;
  readonly to: number;
}

/** Hit test the UI scene sets for its placement bar, so map taps under it are ignored. */
export interface ScreenHitTest {
  contains(x: number, y: number): boolean;
}
