import { describe, expect, it } from 'vitest';
import { DOCKS } from '../data/world/ports';
import { createGameWorld, type GameWorld } from '../systems/GameWorld';
import type { PositionSave } from './captureSave';
import { MemoryStorage } from './LocalSaveAdapter';
import { MIGRATIONS } from './SaveMigration';
import { SAVE_KEYS, SAVE_SCHEMA_VERSION, type SaveData } from './SaveData';
import { SaveManager } from './SaveManager';
import { capture, frame, loadWorld, NO_ADS, playedWorld } from './saveTestKit';

/**
 * P13.8 pre-release save checks: the places a player can be when the game saves, each written,
 * overwritten, then read back after the newest save was broken. Separate test data only (memory
 * storage); schema stays v3.
 */
const verify = (data: SaveData): void => createGameWorld({ save: data }).dispose();

const dock = (id: string) => {
  const d = DOCKS.find((p) => p.id === id);
  if (!d) throw new Error(id);
  return d;
};

function docked(id: string): PositionSave {
  const d = dock(id);
  return { player: { tx: d.berth.tx, ty: d.berth.ty, mode: 'aboard' }, captainBoat: { tx: d.berth.tx, ty: d.berth.ty, dockedAt: id, lastDock: id } };
}

const AT_SEA: PositionSave = { player: { tx: 40, ty: 30, mode: 'aboard' }, captainBoat: { tx: 40, ty: 30, dockedAt: null, lastDock: 'saltmere' } };

/** What must survive: depot, coins, fleet states, captain position and dock. */
function essentials(world: GameWorld, data: SaveData) {
  return {
    depot: world.inventory.usedUnits,
    coins: world.economy.balance,
    fleet: world.boats.boats.map((b) => `${b.id}:${b.status}`),
    player: data.player,
    captainBoat: data.captainBoat,
  };
}

const SPOTS: Array<[string, PositionSave]> = [
  ['at sea under way (aboard)', AT_SEA],
  ['docked at the Last Harbor', docked('lastHarbor')],
  ['docked at Sandpiper', docked('sandpiper')],
  ['docked at Saltmere', docked('saltmere')],
  ['docked at Crowhead', docked('crowhead')],
];

describe('P13.8 save safety scenarios (schema v3)', () => {
  it('is on schema v4 since P15; the v3 step is kept so these saves still load', () => {
    expect(SAVE_SCHEMA_VERSION).toBe(4);
    expect(MIGRATIONS[3]).toBeTypeOf('function');
  });

  for (const [name, spot] of SPOTS) {
    it(`${name}, depot full with a boat waiting and one at sea: a broken newest save falls back to the last good one`, () => {
      const { world } = playedWorld();
      expect(world.inventory.freeUnits).toBeLessThanOrEqual(1);
      expect(world.boats.boats.some((b) => b.status === 'waiting-storage')).toBe(true);
      expect(world.boats.boats.some((b) => b.status === 'at-sea')).toBe(true);

      const storage = new MemoryStorage();
      const saves = new SaveManager(storage, { verify });
      const first = capture(world, NO_ADS, spot);
      expect(saves.save(first).ok).toBe(true);
      const expected = essentials(loadWorld(first), first);

      frame(world, 30_000);
      expect(saves.save(capture(world, NO_ADS, spot)).ok).toBe(true);
      storage.setItem(SAVE_KEYS.primary, '{"schemaVersion":3,"world":{'); // truncated write

      const loaded = new SaveManager(storage, { verify }).load();
      expect(loaded.status).toBe('loaded');
      if (loaded.status !== 'loaded') return;
      expect(loaded.source).toBe('backup');
      expect(essentials(loadWorld(loaded.data), loaded.data)).toEqual(expected);
    });
  }

  it('a backup with a broken exploration block still loads, with the start discovered', () => {
    const { world } = playedWorld();
    const storage = new MemoryStorage();
    const saves = new SaveManager(storage, { verify });
    const data = capture(world, NO_ADS, docked('sandpiper'));
    expect(saves.save(data).ok).toBe(true);
    frame(world, 30_000);
    expect(saves.save(capture(world, NO_ADS, docked('sandpiper'))).ok).toBe(true);
    const backup = JSON.parse(storage.getItem(SAVE_KEYS.backup) ?? 'null');
    expect(backup?.exploration).toBeTruthy();
    storage.setItem(SAVE_KEYS.backup, JSON.stringify({ ...backup, exploration: { regions: 'broken', ports: 7 } }));
    storage.setItem(SAVE_KEYS.primary, 'not json');

    const loaded = new SaveManager(storage, { verify }).load();
    expect(loaded.status).toBe('loaded');
    if (loaded.status !== 'loaded') return;
    expect(loaded.source).toBe('backup');
    const snap = loadWorld(loaded.data).exploration.snapshot();
    expect(snap.regions).toContain('A');
    expect(snap.ports).toContain('lastHarbor');
  });

  it('neither save readable: a new game, and the broken copy is kept, never deleted', () => {
    const storage = new MemoryStorage();
    storage.setItem(SAVE_KEYS.primary, '{oops');
    const loaded = new SaveManager(storage, { verify }).load();
    expect(loaded.status).toBe('corrupt');
    expect(storage.getItem(SAVE_KEYS.corrupt)).toBe('{oops');
  });
});
