import { describe, expect, it } from 'vitest';
import { MIGRATIONS, migrateSave, type RawSave } from './SaveMigration';
import { SAVE_SCHEMA_VERSION } from './SaveData';

describe('save migration chain', () => {
  // A made-up history (v1 → v2 → v3) to prove the chain; the real v1 → v2 step is tested in saveV2.test.ts.
  const chain = {
    1: (d: RawSave): RawSave => ({ ...d, coins: (d.gold as number) ?? 0, gold: undefined }),
    2: (d: RawSave): RawSave => ({ ...d, settings: { muted: false } }),
  };

  it('runs every step in order and stamps each version', () => {
    const r = migrateSave({ schemaVersion: 1, gold: 70 }, 3, chain);
    expect(r).toEqual({ ok: true, from: 1, data: { schemaVersion: 3, coins: 70, settings: { muted: false } } });
  });

  it('starts from the save\'s own version', () => {
    expect(migrateSave({ schemaVersion: 2, coins: 5 }, 3, chain)).toMatchObject({ ok: true, from: 2, data: { coins: 5, settings: { muted: false } } });
  });

  it('never changes the input (a failed migration keeps the stored save)', () => {
    const input = { schemaVersion: 1, gold: 70 };
    const failing = { 1: chain[1], 2: (): RawSave => { throw new Error('boom'); } };
    expect(migrateSave(input, 3, failing)).toEqual({ ok: false, reason: 'step-failed', version: 2 });
    expect(input).toEqual({ schemaVersion: 1, gold: 70 });
  });

  it('refuses a missing step, a newer save and a save without a version', () => {
    expect(migrateSave({ schemaVersion: 1 }, 3, { 1: chain[1] })).toEqual({ ok: false, reason: 'missing-step', version: 2 });
    expect(migrateSave({ schemaVersion: 4 }, 3, chain)).toEqual({ ok: false, reason: 'newer', version: 4 });
    expect(migrateSave({ coins: 1 }, 3, chain)).toEqual({ ok: false, reason: 'no-version', version: null });
    expect(migrateSave({ schemaVersion: 1.5 }, 3, chain)).toEqual({ ok: false, reason: 'no-version', version: null });
  });

  it('the game chain reaches the current version from every older one', () => {
    for (let v = 1; v < SAVE_SCHEMA_VERSION; v++) expect(MIGRATIONS[v]).toBeTypeOf('function');
    expect(migrateSave({ schemaVersion: SAVE_SCHEMA_VERSION })).toMatchObject({ ok: true, from: SAVE_SCHEMA_VERSION });
  });
});
