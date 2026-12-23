/** Scene keys in one place, so scenes do not hard-code each other's strings. */
export const SCENE_KEYS = {
  splash: 'splash',
  boot: 'boot',
  harbor: 'harbor',
  ui: 'ui',
} as const;

/** Keys for values shared between scenes through the game registry. */
export const REGISTRY_KEYS = {
  input: 'input',
  /** The P15 expansion (GDD 21). */
  ext: 'ext',
  /** () => where the captain is (journal wreck list). */
  extWhere: 'extWhere',
  /** Screen y of the tutorial hint's top edge while it shows (null: hidden). Messages sit above it. */
  hintTop: 'hintTop',
  fish: 'fish',
  economy: 'economy',
  market: 'market',
  boats: 'boats',
  expeditions: 'expeditions',
  reputation: 'reputation',
  construction: 'construction',
  progress: 'progress',
  /** The active PlacementSession, or null. */
  placement: 'placement',
  /** ScreenHitTest of the placement bar. */
  placementBar: 'placementBar',
  /** QuestHub: story, dailies, order board (P09). */
  quests: 'quests',
  /** WorldTime: day, clock, phase (P10). */
  time: 'time',
  /** WeatherSystem: the day's weather (P10). */
  weather: 'weather',
  /** GameServices: platform adapter, pause controller, save manager (P11). Set in main.ts. */
  services: 'services',
  /** AdService: rewarded-ad limits of the running game (P11). */
  ads: 'ads',
  /** SeaMapModel: what the sea map reads from the harbor scene (P13.6). */
  seaMap: 'seaMap',
} as const;
