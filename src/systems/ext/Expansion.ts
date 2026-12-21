import { ALL_SPECIES, type SpeciesDef } from '../../data/fishing';
import { BOAT_TYPES, type BoatTypeId } from '../../data/boats';
import { BUILDINGS, type BuildingId } from '../../data/buildings';
import { TIME } from '../../data/time';
import { t } from '../../i18n';
import { ACHIEVEMENTS, type StatId } from '../../data/ext/achievements';
import {
  ENGINE_PER_LEVEL,
  HOLD_PER_LEVEL,
  LOW_CONDITION,
  LOW_CONDITION_CATCH,
  MAX_UPGRADE,
  MIN_CONDITION_TO_SAIL,
  NET_MULTIPLIER,
  PAINT_PRICE,
  PAINTS,
  REPAIR_KIT_PERCENT,
  repairCost,
  UPGRADE_ITEMS,
  upgradeCost,
  WEAR_PER_TRIP,
  WEAR_PLATED,
  type UpgradeKind,
} from '../../data/ext/boatUpgrades';
import { dayPartAt, seasonOf } from '../../data/ext/calendar';
import { itemDef, METHOD_FACTOR, productId, type ProcessMethod } from '../../data/ext/items';
import { DIALOGUE } from '../../data/ext/dialogue';
import { NPCS, NPC_ORDER, relationTier, type NpcId } from '../../data/ext/npcs';
import { DIG_SITES, POIS, WRECKS, poiById, wreckById, type PoiDef } from '../../data/ext/pois';
import { CHAINS, chainById, stepById, type ChainDef, type QuestStep, type Reward } from '../../data/ext/quests';
import { consumedInputs, recipeById, requiredKeys, RECIPES, ROD_OUTPUTS, type RecipeDef } from '../../data/ext/recipes';
import { isRodId, RODS, ROD_ORDER, type RodId } from '../../data/ext/rods';
import { extOf, type HomeRegion } from '../../data/ext/species';
import {
  BASE_PORT_FEE,
  BUY_IMPACT,
  BUY_SPREAD,
  CONTRACT_DAYS,
  CONTRACT_PREMIUM,
  CONTRACT_REP,
  DAILY_RECOVERY,
  INDEX_MAX,
  INDEX_MIN,
  isPortId,
  PORT_ORDER,
  PORT_REP_BONUS,
  PORT_REP_LEVELS,
  PORT_TRADE,
  REP_PER_COINS,
  SELL_IMPACT,
  type PortId,
} from '../../data/ext/trade';
import {
  CREW_FUEL_SAVING,
  FIRST_NAMES,
  FISHER_RARE,
  HIRE_FEE_DAYS,
  SHACK_CAPACITY,
  TRAIN_FEE_DAYS,
  WORKER_ROLES,
  WORKER_ROLE_DEFS,
  type WorkerRole,
} from '../../data/ext/workers';
import type { BoatModifiers } from '../ExpeditionSystem';
import type { GameEvent } from '../gameEvents';
import { Collection, COLLECTIONS, speciesOfCollection, type CollectionId } from './Collection';
import { BASE_ITEM_CAPACITY, isObj, ItemBag } from './ItemBag';
import { Ledger, type DayReport, type ExpenseCat, type IncomeCat } from './Ledger';
import { hash32, seeded } from './spotFishing';
import { Tutorial } from './Tutorial';

/**
 * The P15 expansion (GDD 21) as one pure-TypeScript state: items, encyclopedia, rods, NPC
 * relations, character quests, boat upgrades, workers, the daily ledger, trade, exploration,
 * wrecks and treasure, crafting, processing and achievements. It talks to the core game only
 * through `ExpansionDeps` and the game-event bus, so the core systems stay as they were.
 *
 * Everything time-based uses the game clock (ms) or the game day; there are no timers of its own.
 */
export interface ExpansionDeps {
  readonly wallet: {
    readonly balance: number;
    add(amount: number): { readonly ok: boolean };
    spend(amount: number): { readonly ok: boolean };
  };
  readonly stars: { awardFixed(key: string, stars: number): number; readonly level: number };
  readonly depot: {
    count(id: string): number;
    remove(id: string, n?: number): number;
    add(id: string, n?: number): { readonly accepted: number };
  };
  readonly buildings: { levelOf(id: BuildingId): number; readonly buildingLevels: Readonly<Record<BuildingId, number>> };
  readonly fleet: { readonly boats: ReadonlyArray<{ readonly id: string; readonly typeId: BoatTypeId; readonly status: string }> };
  readonly now: () => number;
  readonly day: () => number;
  readonly minute: () => number;
  readonly raining: () => boolean;
  readonly seed: number;
  /** Called when workers change what they add (depot and stall capacity). */
  readonly onStaff?: () => void;
}

export type ExtScreen = 'shipyard' | 'trade' | 'office' | 'workshop' | 'plant' | 'journal';

export interface Notice {
  readonly text: string;
  readonly kind: 'info' | 'good' | 'achievement' | 'quest';
}

export interface Worker {
  readonly id: string;
  readonly name: string;
  readonly role: WorkerRole;
  readonly level: number;
  /** Boat id for fishers and crew; null for the others (their building). */
  readonly boatId: string | null;
  /** First day the worker works again after an unpaid night. */
  readonly idleUntil: number;
  /** Training finishes on this day (level goes up then); 0 = none. */
  readonly trainingDay: number;
  readonly special?: 'pell';
}

export interface BoatExt {
  readonly hold: number;
  readonly engine: number;
  readonly net: number;
  readonly condition: number;
  readonly paint: string;
  readonly plated: boolean;
}

export interface Job {
  readonly id: number;
  readonly kind: 'craft' | 'process' | 'salvage';
  /** Recipe id, `method:species:n` for processing, wreck id for salvage. */
  readonly what: string;
  readonly startedAt: number;
  readonly endsAt: number;
  /** What was paid, for a cancel refund (craft and process). */
  readonly paid: { readonly items: Readonly<Record<string, number>>; readonly coins: number; readonly fish?: { id: string; n: number } };
}

export interface Contract {
  readonly id: number;
  readonly item: string;
  readonly qty: number;
  readonly to: PortId;
  readonly reward: number;
  readonly until: number;
}

export type QuestState = 'locked' | 'available' | 'active' | 'ready' | 'done';

export const EXT_SAVE_VERSION = 1;

const DAY = 0;
const msPerMinute = TIME.msPerGameHour / 60;

export class Expansion {
  readonly items = new ItemBag();
  readonly collection = new Collection();
  readonly ledger = new Ledger();
  readonly tutorial = new Tutorial();

  private rods = new Set<RodId>(['bamboo']);
  private rodEquipped: RodId = 'bamboo';
  private sturdyLine = false;
  private baitCasts = 0;
  private readonly flags = new Set<string>();
  private readonly relations = new Map<NpcId, number>();
  private readonly daily = new Map<string, number>();
  private readonly active = new Map<string, number>();
  private readonly doneSteps = new Set<string>();
  private readonly recipes = new Set<string>(RECIPES.filter((r) => r.known).map((r) => r.id));
  private readonly boatExt = new Map<string, BoatExt>();
  private workers: Worker[] = [];
  private candidates: Worker[] = [];
  private candidateDay = 0;
  private workerSerial = 0;
  private readonly sellIndex = new Map<string, number>();
  private readonly buyIndex = new Map<string, number>();
  private readonly portRep = new Map<PortId, number>();
  private contracts: Contract[] = [];
  private contractDay = 0;
  private contractSerial = 0;
  private readonly visited = new Set<PortId>(['lastHarbor']);
  private readonly found = new Set<string>();
  private readonly gathered = new Map<string, number>();
  private readonly wreckLooted = new Set<string>();
  private readonly wreckMinor = new Map<string, number>();
  private readonly revealed = new Set<string>();
  private readonly dug = new Set<string>();
  private jobs: Job[] = [];
  private jobSerial = 0;
  private readonly stats = new Map<StatId, number>();
  private readonly unlocked = new Map<string, number>();
  private readonly listeners = new Set<(n: Notice) => void>();
  private readonly screenListeners = new Set<(s: ExtScreen, arg: string | null) => void>();
  private readonly reportListeners = new Set<(r: DayReport) => void>();
  private changes = 0;
  private lastMorning = 0;

  constructor(private readonly deps: ExpansionDeps) {}

  get version(): number {
    return this.changes + this.items.version + this.collection.version + this.ledger.version + this.tutorial.version;
  }

  private touch(): void {
    this.changes++;
  }

  // ── Notices and screens ──────────────────────────────────────────────────

  onNotice(l: (n: Notice) => void): () => void {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  }

  private notice(text: string, kind: Notice['kind'] = 'info'): void {
    for (const l of [...this.listeners]) l({ text, kind });
  }

  onScreen(l: (s: ExtScreen, arg: string | null) => void): () => void {
    this.screenListeners.add(l);
    return () => this.screenListeners.delete(l);
  }

  openScreen(s: ExtScreen, arg: string | null = null): void {
    for (const l of [...this.screenListeners]) l(s, arg);
  }

  onReport(l: (r: DayReport) => void): () => void {
    this.reportListeners.add(l);
    return () => this.reportListeners.delete(l);
  }

  // ── Money helpers ────────────────────────────────────────────────────────

  private pay(amount: number, cat: ExpenseCat): boolean {
    if (amount <= 0) return true;
    if (this.deps.wallet.balance < amount || !this.deps.wallet.spend(amount).ok) return false;
    this.ledger.spend(cat, amount);
    return true;
  }

  private gain(amount: number, cat: IncomeCat): void {
    const a = Math.round(amount);
    if (a <= 0) return;
    if (this.deps.wallet.add(a).ok) {
      this.ledger.earn(cat, a);
      this.bump('coinsEarned', a);
    }
  }

  private giveReward(key: string, r: Reward, npc: NpcId | null): void {
    if (r.coins) this.gain(r.coins, 'rewards');
    if (r.stars) this.deps.stars.awardFixed(`ext:${key}`, r.stars);
    if (r.items) for (const [id, n] of Object.entries(r.items)) this.giveItem(id, n);
    if (r.recipe) this.learnRecipe(r.recipe);
    if (r.rel && npc) this.addRelation(npc, r.rel);
    if (r.flag) this.flags.add(r.flag);
  }

  /** Gear goes to its slot, rods to the rod rack, everything else to the hold (never lost). */
  giveItem(id: string, n = 1): void {
    if (id === 'sturdyLine') {
      this.sturdyLine = true;
      this.items.add(id, 1, true);
    } else if (id === 'luxuryBait') {
      this.baitCasts += 10 * n;
    } else {
      this.items.add(id, n, true);
    }
    this.touch();
  }

  learnRecipe(id: string): void {
    if (recipeById(id) && !this.recipes.has(id)) {
      this.recipes.add(id);
      this.notice(t('Yeni tarif: {name}', { name: this.recipeName(id) }), 'good');
      this.touch();
    }
  }

  recipeName(id: string): string {
    const r = recipeById(id);
    if (!r) return id;
    return r.id === 'masterRod' ? t('Usta Oltası') : (itemDef(r.output)?.nameTr ? this.itemLabel(r.output) : id);
  }

  private itemLabel(id: string): string {
    return itemName(id);
  }

  // ── Stats and achievements ───────────────────────────────────────────────

  stat(id: StatId): number {
    return this.stats.get(id) ?? 0;
  }

  private bump(id: StatId, n = 1): void {
    this.stats.set(id, this.stat(id) + n);
  }

  private setMax(id: StatId, v: number): void {
    if (v > this.stat(id)) this.stats.set(id, v);
  }

  /** Re-reads the state-based stats and unlocks what is due. Cheap; called after changes. */
  checkAchievements(): void {
    this.setMax('speciesCaught', this.collection.caughtCount);
    this.setMax('collectionsDone', COLLECTIONS.filter((c) => this.collection.complete(c)).length);
    this.setMax('boatsOwned', this.deps.fleet.boats.length);
    this.setMax('harborLevel', this.deps.stars.level);
    this.setMax('buildingLevels', Object.values(this.deps.buildings.buildingLevels).reduce((s, v) => s + v, 0));
    this.setMax('bestRelation', Math.max(0, ...[...this.relations.values()]));
    this.setMax('rodTier', Math.max(...[...this.rods].map((r) => RODS[r].tier)));
    this.setMax('poisFound', this.found.size);
    this.setMax('portsVisited', this.visited.size);
    this.setMax('daysPlayed', this.deps.day());
    this.setMax('sideStepsDone', [...this.doneSteps].filter((s) => stepById(s)?.giver !== null).length);
    this.setMax('legendaries', ALL_SPECIES.filter((s) => s.rarity === 'legendary' && this.collection.record(s.id)).length);
    for (const a of ACHIEVEMENTS) {
      if (this.unlocked.has(a.id) || this.stat(a.stat) < a.goal) continue;
      this.unlocked.set(a.id, this.deps.day());
      if (a.stars) this.deps.stars.awardFixed(`ext:ach:${a.id}`, a.stars);
      if (a.coins) this.gain(a.coins, 'rewards');
      this.notice(t('Başarım: {name}', { name: pickText(a.tr, a.en) }), 'achievement');
      this.touch();
    }
  }

  isUnlocked(id: string): boolean {
    return this.unlocked.has(id);
  }

  unlockedDay(id: string): number | undefined {
    return this.unlocked.get(id);
  }

  /** Claims a finished collection: the region's stall bonus starts, and stars (GDD 21 §21.4). */
  claimCollection(id: CollectionId): boolean {
    if (!this.collection.claim(id)) return false;
    this.deps.stars.awardFixed(`ext:coll:${id}`, id === 'legendary' ? 60 : id === 'rare' ? 30 : 20);
    this.notice(t('Koleksiyon tamamlandı!'), 'achievement');
    this.afterChange();
    return true;
  }

  hasTradeHouse(): boolean {
    return this.deps.buildings.levelOf('tradeHouse') >= 1;
  }

  // ── Rods and gear ────────────────────────────────────────────────────────

  get rod(): RodId {
    return this.rodEquipped;
  }

  get ownedRods(): RodId[] {
    return ROD_ORDER.filter((r) => this.rods.has(r));
  }

  hasSturdyLine(): boolean {
    return this.sturdyLine;
  }

  get bait(): number {
    return this.baitCasts;
  }

  /** One cast used: bait charges go down. */
  useCast(): boolean {
    if (this.baitCasts > 0) {
      this.baitCasts--;
      this.touch();
      return true;
    }
    return false;
  }

  equipRod(id: RodId): boolean {
    if (!this.rods.has(id)) return false;
    this.rodEquipped = id;
    this.touch();
    return true;
  }

  /** Buying a rod at the Harbor Office. */
  buyRod(id: RodId): string | null {
    const r = RODS[id];
    if (this.rods.has(id)) return t('Bu olta zaten sende.');
    if (r.price === null) return t('Bu olta satılmıyor.');
    if (this.deps.buildings.levelOf('harborOffice') < 1) return t('Önce Liman Ofisi’ni kur.');
    if (this.deps.stars.level < r.unlockHarborLevel) return t('Liman seviyesi {n} gerekiyor.', { n: r.unlockHarborLevel });
    if (!this.pay(r.price, 'purchases')) return t('Yetersiz bakiye.');
    this.rods.add(id);
    this.rodEquipped = id;
    this.afterChange();
    return null;
  }

  // ── Rod catches (from the scene) and the event bus ─────────────────────

  /** A rod catch that went into the depot, with its size and the spot's region. */
  rodCatch(speciesId: string, region: HomeRegion, size: { cm: number; grams: number }, ctx: { fight: boolean }): { first: boolean; record: boolean } {
    const day = this.deps.day();
    const res = this.collection.add(speciesId, day, 1, size);
    this.bump('fishCaught');
    if (res.newRecord) this.bump('records');
    if (ctx.fight) this.bump('fightsWon');
    const part = dayPartAt(this.deps.minute());
    if (part === 'night' || part === 'dusk') this.bump('nightCatches');
    if (this.deps.raining()) this.bump('rainCatches');
    this.ledger.count('fish');
    this.progressQuests({ kind: 'catch', species: speciesId, region, n: 1 });
    if (res.first) this.notice(t('Ansiklopediye yeni tür: {name}', { name: speciesName(speciesId) }), 'good');
    else if (res.newRecord) this.notice(t('Yeni rekor: {name} {cm} cm', { name: speciesName(speciesId), cm: size.cm }), 'good');
    this.afterChange();
    return { first: res.first, record: res.newRecord };
  }

  /** Game events from the core bus (GameEventBus). */
  onGameEvent(e: GameEvent): void {
    if (e.type === 'fish-sold') this.tutorial.signal('sold');
    else if (e.type === 'boat-bought') this.tutorial.signal('boatBought');
    else if (e.type === 'building-built') this.tutorial.signal('harborOpened');
    switch (e.type) {
      case 'fish-caught':
        if (e.source === 'boat') {
          this.collection.add(e.speciesId, this.deps.day(), e.count, null);
          this.bump('fishCaught', e.count);
          this.ledger.count('fish', e.count);
          this.progressQuests({ kind: 'catch', species: e.speciesId, region: 'A', n: e.count, boat: true });
        }
        break;
      case 'fish-sold': {
        this.ledger.earn(e.channel === 'stall' ? 'stall' : e.channel === 'wholesaler' ? 'wholesale' : 'orders', e.earned);
        if (e.channel === 'stall') {
          this.progressQuests({ kind: 'sellStall', n: e.quantity });
          const bonus = this.collection.priceBonus(e.speciesId) + this.miraPerk();
          if (bonus > 0) {
            const extra = Math.round(e.earned * bonus);
            if (extra > 0) {
              this.gain(extra, 'stall');
              this.notice(t('Tezgâh bonusu +{n} ₵', { n: extra }), 'good');
            }
          }
        }
        this.bump('coinsEarned', e.earned);
        break;
      }
      case 'order-delivered':
        this.ledger.earn('orders', e.earned);
        this.bump('coinsEarned', e.earned);
        break;
      case 'boat-bought':
        this.ledger.spend('purchases', BOAT_TYPES[e.typeId].price);
        break;
      case 'trip-completed': {
        this.bump('tripsDone');
        this.ledger.count('trips');
        const b = this.deps.fleet.boats.find((x) => x.id === e.boatId);
        if (b) this.ledger.spend('fuel', Math.round(BOAT_TYPES[b.typeId].fuelPerTrip * this.boatModifiers(b.id).fuelFactor));
        const ext = this.boatOf(e.boatId);
        this.boatExt.set(e.boatId, { ...ext, condition: Math.max(0, ext.condition - (ext.plated ? WEAR_PLATED : WEAR_PER_TRIP)) });
        break;
      }
      case 'building-built': {
        const lv = BUILDINGS[e.buildingId].levels.find((l) => l.level === e.level);
        if (lv && !lv.viaQuest) this.ledger.spend('construction', lv.price);
        this.progressQuests({ kind: 'build' });
        break;
      }
      case 'license-bought':
        break;
      case 'perfect-fishing-hit':
        this.bump('perfectHits');
        break;
      case 'day-started':
        this.morning(e.day);
        break;
      case 'night-started':
        this.night(e.day);
        break;
      default:
        break;
    }
    this.afterChange();
  }

  private afterChange(): void {
    this.autoQuests();
    this.checkAchievements();
    this.touch();
  }

  // ── Day cycle ────────────────────────────────────────────────────────────

  /** 06:00: candidates, contracts, trade recovery, training. */
  morning(day: number): void {
    if (day <= this.lastMorning) return;
    this.lastMorning = day;
    for (const [k, v] of this.sellIndex) this.sellIndex.set(k, v + (1 - v) * DAILY_RECOVERY);
    for (const [k, v] of this.buyIndex) this.buyIndex.set(k, v + (1 - v) * DAILY_RECOVERY);
    this.workers = this.workers.map((w) => (w.trainingDay > 0 && day >= w.trainingDay ? { ...w, level: Math.min(5, w.level + 1), trainingDay: 0 } : w));
    this.rollCandidates(day);
    this.rollContracts(day);
    this.contracts = this.contracts.filter((c) => c.until >= day);
    this.staffChanged();
    this.touch();
  }

  /** 22:00: upkeep and wages (no debt), then the day's report. */
  night(day: number): void {
    const levels = this.deps.buildings.buildingLevels;
    let upkeep = 0;
    for (const id of Object.keys(levels) as BuildingId[]) {
      const lv = levels[id];
      const def = BUILDINGS[id]?.levels.find((l) => l.level === lv);
      if (lv > 0 && def) upkeep += def.upkeepPerDay;
    }
    for (const b of this.deps.fleet.boats) upkeep += BOAT_TYPES[b.typeId].upkeepPerDay;
    const paidUpkeep = Math.min(upkeep, Math.max(0, this.deps.wallet.balance));
    if (paidUpkeep > 0) this.pay(paidUpkeep, 'upkeep');
    this.ledger.addUnpaid(upkeep - paidUpkeep);
    let unpaidWages = 0;
    this.workers = this.workers.map((w) => {
      const wage = WORKER_ROLE_DEFS[w.role].wages[w.level - 1];
      if (this.deps.wallet.balance >= wage && this.pay(wage, 'wages')) return w;
      unpaidWages += wage;
      return { ...w, idleUntil: day + 2 };
    });
    this.ledger.addUnpaid(unpaidWages);
    if (unpaidWages > 0) this.notice(t('Maaşların bir kısmı ödenemedi; o çalışanlar yarın çalışmayacak.'), 'info');
    const report = this.ledger.close(this.deps.wallet.balance, day + 1);
    for (const l of [...this.reportListeners]) l(report);
    this.touch();
  }

  /** Called with the scene's dt; finishes jobs whose time has come. */
  update(): void {
    const now = this.deps.now();
    const due = this.jobs.filter((j) => j.endsAt <= now);
    if (due.length === 0) return;
    this.jobs = this.jobs.filter((j) => j.endsAt > now);
    for (const j of due) this.finishJob(j);
    this.afterChange();
  }

  // ── Relations and flags ─────────────────────────────────────────────────

  relation(npc: NpcId): number {
    return this.relations.get(npc) ?? 0;
  }

  tier(npc: NpcId): number {
    return relationTier(this.relation(npc));
  }

  addRelation(npc: NpcId, n: number): void {
    this.relations.set(npc, Math.max(0, Math.min(100, this.relation(npc) + n)));
    this.touch();
  }

  hasFlag(f: string): boolean {
    return this.flags.has(f);
  }

  setFlag(f: string): void {
    this.flags.add(f);
    this.touch();
  }

  /** Once-a-day markers (talk, gift, story). */
  private onceToday(key: string): boolean {
    const d = this.deps.day();
    if (this.daily.get(key) === d) return false;
    this.daily.set(key, d);
    return true;
  }

  private didToday(key: string): boolean {
    return this.daily.get(key) === this.deps.day();
  }

  private miraPerk(): number {
    const tr = this.tier('mira');
    return tr >= 5 ? 0.06 : tr >= 3 ? 0.03 : 0;
  }

  // ── Dialogue ─────────────────────────────────────────────────────────────

  /** What the NPC says now and what the player may answer (GDD 21 §21.6). */
  dialogue(npc: NpcId, node: string = 'root'): DialogueView {
    const d = DIALOGUE[npc];
    const speaker = npcLabel(npc);
    if (!this.flags.has(`met:${npc}`)) {
      return {
        speaker,
        text: pickLine(d.intro),
        choices: d.choices.map((c, i) => ({ id: `intro:${i}`, label: pickLine(c.label) })),
      };
    }
    if (node.startsWith('say:')) {
      return { speaker, text: node.slice(4), choices: [{ id: 'root', label: t('Devam') }] };
    }
    if (node.startsWith('story:')) {
      const page = Number(node.slice(6));
      const last = page >= d.backstory.length - 1;
      return {
        speaker,
        text: pickLine(d.backstory[Math.min(page, d.backstory.length - 1)]),
        choices: last ? [{ id: 'root', label: t('Teşekkürler.') }] : [{ id: `story:${page + 1}`, label: t('Sonra?') }],
      };
    }
    if (node.startsWith('offer:')) {
      const step = stepById(node.slice(6));
      if (!step) return this.dialogue(npc);
      return {
        speaker,
        text: pickText(step.offerTr, step.offerEn),
        choices: [
          { id: `accept:${step.id}`, label: t('Kabul ediyorum.') },
          { id: 'root', label: t('Şimdi olmaz.') },
        ],
      };
    }
    // Root: a quest line first, then remember / small talk.
    const choices: DialogueChoice[] = [];
    let text: string;
    const step = this.currentStepOf(npc);
    const state = step ? this.questState(step.id) : 'locked';
    if (step && state === 'ready') {
      text = pickText(step.hintTr, step.hintEn);
      choices.push({ id: `turnin:${step.id}`, label: t('Görevi teslim et') });
    } else if (step && state === 'available') {
      text = this.smallTalk(npc);
      choices.push({ id: `offer:${step.id}`, label: t('Sana yardım edebilir miyim?') });
    } else if (step && state === 'active') {
      text = pickText(step.hintTr, step.hintEn);
    } else {
      text = this.smallTalk(npc);
    }
    choices.push({ id: 'story:0', label: t('Biraz kendinden bahset.') });
    if (!this.didToday(`gift:${npc}`) && this.giftCandidate(npc)) choices.push({ id: 'gift', label: t('Sana bir balık getirdim.') });
    const service = NPCS[npc].service;
    if (service === 'shipyard') choices.push({ id: 'screen:shipyard', label: t('Tersane (yükseltme, tamir, boya)') });
    if (service === 'trade') choices.push({ id: 'screen:trade', label: t('Ticaret yapalım.') });
    if (service === 'collector') choices.push({ id: 'hint', label: t('Hangi balığı arıyorsun?') });
    if (service === 'diver') choices.push({ id: 'wrecks', label: t('Batıklardan bahset.') });
    choices.push({ id: 'bye', label: t('Hoşça kal.') });
    if (this.onceToday(`talk:${npc}`)) this.addRelation(npc, 1);
    return { speaker, text, choices };
  }

  /** Applies a choice. Returns the next node, or null to close. */
  choose(npc: NpcId, choiceId: string): string | null {
    const d = DIALOGUE[npc];
    if (choiceId.startsWith('intro:')) {
      const c = d.choices[Number(choiceId.slice(6))] ?? d.choices[0];
      this.flags.add(`met:${npc}`);
      this.flags.add(c.flag);
      this.addRelation(npc, c.rel);
      return `say:${pickLine(c.reply)}`;
    }
    if (choiceId === 'bye') return null;
    if (choiceId === 'root' || choiceId.startsWith('story:') || choiceId.startsWith('offer:')) {
      if (choiceId === 'story:0' && this.onceToday(`story:${npc}`)) this.addRelation(npc, 2);
      return choiceId;
    }
    if (choiceId.startsWith('accept:')) {
      const err = this.acceptStep(choiceId.slice(7));
      return `say:${err ?? t('Harika. Günlüğüne yazdım.')}`;
    }
    if (choiceId.startsWith('turnin:')) {
      const id = choiceId.slice(7);
      const err = this.turnIn(id);
      const step = stepById(id);
      return `say:${err ?? (step ? pickText(step.doneTr, step.doneEn) : '')}`;
    }
    if (choiceId === 'gift') {
      const fish = this.giftCandidate(npc);
      if (!fish || !this.onceToday(`gift:${npc}`) || this.deps.depot.remove(fish, 1) < 1) return 'root';
      this.addRelation(npc, NPCS[npc].likes.includes(fish) ? 6 : 2);
      return `say:${pickLine(d.giftThanks)}`;
    }
    if (choiceId === 'hint') return `say:${this.collectorHint()}`;
    if (choiceId === 'wrecks') return `say:${this.diverHint()}`;
    if (choiceId.startsWith('screen:')) {
      this.openScreen(choiceId.slice(7) as ExtScreen, npc === 'corvin' ? 'saltmere' : null);
      return null;
    }
    return 'root';
  }

  private smallTalk(npc: NpcId): string {
    const d = DIALOGUE[npc];
    const tier = this.tier(npc);
    if (!this.didToday(`talk:${npc}`)) {
      const remember = d.choices.findIndex((c) => this.flags.has(c.flag));
      if (remember >= 0 && hash32(this.deps.day(), npc) % 3 === 0) return pickLine(d.remember[remember]);
    }
    const lines = d.chatter[tier <= 1 ? 0 : tier <= 3 ? 1 : 2];
    return pickLine(lines[hash32(this.deps.day(), npc, seasonOf(this.deps.day())) % lines.length]);
  }

  /** The fish the player would give: a liked one first, then the most common in the depot. */
  giftCandidate(npc: NpcId): string | null {
    for (const id of NPCS[npc].likes) if (this.deps.depot.count(id) > 0) return id;
    const any = ALL_SPECIES.filter((s) => s.rarity === 'common' && this.deps.depot.count(s.id) > 0).sort((a, b) => this.deps.depot.count(b.id) - this.deps.depot.count(a.id));
    return any[0]?.id ?? null;
  }

  private collectorHint(): string {
    const missing = ALL_SPECIES.filter((s) => !this.collection.record(s.id) && s.rarity !== 'legendary');
    if (missing.length === 0) return t('Ansiklopedin tamam gibi! Sadece efsaneler kaldı.');
    const s = missing[hash32(this.deps.day(), 'nell') % missing.length];
    const e = extOf(s.id);
    if (this.tier('nell') >= 3) {
      return t('{name} arıyorum. {region} bölgesinde, {when} çıkar.', { name: speciesName(s.id), region: e.home, when: whenText(s.id) });
    }
    return t('{region} bölgesinde henüz bilmediğin bir tür var. Farklı saatlerde dene.', { region: e.home });
  }

  private diverHint(): string {
    const show = this.tier('bram') >= 3 ? WRECKS : WRECKS.filter((w) => w.region === 'C');
    for (const w of show) this.revealed.add(w.id);
    this.touch();
    return this.tier('bram') >= 3 ? t('Bütün batıkları haritana işaretledim. Derinlere dalış takımıyla in.') : t('Crowhead’in batıklarını haritana işaretledim. Gerisi için… önce güven.');
  }

  // ── Character quests ─────────────────────────────────────────────────────

  questState(stepId: string): QuestState {
    const step = stepById(stepId);
    if (!step) return 'locked';
    if (this.doneSteps.has(stepId)) return 'done';
    if (this.active.has(stepId)) return this.objectiveMet(step) ? 'ready' : 'active';
    const chain = chainById(step.chain) as ChainDef;
    const idx = chain.steps.indexOf(step);
    if (idx > 0 && !this.doneSteps.has(chain.steps[idx - 1].id)) return 'locked';
    if (idx === 0) {
      if (chain.hidden && (!chain.startFlag || !this.flags.has(chain.startFlag))) return 'locked';
      if (step.minLevel && this.deps.stars.level < step.minLevel) return 'locked';
      if (chain.giver && !this.flags.has(`met:${chain.giver}`)) return 'locked';
    }
    return 'available';
  }

  /** The step of this NPC's chain that matters now (the first not done). */
  currentStepOf(npc: NpcId): QuestStep | null {
    const chain = CHAINS.find((c) => c.giver === npc);
    return chain?.steps.find((s) => !this.doneSteps.has(s.id)) ?? null;
  }

  progressOf(stepId: string): number {
    return this.active.get(stepId) ?? 0;
  }

  acceptStep(stepId: string): string | null {
    if (this.questState(stepId) !== 'available') return t('Bu görev şu an alınamaz.');
    this.active.set(stepId, 0);
    const step = stepById(stepId) as QuestStep;
    this.notice(t('Yeni görev: {name}', { name: pickText(step.titleTr, step.titleEn) }), 'quest');
    this.afterChange();
    return null;
  }

  /** Quest objective progress text "3/5" or a short state. */
  objectiveText(step: QuestStep): string {
    const o = step.objective;
    const p = this.progressOf(step.id);
    switch (o.kind) {
      case 'catchSpecies':
      case 'catchAny':
      case 'catchRegion':
      case 'sellStall':
      case 'upgradeBoat':
      case 'craft':
      case 'discoverPoi':
      case 'salvage':
      case 'process':
        return `${Math.min(p, o.n)}/${o.n}`;
      case 'tradeSell':
        return `${Math.min(p, o.coins)}/${o.coins} ₵`;
      case 'deliverFish':
        return `${Math.min(this.deps.depot.count(o.species), o.n)}/${o.n}`;
      case 'deliverItem':
      case 'haveItems':
        return Object.entries(o.items)
          .map(([id, n]) => `${Math.min(this.items.count(id), n)}/${n} ${itemName(id)}`)
          .join(' · ');
      default:
        return this.objectiveMet(step) ? '✓' : '…';
    }
  }

  objectiveMet(step: QuestStep): boolean {
    const o = step.objective;
    const p = this.progressOf(step.id);
    switch (o.kind) {
      case 'ownRod':
        return this.rods.has(o.rod) || RODS[o.rod].tier < Math.max(...[...this.rods].map((r) => RODS[r].tier));
      case 'catchSpecies':
      case 'catchAny':
      case 'catchRegion':
      case 'sellStall':
      case 'upgradeBoat':
      case 'craft':
      case 'discoverPoi':
      case 'salvage':
      case 'process':
        return p >= o.n;
      case 'tradeSell':
        return p >= o.coins;
      case 'deliverFish':
        return this.deps.depot.count(o.species) >= o.n;
      case 'deliverItem':
      case 'haveItems':
        return this.items.hasAll(o.items);
      case 'build':
        return this.deps.buildings.levelOf(o.building) >= o.level;
      case 'dig':
        return this.dug.has(o.map);
    }
  }

  private progressQuests(ev: QuestEvent): void {
    for (const [id, p] of this.active) {
      const step = stepById(id);
      if (!step) continue;
      const add = questProgress(step, ev);
      if (add > 0) this.active.set(id, p + add);
    }
  }

  turnIn(stepId: string): string | null {
    const step = stepById(stepId);
    if (!step || this.questState(stepId) !== 'ready') return t('Görev henüz tamamlanmadı.');
    const o = step.objective;
    if (o.kind === 'deliverFish') {
      if (this.deps.depot.remove(o.species, o.n) < o.n) return t('Depoda yeterli balık yok.');
    }
    if (o.kind === 'deliverItem' && !this.items.removeAll(o.items)) return t('Eşyalar eksik.');
    this.active.delete(stepId);
    this.doneSteps.add(stepId);
    this.giveReward(`quest:${stepId}`, step.reward, step.giver);
    this.notice(t('Görev tamamlandı: {name}', { name: pickText(step.titleTr, step.titleEn) }), 'quest');
    this.afterChange();
    return null;
  }

  /** Hidden quest steps (no giver) start and finish by themselves. */
  private autoQuests(): void {
    for (const chain of CHAINS) {
      if (chain.giver !== null) continue;
      for (const step of chain.steps) {
        const st = this.questState(step.id);
        if (st === 'available') {
          this.active.set(step.id, 0);
          this.notice(t('Gizli görev: {name}', { name: pickText(step.titleTr, step.titleEn) }), 'quest');
        } else if (st === 'ready') {
          this.active.delete(step.id);
          this.doneSteps.add(step.id);
          this.giveReward(`quest:${step.id}`, step.reward, null);
          this.notice(pickText(step.doneTr, step.doneEn), 'quest');
        }
      }
    }
  }

  /** Active and ready character steps, for the quest log and the HUD tracker. */
  questLog(): Array<{ step: QuestStep; state: QuestState; chain: ChainDef }> {
    const out: Array<{ step: QuestStep; state: QuestState; chain: ChainDef }> = [];
    for (const chain of CHAINS) {
      for (const step of chain.steps) {
        const state = this.questState(step.id);
        if (state === 'active' || state === 'ready' || state === 'done' || (state === 'available' && !chain.hidden)) out.push({ step, state, chain });
      }
    }
    return out;
  }

  // ── Boats: upgrades, condition, paint ───────────────────────────────────

  boatOf(id: string): BoatExt {
    return this.boatExt.get(id) ?? { hold: 0, engine: 0, net: 0, condition: 100, paint: 'natural', plated: false };
  }

  /** The hold in units for BoatSystem (hold upgrades × the boat's fisher). */
  holdUnits(id: string, typeId: BoatTypeId): number {
    const e = this.boatOf(id);
    const fisher = this.workerOn(id, 'fisher');
    const fx = fisher ? WORKER_ROLE_DEFS.fisher.effect[fisher.level - 1] : 0;
    return Math.floor(BOAT_TYPES[typeId].capacityUnits * (1 + HOLD_PER_LEVEL * e.hold) * (1 + fx));
  }

  boatModifiers(id: string): BoatModifiers {
    const e = this.boatOf(id);
    const crew = this.workerOn(id, 'crew');
    const fisher = this.workerOn(id, 'fisher');
    const storm = this.items.has('stormSail') && this.deps.raining() ? 0.9 : 1;
    return {
      timeFactor: Math.pow(1 - ENGINE_PER_LEVEL, e.engine) * (1 - (crew ? WORKER_ROLE_DEFS.crew.effect[crew.level - 1] : 0)) * storm,
      fuelFactor: crew ? 1 - CREW_FUEL_SAVING : 1,
      capacityFactor: e.condition < LOW_CONDITION ? LOW_CONDITION_CATCH : 1,
      rarityFactor: NET_MULTIPLIER[e.net] * (1 + (fisher ? FISHER_RARE[fisher.level - 1] : 0)) * (this.items.has('goldenNet') ? 1.05 : 1),
      canSail: e.condition >= MIN_CONDITION_TO_SAIL,
    };
  }

  upgradeCheck(boatId: string, kind: UpgradeKind): { ok: boolean; reason: string | null; cost: number; items: Readonly<Record<string, number>> } {
    const b = this.deps.fleet.boats.find((x) => x.id === boatId);
    if (!b) return { ok: false, reason: t('Tekne yok.'), cost: 0, items: {} };
    const e = this.boatOf(boatId);
    const next = e[kind] + 1;
    if (next > MAX_UPGRADE) return { ok: false, reason: t('En üst seviyede.'), cost: 0, items: {} };
    const cost = upgradeCost(b.typeId, kind, next);
    const items = UPGRADE_ITEMS[kind][next - 1];
    if (b.status !== 'docked' && b.status !== 'returned') return { ok: false, reason: t('Tekne seferde.'), cost, items };
    if (kind === 'net' && this.deps.buildings.levelOf('netWorkshop') < next) return { ok: false, reason: t('Ağ Atölyesi Sv.{n} gerekiyor.', { n: next }), cost, items };
    if (!this.items.hasAll(items)) return { ok: false, reason: t('Malzeme eksik.'), cost, items };
    if (this.deps.wallet.balance < cost) return { ok: false, reason: t('Yetersiz bakiye.'), cost, items };
    return { ok: true, reason: null, cost, items };
  }

  upgrade(boatId: string, kind: UpgradeKind): string | null {
    const c = this.upgradeCheck(boatId, kind);
    if (!c.ok) return c.reason;
    if (!this.pay(c.cost, 'repairs')) return t('Yetersiz bakiye.');
    this.items.removeAll(c.items);
    const e = this.boatOf(boatId);
    this.boatExt.set(boatId, { ...e, [kind]: e[kind] + 1 });
    this.bump('upgradesDone');
    this.progressQuests({ kind: 'upgradeBoat', n: 1 });
    this.afterChange();
    return null;
  }

  repairDiscount(): number {
    return this.tier('ferro') >= 3 ? 0.2 : 0;
  }

  repair(boatId: string, kit: boolean): string | null {
    const b = this.deps.fleet.boats.find((x) => x.id === boatId);
    if (!b) return t('Tekne yok.');
    const e = this.boatOf(boatId);
    if (e.condition >= 100) return t('Tekne zaten sağlam.');
    if (kit) {
      if (!this.items.remove('repairKit', 1)) return t('Tamir kitin yok.');
      this.boatExt.set(boatId, { ...e, condition: Math.min(100, e.condition + REPAIR_KIT_PERCENT) });
    } else {
      const cost = repairCost(b.typeId, 100 - e.condition, this.repairDiscount());
      if (!this.pay(cost, 'repairs')) return t('Yetersiz bakiye.');
      this.boatExt.set(boatId, { ...e, condition: 100 });
    }
    this.afterChange();
    return null;
  }

  plate(boatId: string): string | null {
    const e = this.boatOf(boatId);
    if (e.plated) return t('Bu tekne zaten kaplamalı.');
    if (!this.items.remove('reinforcedPlating', 1)) return t('Takviye Kaplama gerekiyor.');
    this.boatExt.set(boatId, { ...e, plated: true });
    this.afterChange();
    return null;
  }

  paint(boatId: string, paintId: string): string | null {
    if (!PAINTS.some((p) => p.id === paintId)) return t('Böyle bir boya yok.');
    const e = this.boatOf(boatId);
    if (e.paint === paintId) return null;
    if (!this.pay(PAINT_PRICE, 'purchases')) return t('Yetersiz bakiye.');
    this.boatExt.set(boatId, { ...e, paint: paintId });
    this.afterChange();
    return null;
  }

  paintTint(boatId: string): number {
    return PAINTS.find((p) => p.id === this.boatOf(boatId).paint)?.tint ?? 0xffffff;
  }

  // ── Workers ──────────────────────────────────────────────────────────────

  get staff(): readonly Worker[] {
    return this.workers;
  }

  get offers(): readonly Worker[] {
    return this.candidates;
  }

  get staffCapacity(): number {
    return SHACK_CAPACITY[Math.min(SHACK_CAPACITY.length - 1, this.deps.buildings.levelOf('shack'))];
  }

  /** A worker counts today: hired, not idle after an unpaid night, not in training. */
  private working(w: Worker): boolean {
    const d = this.deps.day();
    return d >= w.idleUntil && w.trainingDay === 0;
  }

  /** Extra depot units from porters. */
  depotBonus(): number {
    return Math.floor(this.roleEffect('porter'));
  }

  /** Extra stall capacity (fraction) from sellers. */
  stallBonus(): number {
    return this.roleEffect('seller');
  }

  private staffChanged(): void {
    this.deps.onStaff?.();
  }

  workerOn(boatId: string, role: 'fisher' | 'crew'): Worker | null {
    return this.workers.find((w) => w.role === role && w.boatId === boatId && this.working(w)) ?? null;
  }

  /** Summed effect of the working workers of a building role. */
  roleEffect(role: Exclude<WorkerRole, 'fisher' | 'crew'>): number {
    return this.workers.filter((w) => w.role === role && this.working(w)).reduce((s, w) => s + WORKER_ROLE_DEFS[role].effect[w.level - 1], 0);
  }

  private rollCandidates(day: number): void {
    if (this.deps.buildings.levelOf('harborOffice') < 1) {
      this.candidates = [];
      return;
    }
    if (this.candidateDay === day) return;
    this.candidateDay = day;
    const rng = seeded(hash32(this.deps.seed, day, 'candidates'));
    const office = this.deps.buildings.levelOf('harborOffice');
    const n = office >= 2 ? 4 : 3;
    const lv = this.deps.stars.level;
    const out: Worker[] = [];
    for (let i = 0; i < n; i++) {
      const role = WORKER_ROLES[Math.floor(rng() * WORKER_ROLES.length)];
      const r = rng();
      const level = office >= 2 && lv >= 3 && r < 0.1 ? 3 : lv >= 3 && r < 0.3 ? 2 : 1;
      out.push({ id: `c${day}-${i}`, name: FIRST_NAMES[Math.floor(rng() * FIRST_NAMES.length)], role, level, boatId: null, idleUntil: 0, trainingDay: 0 });
    }
    if (this.flags.has('pellHireable') && !this.workers.some((w) => w.special === 'pell')) {
      out.unshift({ id: `c${day}-pell`, name: 'Pell', role: 'fisher', level: 2, boatId: null, idleUntil: 0, trainingDay: 0, special: 'pell' });
    }
    this.candidates = out;
  }

  hireFee(w: Worker): number {
    if (w.special === 'pell' && this.tier('pell') >= 3) return 0;
    return WORKER_ROLE_DEFS[w.role].wages[w.level - 1] * HIRE_FEE_DAYS;
  }

  hire(candidateId: string): string | null {
    const c = this.candidates.find((x) => x.id === candidateId);
    if (!c) return t('Aday bulunamadı.');
    if (this.workers.length >= this.staffCapacity) return this.staffCapacity === 0 ? t('Önce bir Baraka kur.') : t('Barakada yer yok.');
    if (!this.pay(this.hireFee(c), 'wages')) return t('Yetersiz bakiye.');
    this.candidates = this.candidates.filter((x) => x.id !== candidateId);
    this.workers = [...this.workers, { ...c, id: `w${++this.workerSerial}` }];
    this.bump('workersHired');
    this.staffChanged();
    this.afterChange();
    return null;
  }

  fire(workerId: string): void {
    this.workers = this.workers.filter((w) => w.id !== workerId);
    this.staffChanged();
    this.afterChange();
  }

  trainCost(w: Worker): number {
    return w.level >= 5 ? Infinity : WORKER_ROLE_DEFS[w.role].wages[w.level] * TRAIN_FEE_DAYS;
  }

  train(workerId: string): string | null {
    const w = this.workers.find((x) => x.id === workerId);
    if (!w) return t('Çalışan bulunamadı.');
    if (w.level >= 5) return t('En üst seviyede.');
    if (w.trainingDay > 0) return t('Zaten eğitimde.');
    if (!this.pay(this.trainCost(w), 'wages')) return t('Yetersiz bakiye.');
    this.workers = this.workers.map((x) => (x.id === workerId ? { ...x, trainingDay: this.deps.day() + 1 } : x));
    this.staffChanged();
    this.afterChange();
    return null;
  }

  /** Puts a fisher or crew member on a boat (one of each role per boat). */
  assign(workerId: string, boatId: string | null): string | null {
    const w = this.workers.find((x) => x.id === workerId);
    if (!w || !WORKER_ROLE_DEFS[w.role].boat) return t('Bu çalışan tekneye atanamaz.');
    if (boatId && !this.deps.fleet.boats.some((b) => b.id === boatId)) return t('Tekne yok.');
    this.workers = this.workers.map((x) => {
      if (x.id === workerId) return { ...x, boatId };
      if (boatId && x.role === w.role && x.boatId === boatId) return { ...x, boatId: null };
      return x;
    });
    this.afterChange();
    return null;
  }

  // ── Trade ────────────────────────────────────────────────────────────────

  visitPort(port: PortId): void {
    if (!this.visited.has(port)) {
      this.visited.add(port);
      this.afterChange();
    }
  }

  hasVisited(port: PortId): boolean {
    return this.visited.has(port);
  }

  portFee(): number {
    const th = this.deps.buildings.levelOf('tradeHouse');
    const house = th >= 2 ? 0.04 : th >= 1 ? 0.02 : 0;
    const corvin = this.tier('corvin') >= 5 ? 0.04 : this.tier('corvin') >= 3 ? 0.02 : 0;
    return Math.max(0, BASE_PORT_FEE - house - corvin);
  }

  portRepLevel(port: PortId): number {
    const r = this.portRep.get(port) ?? 0;
    let lv = 0;
    for (let i = 0; i < PORT_REP_LEVELS.length; i++) if (r >= PORT_REP_LEVELS[i]) lv = i;
    return lv;
  }

  portRepPoints(port: PortId): number {
    return Math.floor(this.portRep.get(port) ?? 0);
  }

  private index(map: Map<string, number>, key: string): number {
    return map.get(key) ?? 1;
  }

  private profile(port: PortId, good: string): number {
    return PORT_TRADE[port].profile[good] ?? 1;
  }

  /** Unit price the port pays for an item (goods and products). 0 = not bought. */
  sellPrice(port: PortId, item: string): number {
    const d = itemDef(item);
    if (!d || d.unique || d.value <= 0) return 0;
    if (d.category !== 'material' && d.category !== 'product' && d.category !== 'part' && d.category !== 'consumable') return 0;
    const fee = this.portFee();
    const bonus = PORT_REP_BONUS[this.portRepLevel(port)] + this.roleEffect('trader');
    const prof = d.category === 'product' ? PORT_TRADE[port].products[productMethod(item) as ProcessMethod] ?? 1 : this.profile(port, item);
    const cap = d.category === 'part' || d.category === 'consumable' ? 0.5 : 1;
    return Math.max(1, Math.floor(d.value * prof * cap * this.index(this.sellIndex, `${port}:${item}`) * (1 - fee) * (1 + bonus)));
  }

  /** Unit price the player pays (only goods the port sells). Null = not sold here. */
  buyPrice(port: PortId, item: string): number | null {
    if (!PORT_TRADE[port].sells.includes(item)) return null;
    const d = itemDef(item);
    if (!d) return null;
    const disc = this.roleEffect('trader');
    return Math.max(1, Math.ceil(d.value * this.profile(port, item) * this.index(this.buyIndex, `${port}:${item}`) * BUY_SPREAD * (1 - disc * 0.5)));
  }

  /** Unit price for a fish at a port (B, C, D). 0 = the port does not buy fish. */
  fishPrice(port: PortId, speciesId: string): number {
    const mult = PORT_TRADE[port].fish;
    const s = ALL_SPECIES.find((x) => x.id === speciesId);
    if (!mult || !s) return 0;
    const bonus = PORT_REP_BONUS[this.portRepLevel(port)] + this.roleEffect('trader');
    return Math.max(1, Math.floor(s.baseValue * mult[s.rarity] * this.index(this.sellIndex, `${port}:fish:${s.rarity}`) * (1 - this.portFee()) * (1 + bonus)));
  }

  private traded(port: PortId, coins: number): void {
    this.portRep.set(port, (this.portRep.get(port) ?? 0) + coins / REP_PER_COINS);
    this.bump('tradeCoins', coins);
    this.progressQuests({ kind: 'trade', n: coins });
  }

  sellItem(port: PortId, item: string, n: number): string | null {
    if (!Number.isInteger(n) || n < 1) return t('Geçersiz miktar.');
    if (!this.items.has(item, n)) return t('Ambarda yeterli yok.');
    let total = 0;
    for (let i = 0; i < n; i++) {
      const p = this.sellPrice(port, item);
      if (p <= 0) return t('Bu liman bunu almıyor.');
      total += p;
      const k = `${port}:${item}`;
      this.sellIndex.set(k, Math.max(INDEX_MIN, this.index(this.sellIndex, k) * (1 - SELL_IMPACT)));
    }
    this.items.remove(item, n);
    this.gain(total, 'trade');
    this.traded(port, total);
    this.afterChange();
    return null;
  }

  buyItem(port: PortId, item: string, n: number): string | null {
    if (!Number.isInteger(n) || n < 1) return t('Geçersiz miktar.');
    if (this.items.room(item) < n) return t('Ambarda yer yok.');
    let total = 0;
    const k = `${port}:${item}`;
    const before = this.index(this.buyIndex, k);
    let idx = before;
    for (let i = 0; i < n; i++) {
      const p = this.buyPrice(port, item);
      if (p === null) return t('Bu limanda satılmıyor.');
      total += p;
      idx = Math.min(INDEX_MAX, idx * (1 + BUY_IMPACT));
      this.buyIndex.set(k, idx);
    }
    this.buyIndex.set(k, before);
    if (!this.pay(total, 'purchases')) return t('Yetersiz bakiye.');
    this.buyIndex.set(k, idx);
    this.items.add(item, n);
    this.afterChange();
    return null;
  }

  /** Price of the next n units (rising as the index moves), without buying. */
  quoteBuy(port: PortId, item: string, n: number): number | null {
    const k = `${port}:${item}`;
    const before = this.index(this.buyIndex, k);
    let total = 0;
    for (let i = 0; i < n; i++) {
      const p = this.buyPrice(port, item);
      if (p === null) {
        this.buyIndex.set(k, before);
        return null;
      }
      total += p;
      this.buyIndex.set(k, Math.min(INDEX_MAX, this.index(this.buyIndex, k) * (1 + BUY_IMPACT)));
    }
    this.buyIndex.set(k, before);
    return total;
  }

  sellFish(port: PortId, speciesId: string, n: number): string | null {
    if (!Number.isInteger(n) || n < 1) return t('Geçersiz miktar.');
    const s = ALL_SPECIES.find((x) => x.id === speciesId);
    if (!s || !PORT_TRADE[port].fish) return t('Bu liman balık almıyor.');
    if (this.deps.depot.count(speciesId) < n) return t('Depoda yeterli balık yok.');
    let total = 0;
    const k = `${port}:fish:${s.rarity}`;
    for (let i = 0; i < n; i++) {
      total += this.fishPrice(port, speciesId);
      this.sellIndex.set(k, Math.max(INDEX_MIN, this.index(this.sellIndex, k) * (1 - SELL_IMPACT)));
    }
    if (this.deps.depot.remove(speciesId, n) < n) return t('Depoda yeterli balık yok.');
    this.gain(total, 'trade');
    this.traded(port, total);
    this.afterChange();
    return null;
  }

  get openContracts(): readonly Contract[] {
    return this.contracts;
  }

  private rollContracts(day: number): void {
    const th = this.deps.buildings.levelOf('tradeHouse');
    if (th < 1 || this.contractDay === day) return;
    this.contractDay = day;
    const rng = seeded(hash32(this.deps.seed, day, 'contracts'));
    const n = th >= 2 ? 2 : 1;
    for (let i = 0; i < n; i++) {
      const from = PORT_ORDER[Math.floor(rng() * PORT_ORDER.length)];
      const goods = PORT_TRADE[from].sells;
      const item = goods[Math.floor(rng() * goods.length)];
      const others = PORT_ORDER.filter((p) => p !== from);
      const to = others[Math.floor(rng() * others.length)];
      const qty = 5 + Math.floor(rng() * 8);
      const value = (itemDef(item)?.value ?? 1) * qty * (PORT_TRADE[to].profile[item] ?? 1);
      this.contracts.push({ id: ++this.contractSerial, item, qty, to, reward: Math.round(value * CONTRACT_PREMIUM), until: day + CONTRACT_DAYS });
    }
  }

  deliverContract(id: number, port: PortId): string | null {
    const c = this.contracts.find((x) => x.id === id);
    if (!c) return t('Sözleşme bulunamadı.');
    if (c.to !== port) return t('Bu sözleşme başka bir limana.');
    if (c.until < this.deps.day()) return t('Sözleşmenin süresi doldu.');
    if (!this.items.remove(c.item, c.qty)) return t('Ambarda yeterli yok.');
    this.contracts = this.contracts.filter((x) => x.id !== id);
    this.gain(c.reward, 'trade');
    this.portRep.set(port, (this.portRep.get(port) ?? 0) + CONTRACT_REP);
    this.bump('contractsDone');
    this.traded(port, 0);
    this.afterChange();
    return null;
  }

  // ── Exploration, wrecks and treasure ────────────────────────────────────

  /** Sight radius in tiles: on foot 1.6, by boat 3; the spyglass doubles it. */
  sightRadius(atSea: boolean): number {
    return (atSea ? 3 : 1.6) * (this.items.has('spyglass') ? 2 : 1);
  }

  isFound(poiId: string): boolean {
    return this.found.has(poiId);
  }

  get foundCount(): number {
    return this.found.size;
  }

  isRevealed(wreckId: string): boolean {
    return this.revealed.has(wreckId);
  }

  /** Discovers every POI within sight of the position. Returns the new ones. */
  scout(tx: number, ty: number, atSea: boolean): PoiDef[] {
    const r = this.sightRadius(atSea);
    const out: PoiDef[] = [];
    for (const p of POIS) {
      if (this.found.has(p.id) || Math.hypot(p.tx - tx, p.ty - ty) > r) continue;
      this.found.add(p.id);
      out.push(p);
      this.bump('poisFound');
      this.ledger.count('finds');
      this.deps.stars.awardFixed(`ext:poi:${p.id}`, p.kind === 'cove' || p.kind === 'vista' ? 5 : 3);
      if (p.reveals) this.revealed.add(p.reveals);
      if (p.relic) {
        for (const [id, n] of Object.entries(p.relic.items)) this.giveItem(id, n);
        if (p.relic.coins) this.gain(p.relic.coins, 'treasure');
        if (p.relic.flag) this.flags.add(p.relic.flag);
      }
      this.progressQuests({ kind: 'poi', n: 1 });
      this.notice(t('Keşfedildi: {name}', { name: pickText(p.nameTr, p.nameEn) }), 'good');
    }
    for (const w of WRECKS) if (!this.revealed.has(w.id) && Math.hypot(w.tx - tx, w.ty - ty) <= r * 1.5) this.revealed.add(w.id);
    if (out.length > 0) this.afterChange();
    return out;
  }

  /** Daily gathering or a timed event at a found POI. Returns a message. */
  usePoi(poiId: string): string {
    const p = poiById(poiId);
    if (!p || !this.found.has(poiId)) return t('Burada bir şey yok.');
    const day = this.deps.day();
    if (p.kind === 'gather' && p.gather) {
      if (this.gathered.get(poiId) === day) return t('Bugün buradan topladın. Yarın gel.');
      const rng = seeded(hash32(this.deps.seed, day, poiId));
      const got: string[] = [];
      for (const [id, [min, max]] of Object.entries(p.gather)) {
        const n = min + Math.floor(rng() * (max - min + 1));
        if (n > 0) {
          const added = this.items.add(id, n);
          if (added > 0) got.push(`${added} ${itemName(id)}`);
        }
      }
      this.gathered.set(poiId, day);
      this.afterChange();
      return got.length > 0 ? t('Topladın: {list}', { list: got.join(', ') }) : t('Ambar dolu ya da bugün bir şey çıkmadı.');
    }
    if (p.kind === 'event' && p.event) {
      const ev = p.event;
      if (this.gathered.get(poiId) === day) return t('Bugünkü olayı gördün.');
      if (dayPartAt(this.deps.minute()) !== ev.part || (ev.season && seasonOf(day) !== ev.season)) {
        return pickText(p.textTr, p.textEn);
      }
      this.gathered.set(poiId, day);
      this.items.add(ev.item, ev.qty, true);
      if (ev.coins) this.gain(ev.coins, 'treasure');
      this.afterChange();
      return t('{name}: {n} {item} buldun!', { name: pickText(p.nameTr, p.nameEn), n: ev.qty, item: itemName(ev.item) });
    }
    return pickText(p.textTr, p.textEn);
  }

  wreckState(id: string): 'looted' | 'minor' | 'fresh' | 'resting' {
    if (!this.wreckLooted.has(id)) return 'fresh';
    const last = this.wreckMinor.get(id) ?? 0;
    return this.deps.day() - last >= 3 ? 'minor' : 'resting';
  }

  /** Checks a salvage from the captain boat (class of the best boat owned). */
  salvageCheck(id: string, boatClass: BoatTypeId): string | null {
    const w = wreckById(id);
    if (!w) return t('Batık bulunamadı.');
    if (this.jobs.some((j) => j.kind === 'salvage')) return t('Bir kurtarma zaten sürüyor.');
    const st = this.wreckState(id);
    if (st === 'resting') return t('Batıkta şimdilik bir şey kalmadı. Birkaç gün sonra gel.');
    if (w.deep) {
      if (!this.items.has('divingGear')) return t('Derin batık: Dalış Takımı gerekiyor.');
      if (boatClass === 'rowboat') return t('Derin batık: en az Motorbot sınıfı tekne gerekiyor.');
    } else if (!this.items.has('grapple') && !this.items.has('divingGear')) {
      return t('Kanca gerekiyor (Atölye’de üretilir).');
    }
    return null;
  }

  startSalvage(id: string, boatClass: BoatTypeId): string | null {
    const err = this.salvageCheck(id, boatClass);
    if (err) return err;
    const minutes = boatClass === 'trawler' ? 30 : 60;
    const now = this.deps.now();
    this.jobs.push({ id: ++this.jobSerial, kind: 'salvage', what: id, startedAt: now, endsAt: now + minutes * msPerMinute, paid: { items: {}, coins: 0 } });
    // Wear on the best fleet boat (the salvage crew's boat), GDD 21 §21.14.
    const best = [...this.deps.fleet.boats].sort((a, b) => BOAT_TYPES[b.typeId].price - BOAT_TYPES[a.typeId].price)[0];
    if (best) {
      const e = this.boatOf(best.id);
      this.boatExt.set(best.id, { ...e, condition: Math.max(0, e.condition - 5) });
    }
    this.notice(t('Kurtarma başladı: {n} oyun dakikası.', { n: minutes }), 'info');
    this.touch();
    return null;
  }

  private finishSalvage(id: string): void {
    const w = wreckById(id);
    if (!w) return;
    const day = this.deps.day();
    if (!this.wreckLooted.has(id)) {
      this.wreckLooted.add(id);
      this.wreckMinor.set(id, day);
      for (const [item, n] of Object.entries(w.loot)) this.giveItem(item, n);
      this.gain(w.coins, 'treasure');
      this.bump('wrecksSalvaged');
      this.progressQuests({ kind: 'salvage', n: 1, deep: w.deep });
      this.notice(t('Batıktan çıkardın: {name} — {list}', { name: pickText(w.nameTr, w.nameEn), list: Object.keys(w.loot).map(itemName).join(', ') }), 'good');
    } else {
      this.wreckMinor.set(id, day);
      for (const [item, n] of Object.entries(w.minor)) this.items.add(item, n, true);
      this.notice(t('Batıktan küçük bir şeyler çıktı: {list}', { list: Object.keys(w.minor).map(itemName).join(', ') }), 'info');
    }
  }

  digReady(map: string): boolean {
    const site = DIG_SITES.find((d) => d.map === map);
    return !!site && !this.dug.has(map) && site.pieces.every((p) => this.items.has(p));
  }

  isDug(map: string): boolean {
    return this.dug.has(map);
  }

  dig(map: string): string | null {
    const site = DIG_SITES.find((d) => d.map === map);
    if (!site) return t('Burada kazılacak bir şey yok.');
    if (this.dug.has(map)) return t('Burayı zaten kazdın.');
    if (!this.digReady(map)) return t('Haritanın parçaları eksik.');
    if (!this.items.has('shovel')) return t('Kürek gerekiyor.');
    this.dug.add(map);
    this.gain(site.coins, 'treasure');
    for (const [item, n] of Object.entries(site.loot)) if (n > 0) this.giveItem(item, n);
    this.bump('treasuresDug');
    this.ledger.count('finds');
    this.notice(t('Hazine! +{n} ₵', { n: site.coins }), 'good');
    this.afterChange();
    return null;
  }

  // ── Crafting and processing (one job queue) ─────────────────────────────

  get queue(): readonly Job[] {
    return this.jobs;
  }

  knowsRecipe(id: string): boolean {
    return this.recipes.has(id);
  }

  craftSlots(): number {
    return this.deps.buildings.levelOf('craftWorkshop');
  }

  plantSlots(): number {
    return this.deps.buildings.levelOf('processingPlant');
  }

  craftCheck(id: string): string | null {
    const r = recipeById(id);
    if (!r) return t('Tarif bulunamadı.');
    if (!this.recipes.has(id)) return t('Bu tarifi henüz bilmiyorsun.');
    if (this.craftSlots() < 1) return t('Önce Zanaat Atölyesi’ni kur.');
    if (r.needs && this.deps.buildings.levelOf(r.needs.building) < r.needs.level) return t('{b} Sv.{n} gerekiyor.', { b: t(BUILDINGS[r.needs.building].nameTr), n: r.needs.level });
    if (this.jobs.filter((j) => j.kind === 'craft').length >= this.craftSlots()) return t('Atölye kuyruğu dolu.');
    if (ROD_OUTPUTS[id] && this.rods.has(ROD_OUTPUTS[id])) return t('Bu olta zaten sende.');
    if (itemDef(r.output)?.unique && this.items.has(r.output)) return t('Bu eşya zaten sende.');
    for (const k of requiredKeys(r)) if (!this.items.has(k)) return t('{item} sende olmalı.', { item: itemName(k) });
    if (!this.items.hasAll(consumedInputs(r))) return t('Malzeme eksik.');
    if (this.deps.wallet.balance < r.coins) return t('Yetersiz bakiye.');
    return null;
  }

  craftMinutes(r: RecipeDef): number {
    return Math.max(5, Math.round(r.minutes * (1 - Math.min(0.6, this.roleEffect('artisan')))));
  }

  craft(id: string): string | null {
    const err = this.craftCheck(id);
    if (err) return err;
    const r = recipeById(id) as RecipeDef;
    if (!this.pay(r.coins, 'crafting')) return t('Yetersiz bakiye.');
    const inputs = consumedInputs(r);
    this.items.removeAll(inputs);
    const now = this.deps.now();
    this.jobs.push({ id: ++this.jobSerial, kind: 'craft', what: id, startedAt: now, endsAt: now + this.craftMinutes(r) * msPerMinute, paid: { items: inputs, coins: r.coins } });
    this.touch();
    return null;
  }

  /** Cancels a craft or process job: everything paid comes back. */
  cancel(jobId: number): string | null {
    const j = this.jobs.find((x) => x.id === jobId);
    if (!j || j.kind === 'salvage') return t('İptal edilemez.');
    this.jobs = this.jobs.filter((x) => x.id !== jobId);
    for (const [id, n] of Object.entries(j.paid.items)) this.items.add(id, n, true);
    if (j.paid.coins > 0 && this.deps.wallet.add(j.paid.coins).ok) this.ledger.spend(j.kind === 'craft' ? 'crafting' : 'crafting', -0);
    if (j.paid.fish) this.deps.depot.add(j.paid.fish.id, j.paid.fish.n);
    this.afterChange();
    return null;
  }

  processCheck(method: ProcessMethod, speciesId: string, n: number): string | null {
    const s = ALL_SPECIES.find((x) => x.id === speciesId);
    const plant = this.plantSlots();
    if (!s) return t('Böyle bir balık yok.');
    if (plant < 1) return t('Önce Balık İşleme Tesisi’ni kur.');
    if ((method === 'smoked' || method === 'canned') && plant < 2) return t('İşleme Tesisi Sv.2 gerekiyor.');
    if (method === 'fillet' && s.rarity === 'common') return t('Fileto için Az bulunan ya da daha nadir balık gerekir.');
    if ((method === 'dried' || method === 'canned') && s.rarity !== 'common' && s.rarity !== 'uncommon') return t('Bu yöntem yalnızca yaygın ve az bulunan balıklar için.');
    if (s.rarity === 'legendary') return t('Efsanevi balık işlenmez!');
    if (!Number.isInteger(n) || n < 1 || n > 10) return t('Bir partide 1–10 balık işlenir.');
    if (this.deps.depot.count(speciesId) < n) return t('Depoda yeterli balık yok.');
    if (this.jobs.filter((j) => j.kind === 'process').length >= plant) return t('Tesis kuyruğu dolu.');
    if (!this.items.hasAll(processMaterials(method, s, n))) return t('Malzeme eksik.');
    return null;
  }

  process(method: ProcessMethod, speciesId: string, n: number): string | null {
    const err = this.processCheck(method, speciesId, n);
    if (err) return err;
    const s = ALL_SPECIES.find((x) => x.id === speciesId) as SpeciesDef;
    const mats = processMaterials(method, s, n);
    if (this.deps.depot.remove(speciesId, n) < n) return t('Depoda yeterli balık yok.');
    this.items.removeAll(mats);
    const now = this.deps.now();
    const minutes = Math.max(5, Math.round(PROCESS_MINUTES[method] * (1 - Math.min(0.6, this.roleEffect('artisan')))));
    this.jobs.push({ id: ++this.jobSerial, kind: 'process', what: `${method}:${speciesId}:${n}`, startedAt: now, endsAt: now + minutes * msPerMinute, paid: { items: mats, coins: 0, fish: { id: speciesId, n } } });
    this.touch();
    return null;
  }

  private finishJob(j: Job): void {
    if (j.kind === 'salvage') {
      this.finishSalvage(j.what);
      return;
    }
    if (j.kind === 'craft') {
      const r = recipeById(j.what);
      if (!r) return;
      const rod = ROD_OUTPUTS[r.id];
      if (rod) {
        this.rods.add(rod);
        this.rodEquipped = rod;
      } else {
        this.giveItem(r.output, r.qty);
      }
      this.bump('itemsCrafted', r.qty);
      this.progressQuests({ kind: 'craft', item: r.output, n: r.qty });
      this.notice(t('Üretim bitti: {name}', { name: this.recipeName(r.id) }), 'good');
      return;
    }
    const [method, speciesId, nText] = j.what.split(':');
    const n = Number(nText);
    this.items.add(productId(method as ProcessMethod, speciesId), n, true);
    this.items.add('fishOil', Math.floor(n / 4), true);
    this.bump('batchesProcessed');
    this.progressQuests({ kind: 'process', method: method as ProcessMethod, n: 1 });
    this.notice(t('İşleme bitti: {n} × {name}', { n, name: itemName(productId(method as ProcessMethod, speciesId)) }), 'good');
  }

  jobProgress(j: Job): number {
    const now = this.deps.now();
    return Math.max(0, Math.min(1, (now - j.startedAt) / Math.max(1, j.endsAt - j.startedAt)));
  }

  /** Real seconds left for a job (the clock runs at TIME.msPerGameHour). */
  jobSecondsLeft(j: Job): number {
    return Math.max(0, Math.ceil((j.endsAt - this.deps.now()) / 1000));
  }

  // ── Save ─────────────────────────────────────────────────────────────────

  snapshot(): ExtSave {
    return {
      v: EXT_SAVE_VERSION,
      items: this.items.snapshot(),
      collection: this.collection.snapshot(),
      gear: { rods: this.ownedRods, rod: this.rodEquipped, sturdyLine: this.sturdyLine, bait: this.baitCasts },
      flags: [...this.flags],
      relations: Object.fromEntries(this.relations),
      daily: Object.fromEntries(this.daily),
      quests: { active: Object.fromEntries(this.active), done: [...this.doneSteps] },
      recipes: [...this.recipes],
      boats: Object.fromEntries(this.boatExt),
      workers: { staff: this.workers, candidates: this.candidates, candidateDay: this.candidateDay, serial: this.workerSerial },
      ledger: this.ledger.snapshot(),
      trade: {
        sell: Object.fromEntries(this.sellIndex),
        buy: Object.fromEntries(this.buyIndex),
        rep: Object.fromEntries(this.portRep),
        contracts: this.contracts,
        contractDay: this.contractDay,
        serial: this.contractSerial,
        visited: [...this.visited],
      },
      explore: {
        found: [...this.found],
        gathered: Object.fromEntries(this.gathered),
        looted: [...this.wreckLooted],
        minor: Object.fromEntries(this.wreckMinor),
        revealed: [...this.revealed],
        dug: [...this.dug],
      },
      jobs: { list: this.jobs, serial: this.jobSerial },
      achievements: { earned: Object.fromEntries(this.unlocked), stats: Object.fromEntries(this.stats) },
      tutorial: this.tutorial.snapshot(),
      lastMorning: this.lastMorning,
    };
  }

  /**
   * Lenient restore (GDD 21 §21.21): each section is read on its own; a broken section falls back
   * to its default and is reported in `warnings`, the others are kept.
   */
  restore(save: unknown): string[] {
    const warnings: string[] = [];
    if (!isObj(save)) return save === undefined || save === null ? warnings : ['ext: not an object'];
    const section = (name: string, fn: () => void): void => {
      try {
        fn();
      } catch (e) {
        warnings.push(`ext.${name}: ${(e as Error).message}`);
      }
    };
    section('items', () => this.items.restore(save.items));
    section('collection', () => this.collection.restore(save.collection));
    section('gear', () => {
      const g = isObj(save.gear) ? save.gear : {};
      this.rods = new Set<RodId>(['bamboo', ...(Array.isArray(g.rods) ? g.rods.filter(isRodId) : [])]);
      this.rodEquipped = isRodId(g.rod) && this.rods.has(g.rod) ? g.rod : 'bamboo';
      this.sturdyLine = g.sturdyLine === true;
      this.baitCasts = nonNeg(g.bait);
    });
    section('flags', () => {
      this.flags.clear();
      if (Array.isArray(save.flags)) for (const f of save.flags) if (typeof f === 'string') this.flags.add(f);
    });
    section('relations', () => {
      this.relations.clear();
      if (isObj(save.relations)) for (const id of NPC_ORDER) if (nonNeg(save.relations[id]) > 0) this.relations.set(id, Math.min(100, nonNeg(save.relations[id])));
    });
    section('daily', () => {
      this.daily.clear();
      if (isObj(save.daily)) for (const [k, v] of Object.entries(save.daily)) if (typeof v === 'number') this.daily.set(k, v);
    });
    section('quests', () => {
      this.active.clear();
      this.doneSteps.clear();
      const q = isObj(save.quests) ? save.quests : {};
      if (Array.isArray(q.done)) for (const id of q.done) if (typeof id === 'string' && stepById(id)) this.doneSteps.add(id);
      if (isObj(q.active)) for (const [id, p] of Object.entries(q.active)) if (stepById(id) && !this.doneSteps.has(id)) this.active.set(id, nonNeg(p));
    });
    section('recipes', () => {
      if (Array.isArray(save.recipes)) for (const id of save.recipes) if (typeof id === 'string' && recipeById(id)) this.recipes.add(id);
    });
    section('boats', () => {
      this.boatExt.clear();
      if (isObj(save.boats)) {
        for (const [id, b] of Object.entries(save.boats)) {
          if (!isObj(b)) continue;
          const lvl = (v: unknown) => Math.min(MAX_UPGRADE, Math.floor(nonNeg(v)));
          this.boatExt.set(id, {
            hold: lvl(b.hold),
            engine: lvl(b.engine),
            net: lvl(b.net),
            condition: Math.min(100, typeof b.condition === 'number' ? Math.max(0, b.condition) : 100),
            paint: typeof b.paint === 'string' && PAINTS.some((p) => p.id === b.paint) ? b.paint : 'natural',
            plated: b.plated === true,
          });
        }
      }
    });
    section('workers', () => {
      const w = isObj(save.workers) ? save.workers : {};
      const valid = (x: unknown): x is Worker =>
        isObj(x) && typeof x.id === 'string' && typeof x.name === 'string' && (WORKER_ROLES as readonly unknown[]).includes(x.role) && Number.isInteger(x.level) && (x.level as number) >= 1 && (x.level as number) <= 5;
      this.workers = Array.isArray(w.staff) ? w.staff.filter(valid).map((x) => ({ ...x, boatId: typeof x.boatId === 'string' ? x.boatId : null, idleUntil: nonNeg(x.idleUntil), trainingDay: nonNeg(x.trainingDay) })) : [];
      this.candidates = Array.isArray(w.candidates) ? w.candidates.filter(valid) : [];
      this.candidateDay = nonNeg(w.candidateDay);
      this.workerSerial = nonNeg(w.serial);
    });
    section('ledger', () => this.ledger.restore(save.ledger));
    section('trade', () => {
      const tr = isObj(save.trade) ? save.trade : {};
      const idx = (src: unknown, dst: Map<string, number>) => {
        dst.clear();
        if (isObj(src)) for (const [k, v] of Object.entries(src)) if (typeof v === 'number' && Number.isFinite(v)) dst.set(k, Math.max(INDEX_MIN, Math.min(INDEX_MAX, v)));
      };
      idx(tr.sell, this.sellIndex);
      idx(tr.buy, this.buyIndex);
      this.portRep.clear();
      if (isObj(tr.rep)) for (const p of PORT_ORDER) if (typeof tr.rep[p] === 'number' && (tr.rep[p] as number) > 0) this.portRep.set(p, tr.rep[p] as number);
      this.contracts = Array.isArray(tr.contracts)
        ? (tr.contracts.filter((c) => isObj(c) && typeof c.item === 'string' && isPortId(c.to) && Number.isInteger(c.qty) && itemDef(c.item as string)) as Contract[])
        : [];
      this.contractDay = nonNeg(tr.contractDay);
      this.contractSerial = nonNeg(tr.serial);
      this.visited.clear();
      this.visited.add('lastHarbor');
      if (Array.isArray(tr.visited)) for (const p of tr.visited) if (isPortId(p)) this.visited.add(p);
    });
    section('explore', () => {
      const ex = isObj(save.explore) ? save.explore : {};
      const ids = (v: unknown, ok: (s: string) => boolean): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && ok(x)) : []);
      this.found.clear();
      for (const id of ids(ex.found, (s) => !!poiById(s))) this.found.add(id);
      this.gathered.clear();
      if (isObj(ex.gathered)) for (const [k, v] of Object.entries(ex.gathered)) if (poiById(k) && typeof v === 'number') this.gathered.set(k, v);
      this.wreckLooted.clear();
      for (const id of ids(ex.looted, (s) => !!wreckById(s))) this.wreckLooted.add(id);
      this.wreckMinor.clear();
      if (isObj(ex.minor)) for (const [k, v] of Object.entries(ex.minor)) if (wreckById(k) && typeof v === 'number') this.wreckMinor.set(k, v);
      this.revealed.clear();
      for (const id of ids(ex.revealed, (s) => !!wreckById(s))) this.revealed.add(id);
      this.dug.clear();
      for (const id of ids(ex.dug, (s) => DIG_SITES.some((d) => d.map === s))) this.dug.add(id);
    });
    section('jobs', () => {
      const j = isObj(save.jobs) ? save.jobs : {};
      this.jobs = Array.isArray(j.list)
        ? (j.list.filter((x) => isObj(x) && Number.isInteger(x.id) && (x.kind === 'craft' || x.kind === 'process' || x.kind === 'salvage') && typeof x.what === 'string' && typeof x.endsAt === 'number' && typeof x.startedAt === 'number' && isObj(x.paid)) as Job[])
        : [];
      this.jobSerial = Math.max(nonNeg(j.serial), ...this.jobs.map((x) => x.id), 0);
    });
    section('achievements', () => {
      const a = isObj(save.achievements) ? save.achievements : {};
      this.unlocked.clear();
      if (isObj(a.earned)) for (const [k, v] of Object.entries(a.earned)) if (ACHIEVEMENTS.some((x) => x.id === k) && typeof v === 'number') this.unlocked.set(k, v);
      this.stats.clear();
      if (isObj(a.stats)) for (const [k, v] of Object.entries(a.stats)) if (typeof v === 'number' && Number.isFinite(v) && v >= 0) this.stats.set(k as StatId, v);
    });
    section('tutorial', () => this.tutorial.restore(save.tutorial));
    this.lastMorning = nonNeg(save.lastMorning);
    this.touch();
    return warnings;
  }
}

// ── Save shape ─────────────────────────────────────────────────────────────

export interface ExtSave {
  readonly v: number;
  readonly items: unknown;
  readonly collection: unknown;
  readonly gear: unknown;
  readonly flags: readonly string[];
  readonly relations: Readonly<Record<string, number>>;
  readonly daily: Readonly<Record<string, number>>;
  readonly quests: unknown;
  readonly recipes: readonly string[];
  readonly boats: Readonly<Record<string, BoatExt>>;
  readonly workers: unknown;
  readonly ledger: unknown;
  readonly trade: unknown;
  readonly explore: unknown;
  readonly jobs: unknown;
  readonly achievements: unknown;
  readonly tutorial: unknown;
  readonly lastMorning: number;
}

/** The empty expansion block a v3 → v4 migration adds. */
export function emptyExtSave(): ExtSave {
  return {
    v: EXT_SAVE_VERSION,
    items: { items: {} },
    collection: { records: {}, claimed: [] },
    gear: { rods: ['bamboo'], rod: 'bamboo', sturdyLine: false, bait: 0 },
    flags: [],
    relations: {},
    daily: {},
    quests: { active: {}, done: [] },
    recipes: [],
    boats: {},
    workers: { staff: [], candidates: [], candidateDay: 0, serial: 0 },
    ledger: null,
    trade: { sell: {}, buy: {}, rep: {}, contracts: [], contractDay: 0, serial: 0, visited: ['lastHarbor'] },
    explore: { found: [], gathered: {}, looted: [], minor: {}, revealed: [], dug: [] },
    jobs: { list: [], serial: 0 },
    achievements: { earned: {}, stats: {} },
    tutorial: { done: [], off: false },
    lastMorning: DAY,
  };
}

// ── Dialogue view ──────────────────────────────────────────────────────────

export interface DialogueChoice {
  readonly id: string;
  readonly label: string;
}

export interface DialogueView {
  readonly speaker: string;
  readonly text: string;
  readonly choices: readonly DialogueChoice[];
}

// ── Quest events ───────────────────────────────────────────────────────────

export type QuestEvent =
  | { readonly kind: 'catch'; readonly species: string; readonly region: HomeRegion; readonly n: number; readonly boat?: boolean }
  | { readonly kind: 'sellStall'; readonly n: number }
  | { readonly kind: 'upgradeBoat'; readonly n: number }
  | { readonly kind: 'craft'; readonly item: string; readonly n: number }
  | { readonly kind: 'poi'; readonly n: number }
  | { readonly kind: 'salvage'; readonly n: number; readonly deep: boolean }
  | { readonly kind: 'trade'; readonly n: number }
  | { readonly kind: 'process'; readonly method: ProcessMethod; readonly n: number }
  | { readonly kind: 'build' };

/** How much an event moves a step's counter (pure; tested). */
export function questProgress(step: QuestStep, ev: QuestEvent): number {
  const o = step.objective;
  switch (o.kind) {
    case 'catchSpecies':
      return ev.kind === 'catch' && ev.species === o.species ? ev.n : 0;
    case 'catchAny':
      return ev.kind === 'catch' && !ev.boat ? ev.n : 0;
    case 'catchRegion':
      return ev.kind === 'catch' && !ev.boat && ev.region === o.region ? ev.n : 0;
    case 'sellStall':
      return ev.kind === 'sellStall' ? ev.n : 0;
    case 'upgradeBoat':
      return ev.kind === 'upgradeBoat' ? ev.n : 0;
    case 'craft':
      return ev.kind === 'craft' && ev.item === o.item ? ev.n : 0;
    case 'discoverPoi':
      return ev.kind === 'poi' ? ev.n : 0;
    case 'salvage':
      return ev.kind === 'salvage' && (!o.deep || ev.deep) ? ev.n : 0;
    case 'tradeSell':
      return ev.kind === 'trade' ? ev.n : 0;
    case 'process':
      return ev.kind === 'process' && (o.method === null || o.method === ev.method) ? ev.n : 0;
    default:
      return 0;
  }
}

// ── Processing data helpers ───────────────────────────────────────────────

export const PROCESS_MINUTES: Readonly<Record<ProcessMethod, number>> = { clean: 10, fillet: 20, dried: 60, salted: 40, smoked: 60, canned: 30 };

/** Materials for a batch of n fish (GDD 21 §21.16). */
export function processMaterials(method: ProcessMethod, s: SpeciesDef, n: number): Record<string, number> {
  const units = s.units * n;
  if (method === 'salted') return { salt: Math.ceil(units / 2) };
  if (method === 'smoked') return { timber: Math.ceil(units / 3) };
  if (method === 'canned') return { tin: Math.ceil(units / 4) };
  return {};
}

/** Product value of one fish processed this way, before the port's multiplier and fee. */
export function productValue(method: ProcessMethod, s: SpeciesDef): number {
  return Math.round(s.baseValue * s.units * METHOD_FACTOR[method]);
}

function productMethod(item: string): string {
  return item.split(':')[1] ?? '';
}

// ── Small helpers ──────────────────────────────────────────────────────────

function nonNeg(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0;
}

import { getLanguage, pick as pickLang } from '../../i18n';
import { itemName } from '../../data/ext/items';
import { speciesName } from '../../data/ext/species';
import { npcName } from '../../data/ext/npcs';
import { dayPartName, seasonName, type Season } from '../../data/ext/calendar';

export function pickText(tr: string, en: string): string {
  return pickLang(tr, en);
}

function pickLine(l: { tr: string; en: string }): string {
  return pickLang(l.tr, l.en);
}

function npcLabel(id: NpcId): string {
  return npcName(id);
}

/** "night, in winter" style text for a species's conditions. */
export function whenText(id: string): string {
  const e = extOf(id);
  const parts = e.parts ? e.parts.map(dayPartName).join('/') : t('her saatte');
  const seasons = e.seasons ? e.seasons.map((s: Season) => seasonName(s)).join('/') : t('her mevsim');
  const rain = e.rainOnly ? `, ${t('yağmurda')}` : '';
  void getLanguage;
  return `${parts}, ${seasons}${rain}`;
}

export { COLLECTIONS, speciesOfCollection, type CollectionId, BASE_ITEM_CAPACITY };
