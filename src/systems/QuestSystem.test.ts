import { describe, expect, it } from 'vitest';
import type { BuildingId } from '../data/buildings';
import { STORY_QUESTS } from '../data/quests';
import { EconomySystem } from './EconomySystem';
import type { GameEvent } from './gameEvents';
import type { QuestWorld } from './questProgress';
import { QuestSystem } from './QuestSystem';
import { ReputationSystem } from './ReputationSystem';
import { RewardService } from './RewardService';

function fakeWorld(): QuestWorld & { level: number; buildings: Record<string, number>; boats: Record<string, number>; licenses: Set<string> } {
  const w = {
    level: 1,
    buildings: { stall: 1, warehouse: 0, noticeBoard: 0, lighthouse: 0, pier: 0, netWorkshop: 0 } as Record<string, number>,
    boats: {} as Record<string, number>,
    licenses: new Set<string>(),
    harborLevel: () => w.level,
    buildingLevel: (id: BuildingId) => w.buildings[id] ?? 0,
    boatsOwned: (t: string) => w.boats[t] ?? 0,
    hasLicense: (r: string) => w.licenses.has(r),
  };
  return w;
}

function setup() {
  const world = fakeWorld();
  const wallet = new EconomySystem(0);
  const reputation = new ReputationSystem(0);
  const rewards = new RewardService(wallet, reputation);
  const repairs: BuildingId[] = [];
  const story = new QuestSystem(world, rewards, { allowQuestRepair: (id) => repairs.push(id) });
  return { world, wallet, reputation, rewards, story, repairs };
}

let n = 0;
const rod = (grade: 'perfect' | 'good' = 'good'): GameEvent => ({ type: 'fish-caught', key: `t${++n}`, source: 'rod', speciesId: 'sardine', count: 1, grade });
const sale = (channel: 'stall' | 'wholesaler', quantity: number): GameEvent => ({
  type: 'fish-sold',
  key: `s${++n}`,
  speciesId: 'sardine',
  channel,
  quantity,
  earned: quantity * 4,
  fishOfTheDay: false,
});

/** Accepts, finishes (by forcing the world) and claims every quest up to `id`, exclusive. */
function playUntil(s: ReturnType<typeof setup>, id: string): void {
  const all = s.world;
  all.level = 5;
  all.buildings = { stall: 2, warehouse: 1, noticeBoard: 1, lighthouse: 1, pier: 0, netWorkshop: 0 };
  all.boats = { rowboat: 1, motorSkiff: 1 };
  all.licenses.add('z2');
  for (const def of STORY_QUESTS) {
    if (def.id === id) return;
    expect(s.story.accept(def.id)).toEqual({ ok: true });
    for (const o of def.objectives) {
      for (let i = 0; i < o.amount && s.story.get(def.id)?.status === 'in-progress'; i++) {
        if (o.kind === 'catch') s.story.handle(rod());
        if (o.kind === 'sellAt') s.story.handle(sale(o.target as 'stall', 1));
        if (o.kind === 'trip') s.story.handle({ type: 'trip-completed', key: `trip${++n}`, boatId: 'b' });
        if (o.kind === 'deliver') s.story.handle({ type: 'order-delivered', key: `o${++n}`, orderId: `o${n}`, earned: 1 });
      }
    }
    expect(s.story.claim(def.id).ok).toBe(true);
  }
}

describe('story chain data (GDD 16.3)', () => {
  it('has the 14 quests in the GDD order, each after the one before', () => {
    expect(STORY_QUESTS.map((q) => q.titleTr)).toEqual([
      'İlk Av',
      "Tobias'ın Tavsiyesi",
      "Mira'nın Tezgâhı",
      'Pazar Günü',
      'Kendi Teknen',
      'Denize Açıl',
      'Depo Lazım',
      'Resifin Çağrısı',
      'Panodaki İlan',
      'Motor Sesi',
      "Corvin'in Siparişi",
      'Kalabalık Pazar',
      'Büyük Av',
      'Feneri Yeniden Yak',
    ]);
    STORY_QUESTS.forEach((q, i) => {
      expect(q.step).toBe(i + 1);
      expect(q.prerequisites).toEqual(i === 0 ? [] : [STORY_QUESTS[i - 1].id]);
    });
  });

  it('pays the GDD totals: 2.050 ₵ and 820 ★', () => {
    expect(STORY_QUESTS.reduce((s, q) => s + q.reward.coins, 0)).toBe(2050);
    expect(STORY_QUESTS.reduce((s, q) => s + q.reward.stars, 0)).toBe(820);
  });
});

describe('story quests', () => {
  it('starts with the first quest offered and the rest locked behind it', () => {
    const { story } = setup();
    expect(story.current?.def.id).toBe('first-catch');
    expect(story.current?.status).toBe('available');
    expect(story.get('tobias-advice')?.status).toBe('locked');
    expect(story.get('tobias-advice')?.lockReason).toBe('Önce: İlk Av');
    expect(story.accept('tobias-advice')).toEqual({ ok: false, reason: 'not-available' });
  });

  it('counts only after the quest is accepted, and only rod catches for "Oltayla"', () => {
    const { story } = setup();
    story.handle(rod());
    expect(story.current?.progress).toEqual([0]);
    story.accept('first-catch');
    story.handle({ type: 'fish-caught', key: 'boat-1', source: 'boat', speciesId: 'sardine', count: 4, grade: null });
    expect(story.current?.progress).toEqual([0]);
    for (let i = 0; i < 4; i++) story.handle(rod());
    expect(story.current?.status).toBe('in-progress');
    story.handle(rod());
    expect(story.current?.status).toBe('completed');
    expect(story.current?.progress).toEqual([5]);
  });

  it('never counts the same event twice', () => {
    const { story } = setup();
    story.accept('first-catch');
    const e = rod();
    story.handle(e);
    story.handle(e);
    story.handle({ ...e });
    expect(story.current?.progress).toEqual([1]);
  });

  it('pays the reward once, then offers the next quest', () => {
    const { story, wallet, reputation } = setup();
    story.accept('first-catch');
    for (let i = 0; i < 5; i++) story.handle(rod());
    const claimed = story.claim('first-catch');
    expect(claimed).toMatchObject({ ok: true, coins: 30, stars: 10 });
    expect(claimed.ok && claimed.next?.id).toBe('tobias-advice');
    expect(wallet.balance).toBe(30);
    expect(reputation.stars).toBe(10);
    expect(story.claim('first-catch')).toEqual({ ok: false, reason: 'not-completed' });
    expect(wallet.balance).toBe(30);
    expect(reputation.stars).toBe(10);
    expect(story.get('first-catch')?.status).toBe('claimed');
    expect(story.current?.def.id).toBe('tobias-advice');
    expect(story.current?.status).toBe('available');
  });

  it('cannot be claimed before it is complete', () => {
    const { story, wallet } = setup();
    story.accept('first-catch');
    story.handle(rod());
    expect(story.claim('first-catch')).toEqual({ ok: false, reason: 'not-completed' });
    expect(wallet.balance).toBe(0);
  });

  it('sells to the wholesaler for step 2, not at the stall', () => {
    const s = setup();
    playUntil(s, 'tobias-advice');
    s.story.accept('tobias-advice');
    s.story.handle(sale('stall', 3));
    expect(s.story.current?.status).toBe('in-progress');
    s.story.handle(sale('wholesaler', 1));
    expect(s.story.current?.status).toBe('completed');
  });

  it('finishes a state objective at once when it is already true (the stall works since P04)', () => {
    const s = setup();
    playUntil(s, 'mira-stall');
    s.story.accept('mira-stall');
    expect(s.story.get('mira-stall')?.status).toBe('completed');
  });

  it('stays in order: fish sold before "Pazar Günü" is taken do not count for it', () => {
    const s = setup();
    playUntil(s, 'market-day');
    s.story.handle(sale('stall', 20));
    s.story.accept('market-day');
    expect(s.story.current?.progress).toEqual([0]);
    s.story.handle(sale('stall', 20));
    expect(s.story.current?.status).toBe('completed');
  });

  it('waits for the harbor level a quest is about', () => {
    const s = setup();
    playUntil(s, 'notice-board');
    s.world.level = 2;
    s.story.refresh();
    expect(s.story.get('notice-board')?.status).toBe('locked');
    expect(s.story.get('notice-board')?.lockReason).toBe('Liman Sv.3 gerekli');
    s.world.level = 3;
    s.story.refresh();
    expect(s.story.get('notice-board')?.status).toBe('available');
  });

  it('opens the notice board repair when "Panodaki İlan" is accepted', () => {
    const s = setup();
    playUntil(s, 'notice-board');
    s.world.buildings.noticeBoard = 0;
    expect(s.repairs).toEqual([]);
    s.story.accept('notice-board');
    expect(s.repairs).toEqual(['noticeBoard']);
    expect(s.story.current?.status).toBe('in-progress');
    s.world.buildings.noticeBoard = 1;
    s.story.handle({ type: 'building-built', key: 'noticeBoard:1', buildingId: 'noticeBoard', level: 1 });
    expect(s.story.current?.status).toBe('completed');
  });

  it('needs both parts of "Resifin Çağrısı": level 3 and the zone 2 license', () => {
    const s = setup();
    playUntil(s, 'reef-call');
    s.world.level = 3;
    s.world.licenses.clear();
    s.story.accept('reef-call');
    expect(s.story.current?.progress).toEqual([3, 0]);
    expect(s.story.current?.status).toBe('in-progress');
    s.world.licenses.add('z2');
    s.story.handle({ type: 'license-bought', key: 'z2', regionId: 'z2' });
    expect(s.story.current?.status).toBe('completed');
  });

  it('pays every reward of the chain exactly once', () => {
    const s = setup();
    playUntil(s, 'never');
    expect(s.story.claimedCount).toBe(14);
    expect(s.story.current).toBeNull();
    expect(s.wallet.balance).toBe(2050);
    expect(s.reputation.stars).toBe(820);
  });

  it('saves and loads its state as plain JSON', () => {
    const a = setup();
    playUntil(a, 'market-day');
    a.story.accept('market-day');
    a.story.handle(sale('stall', 7));
    const json = JSON.parse(JSON.stringify(a.story.serialize()));
    expect(json.storyIndex).toBe(3);

    const b = setup();
    b.story.restore(json);
    expect(b.story.current?.def.id).toBe('market-day');
    expect(b.story.current?.status).toBe('in-progress');
    expect(b.story.current?.progress).toEqual([7]);
    expect(b.story.get('first-catch')?.status).toBe('claimed');
    // A claimed quest stays paid after loading.
    expect(b.story.claim('first-catch').ok).toBe(false);
  });
});
