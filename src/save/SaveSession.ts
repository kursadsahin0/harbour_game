import type { AutoSaveScheduler } from './AutoSaveScheduler';
import type { SaveData } from './SaveData';
import type { SaveManager, SaveResult } from './SaveManager';

/**
 * The running game's link to the save (P11): asks the scheduler when, captures, writes. Pure
 * TypeScript. A failed capture or write is logged and never stops the game; the scheduler then
 * tries again.
 */
export class SaveSession {
  private lastResult: SaveResult | null = null;

  constructor(
    private readonly manager: Pick<SaveManager, 'save' | 'canWrite'>,
    private readonly scheduler: AutoSaveScheduler,
    private readonly capture: () => SaveData,
    private readonly log: (message: string, error?: unknown) => void = () => {},
  ) {}

  get canWrite(): boolean {
    return this.manager.canWrite;
  }

  get last(): SaveResult | null {
    return this.lastResult;
  }

  /** An important action: save soon (debounced). */
  request(): void {
    if (this.manager.canWrite) this.scheduler.request();
  }

  /** Once per frame: writes when the scheduler says it is time. */
  tick(): void {
    if (this.manager.canWrite && this.scheduler.due()) this.flush();
  }

  /** Writes now (tab hidden, page hide, platform pause). */
  flush(): SaveResult {
    if (!this.manager.canWrite) {
      this.lastResult = { ok: false, reason: 'blocked' };
      return this.lastResult;
    }
    let data: SaveData;
    try {
      data = this.capture();
    } catch (error) {
      this.log('save: capture failed', error);
      this.scheduler.failed();
      this.lastResult = { ok: false, reason: 'invalid' };
      return this.lastResult;
    }
    const result = this.manager.save(data);
    if (result.ok) this.scheduler.saved();
    else this.scheduler.failed();
    this.lastResult = result;
    return result;
  }
}
