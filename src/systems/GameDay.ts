/**
 * The game day id (GDD 02 §3.2: dailies renew and order slots refill each morning). Since P10 the
 * day advances at 06:00 through DailyCycle, driven by WorldTime; `advance()` stays for tests.
 * Systems that work by day take the id from here.
 */
export class GameDay {
  private current: number;
  private readonly listeners = new Set<(day: number) => void>();

  constructor(startDay = 1) {
    if (!Number.isInteger(startDay) || startDay < 1) {
      throw new Error(`The first day must be a whole number from 1, got ${startDay}`);
    }
    this.current = startDay;
  }

  get day(): number {
    return this.current;
  }

  /** The next morning. */
  advance(): number {
    this.current++;
    for (const l of [...this.listeners]) l(this.current);
    return this.current;
  }

  /** Sets the day from a save. Never goes back. */
  restore(day: number): void {
    if (Number.isInteger(day) && day > this.current) this.current = day;
  }

  onChange(listener: (day: number) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
}
