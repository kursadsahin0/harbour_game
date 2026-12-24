import { describe, expect, it } from 'vitest';
import { frame, newWorld } from '../../save/saveTestKit';
import type { BuildingId } from '../../data/buildings';
import type { GameWorld } from '../GameWorld';
import { ALL_STEPS, CHAINS, stepById } from '../../data/ext/quests';
import { STORY_QUESTS } from '../../data/quests';
import { ACHIEVEMENTS } from '../../data/ext/achievements';
import { isKnownItem } from '../../data/ext/items';
import { recipeById } from '../../data/ext/recipes';
import { FISHING_SPOTS } from '../../data/ext/fishingSpots';
import { SPECIES_EXT } from '../../data/ext/species';
import { TIME } from '../../data/time';
import { questProgress } from './Expansion';
import { TUTORIAL_STEPS } from './Tutorial';

/**
 * The P15 expansion through the real game world (GDD 21). Each test plays a short scenario with
 * the core systems (wallet, depot, buildings, fleet, clock) and checks the rule GDD 21 states.
 */
function withBuildings(world: GameWorld, levels: Partial<Record<BuildingId, number>>): void {
  const snap = world.construction.snapshot();
  world.construction.restoreSnapshot({ ...snap, levels: { ...snap.levels, ...levels } });
}

function rich(world: GameWorld, coins: number): void {
  world.economy.add(coins);
}

function stars(world: GameWorld, n: number): void {
  world.reputation.awardFixed(`test:${n}`, n);
  world.progress.update();
}

/** Runs game time forward by game minutes. */
function minutes(world: GameWorld, m: number): void {
  frame(world, (m * TIME.msPerGameHour) / 60);
  world.ext.update();
}

describe('rods (GDD 21 §21.3)', () => {
  it('a rod is bought at the Harbor Office, needs its harbor level, and is equipped', () => {
    const w = newWorld();
    expect(w.ext.rod).toBe('bamboo');
    expect(w.ext.buyRod('fiberglass')).toMatch(/Liman Ofisi/);
    withBuildings(w, { harborOffice: 1 });
    rich(w, 5000);
    expect(w.ext.buyRod('fiberglass')).toMatch(/seviye/);
    stars(w, 200);
    expect(w.ext.buyRod('carbon')).toMatch(/seviye/);
    const before = w.economy.balance;
    expect(w.ext.buyRod('fiberglass')).toBeNull();
    expect(w.economy.balance).toBe(before - 250);
    expect(w.ext.rod).toBe('fiberglass');
    expect(w.ext.buyRod('fiberglass')).not.toBeNull();
    expect(w.ext.buyRod('master')).toMatch(/satılmıyor/);
  });
});

describe('encyclopedia (GDD 21 §21.4)', () => {
  it('records the first catch day, the count and the size record', () => {
    const w = newWorld();
    const a = w.ext.rodCatch('garfish', 'A', { cm: 50, grams: 400 }, { fight: false });
    expect(a).toEqual({ first: true, record: false });
    const big = w.ext.rodCatch('garfish', 'A', { cm: 60, grams: 600 }, { fight: false });
    expect(big).toEqual({ first: false, record: true });
    const b = w.ext.rodCatch('garfish', 'A', { cm: 45, grams: 300 }, { fight: false });
    expect(b).toEqual({ first: false, record: false });
    const rec = w.ext.collection.record('garfish');
    expect(rec).toMatchObject({ firstDay: 1, count: 3, maxCm: 60 });
  });
});

describe('character quests and dialogue (GDD 21 §21.6–21.7)', () => {
  it('meeting Tobias saves the choice; his first step is offered, accepted and turned in once', () => {
    const w = newWorld();
    stars(w, 200);
    const intro = w.ext.dialogue('tobias');
    expect(intro.choices.length).toBeGreaterThan(1);
    const next = w.ext.choose('tobias', intro.choices[0].id);
    expect(next).toMatch(/^say:/);
    expect(w.ext.hasFlag('met:tobias')).toBe(true);
    expect(w.ext.relation('tobias')).toBeGreaterThan(0);
    // The chain starts.
    expect(w.ext.questState('tobias:1')).toBe('available');
    expect(w.ext.choose('tobias', 'accept:tobias:1')).toMatch(/^say:/);
    expect(w.ext.questState('tobias:1')).toBe('active');
    expect(w.ext.turnIn('tobias:1')).not.toBeNull();
    withBuildings(w, { harborOffice: 1 });
    rich(w, 500);
    w.ext.buyRod('fiberglass');
    expect(w.ext.questState('tobias:1')).toBe('ready');
    const coins = w.economy.balance;
    expect(w.ext.turnIn('tobias:1')).toBeNull();
    expect(w.economy.balance).toBe(coins + 60);
    expect(w.ext.questState('tobias:1')).toBe('done');
    expect(w.ext.turnIn('tobias:1')).not.toBeNull();
    // The next step opens only now.
    expect(w.ext.questState('tobias:2')).toBe('available');
  });

  it('has 50 one-time quests, with unique ids and real targets and rewards', () => {
    expect(STORY_QUESTS.length + ALL_STEPS.length).toBe(50);
    expect(new Set(ALL_STEPS.map((s) => s.id)).size).toBe(ALL_STEPS.length);
    // "Every character quest" means every one of them.
    expect(ACHIEVEMENTS.find((a) => a.id === 'quests-21')?.goal).toBe(ALL_STEPS.filter((s) => s.giver !== null).length);
    for (const s of ALL_STEPS) {
      const o = s.objective;
      if ('species' in o) expect(SPECIES_EXT[o.species], s.id).toBeTruthy();
      if (o.kind === 'catchSpecies') {
        expect(FISHING_SPOTS.some((p) => (p.table[o.species] ?? 0) > 0 || p.legendary?.speciesId === o.species), `${s.id}: no spot has it`).toBe(true);
      }
      if ('items' in o) for (const id of Object.keys(o.items)) expect(isKnownItem(id), `${s.id} ${id}`).toBe(true);
      if (o.kind === 'craft') expect(recipeById(o.item), s.id).toBeTruthy();
      for (const id of Object.keys(s.reward.items ?? {})) expect(isKnownItem(id), `${s.id} ${id}`).toBe(true);
      if (s.reward.recipe) expect(recipeById(s.reward.recipe), s.id).toBeTruthy();
    }
  });

  it('a save with every old three-step chain finished opens the fourth steps', () => {
    const w = newWorld();
    const givers = CHAINS.filter((c) => c.giver !== null);
    const save = w.ext.snapshot() as unknown as Record<string, unknown>;
    w.ext.restore({ ...save, flags: givers.map((c) => `met:${c.giver}`), quests: { active: {}, done: givers.flatMap((c) => c.steps.slice(0, 3).map((s) => s.id)) } });
    for (const c of givers) expect(w.ext.questState(c.steps[3].id), c.id).toBe('available');
    expect(w.ext.questState('mira:5')).toBe('locked');
  });

  it('progress counts only the matching event', () => {
    const step = stepById('tobias:2');
    expect(step).toBeTruthy();
    if (!step) return;
    expect(questProgress(step, { kind: 'catch', species: 'conger', region: 'A', n: 1 })).toBe(1);
    expect(questProgress(step, { kind: 'catch', species: 'sardine', region: 'A', n: 1 })).toBe(0);
    expect(questProgress(step, { kind: 'sellStall', n: 3 })).toBe(0);
  });

  it('a deliver-fish step takes the fish from the depot only at turn-in', () => {
    const w = newWorld();
    w.ext.choose('mira', 'intro:0');
    w.ext.acceptStep('mira:1');
    // Skip to step 2 by marking step 1 done through its own rules.
    for (let i = 0; i < 40; i++) w.quests.bus.emit({ type: 'fish-sold', key: `t${i}`, channel: 'stall', speciesId: 'sardine', quantity: 1, earned: 1 } as never);
    expect(w.ext.questState('mira:1')).toBe('ready');
    expect(w.ext.turnIn('mira:1')).toBeNull();
    w.ext.acceptStep('mira:2');
    w.inventory.add('red-mullet', 5);
    expect(w.ext.questState('mira:2')).toBe('ready');
    expect(w.ext.turnIn('mira:2')).toBeNull();
    expect(w.inventory.count('red-mullet')).toBe(0);
    expect(w.ext.knowsRecipe('barrel')).toBe(true);
  });
});

describe('boats (GDD 21 §21.8)', () => {
  it('hold upgrades raise the boat hold the fleet uses; nets need the Net Workshop level', () => {
    const w = newWorld();
    rich(w, 50000);
    stars(w, 600);
    w.boats.buy(w.boats.quotePurchase('rowboat', w.economy.balance), w.economy);
    const boat = w.boats.boats[0];
    const base = w.boats.holdOf(boat.id, boat.typeId);
    w.ext.giveItem('timber', 20);
    w.ext.giveItem('rope', 20);
    expect(w.ext.upgrade(boat.id, 'hold')).toBeNull();
    expect(w.boats.holdOf(boat.id, boat.typeId)).toBeGreaterThan(base);
    expect(w.ext.upgradeCheck(boat.id, 'net').reason).toMatch(/Ağ Atölyesi/);
    withBuildings(w, { netWorkshop: 1 });
    w.ext.giveItem('netBundle', 2);
    expect(w.ext.upgradeCheck(boat.id, 'net').ok).toBe(true);
  });

  it('a worn-out boat cannot sail until repaired', () => {
    const w = newWorld();
    rich(w, 50000);
    w.boats.buy(w.boats.quotePurchase('rowboat', w.economy.balance), w.economy);
    const id = w.boats.boats[0].id;
    for (let i = 0; i < 14; i++) w.quests.bus.emit({ type: 'trip-completed', key: `trip${i}`, boatId: id, regionId: 'A' } as never);
    expect(w.ext.boatOf(id).condition).toBeLessThan(20);
    expect(w.ext.boatModifiers(id).canSail).toBe(false);
    expect(w.ext.repair(id, false)).toBeNull();
    expect(w.ext.boatOf(id).condition).toBe(100);
    expect(w.ext.boatModifiers(id).canSail).toBe(true);
  });
});

describe('workers and upkeep (GDD 21 §21.9–21.10)', () => {
  it('hiring needs the Office for candidates and a Shack for beds; wages are paid at night without debt', () => {
    const w = newWorld();
    withBuildings(w, { harborOffice: 1 });
    w.ext.morning(2);
    expect(w.ext.offers.length).toBe(3);
    rich(w, 1000);
    expect(w.ext.hire(w.ext.offers[0].id)).toMatch(/Baraka/);
    withBuildings(w, { harborOffice: 1, shack: 1 });
    expect(w.ext.hire(w.ext.offers[0].id)).toBeNull();
    expect(w.ext.staff).toHaveLength(1);
    // Spend everything: the night cannot pay, the balance never goes below 0.
    w.economy.spend(w.economy.balance);
    w.ext.night(2);
    expect(w.economy.balance).toBe(0);
    expect(w.ext.staff[0].idleUntil).toBeGreaterThan(2);
    expect(w.ext.ledger.history.at(-1)?.unpaid).toBeGreaterThan(0);
  });

  it('a porter adds depot room on top of the buildings', () => {
    const w = newWorld();
    withBuildings(w, { harborOffice: 1, shack: 1 });
    rich(w, 5000);
    const cap = w.inventory.capacity;
    // Find a porter among a few days of candidates.
    for (let d = 2; d < 40 && !w.ext.staff.some((s) => s.role === 'porter'); d++) {
      w.ext.morning(d);
      const p = w.ext.offers.find((o) => o.role === 'porter');
      if (p) w.ext.hire(p.id);
    }
    expect(w.ext.staff.some((s) => s.role === 'porter')).toBe(true);
    expect(w.inventory.capacity).toBeGreaterThan(cap);
  });
});

describe('daily report ledger (GDD 21 §21.11)', () => {
  it('categories always add up to the real balance change', () => {
    const w = newWorld();
    const start = w.economy.balance;
    w.economy.add(500);
    w.economy.spend(120);
    withBuildings(w, { harborOffice: 1 });
    stars(w, 200);
    expect(w.ext.buyRod('fiberglass')).toBeNull();
    const r = w.ext.ledger.current(w.economy.balance);
    const inc = Object.values(r.income).reduce((s, v) => s + v, 0);
    const exp = Object.values(r.expense).reduce((s, v) => s + v, 0);
    expect(inc - exp).toBe(w.economy.balance - start);
    expect(r.expense.purchases).toBe(250);
  });
});

describe('trade (GDD 21 §21.12)', () => {
  it('buying then selling the same good at the same port never makes money', () => {
    const w = newWorld();
    rich(w, 20000);
    for (const item of ['timber', 'rope', 'salt', 'tin', 'metalScrap']) {
      for (const port of ['lastHarbor', 'sandpiper', 'crowhead', 'saltmere'] as const) {
        const buy = w.ext.buyPrice(port, item);
        if (buy === null) continue;
        expect(w.ext.sellPrice(port, item), `${item}@${port}`).toBeLessThan(buy);
      }
    }
  });

  it('selling moves the index down and it recovers overnight', () => {
    const w = newWorld();
    w.ext.giveItem('pearl', 30);
    const p0 = w.ext.sellPrice('sandpiper', 'pearl');
    expect(p0).toBeGreaterThan(0);
    expect(w.ext.sellItem('sandpiper', 'pearl', 20)).toBeNull();
    const p1 = w.ext.sellPrice('sandpiper', 'pearl');
    expect(p1).toBeLessThan(p0);
    w.ext.morning(2);
    expect(w.ext.sellPrice('sandpiper', 'pearl')).toBeGreaterThan(p1);
  });

  it('refuses bad amounts and goods the player does not have', () => {
    const w = newWorld();
    expect(w.ext.sellItem('sandpiper', 'salt', 1)).not.toBeNull();
    expect(w.ext.sellItem('sandpiper', 'salt', -3)).not.toBeNull();
    expect(w.ext.buyItem('sandpiper', 'salt', 0.5)).not.toBeNull();
  });
});

describe('exploration, wrecks and treasure (GDD 21 §21.13–21.14)', () => {
  it('a POI is found once, pays once, and the bottle starts the hidden map quest', () => {
    const w = newWorld();
    const found = w.ext.scout(-22.5, 28.5, false);
    expect(found.map((p) => p.id)).toContain('a-bottle');
    expect(w.ext.scout(-22.5, 28.5, false)).toHaveLength(0);
    expect(w.ext.items.has('map1a')).toBe(true);
    expect(w.ext.questState('bottle:1')).toBe('active');
  });

  it('salvage needs the right gear, takes game time, then gives the loot once', () => {
    const w = newWorld();
    expect(w.ext.salvageCheck('wreck-a1', 'rowboat')).toMatch(/Kanca/);
    w.ext.giveItem('grapple');
    expect(w.ext.salvageCheck('wreck-a2', 'rowboat')).toMatch(/Dalış/);
    expect(w.ext.startSalvage('wreck-a1', 'rowboat')).toBeNull();
    expect(w.ext.items.has('relicBell')).toBe(false);
    minutes(w, 61);
    expect(w.ext.items.has('relicBell')).toBe(true);
    expect(w.ext.wreckState('wreck-a1')).toBe('resting');
  });

  it('digging needs all three map pieces and a shovel', () => {
    const w = newWorld();
    w.ext.giveItem('map1a');
    w.ext.giveItem('map1b');
    expect(w.ext.dig('map1')).toMatch(/parça/);
    w.ext.giveItem('map1c');
    expect(w.ext.dig('map1')).toMatch(/Kürek/);
    w.ext.giveItem('shovel');
    const before = w.economy.balance;
    expect(w.ext.dig('map1')).toBeNull();
    expect(w.economy.balance).toBeGreaterThan(before);
    expect(w.ext.dig('map1')).not.toBeNull();
  });
});

describe('crafting and processing (GDD 21 §21.15–21.16)', () => {
  it('a craft takes its inputs and coins, finishes on the game clock, and a cancel refunds all', () => {
    const w = newWorld();
    withBuildings(w, { craftWorkshop: 1 });
    rich(w, 1000);
    w.ext.giveItem('timber', 4);
    w.ext.giveItem('metalScrap', 4);
    const coins = w.economy.balance;
    expect(w.ext.craft('shovel')).toBeNull();
    expect(w.ext.items.count('timber')).toBe(2);
    expect(w.economy.balance).toBe(coins - 20);
    expect(w.ext.craft('shovel')).toMatch(/kuyruğu dolu|zaten/);
    minutes(w, 41);
    expect(w.ext.items.has('shovel')).toBe(true);
    // A second job, cancelled: everything comes back.
    w.ext.giveItem('rope', 4);
    w.ext.giveItem('fishOil', 1);
    const c2 = w.economy.balance;
    expect(w.ext.craft('sturdyLine')).toBeNull();
    expect(w.ext.cancel(w.ext.queue[0].id)).toBeNull();
    expect(w.ext.items.count('rope')).toBe(4);
    expect(w.economy.balance).toBe(c2);
  });

  it('processing turns depot fish into products; rules per method', () => {
    const w = newWorld();
    withBuildings(w, { processingPlant: 1 });
    w.inventory.add('sardine', 4);
    expect(w.ext.processCheck('fillet', 'sardine', 2)).toMatch(/Fileto/);
    expect(w.ext.processCheck('smoked', 'sardine', 2)).toMatch(/Sv.2/);
    expect(w.ext.process('clean', 'sardine', 4)).toBeNull();
    expect(w.inventory.count('sardine')).toBe(0);
    minutes(w, 11);
    expect(w.ext.items.count('p:clean:sardine')).toBe(4);
  });
});

describe('achievements (GDD 21 §21.17)', () => {
  it('unlock once, separately from dailies, with a notice', () => {
    const w = newWorld();
    const notes: string[] = [];
    w.ext.onNotice((n) => n.kind === 'achievement' && notes.push(n.text));
    w.ext.rodCatch('sardine', 'A', { cm: 15, grams: 30 }, { fight: false });
    expect(w.ext.isUnlocked('first-fish')).toBe(true);
    const count = notes.length;
    w.ext.rodCatch('sardine', 'A', { cm: 16, grams: 31 }, { fight: false });
    expect(notes.length).toBe(count);
  });
});

describe('tutorial (GDD 21 §21.20)', () => {
  it('steps complete only in order and stay done', () => {
    const w = newWorld();
    expect(w.ext.tutorial.current?.id).toBe('moved');
    expect(w.ext.tutorial.signal('cast')).toBe(false);
    expect(w.ext.tutorial.signal('moved')).toBe(true);
    expect(w.ext.tutorial.current?.id).toBe('atPier');
    const snap = w.ext.tutorial.snapshot();
    expect(snap.done).toEqual(['moved']);
  });

  it('asks for a building before another port (every other port needs port level 3)', () => {
    const ids = TUTORIAL_STEPS.map((s) => s.id);
    expect(ids.indexOf('harborOpened')).toBeLessThan(ids.indexOf('dockedAway'));
    expect(ids.at(-1)).toBe('dockedAway');
  });
});
