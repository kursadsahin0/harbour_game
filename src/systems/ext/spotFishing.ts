import { ALL_SPECIES, MAX_RARITY_MULTIPLIER, PERFECT_MULTIPLIER, type SpeciesDef } from '../../data/fishing';
import { bitesNow, extOf, isRarePlus, type Conditions } from '../../data/ext/species';
import type { SpotDef } from '../../data/ext/fishingSpots';
import type { RodTier } from '../../data/ext/rods';
import type { Rng } from '../fishRoll';

/**
 * Rod catches at a fishing spot (GDD 21 §21.3). Pure: the scene passes the spot, the conditions
 * and a random source.
 *
 * Order of multipliers on one entry: in season ×1.5 → Uncommon+ × (Perfect ×1.5 × buildings ×
 * weather, capped ×4, as in zone 1) → Rare+ × rod bonus × shoal ×2 × bait ×1.25. Entries whose
 * conditions fail are removed. The spot's legendary is rolled first, like the Old Gray.
 */
export interface SpotContext extends Conditions {
  readonly perfect: boolean;
  /** Buildings × weather rarity multiplier on Uncommon+. */
  readonly rarityBonus: number;
  readonly rod: RodTier;
  readonly shoal: boolean;
  readonly bait: boolean;
}

const BY_ID = new Map(ALL_SPECIES.map((s) => [s.id, s]));

export function spotTable(spot: SpotDef, c: SpotContext): Array<{ species: SpeciesDef; weight: number }> {
  const uncommon = Math.min((c.perfect ? PERFECT_MULTIPLIER : 1) * Math.max(1, c.rarityBonus), MAX_RARITY_MULTIPLIER);
  const out: Array<{ species: SpeciesDef; weight: number }> = [];
  for (const [id, base] of Object.entries(spot.table)) {
    const species = BY_ID.get(id);
    if (!species || base <= 0 || !bitesNow(id, c)) continue;
    let w = base;
    if (extOf(id).peak.includes(c.season)) w *= 1.5;
    if (species.rarity !== 'common') w *= uncommon;
    if (isRarePlus(species.rarity)) w *= c.rod.rareBonus * (c.shoal ? 2 : 1) * (c.bait ? 1.25 : 1);
    out.push({ species, weight: w });
  }
  return out;
}

/** Chance of each species on one successful hook at this spot (legendary excluded). Sums to 1. */
export function spotChances(spot: SpotDef, c: SpotContext): Map<string, number> {
  const t = spotTable(spot, c);
  const total = t.reduce((s, e) => s + e.weight, 0);
  return new Map(t.map((e) => [e.species.id, total > 0 ? e.weight / total : 0]));
}

/** The catch of one successful hook at a spot. Null only if nothing bites there now. */
export function rollSpotCatch(rng: Rng, spot: SpotDef, c: SpotContext): SpeciesDef | null {
  if (spot.legendary && bitesNow(spot.legendary.speciesId, c)) {
    const chance = spot.legendary.chance * c.rod.legendaryBonus * (c.shoal ? 2 : 1);
    if (rng() < chance) return BY_ID.get(spot.legendary.speciesId) ?? null;
  }
  const table = spotTable(spot, c);
  const total = table.reduce((s, e) => s + e.weight, 0);
  if (total <= 0) return null;
  let roll = rng() * total;
  for (const e of table) {
    roll -= e.weight;
    if (roll < 0) return e.species;
  }
  return table[table.length - 1].species;
}

/** Fight (GDD 21 §21.3): taps needed in FIGHT_MS, after the rod and line reductions. 0 = no fight. */
export const FIGHT_MS = 3000;
const FIGHT_TAPS = [0, 4, 6, 9] as const;

export function fightTaps(speciesId: string, rod: RodTier, sturdyLine: boolean, perfect: boolean): number {
  const f = extOf(speciesId).fight;
  if (f === 0) return 0;
  const raw = FIGHT_TAPS[f] - rod.fightReduction - (sturdyLine ? 1 : 0) - (perfect ? 1 : 0);
  return Math.max(2, raw);
}

/**
 * Shoals (GDD 03 §5.3): 0–2 per spot per day, 40 s of game time each, placed between 07:00 and
 * 20:00. Deterministic from the world seed, the day and the spot, so a reload keeps them.
 */
export const SHOAL_SECONDS = 40;

export interface ShoalWindow {
  /** Minute of the day the shoal arrives. */
  readonly startMinute: number;
  /** Length in game minutes (40 real seconds at the day's pace). */
  readonly minutes: number;
}

export function hash32(...parts: Array<number | string>): number {
  let h = 2166136261;
  for (const p of parts) {
    const s = String(p);
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    h ^= 0x9e3779b9;
  }
  return h >>> 0;
}

/** A small seeded random source (mulberry32). */
export function seeded(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** `minutesPerRealSecond`: game minutes that pass in one real second (WorldTime pace). */
export function shoalsOf(seed: number, day: number, spotId: string, minutesPerRealSecond: number): ShoalWindow[] {
  const rng = seeded(hash32(seed, day, spotId, 'shoal'));
  const r = rng();
  const count = r < 0.3 ? 0 : r < 0.8 ? 1 : 2;
  const minutes = Math.max(5, Math.round(SHOAL_SECONDS * minutesPerRealSecond));
  const out: ShoalWindow[] = [];
  for (let i = 0; i < count; i++) {
    const start = 7 * 60 + Math.floor(rng() * (13 * 60 - minutes));
    out.push({ startMinute: start, minutes });
  }
  return out.sort((a, b) => a.startMinute - b.startMinute);
}

export function shoalActive(windows: readonly ShoalWindow[], minuteOfDay: number): ShoalWindow | null {
  return windows.find((w) => minuteOfDay >= w.startMinute && minuteOfDay < w.startMinute + w.minutes) ?? null;
}
