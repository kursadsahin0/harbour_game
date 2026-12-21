import { isObj } from './ItemBag';

/**
 * Progressive tutorial (GDD 21 §21.20). A step shows only after the one before it, and is done by
 * a game signal, never by a timer. Steps already done stay done (saved).
 */
export type TutorialSignal =
  | 'moved'
  | 'atPier'
  | 'cast'
  | 'caught'
  | 'depotOpened'
  | 'sold'
  | 'talkedTobias'
  | 'boatBought'
  | 'boarded'
  | 'mapOpened'
  | 'dockedAway'
  | 'harborOpened';

export interface TutorialStep {
  readonly id: TutorialSignal;
  readonly tr: string;
  readonly en: string;
}

export const TUTORIAL_STEPS: readonly TutorialStep[] = [
  { id: 'moved', tr: 'Yürümek için WASD / ok tuşları ya da sol alttaki çubuğu kullan.', en: 'Walk with WASD / arrow keys, or the stick at the bottom left.' },
  { id: 'atPier', tr: 'İskelenin ucundaki balık noktasına yürü.', en: 'Walk to the fishing spot at the end of the pier.' },
  { id: 'cast', tr: 'Suya bakarken E’yi / olta düğmesini basılı tut, bırakınca atarsın.', en: 'Face the water, hold E / the rod button and release to cast.' },
  { id: 'caught', tr: 'Şamandıra batınca hemen E’ye bas ya da dokun! Güçlü balıklarda hızlı hızlı bas.', en: 'Press E or tap the moment the bobber dips! Press fast for strong fish.' },
  { id: 'depotOpened', tr: 'Rıhtımdaki depoya git ve E / etkileşim düğmesiyle aç.', en: 'Go to the depot on the quay and open it with E / the action button.' },
  { id: 'sold', tr: 'Tezgâhta bir balık sat.', en: 'Sell a fish at the stall.' },
  { id: 'talkedTobias', tr: 'Yaşlı Tobias’la konuş.', en: 'Talk to Old Tobias.' },
  { id: 'boatBought', tr: 'İskele panosundan ilk tekneni al.', en: 'Buy your first boat at the dock board.' },
  { id: 'boarded', tr: 'İskeledeki kaptan teknesine bin.', en: 'Board the captain boat at the pier.' },
  { id: 'mapOpened', tr: 'Deniz haritasını aç.', en: 'Open the sea map.' },
  // Building comes before another port: every other port needs port level 3, which needs buildings.
  { id: 'harborOpened', tr: 'Liman ekranından bir bina kur ya da yükselt.', en: 'Build or upgrade a building from the harbor screen.' },
  { id: 'dockedAway', tr: 'Başka bir limana yanaş.', en: 'Dock at another port.' },
];

export class Tutorial {
  private readonly done = new Set<TutorialSignal>();
  private off = false;
  private changes = 0;

  get version(): number {
    return this.changes;
  }

  get enabled(): boolean {
    return !this.off;
  }

  /** The step to show now, or null when finished or turned off. */
  get current(): TutorialStep | null {
    if (this.off) return null;
    return TUTORIAL_STEPS.find((s) => !this.done.has(s.id)) ?? null;
  }

  get progress(): { done: number; total: number } {
    return { done: TUTORIAL_STEPS.filter((s) => this.done.has(s.id)).length, total: TUTORIAL_STEPS.length };
  }

  /** A signal completes the current step only (progressive). Returns true when a step was done. */
  signal(id: TutorialSignal): boolean {
    const cur = this.current;
    if (!cur || cur.id !== id) return false;
    this.done.add(id);
    this.changes++;
    return true;
  }

  setEnabled(on: boolean): void {
    this.off = !on;
    this.changes++;
  }

  reset(): void {
    this.done.clear();
    this.off = false;
    this.changes++;
  }

  snapshot(): { done: TutorialSignal[]; off: boolean } {
    return { done: [...this.done], off: this.off };
  }

  restore(save: unknown): void {
    this.done.clear();
    if (isObj(save)) {
      if (Array.isArray(save.done)) for (const d of save.done) if (TUTORIAL_STEPS.some((s) => s.id === d)) this.done.add(d as TutorialSignal);
      this.off = save.off === true;
    }
    this.changes++;
  }
}
