import { SAVE_HARD_LIMIT_BYTES, SAVE_KEYS, type SaveData } from './SaveData';
import type { KeyValueStorage } from './LocalSaveAdapter';
import { parseSave, serializeSave, validateSaveShape, type ParseFailure } from './SaveSerializer';

/**
 * Loads and writes the one save (P11, GDD 13). Pure TypeScript over a KeyValueStorage.
 *
 * Load: the primary key, then the backup (`lastGood`). Each candidate is parsed, migrated on a
 * copy, shape-checked and then verified (the caller applies it to a throwaway world, so data the
 * game rules refuse is caught before the real game starts). Outcomes:
 * - `loaded`: from the primary or, if that was broken, from the backup;
 * - `empty`: no save, a new game;
 * - `corrupt`: nothing readable; a new game. The broken primary is copied once to the `corrupt`
 *   key, so a later write never destroys the only copy;
 * - `newer` / `migration-failed`: a save this build must not touch. The game starts fresh but
 *   writing is blocked for the whole session, so the stored save is never overwritten;
 * - `unavailable`: storage is blocked by the browser; the game runs without saving.
 *
 * Write: the data is checked, serialized and compared with the last write (no write when nothing
 * changed). The previous good primary is copied to the backup, then the primary is written with
 * one `setItem`, which either replaces the value or throws and leaves it as it was, and read back.
 * A failed write keeps the previous save. Writes never overlap: a save requested while one is
 * running is refused as `busy` (the autosave tries again).
 */
export type LoadOutcome =
  | { readonly status: 'loaded'; readonly data: SaveData; readonly source: 'primary' | 'backup'; readonly migratedFrom: number }
  | { readonly status: 'empty' }
  | { readonly status: 'corrupt'; readonly reason: ParseFailure | 'verify' }
  | { readonly status: 'newer'; readonly version: number | null }
  | { readonly status: 'migration-failed'; readonly version: number | null }
  | { readonly status: 'unavailable' };

export type SaveFailure = 'unavailable' | 'blocked' | 'busy' | 'invalid' | 'write-failed';

export type SaveResult =
  | { readonly ok: true; readonly written: boolean; readonly bytes: number; readonly overLimit: boolean }
  | { readonly ok: false; readonly reason: SaveFailure };

export interface SaveManagerOptions {
  /** Applies a parsed save to a throwaway world; throws when the game rules refuse it. */
  readonly verify?: (data: SaveData) => void;
  readonly log?: (message: string, error?: unknown) => void;
}

type Candidate =
  | { readonly ok: true; readonly data: SaveData; readonly from: number }
  | { readonly ok: false; readonly reason: ParseFailure | 'verify'; readonly version: number | null };

export class SaveManager {
  private blocked = false;
  private writing = false;
  private lastWritten: string | null = null;
  private loadOutcome: LoadOutcome | null = null;
  private readonly verify: (data: SaveData) => void;
  private readonly log: (message: string, error?: unknown) => void;

  constructor(
    private readonly storage: KeyValueStorage | null,
    options: SaveManagerOptions = {},
  ) {
    this.verify = options.verify ?? (() => {});
    this.log = options.log ?? (() => {});
  }

  /** False after a newer or unmigratable save was found, or without storage. */
  get canWrite(): boolean {
    return this.storage !== null && !this.blocked;
  }

  /** The result of the last load(), or null before it. */
  get lastLoad(): LoadOutcome | null {
    return this.loadOutcome;
  }

  load(): LoadOutcome {
    this.loadOutcome = this.readSaves();
    return this.loadOutcome;
  }

  /** Writes the save. Never throws. */
  save(data: SaveData): SaveResult {
    if (!this.storage) return { ok: false, reason: 'unavailable' };
    if (this.blocked) return { ok: false, reason: 'blocked' };
    if (this.writing) return { ok: false, reason: 'busy' };
    this.writing = true;
    try {
      let json: string;
      try {
        json = serializeSave(data);
      } catch (error) {
        this.log('save: could not serialize', error);
        return { ok: false, reason: 'invalid' };
      }
      const problem = validateSaveShape(JSON.parse(json) as Record<string, unknown>);
      if (problem !== null) {
        this.log(`save: refused, invalid field ${problem}`);
        return { ok: false, reason: 'invalid' };
      }
      const bytes = json.length;
      const overLimit = bytes > SAVE_HARD_LIMIT_BYTES;
      if (json === this.lastWritten) return { ok: true, written: false, bytes, overLimit };

      const previous = this.read(SAVE_KEYS.primary);
      if (previous !== null && previous !== json && this.isGood(previous)) {
        // Keep the last good save before replacing it. A failed backup write is not fatal: the
        // primary is still the old save until its own write succeeds.
        this.write(SAVE_KEYS.backup, previous);
      }
      if (!this.write(SAVE_KEYS.primary, json)) return { ok: false, reason: 'write-failed' };
      if (this.read(SAVE_KEYS.primary) !== json) {
        this.log('save: read-back did not match');
        if (previous !== null) this.write(SAVE_KEYS.primary, previous);
        return { ok: false, reason: 'write-failed' };
      }
      this.lastWritten = json;
      if (overLimit) this.log(`save: ${bytes} bytes, over the ${SAVE_HARD_LIMIT_BYTES} byte limit`);
      return { ok: true, written: true, bytes, overLimit };
    } finally {
      this.writing = false;
    }
  }

  private readSaves(): LoadOutcome {
    if (!this.storage) return { status: 'unavailable' };
    const primaryRaw = this.read(SAVE_KEYS.primary);
    const primary = this.candidate(primaryRaw);
    if (primary.ok) {
      this.lastWritten = primaryRaw;
      return { status: 'loaded', data: primary.data, source: 'primary', migratedFrom: primary.from };
    }
    // A save from a newer build, or one that cannot be migrated, is never replaced.
    if (primary.reason === 'newer' || primary.reason === 'migration') {
      this.blocked = true;
      return primary.reason === 'newer' ? { status: 'newer', version: primary.version } : { status: 'migration-failed', version: primary.version };
    }
    const backup = this.candidate(this.read(SAVE_KEYS.backup));
    if (primaryRaw !== null && primary.reason !== 'empty') this.keepCorrupt(primaryRaw);
    if (backup.ok) return { status: 'loaded', data: backup.data, source: 'backup', migratedFrom: backup.from };
    if (primary.reason === 'empty' && (!backup.ok && backup.reason === 'empty')) return { status: 'empty' };
    if (!backup.ok && (backup.reason === 'newer' || backup.reason === 'migration')) {
      this.blocked = true;
      return backup.reason === 'newer' ? { status: 'newer', version: backup.version } : { status: 'migration-failed', version: backup.version };
    }
    return { status: 'corrupt', reason: primary.reason === 'empty' ? (backup.ok ? 'empty' : backup.reason) : primary.reason };
  }

  private candidate(raw: string | null): Candidate {
    const parsed = parseSave(raw);
    if (!parsed.ok) return { ok: false, reason: parsed.reason, version: parsed.version };
    try {
      this.verify(parsed.data);
    } catch (error) {
      this.log('save: refused by the game rules', error);
      return { ok: false, reason: 'verify', version: parsed.data.schemaVersion };
    }
    return { ok: true, data: parsed.data, from: parsed.from };
  }

  private isGood(raw: string): boolean {
    return raw === this.lastWritten || parseSave(raw).ok;
  }

  private keepCorrupt(raw: string): void {
    if (this.read(SAVE_KEYS.corrupt) !== raw) this.write(SAVE_KEYS.corrupt, raw);
  }

  private read(key: string): string | null {
    try {
      return this.storage?.getItem(key) ?? null;
    } catch (error) {
      this.log(`save: could not read ${key}`, error);
      return null;
    }
  }

  private write(key: string, value: string): boolean {
    try {
      this.storage?.setItem(key, value);
      return true;
    } catch (error) {
      this.log(`save: could not write ${key}`, error);
      return false;
    }
  }
}
