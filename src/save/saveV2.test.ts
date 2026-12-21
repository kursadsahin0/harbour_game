import { describe, expect, it } from 'vitest';
import { CAPTAIN } from '../data/captainBoat';
import { createGameWorld } from '../systems/GameWorld';
import { MemoryStorage } from './LocalSaveAdapter';
import { SAVE_KEYS, SAVE_SCHEMA_VERSION, type SaveData, type SaveDataV1 } from './SaveData';
import { SaveManager } from './SaveManager';
import { MIGRATIONS, migrateSave, migrateV1toV2 } from './SaveMigration';
import { parseSave, serializeSave } from './SaveSerializer';
import { capture, loadWorld, playedWorld, PLAYER_AT, asV3, withoutExt } from './saveTestKit';

/**
 * Save schema v2 (P13.4): the player's mode and the captain boat. The v1 saves are made the way
 * P11-P13.3 wrote them: the same body, `player: { tx, ty }`, no `captainBoat`.
 */
function asV1(v2: SaveData): SaveDataV1 {
  const { captainBoat: _boat, player, ...rest } = asV3(v2) as unknown as SaveData;
  return { ...rest, schemaVersion: 1, player: { tx: player.tx, ty: player.ty } } as unknown as SaveDataV1;
}

const verify = (data: SaveData): void => createGameWorld({ save: data }).dispose();
const manager = (storage: MemoryStorage): SaveManager => new SaveManager(storage, { verify });
const played = (): SaveData => capture(playedWorld().world);

describe('save schema v2 (P13.4)', () => {
  it('is followed by versions 3 (P13.5) and 4 (P15), with the v1 → v2 step kept in the chain', () => {
    expect(SAVE_SCHEMA_VERSION).toBe(4);
    expect(MIGRATIONS[1]).toBe(migrateV1toV2);
  });

  it('round-trips a player on foot', () => {
    const data = played();
    const parsed = parseSave(serializeSave(data));
    expect(parsed.ok && parsed.data.player).toEqual({ ...PLAYER_AT, mode: 'onFoot' });
    expect(parsed.ok && parsed.data.captainBoat).toEqual({ ...CAPTAIN.mooring, dockedAt: 'lastHarbor', lastDock: 'lastHarbor' });
  });

  it('round-trips a player aboard, the boat out at sea and the last safe spot ashore', () => {
    const position = { player: { tx: 4.5, ty: -2.5, mode: 'aboard' as const }, captainBoat: { tx: 30.25, ty: -20.75, dockedAt: null, lastDock: 'lastHarbor' } };
    const data = capture(playedWorld().world, undefined, position);
    const parsed = parseSave(serializeSave(data));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.data.player).toEqual(position.player);
    expect(parsed.data.captainBoat).toEqual(position.captainBoat);
    // The rest of the game is the same as a save made on foot.
    const { player: _p, captainBoat: _b, savedAt: _s, ...rest } = parsed.data;
    const { player: _p2, captainBoat: _b2, savedAt: _s2, ...restFoot } = capture(loadWorld(parsed.data));
    expect(rest).toEqual(restFoot);
  });

  it('does not save the captain boat class: it comes from the fleet', () => {
    const data = played();
    expect(Object.keys(data.captainBoat).sort()).toEqual(['dockedAt', 'lastDock', 'tx', 'ty']);
    expect(JSON.stringify(data.player)).not.toContain('class');
  });

  it.each([
    ['a missing mode', (d: Record<string, any>) => delete d.player.mode, 'player.mode'],
    ['an unknown mode', (d: Record<string, any>) => (d.player.mode = 'flying'), 'player.mode'],
    ['no captain boat', (d: Record<string, any>) => delete d.captainBoat, 'captainBoat'],
    ['a boat position that is not a number', (d: Record<string, any>) => (d.captainBoat.tx = 'x'), 'captainBoat'],
  ])('refuses %s', (_name, edit, detail) => {
    const d = JSON.parse(serializeSave(played())) as Record<string, any>;
    edit(d);
    expect(parseSave(JSON.stringify(d))).toMatchObject({ ok: false, reason: 'invalid', detail });
  });
});

describe('migration v1 → v2', () => {
  it('keeps the player where they were, on foot, and moors the captain boat', () => {
    const v1 = asV1(played());
    const r = migrateSave(v1 as unknown as Record<string, unknown>);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.from).toBe(1);
    // The v1 → v2 step itself, then the chain on to the current version (v2 → v3, P13.5).
    const v2 = migrateV1toV2(v1 as unknown as Record<string, unknown>);
    expect(v2.player).toEqual({ tx: v1.player.tx, ty: v1.player.ty, mode: 'onFoot' });
    expect(v2.captainBoat).toEqual(CAPTAIN.mooring);
    expect(r.data.schemaVersion).toBe(SAVE_SCHEMA_VERSION);
    expect(r.data.player).toEqual({ tx: v1.player.tx, ty: v1.player.ty, mode: 'onFoot' });
    expect(r.data.captainBoat).toEqual({ ...CAPTAIN.mooring, dockedAt: 'lastHarbor', lastDock: 'lastHarbor' });
  });

  it('carries every other field over unchanged', () => {
    const v2 = played();
    const parsed = parseSave(JSON.stringify(asV1(v2)));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    // v1 had no expansion block: the v3 → v4 step adds an empty one.
    const { player: _a, captainBoat: _b, ...migrated } = withoutExt(parsed.data);
    const { player: _c, captainBoat: _d, ...original } = withoutExt(v2);
    expect(migrated).toEqual(original);
    expect(parsed.data.player).toEqual({ ...PLAYER_AT, mode: 'onFoot' });
  });

  it('a v1 save loads into the same game it was', () => {
    const { world } = playedWorld();
    const parsed = parseSave(JSON.stringify(asV1(capture(world))));
    if (!parsed.ok) throw new Error(parsed.reason);
    const { player: _a, captainBoat: _b, ...loaded } = withoutExt(capture(loadWorld(parsed.data)));
    const { player: _c, captainBoat: _d, ...original } = withoutExt(capture(world));
    expect(loaded).toEqual(original);
  });

  it('does not change its input', () => {
    const v1 = asV1(played()) as unknown as Record<string, unknown>;
    const before = JSON.stringify(v1);
    migrateV1toV2(v1);
    expect(JSON.stringify(v1)).toBe(before);
  });

  it('a broken v1 player is not invented: the shape check refuses it', () => {
    const v1 = { ...asV1(played()), player: 'here' } as unknown as Record<string, unknown>;
    expect(parseSave(JSON.stringify(v1))).toMatchObject({ ok: false, reason: 'invalid', detail: 'player' });
    const noPos = { ...asV1(played()), player: { tx: 'a', ty: 1 } } as unknown as Record<string, unknown>;
    expect(parseSave(JSON.stringify(noPos))).toMatchObject({ ok: false, reason: 'invalid', detail: 'player' });
  });
});

describe('SaveManager with a v1 save in storage', () => {
  it('loads it migrated, and the first v2 write keeps the original v1 as the backup', () => {
    const storage = new MemoryStorage();
    const v1 = JSON.stringify(asV1(played()));
    storage.setItem(SAVE_KEYS.primary, v1);
    const m = manager(storage);
    const loaded = m.load();
    expect(loaded).toMatchObject({ status: 'loaded', source: 'primary', migratedFrom: 1 });
    // Loading alone writes nothing: the stored v1 is untouched until the game saves.
    expect(storage.getItem(SAVE_KEYS.primary)).toBe(v1);
    if (loaded.status !== 'loaded') return;
    const next = { ...loaded.data, coins: loaded.data.coins + 1 };
    expect(m.save(next)).toMatchObject({ ok: true, written: true });
    expect(JSON.parse(storage.getItem(SAVE_KEYS.primary) as string).schemaVersion).toBe(SAVE_SCHEMA_VERSION);
    expect(storage.getItem(SAVE_KEYS.backup)).toBe(v1);
  });

  it('a broken v1 primary falls back to the v1 backup, migrated, and keeps the broken copy', () => {
    const storage = new MemoryStorage();
    const good = JSON.stringify(asV1(played()));
    storage.setItem(SAVE_KEYS.primary, '{"schemaVersion":1,"pla');
    storage.setItem(SAVE_KEYS.backup, good);
    const loaded = manager(storage).load();
    expect(loaded).toMatchObject({ status: 'loaded', source: 'backup', migratedFrom: 1 });
    expect(storage.getItem(SAVE_KEYS.corrupt)).toBe('{"schemaVersion":1,"pla');
  });

  it('a save from a future version (v5) is refused and never overwritten as v4', () => {
    const storage = new MemoryStorage();
    const v5 = JSON.stringify({ ...JSON.parse(serializeSave(played())), schemaVersion: 5, voyage: { log: [] } });
    storage.setItem(SAVE_KEYS.primary, v5);
    const m = manager(storage);
    expect(m.load()).toEqual({ status: 'newer', version: 5 });
    expect(m.save(played())).toEqual({ ok: false, reason: 'blocked' });
    expect(storage.getItem(SAVE_KEYS.primary)).toBe(v5);
  });
});
