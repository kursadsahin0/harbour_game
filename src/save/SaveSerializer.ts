import { CYCLE_MS } from '../data/time';
import { readQuestSave } from '../systems/questSave';
import { SAVE_SCHEMA_VERSION, type SaveData } from './SaveData';
import { migrateSave, type RawSave } from './SaveMigration';

/**
 * JSON ↔ SaveData, with migration and shape checks (P11). Pure TypeScript.
 *
 * `parseSave` never throws: broken JSON, a missing field, a wrong type, a negative or fractional
 * coin balance or a non-finite number all come back as a failure with a reason, so a bad save can
 * never crash the game. The game rules themselves (fish that fit the depot, boats that fit the
 * pier, a site that matches its building) are checked when the save is applied to the systems
 * (GameWorld), which refuse impossible data.
 */
export type ParseFailure = 'empty' | 'json' | 'not-object' | 'no-version' | 'newer' | 'migration' | 'invalid';

export type ParseResult =
  | { readonly ok: true; readonly data: SaveData; readonly from: number }
  | { readonly ok: false; readonly reason: ParseFailure; readonly version: number | null; readonly detail?: string };

export function serializeSave(data: SaveData): string {
  return JSON.stringify(data);
}

export function parseSave(json: string | null): ParseResult {
  if (json === null || json === '') return { ok: false, reason: 'empty', version: null };
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return { ok: false, reason: 'json', version: null };
  }
  if (!isRecord(raw)) return { ok: false, reason: 'not-object', version: null };
  const migrated = migrateSave(raw);
  if (!migrated.ok) {
    const reason: ParseFailure = migrated.reason === 'no-version' ? 'no-version' : migrated.reason === 'newer' ? 'newer' : 'migration';
    return { ok: false, reason, version: migrated.version };
  }
  const problem = validateSaveShape(migrated.data);
  if (problem !== null) return { ok: false, reason: 'invalid', version: SAVE_SCHEMA_VERSION, detail: problem };
  return { ok: true, data: migrated.data as unknown as SaveData, from: migrated.from };
}

/** The first shape problem of a current-version save, or null when every field has the right type. */
export function validateSaveShape(d: RawSave): string | null {
  if (d.schemaVersion !== SAVE_SCHEMA_VERSION) return 'schemaVersion';
  if (!finite(d.savedAt)) return 'savedAt';

  const w = d.world;
  if (!isRecord(w)) return 'world';
  if (!finite(w.clockMs) || (w.clockMs as number) < 0) return 'world.clockMs';
  if (!int(w.day) || (w.day as number) < 1) return 'world.day';
  if (!finite(w.cycleMs) || (w.cycleMs as number) < 0 || (w.cycleMs as number) >= CYCLE_MS) return 'world.cycleMs';
  if (!count(w.lastMorning) || (w.lastMorning as number) > (w.day as number)) return 'world.lastMorning';
  if (!count(w.lastNight) || (w.lastNight as number) > (w.day as number)) return 'world.lastNight';
  if (!finite(w.weatherSeed)) return 'world.weatherSeed';
  if (w.weather !== null && !(isRecord(w.weather) && typeof w.weather.id === 'string' && int(w.weather.day))) return 'world.weather';

  if (!isRecord(d.player) || !finite(d.player.tx) || !finite(d.player.ty)) return 'player';
  if (d.player.mode !== 'onFoot' && d.player.mode !== 'aboard') return 'player.mode';
  if (!isRecord(d.captainBoat) || !finite(d.captainBoat.tx) || !finite(d.captainBoat.ty)) return 'captainBoat';
  if (d.captainBoat.dockedAt !== null && typeof d.captainBoat.dockedAt !== 'string') return 'captainBoat.dockedAt';
  if (typeof d.captainBoat.lastDock !== 'string') return 'captainBoat.lastDock';
  if (!count(d.coins)) return 'coins';
  if (!countMap(d.depot)) return 'depot';

  const m = d.market;
  if (!isRecord(m)) return 'market';
  if (m.fishOfTheDay !== null && typeof m.fishOfTheDay !== 'string') return 'market.fishOfTheDay';
  if (!countMap(m.stallSold) || !count(m.stallUnits) || !count(m.saleSerial)) return 'market.stall';

  const r = d.reputation;
  if (!isRecord(r) || !count(r.stars)) return 'reputation.stars';
  if (!isRecord(r.carry) || !Object.values(r.carry).every(finite)) return 'reputation.carry';
  if (!stringList(r.paidKeys)) return 'reputation.paidKeys';

  const c = d.construction;
  if (!isRecord(c) || !isRecord(c.levels) || !Object.values(c.levels).every(count)) return 'construction.levels';
  if (!isRecord(c.plots) || !Object.values(c.plots).every((p) => typeof p === 'string')) return 'construction.plots';
  if (c.site !== null && !isSite(c.site)) return 'construction.site';
  if (!stringList(c.questRepairs)) return 'construction.questRepairs';

  const f = d.fleet;
  if (!isRecord(f) || !count(f.serial) || !Array.isArray(f.boats)) return 'fleet';
  for (const b of f.boats) {
    const problem = boatProblem(b);
    if (problem) return `fleet.boats.${problem}`;
  }

  if (!stringList(d.licenses)) return 'licenses';
  if (readQuestSave(d.quests) === null) return 'quests';
  const questProblem = questsProblem(d.quests as RawSave);
  if (questProblem) return `quests.${questProblem}`;

  const a = d.ads;
  if (!isRecord(a) || !int(a.day) || (a.day as number) < 1 || !countMap(a.rewardedToday)) return 'ads';
  if (a.lastInterstitialDay !== null && !count(a.lastInterstitialDay)) return 'ads.lastInterstitialDay';
  if (a.lastRewardedClockMs !== null && !finite(a.lastRewardedClockMs)) return 'ads.lastRewardedClockMs';
  // v4 (P15): the expansion block must be an object; its sections are read leniently (Expansion.restore).
  if (!isRecord(d.ext)) return 'ext';
  return null;
}

const QUEST_STATUSES: readonly unknown[] = ['locked', 'available', 'in-progress', 'completed', 'claimed'];

function questsProblem(q: RawSave): string | null {
  if (!count(q.day) || (q.day as number) < 1 || !stringList(q.paid)) return 'day';
  const story = q.story as RawSave;
  if (!count(story.storyIndex)) return 'story.storyIndex';
  for (const s of story.quests as unknown[]) {
    if (!isRecord(s) || typeof s.id !== 'string' || !QUEST_STATUSES.includes(s.status) || !Array.isArray(s.progress) || !s.progress.every(count)) {
      return 'story.quests';
    }
  }
  const daily = q.daily as RawSave;
  if (daily.day !== null && !(count(daily.day) && (daily.day as number) >= 1)) return 'daily.day';
  if (typeof daily.bonusClaimed !== 'boolean') return 'daily.bonusClaimed';
  for (const e of daily.quests as unknown[]) {
    if (!isRecord(e) || typeof e.id !== 'string' || !QUEST_STATUSES.includes(e.status) || !count(e.progress)) return 'daily.quests';
    if (!isRecord(e.reward) || !count(e.reward.coins) || !count(e.reward.stars)) return 'daily.reward';
  }
  const orders = q.orders as RawSave;
  if (!count(orders.serial) || (orders.filledDay !== null && !count(orders.filledDay)) || !Array.isArray(orders.history)) return 'orders';
  for (const o of [...(orders.orders as unknown[]), ...(orders.history as unknown[])]) {
    if (!isRecord(o) || typeof o.id !== 'string' || typeof o.status !== 'string' || !Array.isArray(o.lines) || !count(o.reward)) return 'orders.entry';
    if (!o.lines.every((l) => isRecord(l) && typeof l.speciesId === 'string' && count(l.quantity))) return 'orders.lines';
    if (!count(o.createdDay) || !count(o.expiresDay) || !finite(o.premium)) return 'orders.days';
  }
  return null;
}

function boatProblem(b: unknown): string | null {
  if (!isRecord(b)) return 'entry';
  if (typeof b.id !== 'string' || typeof b.typeId !== 'string' || typeof b.name !== 'string') return 'id';
  if (!count(b.berth) || typeof b.status !== 'string' || !count(b.tripsCompleted)) return 'state';
  if (b.trip !== null) {
    const t = b.trip;
    if (!isRecord(t) || typeof t.regionId !== 'string' || ![t.startedAt, t.returnsAt, t.unloadEndsAt].every(finite) || !count(t.fuelPaid)) return 'trip';
  }
  if (!fishList(b.cargo) || !fishList(b.caught)) return 'cargo';
  if (b.lastReport !== null) {
    const r = b.lastReport;
    if (!isRecord(r) || typeof r.regionId !== 'string' || !fishList(r.caught) || !finite(r.units) || !finite(r.finishedAt)) return 'lastReport';
  }
  return null;
}

function isSite(s: unknown): boolean {
  return (
    isRecord(s) &&
    typeof s.buildingId === 'string' &&
    (s.plotId === null || typeof s.plotId === 'string') &&
    int(s.targetLevel) &&
    count(s.price) &&
    finite(s.startedAt) &&
    finite(s.endsAt)
  );
}

function isRecord(v: unknown): v is RawSave {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function finite(v: unknown): boolean {
  return typeof v === 'number' && Number.isFinite(v);
}

function int(v: unknown): boolean {
  return typeof v === 'number' && Number.isSafeInteger(v);
}

/** A non-negative safe whole number. */
function count(v: unknown): boolean {
  return int(v) && (v as number) >= 0;
}

function countMap(v: unknown): boolean {
  return isRecord(v) && Object.values(v).every(count);
}

function stringList(v: unknown): boolean {
  return Array.isArray(v) && v.every((s) => typeof s === 'string');
}

function fishList(v: unknown): boolean {
  return Array.isArray(v) && v.every((f) => isRecord(f) && typeof f.speciesId === 'string' && count(f.count));
}
