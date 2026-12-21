import type { HomeRegion } from './species';
import { pick } from '../../i18n';

/**
 * NPCs of the harbor towns (GDD 21 §21.5). A routine is a list of keyframes: the NPC is at
 * `at` from minute `m` of the day; before the next keyframe it walks there (WALK_MINUTES).
 * Every sampled point of a routine is walkable (npcs.test.ts). Tobias keeps his fixed spot.
 */
export type NpcId = 'tobias' | 'mira' | 'pell' | 'ferro' | 'nell' | 'bram' | 'corvin';
export const NPC_ORDER: readonly NpcId[] = ['tobias', 'mira', 'pell', 'ferro', 'nell', 'bram', 'corvin'];

export interface Keyframe {
  readonly m: number;
  readonly tx: number;
  readonly ty: number;
  /**
   * While standing here, the NPC strolls to these offsets (tiles) and back, one after the other
   * (PACE_* below), so nobody stands frozen for hours. Each path is walkable (npcs.test.ts).
   * None at night spots: they sleep.
   */
  readonly pace?: ReadonlyArray<readonly [number, number]>;
}

export interface NpcLook {
  readonly hat: 'cap' | 'scarf' | 'none' | 'beanie' | 'tricorn';
  readonly hair: string;
  readonly coat: string;
  readonly legs: string;
  readonly beard: boolean;
  readonly apron: boolean;
}

/** What talking to the NPC offers besides the dialogue (a shop or a screen). */
export type NpcService = 'shipyard' | 'trade' | 'office' | 'collector' | 'diver' | null;

export interface NpcDef {
  readonly id: NpcId;
  readonly nameTr: string;
  readonly nameEn: string;
  readonly roleTr: string;
  readonly roleEn: string;
  readonly region: HomeRegion;
  readonly look: NpcLook;
  /** Sorted by minute. The last keyframe wraps to the first. */
  readonly routine: readonly Keyframe[];
  readonly service: NpcService;
  /** Species it loves as a gift (+6 instead of +2). */
  readonly likes: readonly string[];
  /** Relationship perk at tier 3 and 5 (GDD 21 §21.5). */
  readonly perkTr: string;
  readonly perkEn: string;
}

/** Minutes an NPC needs between two keyframes. */
export const WALK_MINUTES = 40;

/** One stroll: PACE_WALK out, PACE_STAY there, PACE_WALK back, PACE_STAY home = PACE_CYCLE game minutes. */
export const PACE_WALK = 6;
export const PACE_STAY = 9;
export const PACE_CYCLE = 2 * (PACE_WALK + PACE_STAY);

export const NPCS: Readonly<Record<NpcId, NpcDef>> = {
  tobias: {
    id: 'tobias',
    nameTr: 'Yaşlı Tobias',
    nameEn: 'Old Tobias',
    roleTr: 'Emekli balıkçı',
    roleEn: 'Retired fisherman',
    region: 'A',
    look: { hat: 'cap', hair: 'fishGrey', coat: 'net', legs: 'roof', beard: true, apron: false },
    routine: [{ m: 0, tx: 9.5, ty: 12.45 }],
    service: null,
    likes: ['old-gray', 'conger', 'sea-bass'],
    perkTr: 'Kademe 3: Yaşlı Boz’un yerini söyler.',
    perkEn: 'Tier 3: tells you where the Old Gray hides.',
  },
  mira: {
    id: 'mira',
    nameTr: 'Mira',
    nameEn: 'Mira',
    roleTr: 'Balık satıcısı',
    roleEn: 'Fishmonger',
    region: 'A',
    look: { hat: 'scarf', hair: 'hullRed', coat: 'hullGreen', legs: 'cloth', beard: false, apron: true },
    routine: [
      { m: 0, tx: -3.5, ty: 9.5 },
      { m: 7 * 60 + 20, tx: -0.5, ty: 9.5 },
      { m: 8 * 60, tx: 0.5, ty: 16.5, pace: [[-1.5, 0], [0, 1.5]] },
      { m: 18 * 60, tx: 0.5, ty: 9.5 },
      { m: 18 * 60 + 40, tx: -3.5, ty: 9.5 },
    ],
    service: null,
    likes: ['red-mullet', 'sardine', 'golden-goby'],
    perkTr: 'Kademe 3 ve 5: tezgâh satışları +%3.',
    perkEn: 'Tier 3 and 5: stall sales +3%.',
  },
  pell: {
    id: 'pell',
    nameTr: 'Pell',
    nameEn: 'Pell',
    roleTr: 'Genç balıkçı',
    roleEn: 'Young fisher',
    region: 'A',
    look: { hat: 'beanie', hair: 'hair', coat: 'hullBlue', legs: 'roof', beard: false, apron: false },
    routine: [
      { m: 0, tx: -9.5, ty: 11.5 },
      { m: 6 * 60 + 20, tx: 5.5, ty: 11.5 },
      { m: 7 * 60, tx: 12.5, ty: 11.5 },
      { m: 7 * 60 + 40, tx: 12.5, ty: 16.5, pace: [[1.5, 0], [0, 1.5]] },
      { m: 13 * 60, tx: 12.5, ty: 11.5 },
      { m: 13 * 60 + 40, tx: 19.5, ty: 11.5 },
      { m: 14 * 60 + 20, tx: 19.5, ty: 15.5, pace: [[-1.5, 0], [0, -1.5]] },
      { m: 19 * 60, tx: 19.5, ty: 11.5 },
      { m: 19 * 60 + 40, tx: 5.5, ty: 11.5 },
      { m: 20 * 60 + 20, tx: -9.5, ty: 11.5 },
    ],
    service: null,
    likes: ['anchovy', 'horse-mackerel', 'garfish'],
    perkTr: 'Kademe 3: Pell’i işe almak ücretsiz.',
    perkEn: 'Tier 3: hiring Pell costs nothing.',
  },
  ferro: {
    id: 'ferro',
    nameTr: 'Usta Ferro',
    nameEn: 'Master Ferro',
    roleTr: 'Tekne ustası',
    roleEn: 'Boatwright',
    region: 'A',
    look: { hat: 'none', hair: 'woodDark', coat: 'tarred', legs: 'woodDark', beard: true, apron: true },
    routine: [
      { m: 0, tx: -12.5, ty: 21.5 },
      { m: 6 * 60 + 40, tx: -3.5, ty: 21.5 },
      { m: 7 * 60 + 20, tx: 0.5, ty: 26.5, pace: [[1.5, 0], [0, 1.5]] },
      { m: 20 * 60, tx: -3.5, ty: 21.5 },
      { m: 20 * 60 + 40, tx: -12.5, ty: 21.5 },
    ],
    service: 'shipyard',
    likes: ['sea-bream', 'cod', 'mackerel'],
    perkTr: 'Kademe 3: tamir −%20.',
    perkEn: 'Tier 3: repairs −20%.',
  },
  nell: {
    id: 'nell',
    nameTr: 'Nell',
    nameEn: 'Nell',
    roleTr: 'Koleksiyoncu',
    roleEn: 'Collector',
    region: 'B',
    look: { hat: 'scarf', hair: 'sandPale', coat: 'coral', legs: 'cloth', beard: false, apron: false },
    routine: [
      { m: 0, tx: 86.5, ty: 77.5 },
      { m: 6 * 60 + 20, tx: 84.5, ty: 75.5 },
      { m: 7 * 60, tx: 80.5, ty: 75.5, pace: [[1.5, 0], [-1.5, 0]] },
      { m: 11 * 60, tx: 84.5, ty: 74.5, pace: [[1.5, 0], [0, -1.5]] },
      { m: 20 * 60, tx: 86.5, ty: 77.5 },
    ],
    service: 'collector',
    likes: ['parrotfish', 'sole', 'cockle'],
    perkTr: 'Kademe 3: ansiklopedide sıradaki türün ipucu.',
    perkEn: 'Tier 3: hints for the next species in the encyclopedia.',
  },
  bram: {
    id: 'bram',
    nameTr: 'Bram',
    nameEn: 'Bram',
    roleTr: 'Emekli dalgıç',
    roleEn: 'Retired diver',
    region: 'C',
    look: { hat: 'beanie', hair: 'fishGrey', coat: 'basalt', legs: 'net', beard: true, apron: false },
    routine: [
      { m: 0, tx: 91.5, ty: -42.5 },
      { m: 6 * 60 + 40, tx: 88.5, ty: -40.5, pace: [[1.5, 0], [0, 1.5]] },
      { m: 16 * 60, tx: 90.5, ty: -38.5, pace: [[-1.5, 0], [0, -1.5]] },
      { m: 21 * 60, tx: 91.5, ty: -42.5 },
    ],
    service: 'diver',
    likes: ['cod', 'monkfish', 'wolffish'],
    perkTr: 'Kademe 3: batık konumlarını haritaya işler.',
    perkEn: 'Tier 3: marks wreck locations on the map.',
  },
  corvin: {
    id: 'corvin',
    nameTr: 'Corvin Hale',
    nameEn: 'Corvin Hale',
    roleTr: 'Saltmere tüccarı',
    roleEn: 'Saltmere merchant',
    region: 'D',
    look: { hat: 'tricorn', hair: 'roof', coat: 'hullRedDark', legs: 'net', beard: false, apron: false },
    routine: [
      { m: 0, tx: 11.5, ty: 133.5 },
      { m: 7 * 60, tx: 12.5, ty: 140.5 },
      { m: 7 * 60 + 40, tx: 15.5, ty: 140.5, pace: [[1.5, 0], [0, -1.5]] },
      { m: 20 * 60 + 20, tx: 12.5, ty: 140.5 },
      { m: 21 * 60, tx: 11.5, ty: 133.5 },
    ],
    service: 'trade',
    likes: ['sturgeon', 'eel', 'grey-mullet'],
    perkTr: 'Kademe 3 ve 5: liman ücreti −%2.',
    perkEn: 'Tier 3 and 5: port fee −2%.',
  },
};

/** Where the NPC stands at this minute of the day (pure; no state to save). */
export function npcPositionAt(id: NpcId, minuteOfDay: number): { tx: number; ty: number; walking: boolean } {
  const r = NPCS[id].routine;
  if (r.length === 1) return { tx: r[0].tx, ty: r[0].ty, walking: false };
  const m = ((minuteOfDay % 1440) + 1440) % 1440;
  // The keyframe in force: the last one with m <= now (wrapping to the last of the day).
  let i = r.length - 1;
  for (let k = 0; k < r.length; k++) if (r[k].m <= m) i = k;
  const cur = r[i];
  const next = r[(i + 1) % r.length];
  const nextM = next.m > cur.m ? next.m : next.m + 1440;
  const now = m >= cur.m ? m : m + 1440;
  const walk = Math.min(WALK_MINUTES, nextM - cur.m);
  const leaveAt = nextM - walk;
  if (now < leaveAt) {
    const p = paceOffset(cur.pace, now - cur.m, leaveAt - cur.m);
    return { tx: cur.tx + p.dx, ty: cur.ty + p.dy, walking: p.walking };
  }
  const f = Math.min(1, (now - leaveAt) / walk);
  return { tx: cur.tx + (next.tx - cur.tx) * f, ty: cur.ty + (next.ty - cur.ty) * f, walking: f < 1 };
}

/**
 * The stroll around a standing spot (Keyframe.pace). Only whole half-cycles that end before the
 * NPC leaves are walked, so the route to the next keyframe always starts from the spot itself
 * (no jump). Returns the offset and whether the NPC is moving.
 */
export function paceOffset(
  pace: Keyframe['pace'],
  sinceArrive: number,
  standMinutes: number,
): { dx: number; dy: number; walking: boolean } {
  const half = PACE_WALK + PACE_STAY;
  if (!pace || pace.length === 0 || sinceArrive < 0) return { dx: 0, dy: 0, walking: false };
  // The last stroll must be home before the NPC sets off.
  if (sinceArrive >= Math.floor(standMinutes / PACE_CYCLE) * PACE_CYCLE) return { dx: 0, dy: 0, walking: false };
  const cycle = Math.floor(sinceArrive / PACE_CYCLE);
  const [ox, oy] = pace[cycle % pace.length]!;
  const t = sinceArrive - cycle * PACE_CYCLE;
  let f: number;
  let walking = false;
  if (t < PACE_WALK) {
    f = t / PACE_WALK;
    walking = true;
  } else if (t < half) f = 1;
  else if (t < half + PACE_WALK) {
    f = 1 - (t - half) / PACE_WALK;
    walking = true;
  } else f = 0;
  return { dx: ox * f, dy: oy * f, walking };
}

export function npcName(id: NpcId): string {
  return pick(NPCS[id].nameTr, NPCS[id].nameEn);
}

export function npcRole(id: NpcId): string {
  return pick(NPCS[id].roleTr, NPCS[id].roleEn);
}

export function isNpcId(v: unknown): v is NpcId {
  return typeof v === 'string' && (NPC_ORDER as readonly string[]).includes(v);
}

/** Relationship tier 0–5 from the 0–100 score (20 points each). */
export function relationTier(score: number): number {
  return Math.max(0, Math.min(5, Math.floor(score / 20)));
}
