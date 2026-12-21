import { describe, expect, it } from 'vitest';
import { FISHING_SPOTS } from '../../data/ext/fishingSpots';
import { POIS } from '../../data/ext/pois';
import { RODS } from '../../data/ext/rods';
import { checkCast, HARBOR_CAST_PROBE } from '../castRules';
import { coveSpot, spotCast, WORLD_SPOT_PROBE } from './spotCast';
import { fightTaps, rollSpotCatch, seeded, shoalActive, shoalsOf, spotChances } from './spotFishing';

const DIRS = [
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: 0, y: 1 },
  { x: 0, y: -1 },
  { x: 0.894, y: 0.447 },
  { x: -0.894, y: 0.447 },
  { x: 0.894, y: -0.447 },
  { x: -0.894, y: -0.447 },
];

/** Every deck tile from which some facing casts into the spot. */
function castsInto(spotId: string, rodTier = 3): number {
  let n = 0;
  for (let ty = -60; ty < 170; ty++) {
    for (let tx = -30; tx < 120; tx++) {
      if (!WORLD_SPOT_PROBE.isDeck(tx, ty)) continue;
      for (const d of DIRS) if (spotCast({ tx: tx + 0.5, ty: ty + 0.5 }, d, rodTier, () => false).spot?.id === spotId) n++;
    }
  }
  return n;
}

describe('fishing spots (GDD 21 §21.3)', () => {
  it('every deck spot can be cast into from some deck tile', () => {
    for (const s of FISHING_SPOTS) expect(castsInto(s.id), s.id).toBeGreaterThan(0);
  });

  it('the starting pier still works exactly where the original rule allowed it', () => {
    for (let ty = 8; ty < 24; ty++) {
      for (let tx = 6; tx < 24; tx++) {
        for (const d of DIRS) {
          const feet = { tx: tx + 0.5, ty: ty + 0.5 };
          if (checkCast(feet, d, HARBOR_CAST_PROBE).ok) expect(spotCast(feet, d, 0, () => false).spot?.id).toBe('lh-pier');
        }
      }
    }
  });

  it('the outer pier needs a fibreglass rod or better', () => {
    expect(castsInto('lh-outer', 0)).toBeGreaterThan(0);
    let weak = 0;
    for (let ty = 6; ty < 26; ty++) {
      for (let tx = 6; tx < 24; tx++) {
        for (const d of DIRS) {
          const c = spotCast({ tx: tx + 0.5, ty: ty + 0.5 }, d, 0, () => false);
          if (c.spot?.id === 'lh-outer') {
            expect(c.ok).toBe(false);
            expect(c.rodTooWeak).toBe(true);
            weak++;
          }
        }
      }
    }
    expect(weak).toBeGreaterThan(0);
  });

  it('a cove opens only once discovered, from its shore', () => {
    for (const p of POIS.filter((x) => x.kind === 'cove')) {
      const spot = coveSpot(p.id);
      expect(spot).not.toBeNull();
      let open = 0;
      let closed = 0;
      for (let ty = Math.floor(p.ty) - 4; ty <= p.ty + 4; ty++) {
        for (let tx = Math.floor(p.tx) - 4; tx <= p.tx + 4; tx++) {
          if (!WORLD_SPOT_PROBE.isLand(tx, ty)) continue;
          for (const d of DIRS) {
            const feet = { tx: tx + 0.5, ty: ty + 0.5 };
            if (spotCast(feet, d, 0, (id) => id === p.id).spot?.id === p.id) open++;
            if (spotCast(feet, d, 0, () => false).spot?.id === p.id) closed++;
          }
        }
      }
      expect(open, p.id).toBeGreaterThan(0);
      expect(closed).toBe(0);
    }
  });

  it('chances follow the conditions: night fish only at night, more rare fish with a better rod', () => {
    const outer = FISHING_SPOTS.find((s) => s.id === 'lh-outer')!;
    const base = { perfect: false, rarityBonus: 1, shoal: false, bait: false, season: 'spring' as const, raining: false };
    const day = spotChances(outer, { ...base, part: 'day', rod: RODS.fiberglass, rodTier: 1 });
    const night = spotChances(outer, { ...base, part: 'night', rod: RODS.fiberglass, rodTier: 1 });
    expect([...day.values()].reduce((a, b) => a + b, 0)).toBeCloseTo(1);
    expect(day.has('conger')).toBe(false);
    expect(night.has('conger')).toBe(true);
    // The conger needs a fibreglass rod (minRod 1) even at night.
    expect(spotChances(outer, { ...base, part: 'night', rod: RODS.bamboo, rodTier: 0 }).has('conger')).toBe(false);
    const rareOf = (m: Map<string, number>) => [...m].filter(([id]) => ['golden-goby', 'conger'].includes(id)).reduce((sum, [, v]) => sum + v, 0);
    const carbon = spotChances(outer, { ...base, part: 'night', rod: RODS.carbon, rodTier: 2 });
    expect(rareOf(carbon)).toBeGreaterThan(rareOf(night));
  });

  it('rolls a catch from the table and the legendary first when it may bite', () => {
    const sp = FISHING_SPOTS.find((s) => s.id === 'saltmere')!;
    const c = { perfect: true, rarityBonus: 1, shoal: false, bait: false, season: 'summer' as const, raining: false, part: 'day' as const, rod: RODS.bamboo, rodTier: 0 };
    const rng = seeded(1);
    const got = new Set<string>();
    for (let i = 0; i < 400; i++) got.add(rollSpotCatch(rng, sp, c)?.id ?? 'none');
    expect(got.has('none')).toBe(false);
    for (const id of got) expect(Object.keys(sp.table).concat(sp.legendary ? [sp.legendary.speciesId] : [])).toContain(id);
  });

  it('fights: taps go down with the rod, the line and a Perfect hook, never below 2', () => {
    expect(fightTaps('sardine', RODS.bamboo, false, false)).toBe(0);
    const strong = fightTaps('bluefin-tuna', RODS.bamboo, false, false);
    expect(strong).toBeGreaterThan(fightTaps('bluefin-tuna', RODS.carbon, true, true));
    expect(fightTaps('bluefin-tuna', RODS.master, true, true)).toBeGreaterThanOrEqual(2);
  });

  it('shoals are the same after a reload and stay inside 07:00–20:00', () => {
    for (let day = 1; day < 30; day++) {
      const a = shoalsOf(1303, day, 'lh-pier', 3);
      expect(shoalsOf(1303, day, 'lh-pier', 3)).toEqual(a);
      for (const w of a) {
        expect(w.startMinute).toBeGreaterThanOrEqual(7 * 60);
        expect(w.startMinute + w.minutes).toBeLessThanOrEqual(20 * 60);
        expect(shoalActive(a, w.startMinute)).not.toBeNull();
      }
    }
  });
});
