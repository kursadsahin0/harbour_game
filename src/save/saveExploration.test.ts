import { describe, expect, it } from 'vitest';
import { CAPTAIN } from '../data/captainBoat';
import { dockById } from '../data/world/ports';
import { readExplorationSave } from '../systems/Exploration';
import { createGameWorld } from '../systems/GameWorld';
import { MemoryStorage } from './LocalSaveAdapter';
import { SAVE_KEYS, SAVE_SCHEMA_VERSION, type SaveData } from './SaveData';
import { SaveManager } from './SaveManager';
import { MIGRATIONS, migrateV3toV4 } from './SaveMigration';
import { parseSave, serializeSave } from './SaveSerializer';
import { capture, loadWorld, playedWorld, asV3 } from './saveTestKit';

/**
 * P13.6 discoveries in the save: an optional, additive field of schema v3 (no new version).
 * Missing or broken data loads safely; access is never saved.
 */
const verify = (data: SaveData): void => createGameWorld({ save: data }).dispose();
const played = (): SaveData => capture(playedWorld().world);
/** A v3 save as written before P13.6: no `exploration` field. */
function preP136(data: SaveData): Record<string, unknown> {
  const { exploration: _drop, ...rest } = asV3(data);
  return rest;
}
const START = { regions: ['A'], ports: ['lastHarbor'] };

describe('exploration in save schema v3 (P13.6)', () => {
  it('added no schema version of its own: optional in v3, kept by the v3 → v4 step (P15)', () => {
    expect(SAVE_SCHEMA_VERSION).toBe(4);
    expect(MIGRATIONS[3]).toBe(migrateV3toV4);
    expect(MIGRATIONS[4]).toBeUndefined();
    expect(played().schemaVersion).toBe(4);
    const v3 = asV3(played());
    expect(migrateV3toV4(v3).exploration).toEqual(v3.exploration);
  });

  it('a new world saves the start region and port as discovered', () => {
    expect(played().exploration).toEqual(START);
  });

  it('keeps discoveries through save and load, and saves no access', () => {
    const { world } = playedWorld();
    world.exploration.discoverRegion('B');
    world.exploration.discoverPort('sandpiper');
    world.exploration.discoverRegion('D');
    const parsed = parseSave(serializeSave(capture(world)));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.data.exploration).toEqual({ regions: ['A', 'B', 'D'], ports: ['lastHarbor', 'sandpiper'] });
    const back = loadWorld(parsed.data);
    expect(back.exploration.isRegionDiscovered('B')).toBe(true);
    expect(back.exploration.isRegionDiscovered('C')).toBe(false);
    expect(back.exploration.isPortDiscovered('sandpiper')).toBe(true);
    // Saving again gives the same discoveries: nothing is found twice or lost.
    expect(capture(back).exploration).toEqual(parsed.data.exploration);
    expect(JSON.stringify(parsed.data)).not.toMatch(/accessible|unlocked|access/i);
  });

  it('loads a v3 save written before P13.6 (no exploration): start plus the docks the save proves', () => {
    const sp = dockById('sandpiper')!;
    const old = { ...preP136(played()), captainBoat: { ...sp.berth, dockedAt: 'sandpiper', lastDock: 'saltmere' } };
    const parsed = parseSave(JSON.stringify(old));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.from).toBe(3);
    const world = loadWorld(parsed.data);
    expect(world.exploration.snapshot()).toEqual({ regions: ['A', 'D', 'B'], ports: ['lastHarbor', 'saltmere', 'sandpiper'] });
    expect(world.exploration.isRegionDiscovered('C')).toBe(false);
  });

  it('a broken or partly broken exploration never blocks the load', () => {
    const good = JSON.parse(serializeSave(played()));
    const cases: Array<[unknown, typeof START]> = [
      [undefined, START],
      [null, START],
      ['A,B', START],
      [[1, 2], START],
      [{ regions: 'B', ports: {} }, START],
      [{ regions: ['B', 7, null, 'Z9'], ports: ['sandpiper', false] }, { regions: ['A', 'B'], ports: ['lastHarbor', 'sandpiper'] }],
    ];
    for (const [exploration, expected] of cases) {
      const parsed = parseSave(JSON.stringify({ ...good, exploration }));
      expect(parsed.ok, JSON.stringify(exploration)).toBe(true);
      if (!parsed.ok) continue;
      expect(loadWorld(parsed.data).exploration.snapshot(), JSON.stringify(exploration)).toEqual(expected);
    }
  });

  it('readExplorationSave is pure and never guesses: unknown docks add nothing', () => {
    expect(readExplorationSave(undefined, { ...CAPTAIN.mooring, dockedAt: 'atlantis', lastDock: 'nowhere' })).toEqual(START);
    expect(readExplorationSave(undefined, null)).toEqual(START);
    const stored = { regions: ['A', 'C'], ports: ['lastHarbor'] };
    const copy = JSON.parse(JSON.stringify(stored));
    expect(readExplorationSave(stored, { lastDock: 'crowhead', dockedAt: null })).toEqual({ regions: ['A', 'C'], ports: ['lastHarbor', 'crowhead'] });
    expect(stored).toEqual(copy);
  });

  it('a v1 save still loads through the whole chain, with the start discovered', () => {
    const { schemaVersion: _v, player, captainBoat: _c, exploration: _e, ...rest } = played();
    const parsed = parseSave(JSON.stringify({ ...rest, schemaVersion: 1, player: { tx: player.tx, ty: player.ty } }));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(loadWorld(parsed.data).exploration.snapshot()).toEqual(START);
  });

  it('SaveManager: a pre-P13.6 v3 save in storage loads, and the next write adds exploration (current version)', () => {
    const storage = new MemoryStorage();
    const old = JSON.stringify(preP136(played()));
    storage.setItem(SAVE_KEYS.primary, old);
    const m = new SaveManager(storage, { verify });
    const loaded = m.load();
    expect(loaded).toMatchObject({ status: 'loaded', source: 'primary' });
    if (loaded.status !== 'loaded') return;
    const world = loadWorld(loaded.data);
    world.exploration.discoverRegion('B');
    expect(m.save(capture(world))).toMatchObject({ ok: true, written: true });
    const written = JSON.parse(storage.getItem(SAVE_KEYS.primary) as string);
    expect(written.schemaVersion).toBe(SAVE_SCHEMA_VERSION);
    expect(written.exploration.regions).toContain('B');
  });
});
