import { describe, expect, it } from 'vitest';
import { BAMBOO_ROD, type RodDef } from '../data/fishing';
import { DAILY_POOL } from '../data/quests';
import { DailyQuestSystem } from './DailyQuestSystem';
import { EconomySystem } from './EconomySystem';
import { FishInventory } from './FishInventory';
import { IDLE_FISHING, isPerfectHit, stepFishing, type FishingEvent, type FishingInput, type FishingState } from './fishingState';
import { GameEventBridge } from './GameEventBridge';
import { GameEventBus } from './gameEvents';
import { ReputationSystem } from './ReputationSystem';
import { RewardService } from './RewardService';

/**
 * P09.2: a Perfect hook counts for "3 Mükemmel vuruş yap" at the hook itself, through the central
 * event bus, whether or not the fish then fits in the depot. Runs the real fishing state machine,
 * the real bridge and the real daily system; the Phaser FishingSystem only forwards hook events
 * (isPerfectHit) and depot catches the same way as this harness does.
 */
const FRAME = 16;
const ROD: RodDef = { ...BAMBOO_ROD, waitMinMs: 2000, waitMaxMs: 2000 };
const BASE: FishingInput = { castHeld: false, actionPressed: false, canCast: true, raining: false, dtMs: FRAME };

type Hook = 'perfect' | 'good' | 'early' | 'missed';

/** One whole cast with the given hook timing; returns every fishing event in order. */
function fishOnce(hook: Hook): FishingEvent[] {
  const events: FishingEvent[] = [];
  let s: FishingState = IDLE_FISHING;
  const step = (input: Partial<FishingInput>): void => {
    const r = stepFishing(s, { ...BASE, ...input }, ROD, () => 0);
    s = r.state;
    events.push(...r.events);
  };
  step({ castHeld: true });
  step({ castHeld: true });
  step({}); // cast: waiting
  if (hook === 'early') {
    step({ actionPressed: true });
  } else {
    while (s.phase === 'waiting') step({});
    // Now hooked: wait for the chosen window, then press (or never press for a miss).
    const waitFrames = hook === 'perfect' ? 0 : hook === 'good' ? Math.ceil(300 / FRAME) : Math.ceil(ROD.goodWindowMs / FRAME) + 2;
    for (let i = 0; i < waitFrames && s.phase === 'hooked'; i++) step({});
    if (s.phase === 'hooked') step({ actionPressed: true });
  }
  while (s.phase !== 'idle') step({});
  return events;
}

function setup(depotCapacity: number) {
  const bus = new GameEventBus();
  const sent: string[] = [];
  bus.on((e) => sent.push(e.type));
  const bridge = new GameEventBridge(bus, {
    market: { onSale: () => () => {}, fishOfTheDay: null },
    boats: { boats: [] },
    expeditions: { hasLicense: () => false },
  });
  const wallet = new EconomySystem(0);
  const reputation = new ReputationSystem(0);
  const perfectOnly = DAILY_POOL.filter((d) => d.id === 'perfect-3');
  const daily = new DailyQuestSystem(new RewardService(wallet, reputation), () => 0, perfectOnly);
  daily.refresh(1, { harborLevel: 2, ownsBoat: false, hasFishOfTheDay: false });
  bus.on((e) => daily.handle(e));
  const depot = new FishInventory(depotCapacity);
  let hooks = 0;
  /** What FishingSystem does with the events: hook → perfect hit; finish → depot, then catch. */
  const play = (events: readonly FishingEvent[]): void => {
    for (const e of events) {
      if (e.type === 'hook') {
        hooks++;
        if (isPerfectHit(e)) bridge.perfectHit(hooks);
      }
      if (e.type === 'finish' && e.result.catchId && depot.add(e.result.catchId).accepted > 0) {
        bridge.rodCatch(e.result.catchId, e.result.grade);
      }
    }
  };
  const progress = (): number => daily.quests[0].progress;
  return { bus, sent, bridge, daily, depot, play, progress };
}

describe('perfect fishing hit (P09.2)', () => {
  it('the state machine gives the grades the harness asks for', () => {
    for (const hook of ['perfect', 'good', 'early', 'missed'] as const) {
      expect(fishOnce(hook)).toContainEqual({ type: 'hook', grade: hook });
    }
    expect(fishOnce('perfect').filter(isPerfectHit)).toHaveLength(1);
    expect(fishOnce('good').filter(isPerfectHit)).toHaveLength(0);
  });

  it('a Perfect hook with a full depot still moves the daily quest', () => {
    const s = setup(0); // nothing fits
    expect(s.depot.isFull).toBe(true);
    s.play(fishOnce('perfect'));
    expect(s.progress()).toBe(1);
    expect(s.depot.usedUnits).toBe(0);
    // The catch itself did not reach the depot, so no catch event was sent.
    expect(s.sent).toEqual(['perfect-fishing-hit']);
  });

  it('a Good hook with a full depot does not count', () => {
    const s = setup(0);
    s.play(fishOnce('good'));
    expect(s.progress()).toBe(0);
    expect(s.sent).toEqual([]);
  });

  it('early and missed hooks do not count', () => {
    const s = setup(60);
    s.play(fishOnce('early'));
    s.play(fishOnce('missed'));
    expect(s.progress()).toBe(0);
    expect(s.depot.usedUnits).toBe(0);
  });

  it('one Perfect hook is counted once, even if it is sent again', () => {
    const s = setup(60);
    s.play(fishOnce('perfect'));
    s.bridge.perfectHit(1); // the same hook again
    expect(s.progress()).toBe(1);
    s.play(fishOnce('perfect'));
    s.play(fishOnce('perfect'));
    expect(s.progress()).toBe(3);
    expect(s.daily.quests[0].status).toBe('completed');
  });

  it('leaves catching and the depot as they were: a Perfect catch lands once, as a catch event', () => {
    const s = setup(60);
    s.play(fishOnce('perfect'));
    expect(s.depot.usedUnits).toBe(1);
    expect(s.depot.count('anchovy')).toBe(1);
    expect(s.sent).toEqual(['perfect-fishing-hit', 'fish-caught']);
    // A good hook still catches, and only as a catch.
    s.play(fishOnce('good'));
    expect(s.depot.usedUnits).toBe(2);
    expect(s.sent).toEqual(['perfect-fishing-hit', 'fish-caught', 'fish-caught']);
    expect(s.progress()).toBe(1);
  });
});
