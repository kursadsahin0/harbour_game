/**
 * When to autosave (GDD 13 §23.3, P11). Pure TypeScript; time is injected (real ms).
 *
 * - Important actions (a purchase, a building started or finished, a reward claimed, an order
 *   delivered, a level-up, a new day or night) ask for a save. They are debounced: at most one save
 *   every 10 s; a request inside that window is written when the window ends.
 * - Periodic: every 60 s a save is attempted; the save manager skips the write when nothing changed.
 * - Urgent (tab hidden, page hide, platform pause): written at once, whatever the debounce.
 *
 * The scheduler only decides; the caller captures and writes. `beforeunload` alone is not relied on:
 * hiding the tab and pausing already write, and the periodic save bounds the loss to about 60 s
 * (AC-27).
 */
export const AUTOSAVE = {
  minIntervalMs: 10_000,
  periodicMs: 60_000,
} as const;

export class AutoSaveScheduler {
  private lastSave: number;
  private pendingSince: number | null = null;

  constructor(
    private readonly now: () => number,
    private readonly rules: { readonly minIntervalMs: number; readonly periodicMs: number } = AUTOSAVE,
  ) {
    this.lastSave = now();
  }

  /** An important action happened. */
  request(): void {
    if (this.pendingSince === null) this.pendingSince = this.now();
  }

  get hasPending(): boolean {
    return this.pendingSince !== null;
  }

  /** True when a save should be written now (call once per frame). */
  due(): boolean {
    const now = this.now();
    if (this.pendingSince !== null && now - this.lastSave >= this.rules.minIntervalMs) return true;
    return now - this.lastSave >= this.rules.periodicMs;
  }

  /** A save was written (or found unchanged). */
  saved(): void {
    this.lastSave = this.now();
    this.pendingSince = null;
  }

  /** A save failed (busy storage): keep the request and try again after the debounce window. */
  failed(): void {
    this.lastSave = this.now();
    if (this.pendingSince === null) this.pendingSince = this.now();
  }
}
