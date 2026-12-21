import { describe, expect, it } from 'vitest';
import { ACCESS_AREAS, accessAreaAt, BOAT_CLASS_ORDER, REGION_INFO } from '../data/world/regionAccess';
import { DOCKS } from '../data/world/ports';
import { REGIONS } from '../data/world/regions';
import { reachableOnFoot } from '../data/world/harborTerrain';
import { MAX_HARBOR_LEVEL } from '../data/progression';
import { BOAT_ORDER } from '../data/boats';
import {
  accessContext,
  accessKey,
  blockingAreaAt,
  canAccessArea,
  canAccessRegion,
  getAccessibleRegions,
  getRegionAccessRequirements,
  getRegionLockReasons,
  lockedWaterMessage,
  requirementText,
} from './regionAccess';

const fleet = (...types: string[]) => types.map((typeId) => ({ typeId }));
const ctx = (level: number, ...types: string[]) => accessContext(level, fleet(...types));

describe('region access (P13.6): harbor level + boat class, from P13.0 §8.2 and the GDD', () => {
  it('uses the planned requirements and nothing else', () => {
    expect(getRegionAccessRequirements('A')).toEqual({ harborLevel: null, boatClass: null });
    expect(getRegionAccessRequirements('B')).toEqual({ harborLevel: 3, boatClass: 'motorSkiff' });
    expect(getRegionAccessRequirements('D')).toEqual({ harborLevel: 3, boatClass: 'motorSkiff' });
    expect(getRegionAccessRequirements('C')).toEqual({ harborLevel: 5, boatClass: 'trawler' });
    expect(getRegionAccessRequirements('E')).toEqual({ harborLevel: 8, boatClass: 'purseSeiner' });
    expect(ACCESS_AREAS.find((a) => a.id === 'C-z5')?.requirement).toEqual({ harborLevel: 11, boatClass: 'purseSeiner' });
  });

  it('the boat classes follow the game data order', () => {
    expect(BOAT_CLASS_ORDER.slice(0, BOAT_ORDER.length)).toEqual(BOAT_ORDER);
  });

  it('the start region is always open, even with no boat', () => {
    expect(canAccessRegion('A', ctx(1))).toBe(true);
    expect(getAccessibleRegions(ctx(1))).toEqual(['A']);
  });

  it('needs both the level and the class: one alone is not enough', () => {
    expect(canAccessRegion('B', ctx(3, 'rowboat'))).toBe(false);
    expect(canAccessRegion('B', ctx(2, 'motorSkiff'))).toBe(false);
    expect(canAccessRegion('B', ctx(3, 'motorSkiff'))).toBe(true);
    expect(canAccessRegion('D', ctx(3, 'rowboat', 'motorSkiff'))).toBe(true);
    expect(canAccessRegion('C', ctx(5, 'motorSkiff'))).toBe(false);
    expect(canAccessRegion('C', ctx(4, 'trawler'))).toBe(false);
    expect(canAccessRegion('C', ctx(5, 'trawler'))).toBe(true);
  });

  it('a better class opens what a lower one does (a trawler opens the motorboat waters)', () => {
    expect(getAccessibleRegions(ctx(5, 'trawler'))).toEqual(['A', 'B', 'C', 'D']);
  });

  it('Far Waters and the Z5 strip stay locked in this build (level cap and Phase 2 boat)', () => {
    const best = ctx(MAX_HARBOR_LEVEL, 'rowboat', 'motorSkiff', 'trawler');
    expect(canAccessRegion('E', best)).toBe(false);
    expect(canAccessArea('C-z5', best)).toBe(false);
    expect(getRegionLockReasons('E', best).join(' ')).toMatch(/Faz 2/);
    expect(getRegionLockReasons('E', best).join(' ')).toMatch(`en yüksek Sv.${MAX_HARBOR_LEVEL}`);
  });

  it('writes every unmet condition, and none when open', () => {
    expect(getRegionLockReasons('B', ctx(1))).toEqual(['Liman Sv.3 gerekir (şu an Sv.1)', 'Motorbot gerekir (henüz teknen yok)']);
    expect(getRegionLockReasons('B', ctx(3, 'rowboat'))).toEqual(['Motorbot gerekir (en iyi teknen: Kayık)']);
    expect(getRegionLockReasons('B', ctx(3, 'motorSkiff'))).toEqual([]);
    expect(requirementText(getRegionAccessRequirements('C'))).toBe('Liman Sv.5 · Trol');
  });

  it('is worked out from live values: a new boat or level changes the key and the answer', () => {
    const before = ctx(3, 'rowboat');
    const after = ctx(3, 'rowboat', 'motorSkiff');
    expect(accessKey(before)).not.toBe(accessKey(after));
    expect(canAccessRegion('B', before)).toBe(false);
    expect(canAccessRegion('B', after)).toBe(true);
  });
});

describe('access areas use the world coordinates', () => {
  it('a tile is in the region whose rectangle holds it; the Z5 strip before the rest of C', () => {
    for (const r of REGIONS) expect(accessAreaAt(r.rect.tx0, r.rect.ty0)?.regionId).toBe(r.id);
    expect(accessAreaAt(120, -60)?.id).toBe('C-z5');
    expect(accessAreaAt(120, -40)?.id).toBe('C');
    expect(accessAreaAt(52, 52)).toBeNull(); // open sea between the regions
  });

  it('every port lies in its own region, and every map label too', () => {
    for (const d of DOCKS) expect(accessAreaAt(d.berth.tx, d.berth.ty)?.regionId).toBe(d.regionId);
    for (const i of REGION_INFO) expect(accessAreaAt(i.label.tx, i.label.ty)?.regionId).toBe(i.id);
    for (const i of REGION_INFO) if (i.dock) expect(DOCKS.find((d) => d.id === i.dock)?.regionId).toBe(i.id);
  });

  it('no other region can be reached on foot from the start: locks are needed only at sea', () => {
    for (let tx = -64; tx < 192; tx += 1) {
      for (let ty = -64; ty < 192; ty += 1) {
        if (!reachableOnFoot({ tx: tx + 0.5, ty: ty + 0.5 })) continue;
        const a = accessAreaAt(tx, ty);
        expect(a === null || a.regionId === 'A', `${tx},${ty}`).toBe(true);
      }
    }
  });
});

describe('the sea lock (blockingAreaAt)', () => {
  it('closes a locked area to a boat outside it, and opens it once the conditions are met', () => {
    expect(blockingAreaAt(80, 80, ctx(1, 'rowboat'), 'A')?.id).toBe('B');
    expect(blockingAreaAt(80, 80, ctx(1, 'rowboat'), null)?.id).toBe('B');
    expect(blockingAreaAt(80, 80, ctx(3, 'motorSkiff'), null)).toBeNull();
    expect(blockingAreaAt(52, 52, ctx(1), 'A')).toBeNull(); // open sea
  });

  it('never traps a boat already inside a locked area: its own area stays open to it', () => {
    expect(blockingAreaAt(80, 80, ctx(1, 'rowboat'), 'B')).toBeNull();
    expect(blockingAreaAt(120, -60, ctx(5, 'trawler'), 'C')?.id).toBe('C-z5');
  });

  it('says what is needed', () => {
    const area = blockingAreaAt(80, 80, ctx(1, 'rowboat'), 'A');
    expect(area && lockedWaterMessage(area)).toBe('⛔ Sandpiper Islands: bu sular için Liman Sv.3 · Motorbot gerekir');
  });
});
