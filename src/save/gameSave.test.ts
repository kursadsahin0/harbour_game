import { describe, expect, it } from 'vitest';
import { BOAT_TYPES } from '../data/boats';
import { STORY_QUESTS } from '../data/quests';
import { unitsOf } from '../systems/boatCatch';
import { rewardTxId } from '../platform/AdService';
import { SAVE_TARGET_BYTES, type SaveData } from './SaveData';
import { compactPaidKeys } from './captureSave';
import { serializeSave } from './SaveSerializer';
import { capture, frame, loadWorld, newWorld, playedWorld, roundTrip } from './saveTestKit';

/** Everything the save holds, read back from a world, for exact comparison. */
function state(world: ReturnType<typeof newWorld>): Omit<SaveData, 'savedAt'> {
  const { savedAt: _savedAt, ...rest } = capture(world);
  return rest;
}

describe('save → load keeps the game (AC-26)', () => {
  it('loads a played harbor back exactly, derived values recomputed', () => {
    const { world } = playedWorld();
    const loaded = loadWorld(roundTrip(world));
    expect(state(loaded)).toEqual(state(world));
    // Derived, not saved: recomputed from the buildings and reputation.
    expect(loaded.reputation.level).toBe(world.reputation.level);
    expect(loaded.inventory.capacity).toBe(world.inventory.capacity);
    expect(loaded.market.stallCapacity).toBe(world.market.stallCapacity);
    expect(loaded.boats.berths).toBe(world.boats.berths);
  });

  it('keeps coins exactly', () => {
    const { world } = playedWorld();
    expect(loadWorld(roundTrip(world)).economy.balance).toBe(world.economy.balance);
  });

  it('keeps the depot fish by species', () => {
    const { world } = playedWorld();
    const loaded = loadWorld(roundTrip(world));
    expect(loaded.inventory.snapshot()).toEqual(world.inventory.snapshot());
    expect(loaded.inventory.usedUnits).toBe(world.inventory.usedUnits);
  });

  it('keeps boat ownership, names, berths and trip counts', () => {
    const { world } = playedWorld();
    const loaded = loadWorld(roundTrip(world));
    expect(loaded.boats.boats.map((b) => [b.id, b.typeId, b.name, b.berth, b.tripsCompleted])).toEqual(
      world.boats.boats.map((b) => [b.id, b.typeId, b.name, b.berth, b.tripsCompleted]),
    );
  });

  it('keeps a trip under way: it returns at the same game time after the load', () => {
    const { world, seaBoat } = playedWorld();
    const loaded = loadWorld(roundTrip(world));
    const before = world.boats.get(seaBoat)!;
    const after = loaded.boats.get(seaBoat)!;
    expect(after.status).toBe('at-sea');
    expect(after.trip).toEqual(before.trip);
    expect(loaded.expeditions.progress(seaBoat)).toEqual(world.expeditions.progress(seaBoat));
    frame(loaded, before.trip!.unloadEndsAt - loaded.clock.now() + 1);
    expect(loaded.boats.get(seaBoat)!.status).not.toBe('at-sea');
  });

  it('keeps fish waiting in a hold while the depot is full, and unloads them once there is room', () => {
    const { world, waitingBoat } = playedWorld();
    const cargo = world.boats.get(waitingBoat)!.cargo;
    expect(world.boats.get(waitingBoat)!.status).toBe('waiting-storage');
    expect(cargo.length).toBeGreaterThan(0);
    const loaded = loadWorld(roundTrip(world));
    expect(loaded.boats.get(waitingBoat)!.status).toBe('waiting-storage');
    expect(loaded.boats.get(waitingBoat)!.cargo).toEqual(cargo);
    // Nothing is lost and nothing doubled: fish in the depot + hold are the same as before the save.
    const total = (w: typeof loaded): number => w.inventory.total + w.boats.boats.reduce((s, b) => s + b.cargo.reduce((n, f) => n + f.count, 0), 0);
    expect(total(loaded)).toBe(total(world));
    // Make room by selling at the wholesaler: the waiting boat unloads on the next update.
    const sell = loaded.market.quote('sardine', 40, 'wholesaler');
    expect(loaded.market.sell(sell).ok).toBe(true);
    frame(loaded, 16);
    expect(loaded.boats.get(waitingBoat)!.cargo.length === 0 || unitsOf(loaded.boats.get(waitingBoat)!.cargo) < unitsOf(cargo)).toBe(true);
  });

  it('keeps the building site and its time left; it finishes once, as before', () => {
    const { world } = playedWorld();
    const loaded = loadWorld(roundTrip(world));
    expect(loaded.construction.site).toEqual(world.construction.site);
    expect(loaded.construction.progress()).toEqual(world.construction.progress());
    const coins = loaded.economy.balance;
    frame(loaded, 7_000);
    expect(loaded.construction.levelOf('pier')).toBe(1);
    expect(loaded.construction.site).toBeNull();
    expect(loaded.economy.balance).toBe(coins); // not paid again
  });

  it('keeps the game day, the time of day and the day phase', () => {
    const { world } = playedWorld();
    world.worldTime.advanceBy(330_000); // into the night transition of day 1
    const loaded = loadWorld(roundTrip(world));
    expect(loaded.worldTime.day).toBe(world.worldTime.day);
    expect(loaded.worldTime.cycleMs).toBe(world.worldTime.cycleMs);
    expect(loaded.worldTime.phase).toBe(world.worldTime.phase);
    expect(loaded.clock.now()).toBe(world.clock.now());
  });

  it('keeps the weather and the Fish of the Day; the loaded morning does not run again', () => {
    const { world } = playedWorld();
    world.weather.force('rain');
    const loaded = loadWorld(roundTrip(world), 12345);
    expect(loaded.weather.currentState).toEqual(world.weather.currentState);
    expect(loaded.market.fishOfTheDay).toBe(world.market.fishOfTheDay);
    expect(loaded.market.soldToday('anchovy')).toBe(world.market.soldToday('anchovy'));
    expect(loaded.cycle.lastMorningDay).toBe(world.cycle.lastMorningDay);
  });

  it('keeps daily quests, their progress and rewards', () => {
    const { world } = playedWorld();
    const loaded = loadWorld(roundTrip(world), 555);
    expect(loaded.quests.daily.serialize()).toEqual(world.quests.daily.serialize());
    expect(loaded.quests.daily.quests.find((q) => q.def.id === 'rod-15')?.progress).toBe(2);
  });

  it('keeps the story chain and its progress', () => {
    const { world } = playedWorld();
    const loaded = loadWorld(roundTrip(world));
    expect(loaded.quests.story.serialize()).toEqual(world.quests.story.serialize());
    expect(loaded.quests.story.current?.status).toBe('in-progress');
  });

  it('keeps the order board, its serial and history', () => {
    const { world } = playedWorld();
    expect(world.quests.orders.serialize().orders.length).toBeGreaterThan(0);
    const loaded = loadWorld(roundTrip(world), 31);
    expect(loaded.quests.orders.serialize()).toEqual(world.quests.orders.serialize());
  });

  it('a load does not create fish or coins, even when loaded twice', () => {
    const { world } = playedWorld();
    const save = roundTrip(world);
    const a = loadWorld(save);
    const b = loadWorld(save);
    for (const w of [a, b]) {
      expect(w.economy.balance).toBe(world.economy.balance);
      expect(w.inventory.total).toBe(world.inventory.total);
      expect(w.reputation.stars).toBe(world.reputation.stars);
    }
    // Saving the loaded world again gives the same save.
    expect(state(a)).toEqual(state(world));
  });

  it('a claimed quest reward is not paid again after a load', () => {
    const world = newWorld();
    world.economy.add(1000);
    const first = STORY_QUESTS[0];
    world.quests.story.accept(first.id);
    for (let i = 0; i < 20; i++) world.bridge.rodCatch('anchovy', 'good');
    world.quests.update();
    expect(world.quests.story.claim(first.id).ok).toBe(true);
    const coins = world.economy.balance;
    const stars = world.reputation.stars;
    const loaded = loadWorld(roundTrip(world));
    expect(loaded.quests.story.claim(first.id)).toMatchObject({ ok: false });
    expect(loaded.quests.rewards.grant(`quest:story:${first.id}`, first.reward)).toEqual({ ok: false, reason: 'already-claimed' });
    expect(loaded.economy.balance).toBe(coins);
    expect(loaded.reputation.stars).toBe(stars);
  });

  it('a claimed daily and the chest ad reward stay claimed after a load', () => {
    const { world } = playedWorld();
    const day = world.quests.daily.currentDay!;
    const r = world.quests.rewards.grant(rewardTxId('dailyChestX2', day), { coins: 10, stars: 1 });
    expect(r.ok).toBe(true);
    const loaded = loadWorld(roundTrip(world));
    expect(loaded.quests.rewards.grant(rewardTxId('dailyChestX2', day), { coins: 10, stars: 1 })).toEqual({ ok: false, reason: 'already-claimed' });
  });

  it('new sales after a load still give reputation (sale ids continue)', () => {
    const { world } = playedWorld();
    const loaded = loadWorld(roundTrip(world));
    const sale = loaded.market.quote('sardine', 20, 'stall');
    const stars = loaded.reputation.stars;
    expect(loaded.market.sell(sale).ok).toBe(true);
    expect(loaded.reputation.stars).toBeGreaterThan(stars);
  });

  it('saving changes nothing in the game', () => {
    const { world } = playedWorld();
    const versions = (): number[] => [world.inventory.version, world.market.version, world.boats.version, world.construction.version, world.quests.version];
    const before = versions();
    const a = capture(world);
    const b = capture(world);
    expect(versions()).toEqual(before);
    expect(a).toEqual(b);
  });

  it('stays well under the 20 KB target (AC-28)', () => {
    const { world } = playedWorld();
    for (let i = 0; i < 200; i++) {
      const q = world.market.quote('sardine', 1, 'wholesaler');
      if (q.ok) world.market.sell(q);
    }
    expect(serializeSave(capture(world)).length).toBeLessThan(SAVE_TARGET_BYTES);
  });

  it('a new harbor saves and loads as a new harbor', () => {
    const world = newWorld();
    const loaded = loadWorld(roundTrip(world));
    expect(state(loaded)).toEqual(state(world));
    expect(loaded.economy.balance).toBe(150);
    expect(loaded.boats.boats).toHaveLength(0);
  });
});

describe('the game rules refuse impossible saves', () => {
  const tamper = (edit: (s: SaveData & Record<string, unknown>) => void): SaveData => {
    const save = JSON.parse(JSON.stringify(roundTrip(playedWorld().world))) as SaveData & Record<string, unknown>;
    edit(save);
    return save;
  };

  it('more fish than the depot holds', () => {
    expect(() => loadWorld(tamper((s) => ((s.depot as Record<string, number>).anchovy = 10_000)))).toThrow();
  });

  it('an unknown fish species', () => {
    expect(() => loadWorld(tamper((s) => ((s.depot as Record<string, number>).dragonfish = 1)))).toThrow();
  });

  it('a hold over the boat capacity', () => {
    const cap = BOAT_TYPES.rowboat.capacityUnits;
    expect(() =>
      loadWorld(tamper((s) => ((s.fleet.boats[0] as { cargo: unknown }).cargo = [{ speciesId: 'anchovy', count: cap + 1 }]))),
    ).toThrow();
  });

  it('a boat at sea without a trip', () => {
    expect(() => loadWorld(tamper((s) => ((s.fleet.boats[1] as { trip: unknown }).trip = null)))).toThrow();
  });

  it('a building level above its maximum', () => {
    expect(() => loadWorld(tamper((s) => ((s.construction.levels as Record<string, number>).stall = 9)))).toThrow();
  });
});

describe('award key compaction', () => {
  it('drops sale and order keys and other days\' dailies, keeps the rest', () => {
    const keys = ['sale:1', 'sale:22', 'order:order-3', 'build:pier:1', 'quest:story:first-catch', 'quest:daily:3:rod-15', 'quest:daily:4:bonus', 'ad:dailyChestX2:3', 'ad:dailyChestX2:4', 'test:boost'];
    expect(compactPaidKeys(keys, 4)).toEqual(['build:pier:1', 'quest:story:first-catch', 'quest:daily:4:bonus', 'ad:dailyChestX2:4', 'test:boost']);
  });
});
