/**
 * Who has asked the game to stop, by reason (P11). Pure TypeScript.
 *
 * The game is paused while any reason is held: 'platform' (the GamePix Player's pause event, also
 * sent around every ad), and later others. It follows the same rule as WorldTime's pause reasons
 * (P10): the hidden-tab pause stays where it is, on WorldTime('hidden'); this controller adds the
 * platform reason on top and never lifts a reason it does not own.
 *
 * Calls are idempotent: GamePix may send `pause` twice in a row (SDK and Player); the second does
 * nothing, and listeners hear only real changes.
 */
/** 'orientation': a phone held upright (D-P15-18, core/orientationGate.ts). */
export type PauseReason = 'platform' | 'orientation';

export type PauseListener = (paused: boolean) => void;

export class PauseController {
  private readonly reasons = new Set<PauseReason>();
  private readonly listeners = new Set<PauseListener>();

  get isPaused(): boolean {
    return this.reasons.size > 0;
  }

  has(reason: PauseReason): boolean {
    return this.reasons.has(reason);
  }

  /** True when this call paused a running game. */
  pause(reason: PauseReason): boolean {
    if (this.reasons.has(reason)) return false;
    const was = this.isPaused;
    this.reasons.add(reason);
    if (!was) this.emit(true);
    return !was;
  }

  /** True when this call let the game run again. */
  resume(reason: PauseReason): boolean {
    if (!this.reasons.delete(reason)) return false;
    if (this.isPaused) return false;
    this.emit(false);
    return true;
  }

  onChange(listener: PauseListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(paused: boolean): void {
    for (const l of [...this.listeners]) l(paused);
  }
}
