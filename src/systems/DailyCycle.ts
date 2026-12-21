import type { Rng } from './fishRoll';
import type { GameDay } from './GameDay';
import type { GameEventBus } from './gameEvents';
import type { WeatherSystem } from './WeatherSystem';
import type { WorldTime } from './WorldTime';

/**
 * The day's two transitions, each one controlled step (GDD 02 §3.2). Pure TypeScript.
 *
 * Morning (06:00), in this order:
 *   1. the new game day (GameDay),
 *   2. the day's weather,
 *   3. market demand reset and the new Fish of the Day,
 *   4. the quest refresh: new dailies (fresh progress, 1 easy / 1 medium / 1 hard), expired orders
 *      dropped and empty order slots filled,
 *   5. `day-started` and `weather-changed` on the central event bus.
 * Night (22:00): trips at sea and the building site finish at once (GDD 3.2, 6.2, 9: "gece
 * geçişinde anında tamamlanır"). This runs the shared clock forward to the last due time, so the
 * trips and the site complete through their normal code, with the same results (GDD 17 rule 4,
 * AC-12). Then `night-started` on the bus.
 *
 * Each transition carries its day number as its id and runs once: a second call for the same day
 * changes nothing and pays nothing. Coins, stars, the depot, boats and buildings are never reset.
 */
export interface DailyCycleDeps {
  readonly time: WorldTime;
  readonly day: GameDay;
  readonly weather: WeatherSystem;
  readonly market: { startNewDay(rng: Rng): void };
  /** Dailies and the order board (QuestHub.update). */
  readonly quests: { update(): void };
  readonly bus: GameEventBus;
  /** Game times (clock ms) of work still running: trips at sea or unloading, the building site. */
  readonly pendingDueTimes: () => readonly number[];
  /** Boats that waited for storage overnight try to unload again (ExpeditionSystem.recheckWaiting). */
  readonly recheckWaiting?: () => void;
  readonly rng: Rng;
}

export interface DailyCycleSave {
  readonly v: 1;
  /** Ids of the last transitions done: the morning of this day, the night of this day. */
  readonly lastMorning: number;
  readonly lastNight: number;
}

export class DailyCycle {
  private lastMorning = 0;
  private lastNight = 0;
  private readonly offs: Array<() => void> = [];

  constructor(private readonly deps: DailyCycleDeps) {
    this.offs.push(
      deps.time.onMorning((day) => this.morning(day)),
      deps.time.onNight((day) => this.night(day)),
    );
  }

  /** The first morning of the session (day 1 at 06:00, or the loaded day). */
  begin(): void {
    this.morning(this.deps.time.day);
  }

  get lastMorningDay(): number {
    return this.lastMorning;
  }

  get lastNightDay(): number {
    return this.lastNight;
  }

  /** The 06:00 work for `day`. False when that morning was already done. */
  morning(day: number): boolean {
    if (!Number.isInteger(day) || day <= this.lastMorning) return false;
    this.lastMorning = day;
    const { deps } = this;
    while (deps.day.day < day) deps.day.advance();
    const before = deps.weather.currentState;
    const weather = deps.weather.startDay(day);
    deps.market.startNewDay(deps.rng);
    deps.quests.update();
    deps.recheckWaiting?.();
    deps.bus.emit({ type: 'day-started', key: `day:${day}`, day });
    deps.bus.emit({ type: 'weather-changed', key: `weather:${day}`, day, weatherId: weather.id, previousId: before?.id ?? null });
    return true;
  }

  /** The 22:00 work for `day`. False when that night was already done. */
  night(day: number): boolean {
    if (!Number.isInteger(day) || day <= this.lastNight) return false;
    this.lastNight = day;
    const clock = this.deps.time.clock;
    const now = clock.now();
    const due = this.deps.pendingDueTimes().filter((t) => Number.isFinite(t));
    const latest = Math.max(now, ...due);
    if (latest > now) clock.advance(latest - now);
    this.deps.bus.emit({ type: 'night-started', key: `night:${day}`, day, finishedWork: due.length });
    return true;
  }

  serialize(): DailyCycleSave {
    return { v: 1, lastMorning: this.lastMorning, lastNight: this.lastNight };
  }

  /**
   * Loads the last transitions done (P11), before begin(): the loaded day's morning then does not
   * run again (no second weather roll, no new Fish of the Day, no second demand reset).
   */
  restore(save: Pick<DailyCycleSave, 'lastMorning' | 'lastNight'>): void {
    const ok = (n: number): boolean => Number.isInteger(n) && n >= 0;
    if (!ok(save.lastMorning) || !ok(save.lastNight)) throw new Error('Saved day transitions are invalid');
    this.lastMorning = Math.max(this.lastMorning, save.lastMorning);
    this.lastNight = Math.max(this.lastNight, save.lastNight);
  }

  dispose(): void {
    for (const off of this.offs) off();
    this.offs.length = 0;
  }
}
