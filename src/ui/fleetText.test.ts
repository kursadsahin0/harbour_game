import { describe, expect, it } from 'vitest';
import { boatTripTimes, boatZones, catchBaseValue, catchSummary, formatDuration, returnedMessage, waitingMessage } from './fleetText';

describe('fleet texts', () => {
  it('formats trip times', () => {
    expect(formatDuration(75_000)).toBe('1:15');
    expect(formatDuration(42_100)).toBe('43 sn');
    expect(formatDuration(0)).toBe('0 sn');
    expect(formatDuration(150_000)).toBe('2:30');
  });

  it('summarises a catch, biggest first', () => {
    const fish = [
      { speciesId: 'anchovy', count: 2 },
      { speciesId: 'sardine', count: 5 },
      { speciesId: 'horse-mackerel', count: 3 },
      { speciesId: 'red-mullet', count: 1 },
      { speciesId: 'golden-goby', count: 1 },
    ];
    expect(catchSummary(fish)).toBe('Sardalya ×5, İstavrit ×3, Hamsi ×2 +2 tür');
    expect(catchSummary([])).toBe('boş');
    expect(catchBaseValue(fish)).toBe(2 * 3 + 5 * 4 + 3 * 5 + 12 + 40);
  });

  it('lists the zones and trip times of each boat', () => {
    expect(boatZones('rowboat')).toBe('B1');
    expect(boatZones('motorSkiff')).toBe('B1 · B2');
    expect(boatTripTimes('rowboat')).toBe('B1 1:15');
    expect(boatTripTimes('trawler')).toBe('B2 1:40 · B3 2:30');
  });

  it('writes the harbor messages', () => {
    expect(returnedMessage('Kayık 1', [{ speciesId: 'anchovy', count: 12 }])).toBe('⛵ Kayık 1 döndü: 12 balık depoya girdi (Hamsi ×12).');
    expect(waitingMessage('Kayık 1', [{ speciesId: 'anchovy', count: 7 }])).toContain('7 birim teknede');
  });
});

describe('fleet HUD line', () => {
  it('lists busy boats only, and is empty when all are in harbor', async () => {
    const { fleetHudLine } = await import('./fleetText');
    const base = { typeId: 'rowboat' as const, berth: 0, trip: null, cargo: [], lastReport: null, tripsCompleted: 0 };
    const trips = { progress: (id: string) => (id === 'a' ? { elapsedMs: 0, totalMs: 75_000, remainingMs: 42_000, fraction: 0 } : null) };
    expect(fleetHudLine([{ ...base, id: 'a', name: 'Kayık 1', status: 'docked' }], trips)).toBe('');
    expect(
      fleetHudLine(
        [
          { ...base, id: 'a', name: 'Kayık 1', status: 'at-sea' },
          { ...base, id: 'b', name: 'Kayık 2', status: 'waiting-storage' },
        ],
        trips,
      ),
    ).toBe('⛵ Kayık 1 42 sn · Kayık 2 📦 depo dolu');
  });
});
