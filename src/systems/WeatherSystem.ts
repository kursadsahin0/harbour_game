import { WEATHER, WEATHER_ORDER, type WeatherDef, type WeatherId } from '../data/weather';
import { DAY_START_MINUTE } from '../data/time';
import { seededRng } from '../utils/rng';

/**
 * The day's weather (GDD 11 §21.2). Pure TypeScript.
 *
 * The weather is picked at 06:00 and lasts until the next 06:00. The pick for a day depends only
 * on the world seed and the day number, so it is repeatable in tests and needs no RNG state in a
 * save: the seed is enough. Asking again for the same day never re-rolls.
 *
 * Systems read the current weather from here (fishing and boat catches read it at the moment of
 * the roll); a change never touches catches already made.
 */
export interface GameMoment {
  readonly day: number;
  /** Game minute of the day (06:00 = 360). */
  readonly minute: number;
}

export interface WeatherState {
  readonly id: WeatherId;
  readonly day: number;
  readonly startsAt: GameMoment;
  readonly endsAt: GameMoment;
}

export interface WeatherSave {
  readonly v: 1;
  readonly seed: number;
  readonly state: WeatherState | null;
}

export type WeatherListener = (now: WeatherState, before: WeatherState | null) => void;

/** Weighted pick from a roll in [0, 1): clear 55%, cloudy 25%, rain 20%. */
export function pickWeather(roll: number): WeatherId {
  let left = Math.min(Math.max(roll, 0), 0.999999999);
  for (const id of WEATHER_ORDER) {
    left -= WEATHER[id].chance;
    if (left < 0) return id;
  }
  return WEATHER_ORDER[WEATHER_ORDER.length - 1];
}

/** The repeatable roll for one day of one world. */
export function weatherRoll(seed: number, day: number): number {
  return seededRng((seed ^ Math.imul(day, 0x9e3779b1)) >>> 0)();
}

export class WeatherSystem {
  private state: WeatherState | null = null;
  private readonly listeners = new Set<WeatherListener>();

  constructor(readonly seed: number) {
    if (!Number.isFinite(seed)) throw new Error(`Weather seed must be a number, got ${seed}`);
  }

  get current(): WeatherDef {
    return WEATHER[this.state?.id ?? 'clear'];
  }

  get currentState(): WeatherState | null {
    return this.state;
  }

  get isRaining(): boolean {
    return this.current.visual.rain;
  }

  /** Sets the weather for a new morning. The same day again returns the same state, unchanged. */
  startDay(day: number): WeatherState {
    if (this.state && this.state.day === day) return this.state;
    return this.set(pickWeather(weatherRoll(this.seed, day)), day);
  }

  /**
   * Loads the saved day's weather (P11). Silent: listeners do not hear it, as nothing changed in
   * the world. Throws for an unknown weather id or a bad day.
   */
  restoreState(state: WeatherState | null): void {
    if (state !== null && (!(state.id in WEATHER) || !Number.isInteger(state.day) || state.day < 1)) {
      throw new Error('Saved weather is invalid');
    }
    this.state = state === null ? null : this.makeState(state.id, state.day);
  }

  /** Dev-only override for the current day (browser checks). */
  force(id: WeatherId): WeatherState {
    return this.set(id, this.state?.day ?? 1);
  }

  onChange(listener: WeatherListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  serialize(): WeatherSave {
    return { v: 1, seed: this.seed, state: this.state };
  }

  private makeState(id: WeatherId, day: number): WeatherState {
    return { id, day, startsAt: { day, minute: DAY_START_MINUTE }, endsAt: { day: day + 1, minute: DAY_START_MINUTE } };
  }

  private set(id: WeatherId, day: number): WeatherState {
    const before = this.state;
    const next = this.makeState(id, day);
    this.state = next;
    for (const l of [...this.listeners]) l(next, before);
    return next;
  }
}
