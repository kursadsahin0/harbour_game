import { CAPTAIN } from '../data/captainBoat';
import { DOCKS, HOME_DOCK } from '../data/world/ports';
import { SAVE_SCHEMA_VERSION } from './SaveData';
import { P15_BUILDINGS } from '../data/buildings';
import { emptyExtSave } from '../systems/ext/Expansion';

/**
 * Save schema upgrades (GDD 13 §23.5, P11). Each step is a pure function from version N to N+1;
 * the chain runs in order until the current version. Keep every step forever: deleting one strands
 * every save of that version.
 *
 * Version 1 is the first schema written to storage (P11). Version 2 (P13.4) adds the open world:
 * the player's mode and the captain boat's position. Version 3 (P13.5) adds the boat's dock.
 * P13.6 adds an optional `exploration` field to v3 without a new version (SaveData.ts).
 * Version 4 (P15) adds the expansion block `ext` and the levels of the five new buildings.
 */
export type RawSave = Record<string, unknown>;
export type Migration = (data: RawSave) => RawSave;

export const MIGRATIONS: Readonly<Record<number, Migration>> = {
  1: migrateV1toV2,
  2: migrateV2toV3,
  3: migrateV3toV4,
};

/**
 * v3 → v4 (P15, GDD 21 §21.21). Everything of v3 is kept as it is. The five new buildings start
 * unbuilt (level 0) and the expansion block starts empty: a v3 player keeps their coins, depot,
 * fleet, quests and buildings, and finds the new content waiting. A malformed `construction` is
 * copied untouched so the shape check refuses it (and the backup is tried).
 */
export function migrateV3toV4(v3: RawSave): RawSave {
  const c = v3.construction;
  let construction: unknown = c;
  if (typeof c === 'object' && c !== null && !Array.isArray(c)) {
    const cs = c as RawSave;
    const levels = cs.levels;
    if (typeof levels === 'object' && levels !== null && !Array.isArray(levels)) {
      const next: RawSave = { ...(levels as RawSave) };
      for (const id of P15_BUILDINGS) if (!(id in next)) next[id] = 0;
      construction = { ...cs, levels: next };
    }
  }
  return { ...v3, construction, ext: emptyExtSave() };
}

/**
 * v2 → v3 (P13.5). A boat lying exactly on a dock's berth is moored there (a v2 boat at the P13.4
 * mooring is moored at the Last Harbor); anywhere else it is not moored. The last dock starts as
 * the Last Harbor, the only port before P13.5. The load check then puts a boat that a walking
 * player left by a coast back at a dock.
 */
export function migrateV2toV3(v2: RawSave): RawSave {
  const b = v2.captainBoat;
  if (typeof b !== 'object' || b === null || Array.isArray(b)) return { ...v2 };
  const boat = b as RawSave;
  const at = DOCKS.find((d) => d.berth.tx === boat.tx && d.berth.ty === boat.ty);
  return { ...v2, captainBoat: { tx: boat.tx, ty: boat.ty, dockedAt: at ? at.id : null, lastDock: HOME_DOCK } };
}

/**
 * v1 → v2 (P13.4). A v1 player always walked the harbor: they stay on foot where they were, and the
 * captain boat starts at its mooring. Everything else is carried over untouched. A malformed v1
 * player is copied as it is, so the shape check refuses it (and the backup is tried) instead of
 * a made-up position.
 */
export function migrateV1toV2(v1: RawSave): RawSave {
  const p = v1.player;
  const player = typeof p === 'object' && p !== null && !Array.isArray(p) ? { tx: (p as RawSave).tx, ty: (p as RawSave).ty, mode: 'onFoot' } : p;
  return { ...v1, player, captainBoat: { tx: CAPTAIN.mooring.tx, ty: CAPTAIN.mooring.ty } };
}

export type MigrationResult =
  | { readonly ok: true; readonly data: RawSave; readonly from: number }
  | { readonly ok: false; readonly reason: 'no-version' | 'newer' | 'missing-step' | 'step-failed'; readonly version: number | null };

/** The schema version of a parsed save, or null when it has none that can be read. */
export function versionOf(data: RawSave): number | null {
  const v = data.schemaVersion;
  return typeof v === 'number' && Number.isInteger(v) && v >= 1 ? v : null;
}

/**
 * Brings a parsed save to `target`. Works on a copy: the input is never changed, so a failed
 * migration leaves the stored save as it was. A save newer than `target` is refused (never guessed
 * at, never overwritten).
 */
export function migrateSave(
  input: RawSave,
  target: number = SAVE_SCHEMA_VERSION,
  migrations: Readonly<Record<number, Migration>> = MIGRATIONS,
): MigrationResult {
  const from = versionOf(input);
  if (from === null) return { ok: false, reason: 'no-version', version: null };
  if (from > target) return { ok: false, reason: 'newer', version: from };
  let data = structuredCloneJson(input);
  for (let v = from; v < target; v++) {
    const step = migrations[v];
    if (!step) return { ok: false, reason: 'missing-step', version: v };
    try {
      data = step(data);
    } catch {
      return { ok: false, reason: 'step-failed', version: v };
    }
    if (typeof data !== 'object' || data === null) return { ok: false, reason: 'step-failed', version: v };
    data = { ...data, schemaVersion: v + 1 };
  }
  return { ok: true, data, from };
}

function structuredCloneJson(data: RawSave): RawSave {
  return JSON.parse(JSON.stringify(data)) as RawSave;
}
