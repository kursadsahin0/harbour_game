import { describe, expect, it } from 'vitest';
import { CAPTAIN } from '../data/captainBoat';
import { DOCKS, dockById } from '../data/world/ports';
import { createGameWorld } from '../systems/GameWorld';
import { MemoryStorage } from './LocalSaveAdapter';
import { SAVE_KEYS, SAVE_SCHEMA_VERSION, type SaveData } from './SaveData';
import { SaveManager } from './SaveManager';
import { MIGRATIONS, migrateSave, migrateV2toV3, migrateV3toV4 } from './SaveMigration';
import { emptyExtSave } from '../systems/ext/Expansion';
import { parseSave, serializeSave } from './SaveSerializer';
import { capture, playedWorld, asV3, withoutExt } from './saveTestKit';

/**
 * Save schema v3 (P13.5): the captain boat's dock and the last dock it moored at. v2 saves are
 * made the way P13.4 wrote them: `captainBoat: { tx, ty }`.
 */
function asV2(v3: SaveData, boat: { tx: number; ty: number } = { tx: v3.captainBoat.tx, ty: v3.captainBoat.ty }): Record<string, unknown> {
  return { ...asV3(v3), schemaVersion: 2, captainBoat: boat };
}

const verify = (data: SaveData): void => createGameWorld({ save: data }).dispose();
const played = (): SaveData => capture(playedWorld().world);

describe('save schema v3 (P13.5)', () => {
  it('is followed by version 4 (P15), with every older step kept in the chain', () => {
    expect(SAVE_SCHEMA_VERSION).toBe(4);
    expect(MIGRATIONS[3]).toBe(migrateV3toV4);
    for (let v = 1; v < SAVE_SCHEMA_VERSION; v++) expect(MIGRATIONS[v]).toBeTypeOf('function');
    expect(MIGRATIONS[2]).toBe(migrateV2toV3);
  });

  it('round-trips a captain ashore at a port and one under way at sea', () => {
    const sp = dockById('sandpiper')!;
    for (const position of [
      { player: { ...sp.disembark, mode: 'onFoot' as const }, captainBoat: { ...sp.berth, dockedAt: 'sandpiper', lastDock: 'sandpiper' } },
      { player: { tx: 12.5, ty: 11.5, mode: 'aboard' as const }, captainBoat: { tx: 40.25, ty: 20.75, dockedAt: null, lastDock: 'saltmere' } },
    ]) {
      const parsed = parseSave(serializeSave(capture(playedWorld().world, undefined, position)));
      expect(parsed.ok).toBe(true);
      if (!parsed.ok) continue;
      expect(parsed.data.player).toEqual(position.player);
      expect(parsed.data.captainBoat).toEqual(position.captainBoat);
    }
  });

  it.each([
    ['a dock id that is not a string', (d: Record<string, any>) => (d.captainBoat.dockedAt = 4), 'captainBoat.dockedAt'],
    ['a missing last dock', (d: Record<string, any>) => delete d.captainBoat.lastDock, 'captainBoat.lastDock'],
    ['a last dock that is null', (d: Record<string, any>) => (d.captainBoat.lastDock = null), 'captainBoat.lastDock'],
  ])('refuses %s', (_name, edit, detail) => {
    const d = JSON.parse(serializeSave(played())) as Record<string, any>;
    edit(d);
    expect(parseSave(JSON.stringify(d))).toMatchObject({ ok: false, reason: 'invalid', detail });
  });

  it('stores an unknown dock id as data; the load check (resolvePortPosition) puts it right', () => {
    const d = JSON.parse(serializeSave(played())) as Record<string, any>;
    d.captainBoat.dockedAt = 'removedPort';
    expect(parseSave(JSON.stringify(d)).ok).toBe(true);
  });
});

describe('migration v2 → v3', () => {
  it('moors a boat lying on the P13.4 mooring at the Last Harbor', () => {
    const r = migrateSave(asV2(played(), CAPTAIN.mooring));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.from).toBe(2);
    expect(r.data.schemaVersion).toBe(SAVE_SCHEMA_VERSION);
    expect(r.data.captainBoat).toEqual({ ...CAPTAIN.mooring, dockedAt: 'lastHarbor', lastDock: 'lastHarbor' });
  });

  it('leaves a boat out at sea under way, the Last Harbor its last dock', () => {
    const r = migrateSave(asV2(played(), { tx: 40.25, ty: 20.75 }));
    expect(r.ok && r.data.captainBoat).toEqual({ tx: 40.25, ty: 20.75, dockedAt: null, lastDock: 'lastHarbor' });
  });

  it('moors a boat lying exactly on any dock berth at that dock', () => {
    for (const d of DOCKS) {
      const r = migrateSave(asV2(played(), d.berth));
      expect(r.ok && (r.data.captainBoat as { dockedAt: string }).dockedAt, d.id).toBe(d.id);
    }
  });

  it('carries every other field over unchanged and does not change its input', () => {
    const v3 = played();
    const v2 = asV2(v3);
    const before = JSON.stringify(v2);
    const parsed = parseSave(JSON.stringify(v2));
    expect(JSON.stringify(v2)).toBe(before);
    migrateV2toV3(v2);
    expect(JSON.stringify(v2)).toBe(before);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    // v2 had no expansion block: v3 → v4 adds an empty one (saveV4.test.ts), the rest is the same.
    const { captainBoat: _a, savedAt: _s, ...migrated } = withoutExt(parsed.data);
    const { captainBoat: _b, savedAt: _s2, ...original } = withoutExt(v3);
    expect(migrated).toEqual(original);
    expect(parsed.data.ext).toEqual(emptyExtSave());
  });

  it('leaves a broken v2 boat to the shape check (nothing invented)', () => {
    const broken = { ...asV2(played()), captainBoat: 'here' };
    expect(parseSave(JSON.stringify(broken))).toMatchObject({ ok: false, reason: 'invalid', detail: 'captainBoat' });
  });

  it('migrates a v1 save all the way: v1 → v2 → v3', () => {
    const { captainBoat: _b, player, ...rest } = played();
    const v1 = { ...rest, schemaVersion: 1, player: { tx: player.tx, ty: player.ty } };
    const r = migrateSave(v1);
    expect(r.ok && r.from).toBe(1);
    expect(r.ok && r.data.captainBoat).toEqual({ ...CAPTAIN.mooring, dockedAt: 'lastHarbor', lastDock: 'lastHarbor' });
  });
});

describe('SaveManager with a v2 save in storage', () => {
  it('loads it migrated; the first write (current version) keeps the original v2 as the backup', () => {
    const storage = new MemoryStorage();
    const v2 = JSON.stringify(asV2(played()));
    storage.setItem(SAVE_KEYS.primary, v2);
    const m = new SaveManager(storage, { verify });
    const loaded = m.load();
    expect(loaded).toMatchObject({ status: 'loaded', source: 'primary', migratedFrom: 2 });
    expect(storage.getItem(SAVE_KEYS.primary)).toBe(v2);
    if (loaded.status !== 'loaded') return;
    expect(m.save({ ...loaded.data, coins: loaded.data.coins + 1 })).toMatchObject({ ok: true, written: true });
    expect(JSON.parse(storage.getItem(SAVE_KEYS.primary) as string).schemaVersion).toBe(SAVE_SCHEMA_VERSION);
    expect(storage.getItem(SAVE_KEYS.backup)).toBe(v2);
  });
});
