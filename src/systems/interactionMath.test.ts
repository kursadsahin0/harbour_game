import { describe, expect, it } from 'vitest';
import { INTERACTABLES } from '../data/interactions';
import { nearestInteractable } from './interactionMath';

const targets = [
  { id: 'a', tx: 0, ty: 0 },
  { id: 'b', tx: 5, ty: 0 },
  { id: 'c', tx: 0, ty: 5 },
];

describe('nearestInteractable', () => {
  it('picks the closest of several objects in range', () => {
    expect(nearestInteractable({ tx: 4.5, ty: 0 }, targets, 2)?.id).toBe('b');
    expect(nearestInteractable({ tx: 0.2, ty: 4.4 }, targets, 2)?.id).toBe('c');
  });

  it('returns null when nothing is within the radius', () => {
    expect(nearestInteractable({ tx: 2.5, ty: 2.5 }, targets, 1)).toBeNull();
  });

  it('returns null for an empty list', () => {
    expect(nearestInteractable({ tx: 0, ty: 0 }, [], 5)).toBeNull();
  });

  it('breaks ties by list order, so the result is deterministic', () => {
    const tied = [
      { id: 'first', tx: 1, ty: 0 },
      { id: 'second', tx: -1, ty: 0 },
    ];
    expect(nearestInteractable({ tx: 0, ty: 0 }, tied, 2)?.id).toBe('first');
  });

  it('chooses the correct object in the harbor, with the real interaction points', () => {
    expect(INTERACTABLES.map((t) => t.id)).toEqual(['fishCrate', 'boat', 'depot', 'market', 'tobias', 'noticeBoard']);
    expect(nearestInteractable({ tx: 9.5, ty: 11.5 }, INTERACTABLES, 1.8)?.id).toBe('tobias');
    expect(nearestInteractable({ tx: 4.2, ty: 10.6 }, INTERACTABLES, 1.8)?.id).toBe('noticeBoard');
    const nearFishCrate = nearestInteractable({ tx: 12.5, ty: 10.5 }, INTERACTABLES, 1.8);
    expect(nearFishCrate?.id).toBe('fishCrate');
    const nearBoat = nearestInteractable({ tx: 14.5, ty: 21.5 }, INTERACTABLES, 1.8);
    expect(nearBoat?.id).toBe('boat');
    const nearDepot = nearestInteractable({ tx: 4.5, ty: 7.5 }, INTERACTABLES, 1.8);
    expect(nearDepot?.id).toBe('depot');
    const nearMarket = nearestInteractable({ tx: 4.2, ty: 14 }, INTERACTABLES, 1.8);
    expect(nearMarket?.id).toBe('market');
  });

  it('keeps the depot and market ranges apart, so E never opens the wrong screen', () => {
    const depot = INTERACTABLES.find((t) => t.id === 'depot')!;
    const market = INTERACTABLES.find((t) => t.id === 'market')!;
    expect(Math.hypot(depot.tx - market.tx, depot.ty - market.ty)).toBeGreaterThan(2 * 1.8);
  });

  it('keeps the crate panel text as specified', () => {
    expect(INTERACTABLES.find((t) => t.id === 'fishCrate')?.panel).toBe('Balık kasası — Henüz boş.');
  });

  it('keeps the fleet board out of the fishing spot range, so E at the water still casts there', () => {
    const board = INTERACTABLES.find((t) => t.id === 'boat')!;
    const market = INTERACTABLES.find((t) => t.id === 'market')!;
    expect(Math.hypot(board.tx - market.tx, board.ty - market.ty)).toBeGreaterThan(2 * 1.8);
    expect(nearestInteractable({ tx: 14.5, ty: 17 }, INTERACTABLES, 1.8)?.id).not.toBe('boat');
  });

  it('opens the depot, market and fleet screens for those, and an info panel for the crate', () => {
    expect(INTERACTABLES.find((t) => t.id === 'depot')?.kind).toBe('depot');
    expect(INTERACTABLES.find((t) => t.id === 'market')?.kind).toBe('market');
    expect(INTERACTABLES.find((t) => t.id === 'fishCrate')?.kind).toBe('panel');
    expect(INTERACTABLES.find((t) => t.id === 'boat')?.kind).toBe('fleet');
  });
});
