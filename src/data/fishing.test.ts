import { describe, expect, it } from 'vitest';
import { ALL_SPECIES, BAMBOO_ROD, FISHING_TIMING, LEGENDARY_SPECIES, RARITY_LABEL_TR, ZONE_1_SPECIES } from './fishing';

describe('fishing data', () => {
  it('uses unique species ids', () => {
    const ids = ALL_SPECIES.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('keeps the zone 1 weights at exactly 100', () => {
    expect(ZONE_1_SPECIES.reduce((sum, s) => sum + s.weight, 0)).toBe(100);
  });

  it('matches the GDD zone 1 rarity and value table', () => {
    const byId = Object.fromEntries(ZONE_1_SPECIES.map((s) => [s.id, s]));
    expect(byId['anchovy']).toMatchObject({ nameTr: 'Hamsi', rarity: 'common', baseValue: 3, weight: 30 });
    expect(byId['red-mullet']).toMatchObject({ nameTr: 'Barbunya', rarity: 'uncommon', baseValue: 12, weight: 10 });
    expect(byId['blue-crab']).toMatchObject({ nameTr: 'Mavi Yengeç', rarity: 'uncommon', baseValue: 15, weight: 4 });
    expect(byId['golden-goby']).toMatchObject({ nameTr: 'Altın Kaya Balığı', rarity: 'rare', baseValue: 40, weight: 1 });
  });

  it('keeps the legendary out of the weighted table', () => {
    expect(ZONE_1_SPECIES.some((s) => s.id === LEGENDARY_SPECIES.id)).toBe(false);
    expect(LEGENDARY_SPECIES).toMatchObject({ nameTr: 'Yaşlı Boz', rarity: 'legendary', baseValue: 1000 });
  });

  it('has a label for every rarity used by the species', () => {
    for (const s of ALL_SPECIES) {
      expect(RARITY_LABEL_TR[s.rarity]).toBeTruthy();
    }
  });

  it('keeps the hook windows in order: perfect inside good', () => {
    expect(FISHING_TIMING.perfectWindowMs).toBeLessThan(BAMBOO_ROD.goodWindowMs);
    expect(BAMBOO_ROD.waitMinMs).toBeLessThan(BAMBOO_ROD.waitMaxMs);
  });
});
