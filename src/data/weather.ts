/**
 * Weather (GDD 11 §21.2, MVP): clear, cloudy, rain. The weather is set each morning at 06:00 and
 * lasts the whole day. Effects are data only; the systems read them from WeatherSystem.
 *
 * GDD 21.4: weather touches the fish table (rarity ×1.10, the Old Gray only in rain) and the stall
 * customer interval, nothing else. Fog and storm (and their zone effects) are Phase 2 (21.3).
 */
export type WeatherId = 'clear' | 'cloudy' | 'rain';

export interface WeatherVisual {
  /** Multiplied into the day/night tint (white = no change). */
  readonly tint: number;
  /** Rain particles and wet ground. */
  readonly rain: boolean;
  /** Drifting cloud shadows on the map (0 = none). */
  readonly cloudShadows: number;
}

export interface WeatherDef {
  readonly id: WeatherId;
  readonly nameTr: string;
  readonly nameEn: string;
  /** Short HUD label for small screens. */
  readonly shortTr: string;
  /** Chance per day (GDD 21.2). The three sum to 1. */
  readonly chance: number;
  /** Rarity multiplier on Uncommon+ fish weights, rod and boat (GDD 13.3: Yağmur ×1.10). */
  readonly rarityMultiplier: number;
  /** The legendary Old Gray can bite (GDD 13.4: only in rain, only on the rod). */
  readonly legendaryRoll: boolean;
  /**
   * Stall customer interval multiplier (GDD 21.2: rain +15%). Recorded from the GDD; not applied
   * yet: the stall in this build sells against a daily capacity, not a timed customer stream
   * (open decision D18, GDD 20: kept off by the P10.1 decision; capacities 80/135/215 unchanged).
   */
  readonly stallIntervalMultiplier: number;
  /** Zone effects. None in the MVP (fog/storm are Phase 2). */
  readonly regionEffects: Readonly<Record<string, never>>;
  readonly visual: WeatherVisual;
}

export const WEATHER: Readonly<Record<WeatherId, WeatherDef>> = {
  clear: {
    id: 'clear',
    nameTr: 'Açık',
    nameEn: 'Clear',
    shortTr: 'Açık',
    chance: 0.55,
    rarityMultiplier: 1,
    legendaryRoll: false,
    stallIntervalMultiplier: 1,
    regionEffects: {},
    visual: { tint: 0xffffff, rain: false, cloudShadows: 0 },
  },
  cloudy: {
    id: 'cloudy',
    nameTr: 'Bulutlu',
    nameEn: 'Cloudy',
    shortTr: 'Bulut',
    chance: 0.25,
    rarityMultiplier: 1,
    legendaryRoll: false,
    stallIntervalMultiplier: 1,
    regionEffects: {},
    visual: { tint: 0xe2e5ec, rain: false, cloudShadows: 3 },
  },
  rain: {
    id: 'rain',
    nameTr: 'Yağmurlu',
    nameEn: 'Rain',
    shortTr: 'Yağmur',
    chance: 0.2,
    rarityMultiplier: 1.1,
    legendaryRoll: true,
    stallIntervalMultiplier: 1.15,
    regionEffects: {},
    visual: { tint: 0xc6cdd8, rain: true, cloudShadows: 4 },
  },
};

/** Draw order for the weighted pick. */
export const WEATHER_ORDER: readonly WeatherId[] = ['clear', 'cloudy', 'rain'];

/** Rain particle density (GDD 17 §29.5: low quality halves particles). */
export const RAIN_EFFECT = {
  dropsPerSecond: { high: 90, low: 45 },
  lifespanMs: 700,
} as const;
