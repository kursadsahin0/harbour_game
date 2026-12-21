/**
 * The storage the save system writes to: browser localStorage (P11). GamePix syncs localStorage
 * with its Player automatically when its SDK is loaded first; outside GamePix it is the browser's
 * own storage. IndexedDB is not used (GamePix does not sync it).
 *
 * Only `getItem`/`setItem`/`removeItem` on fixed, known keys: GamePix's synced data is not seen by
 * `length`, `key(i)` or property access, so this adapter offers nothing that lists keys.
 */
export interface KeyValueStorage {
  getItem(key: string): string | null;
  /** Throws when the write fails (quota, private mode, blocked storage). */
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/**
 * The page's localStorage, or null when the browser blocks it (some private modes and sandboxed
 * iframes throw on access). The game then runs without saving instead of crashing.
 */
export function browserLocalStorage(global: { localStorage?: KeyValueStorage } | undefined): KeyValueStorage | null {
  try {
    const storage = global?.localStorage;
    if (!storage) return null;
    // Touching a known key is enough to see whether access throws; nothing is written.
    storage.getItem('last-harbor.save');
    return storage;
  } catch {
    return null;
  }
}

/** In-memory storage with the same contract, for tests and as a stand-in. */
export class MemoryStorage implements KeyValueStorage {
  readonly items = new Map<string, string>();

  getItem(key: string): string | null {
    return this.items.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.items.set(key, String(value));
  }

  removeItem(key: string): void {
    this.items.delete(key);
  }
}
