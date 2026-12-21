import { describe, expect, it } from 'vitest';
import { P15_BUILDINGS } from '../data/buildings';
import { createGameWorld } from '../systems/GameWorld';
import { emptyExtSave } from '../systems/ext/Expansion';
import { MemoryStorage } from './LocalSaveAdapter';
import { SAVE_KEYS, SAVE_SCHEMA_VERSION, type SaveData } from './SaveData';
import { SaveManager } from './SaveManager';
import { MIGRATIONS, migrateV3toV4 } from './SaveMigration';
import { parseSave, serializeSave } from './SaveSerializer';
import { asV3, capture, loadWorld, playedWorld } from './saveTestKit';

/**
 * Save schema v4 (P15, GDD 21 §21.21): the expansion block and the new buildings. A v3 player
 * keeps everything; a broken expansion section falls back to its default without losing the rest.
 */
const verify = (data: SaveData): void => createGameWorld({ save: data }).dispose();
const played = (): SaveData => capture(playedWorld().world);

describe('save schema v4 (P15)', () => {
  it('is version 4, with the v3 → v4 step in the chain', () => {
    expect(SAVE_SCHEMA_VERSION).toBe(4);
    expect(MIGRATIONS[3]).toBe(migrateV3toV4);
  });

  it('v3 → v4 keeps every v3 field, adds the five buildings unbuilt and an empty expansion', () => {
    const v3 = asV3(played());
    const before = JSON.stringify(v3);
    const v4 = migrateV3toV4(v3);
    expect(JSON.stringify(v3)).toBe(before);
    const levels = (v4.construction as { levels: Record<string, number> }).levels;
    for (const id of P15_BUILDINGS) expect(levels[id]).toBe(0);
    expect(v4.ext).toEqual(emptyExtSave());
    const { ext: _e, construction: _c, ...rest } = v4;
    const { construction: _c2, ...restV3 } = v3;
    expect(rest).toEqual(restV3);
  });

  it('a v3 save loads and plays: same coins, depot, fleet and buildings', () => {
    const { world } = playedWorld();
    const parsed = parseSave(JSON.stringify(asV3(capture(world))));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.from).toBe(3);
    const back = loadWorld(parsed.data);
    expect(back.economy.balance).toBe(world.economy.balance);
    expect(back.inventory.snapshot()).toEqual(world.inventory.snapshot());
    expect(back.boats.snapshot()).toEqual(world.boats.snapshot());
    expect(back.ext.rod).toBe('bamboo');
    expect(back.extWarnings).toEqual([]);
  });

  it('round-trips the expansion: items, rods, records, relations, quests, boats, flags', () => {
    const { world } = playedWorld();
    const x = world.ext;
    x.giveItem('timber', 7);
    x.giveItem('map1a');
    x.rodCatch('garfish', 'A', { cm: 52, grams: 410 }, { fight: true });
    x.choose('tobias', 'intro:1');
    x.setFlag('bottleFound');
    world.reputation.awardFixed('t', 200);
    world.progress.update();
    const id = world.boats.boats[0].id;
    const parsed = parseSave(serializeSave(capture(world)));
    if (!parsed.ok) throw new Error(parsed.reason);
    const back = loadWorld(parsed.data).ext;
    expect(back.items.count('timber')).toBe(7);
    expect(back.items.has('map1a')).toBe(true);
    expect(back.collection.record('garfish')).toMatchObject({ count: 1, maxCm: 52 });
    expect(back.hasFlag('met:tobias')).toBe(true);
    expect(back.relation('tobias')).toBe(x.relation('tobias'));
    expect(back.questState('bottle:1')).toBe(x.questState('bottle:1'));
    expect(back.boatOf(id)).toEqual(x.boatOf(id));
    expect(back.snapshot()).toEqual(x.snapshot());
  });

  it('a broken expansion section falls back to its default; the other sections are kept', () => {
    const { world } = playedWorld();
    world.ext.giveItem('rope', 3);
    const data = JSON.parse(serializeSave(capture(world)));
    data.ext.gear = 'garbage';
    data.ext.trade = { sell: { 'sandpiper:salt': 'x' }, buy: 7, rep: null, contracts: [{ bad: true }], visited: ['atlantis'] };
    data.ext.jobs = { list: [{ id: 'nope' }], serial: -4 };
    const parsed = parseSave(JSON.stringify(data));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const back = loadWorld(parsed.data).ext;
    expect(back.rod).toBe('bamboo');
    expect(back.items.count('rope')).toBe(3);
    expect(back.queue).toHaveLength(0);
    expect(back.openContracts).toHaveLength(0);
    expect(back.hasVisited('lastHarbor')).toBe(true);
  });

  it('a v4 save with no expansion block at all is refused (the backup is tried)', () => {
    const data = JSON.parse(serializeSave(played()));
    delete data.ext;
    expect(parseSave(JSON.stringify(data))).toMatchObject({ ok: false, reason: 'invalid', detail: 'ext' });
  });

  it('SaveManager: a v3 save in storage loads; the first write is v4 and the v3 stays as the backup', () => {
    const storage = new MemoryStorage();
    const v3 = JSON.stringify(asV3(played()));
    storage.setItem(SAVE_KEYS.primary, v3);
    const m = new SaveManager(storage, { verify });
    const loaded = m.load();
    expect(loaded).toMatchObject({ status: 'loaded', source: 'primary', migratedFrom: 3 });
    if (loaded.status !== 'loaded') return;
    expect(m.save({ ...loaded.data, coins: loaded.data.coins + 1 })).toMatchObject({ ok: true, written: true });
    expect(JSON.parse(storage.getItem(SAVE_KEYS.primary) as string).schemaVersion).toBe(4);
    expect(storage.getItem(SAVE_KEYS.backup)).toBe(v3);
  });

  it('a truncated v4 write falls back to the last good save', () => {
    const storage = new MemoryStorage();
    const m = new SaveManager(storage, { verify });
    expect(m.save(played())).toMatchObject({ ok: true });
    expect(m.save({ ...played(), coins: 999 })).toMatchObject({ ok: true });
    storage.setItem(SAVE_KEYS.primary, '{"schemaVersion":4,"ext":{');
    const loaded = m.load();
    expect(loaded).toMatchObject({ status: 'loaded', source: 'backup' });
  });
});
