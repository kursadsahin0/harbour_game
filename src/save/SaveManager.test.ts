import { describe, expect, it } from 'vitest';
import { createGameWorld } from '../systems/GameWorld';
import { MemoryStorage, type KeyValueStorage } from './LocalSaveAdapter';
import { SAVE_KEYS, SAVE_SCHEMA_VERSION, type SaveData } from './SaveData';
import { SaveManager } from './SaveManager';
import { parseSave, serializeSave } from './SaveSerializer';
import { capture, newWorld, playedWorld } from './saveTestKit';

const verify = (data: SaveData): void => createGameWorld({ save: data }).dispose();

function manager(storage: KeyValueStorage | null = new MemoryStorage()): SaveManager {
  return new SaveManager(storage, { verify });
}

const fresh = (): SaveData => capture(newWorld());
const played = (): SaveData => capture(playedWorld().world);

/** Storage whose writes can be made to fail. */
class FlakyStorage extends MemoryStorage {
  failWrites = false;
  override setItem(key: string, value: string): void {
    if (this.failWrites) throw new Error('QuotaExceededError');
    super.setItem(key, value);
  }
}

describe('SaveManager: new, load, update', () => {
  it('starts empty, then creates a save that loads back', () => {
    const storage = new MemoryStorage();
    const m = manager(storage);
    expect(m.load()).toEqual({ status: 'empty' });
    const data = played();
    expect(m.save(data)).toMatchObject({ ok: true, written: true });
    expect(storage.getItem(SAVE_KEYS.primary)).toBe(serializeSave(data));
    const loaded = manager(storage).load();
    expect(loaded).toMatchObject({ status: 'loaded', source: 'primary', migratedFrom: SAVE_SCHEMA_VERSION });
    expect(loaded.status === 'loaded' && loaded.data).toEqual(data);
  });

  it('updates the save and keeps the previous one as lastGood', () => {
    const storage = new MemoryStorage();
    const m = manager(storage);
    const first = fresh();
    const second = played();
    m.save(first);
    m.save(second);
    expect(storage.getItem(SAVE_KEYS.primary)).toBe(serializeSave(second));
    expect(storage.getItem(SAVE_KEYS.backup)).toBe(serializeSave(first));
  });

  it('skips the write when nothing changed', () => {
    const m = manager();
    const data = played();
    expect(m.save(data)).toMatchObject({ ok: true, written: true });
    expect(m.save(data)).toMatchObject({ ok: true, written: false });
  });

  it('uses only the fixed keys', () => {
    const storage = new MemoryStorage();
    const m = manager(storage);
    m.save(fresh());
    m.save(played());
    expect([...storage.items.keys()].sort()).toEqual([SAVE_KEYS.backup, SAVE_KEYS.primary].sort());
  });
});

describe('SaveManager: broken saves never crash the game', () => {
  it('broken JSON: falls back to the backup and keeps the broken copy', () => {
    const storage = new MemoryStorage();
    const good = played();
    storage.setItem(SAVE_KEYS.backup, serializeSave(good));
    storage.setItem(SAVE_KEYS.primary, '{"schemaVersion":1,"coins":');
    const loaded = manager(storage).load();
    expect(loaded).toMatchObject({ status: 'loaded', source: 'backup' });
    expect(storage.getItem(SAVE_KEYS.corrupt)).toBe('{"schemaVersion":1,"coins":');
  });

  it('broken JSON and no backup: a new game, writes allowed, broken copy kept', () => {
    const storage = new MemoryStorage();
    storage.setItem(SAVE_KEYS.primary, 'not json');
    const m = manager(storage);
    expect(m.load()).toEqual({ status: 'corrupt', reason: 'json' });
    expect(m.canWrite).toBe(true);
    expect(storage.getItem(SAVE_KEYS.corrupt)).toBe('not json');
    m.save(fresh());
    // The broken primary is not copied over the backup slot.
    expect(storage.getItem(SAVE_KEYS.backup)).toBeNull();
  });

  it('a missing field is refused', () => {
    const data = JSON.parse(serializeSave(played())) as Record<string, unknown>;
    delete data.fleet;
    expect(parseSave(JSON.stringify(data))).toMatchObject({ ok: false, reason: 'invalid', detail: 'fleet' });
  });

  it.each([[-5], [12.5], ['100'], [Number.MAX_SAFE_INTEGER + 2], [null]])('coins %s are refused', (coins) => {
    const data = JSON.parse(serializeSave(played())) as Record<string, unknown>;
    data.coins = coins;
    expect(parseSave(JSON.stringify(data))).toMatchObject({ ok: false, reason: 'invalid', detail: 'coins' });
  });

  it('a bad depot count is refused by the shape check', () => {
    const data = JSON.parse(serializeSave(played())) as { depot: Record<string, unknown> };
    data.depot.anchovy = -3;
    expect(parseSave(JSON.stringify(data))).toMatchObject({ ok: false, reason: 'invalid', detail: 'depot' });
  });

  it('an impossible depot (unknown species, over capacity) is refused by the game rules', () => {
    for (const edit of [(d: Record<string, number>) => (d.kraken = 1), (d: Record<string, number>) => (d.anchovy = 5000)]) {
      const storage = new MemoryStorage();
      const data = JSON.parse(serializeSave(played())) as { depot: Record<string, number> };
      edit(data.depot);
      storage.setItem(SAVE_KEYS.primary, JSON.stringify(data));
      expect(manager(storage).load()).toEqual({ status: 'corrupt', reason: 'verify' });
    }
  });

  it('a bad quest status is refused', () => {
    const data = JSON.parse(serializeSave(played())) as { quests: { story: { quests: Array<{ status: string }> } } };
    data.quests.story.quests[0].status = 'won';
    expect(parseSave(JSON.stringify(data))).toMatchObject({ ok: false, reason: 'invalid', detail: 'quests.story.quests' });
  });
});

describe('SaveManager: versions', () => {
  it('a save from a newer version is not loaded and never overwritten', () => {
    const storage = new MemoryStorage();
    const newer = JSON.stringify({ ...JSON.parse(serializeSave(played())), schemaVersion: SAVE_SCHEMA_VERSION + 1 });
    storage.setItem(SAVE_KEYS.primary, newer);
    const m = manager(storage);
    expect(m.load()).toEqual({ status: 'newer', version: SAVE_SCHEMA_VERSION + 1 });
    expect(m.canWrite).toBe(false);
    expect(m.save(fresh())).toEqual({ ok: false, reason: 'blocked' });
    expect(storage.getItem(SAVE_KEYS.primary)).toBe(newer);
  });

  it('a save without a version is treated as unreadable', () => {
    const storage = new MemoryStorage();
    const data = JSON.parse(serializeSave(played())) as Record<string, unknown>;
    delete data.schemaVersion;
    storage.setItem(SAVE_KEYS.primary, JSON.stringify(data));
    expect(manager(storage).load()).toEqual({ status: 'corrupt', reason: 'no-version' });
  });
});

describe('SaveManager: writes', () => {
  it('a failed write keeps the previous save', () => {
    const storage = new FlakyStorage();
    const m = manager(storage);
    const first = fresh();
    m.save(first);
    storage.failWrites = true;
    expect(m.save(played())).toEqual({ ok: false, reason: 'write-failed' });
    expect(storage.getItem(SAVE_KEYS.primary)).toBe(serializeSave(first));
    expect(manager(storage).load()).toMatchObject({ status: 'loaded', source: 'primary' });
  });

  it('a write that does not read back is undone', () => {
    class Lossy extends MemoryStorage {
      lose = false;
      override setItem(key: string, value: string): void {
        super.setItem(key, this.lose && key === SAVE_KEYS.primary ? value.slice(0, 10) : value);
      }
    }
    const storage = new Lossy();
    const m = manager(storage);
    const first = fresh();
    m.save(first);
    storage.lose = true;
    expect(m.save(played())).toEqual({ ok: false, reason: 'write-failed' });
    storage.lose = false;
    expect(manager(storage).load()).toMatchObject({ status: 'loaded' });
  });

  it('overlapping saves: a save requested during a write is refused, the first one completes', () => {
    const results: unknown[] = [];
    let m: SaveManager | null = null;
    const second = played();
    class Reentrant extends MemoryStorage {
      override setItem(key: string, value: string): void {
        if (key === SAVE_KEYS.primary && results.length === 0) results.push(m!.save(second));
        super.setItem(key, value);
      }
    }
    const storage = new Reentrant();
    m = manager(storage);
    const first = fresh();
    expect(m.save(first)).toMatchObject({ ok: true, written: true });
    expect(results).toEqual([{ ok: false, reason: 'busy' }]);
    expect(storage.getItem(SAVE_KEYS.primary)).toBe(serializeSave(first));
    // Once the first is done, the next save goes through.
    expect(m.save(second)).toMatchObject({ ok: true, written: true });
  });

  it('refuses invalid data instead of writing it', () => {
    const storage = new MemoryStorage();
    const m = manager(storage);
    const bad = { ...played(), coins: -1 } as SaveData;
    expect(m.save(bad)).toEqual({ ok: false, reason: 'invalid' });
    expect(storage.getItem(SAVE_KEYS.primary)).toBeNull();
  });

  it('without storage the game runs without saving', () => {
    const m = manager(null);
    expect(m.load()).toEqual({ status: 'unavailable' });
    expect(m.save(fresh())).toEqual({ ok: false, reason: 'unavailable' });
  });

  it('storage that throws on read is treated as empty, not as a crash', () => {
    const storage: KeyValueStorage = {
      getItem: () => {
        throw new Error('SecurityError');
      },
      setItem: () => {},
      removeItem: () => {},
    };
    expect(manager(storage).load()).toEqual({ status: 'empty' });
  });
});
