import { describe, expect, it } from 'vitest';
import { BOAT_ORDER, BOAT_TYPES, STARTING_BERTHS } from './boats';
import { ALL_SPECIES, OFFSHORE_SPECIES } from './fishing';
import { REGION_ORDER, SEA_REGIONS } from './seaRegions';

describe('boat data (GDD 6.3, 7.3)', () => {
  it('uses the GDD prices, unlocks and holds', () => {
    expect(BOAT_TYPES.rowboat).toMatchObject({ nameTr: 'Kayık', price: 350, unlockHarborLevel: 1, capacityUnits: 12, crew: 1 });
    expect(BOAT_TYPES.motorSkiff).toMatchObject({ nameTr: 'Motorbot', price: 1800, unlockHarborLevel: 3, capacityUnits: 24, crew: 1 });
    expect(BOAT_TYPES.trawler).toMatchObject({ price: 7500, unlockHarborLevel: 4, capacityUnits: 70, crew: 2 });
  });

  it('uses the GDD trip times, unloading, fuel and upkeep', () => {
    expect(BOAT_TYPES.rowboat.trips).toEqual({ z1: { seconds: 75, perDay: 4 } });
    expect(BOAT_TYPES.motorSkiff.trips).toEqual({ z1: { seconds: 55, perDay: 6 }, z2: { seconds: 90, perDay: 4 } });
    expect(BOAT_TYPES.trawler.trips).toEqual({ z2: { seconds: 100, perDay: 3 }, z3: { seconds: 150, perDay: 2 } });
    expect([BOAT_TYPES.rowboat.unloadSeconds, BOAT_TYPES.motorSkiff.unloadSeconds, BOAT_TYPES.trawler.unloadSeconds]).toEqual([5, 5, 8]);
    expect([BOAT_TYPES.rowboat.fuelPerTrip, BOAT_TYPES.motorSkiff.fuelPerTrip, BOAT_TYPES.trawler.fuelPerTrip]).toEqual([0, 8, 25]);
    expect([BOAT_TYPES.rowboat.upkeepPerDay, BOAT_TYPES.motorSkiff.upkeepPerDay, BOAT_TYPES.trawler.upkeepPerDay]).toEqual([5, 15, 40]);
  });

  it('fits the GDD trips per day into the 300 s launch window', () => {
    for (const id of BOAT_ORDER) {
      for (const trip of Object.values(BOAT_TYPES[id].trips)) {
        expect(Math.ceil(300 / trip.seconds)).toBe(trip.perDay);
      }
    }
  });

  it('starts the Old Pier with two berths', () => {
    expect(STARTING_BERTHS).toBe(2);
  });
});

describe('sea region data (GDD 18.4, 13.2)', () => {
  it('opens zone 1 at level 1, zone 2 at level 3 with a 600 ₵ license, and keeps zone 3 for Phase 2', () => {
    expect(SEA_REGIONS.z1).toMatchObject({ nameTr: 'Liman Sığlığı', unlockHarborLevel: 1, needsLicense: false, inMvp: true });
    expect(SEA_REGIONS.z2).toMatchObject({ nameTr: 'Kıyı Resifi', unlockHarborLevel: 3, needsLicense: true, licensePrice: 600, inMvp: true });
    expect(SEA_REGIONS.z3).toMatchObject({ nameTr: 'Açık Deniz', unlockHarborLevel: 5, needsLicense: true, inMvp: false });
  });

  it('keeps every zone table at exactly 100 and uses known species', () => {
    const known = new Set(ALL_SPECIES.map((s) => s.id));
    for (const id of REGION_ORDER) {
      const table = SEA_REGIONS[id].table;
      expect(table.reduce((sum, e) => sum + e.weight, 0)).toBe(100);
      for (const e of table) {
        expect(known.has(e.speciesId), e.speciesId).toBe(true);
      }
    }
  });

  it('copies the GDD zone 2 and zone 3 tables', () => {
    const byId = Object.fromEntries(OFFSHORE_SPECIES.map((s) => [s.id, s]));
    expect(byId['sea-bass']).toMatchObject({ nameTr: 'Levrek', baseValue: 22, units: 2, rarity: 'uncommon' });
    expect(byId['moonscale-snapper']).toMatchObject({ baseValue: 200, units: 1, rarity: 'epic' });
    expect(byId['bluefin-tuna']).toMatchObject({ nameTr: 'Orkinos', baseValue: 400, units: 6, rarity: 'epic' });
    expect(SEA_REGIONS.z2.table.find((e) => e.speciesId === 'mackerel')?.weight).toBe(35);
    expect(SEA_REGIONS.z3.table.find((e) => e.speciesId === 'mackerel')?.weight).toBe(16);
  });

  it('lets each boat go only where the GDD allows', () => {
    expect(Object.keys(BOAT_TYPES.rowboat.trips)).toEqual(['z1']);
    expect(Object.keys(BOAT_TYPES.motorSkiff.trips)).toEqual(['z1', 'z2']);
    expect(Object.keys(BOAT_TYPES.trawler.trips)).toEqual(['z2', 'z3']);
  });

  it('gives zone 1 boats the same table as the rod', () => {
    expect(SEA_REGIONS.z1.table.map((e) => e.speciesId)).toEqual(['anchovy', 'sardine', 'horse-mackerel', 'red-mullet', 'blue-crab', 'golden-goby']);
  });
});
