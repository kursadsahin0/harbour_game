import { BOAT_TYPES, type BoatTypeId } from './boats';
import { BUILDINGS, levelDef, type BuildingId } from './buildings';
import type { ChannelId } from './economy';
import type { Rarity } from './fishing';
import type { RegionId } from './seaRegions';

/**
 * Quests, from docs/game-design/10-quests-and-progression.md (16.1–16.5). Data only: the
 * rules live in systems/QuestSystem.ts and systems/DailyQuestSystem.ts.
 * Tuning v0.1: rewards and amounts are the GDD's; change numbers here, never in the systems.
 *
 * Objective kinds follow GDD 16.2. Two families:
 * - counted ones (catch, sell, sellAt, earn, trip, deliver) grow with game events while the
 *   quest is running;
 * - state ones (build, upgrade, buy, reachLevel, license) read the harbor as it is, so a
 *   building or boat the player already has still counts.
 */
export type ObjectiveKind =
  | 'catch'
  | 'sell'
  | 'sellAt'
  | 'earn'
  | 'trip'
  | 'deliver'
  /** Perfect hooks in the fishing mini game, counted at the hook (P09.2). */
  | 'perfectHit'
  | 'build'
  | 'upgrade'
  | 'buy'
  | 'reachLevel'
  | 'license';

export const STATE_OBJECTIVES: ReadonlySet<ObjectiveKind> = new Set<ObjectiveKind>(['build', 'upgrade', 'buy', 'reachLevel', 'license']);

export interface ObjectiveFilter {
  readonly source?: 'rod' | 'boat';
  readonly rarity?: Rarity;
  /** Only the Fish of the Day. */
  readonly fishOfTheDay?: boolean;
  /** Only sales on this channel (for `earn`). */
  readonly channel?: ChannelId;
}

export interface ObjectiveDef {
  readonly kind: ObjectiveKind;
  /**
   * How much: fish, coins, trips or orders for counted kinds; the building level, the number
   * of boats or the harbor level for state kinds (1 for a license).
   */
  readonly amount: number;
  /** Channel for sellAt, building for build/upgrade, boat type for buy, zone for license. */
  readonly target?: ChannelId | BuildingId | BoatTypeId | RegionId;
  readonly filter?: ObjectiveFilter;
  readonly labelTr: string;
}

export interface QuestReward {
  readonly coins: number;
  readonly stars: number;
}

/** A building whose repair a quest opens (GDD 19.1: the notice board is repaired by quest). */
export interface QuestUnlock {
  readonly repair: BuildingId;
}

export type QuestType = 'story' | 'daily';

export interface StoryQuestDef {
  readonly id: string;
  /** 1-based place in the chain (GDD 16.3). */
  readonly step: number;
  readonly titleTr: string;
  readonly descTr: string;
  /**
   * Step-by-step directions, for a quest whose way is hard to find. Drawn in the free second
   * objective row, so only quests with one objective can have it. At most two short lines.
   */
  readonly howToTr?: string;
  readonly giver: 'tobias';
  readonly objectives: readonly ObjectiveDef[];
  readonly reward: QuestReward;
  /** Quests that must be claimed first. */
  readonly prerequisites: readonly string[];
  /** Harbor level the quest needs before it can be taken, read from the unlock it is about. */
  readonly minHarborLevel: number;
  /** Opened when the quest is accepted. */
  readonly unlocksOnAccept?: QuestUnlock;
  /** What finishing it opens or means, for the UI. */
  readonly unlockTr?: string;
  /** Tobias, when he gives the quest and when he takes it back. */
  readonly offerTr: string;
  readonly doneTr: string;
}

const levelOf = (id: BuildingId, level: number): number =>
  BUILDINGS[id].levels.find((l) => l.level === level)?.unlockHarborLevel ?? 1;

const WAREHOUSE = levelDef('warehouse', 1);

/** "Feneri Yeniden Yak" — the MVP story chain (GDD 16.3). Order and rewards are the GDD's. */
export const STORY_QUESTS: readonly StoryQuestDef[] = [
  {
    id: 'first-catch',
    step: 1,
    titleTr: 'İlk Av',
    descTr: 'İskelenin ucundan oltayla balık tut.',
    giver: 'tobias',
    objectives: [{ kind: 'catch', amount: 5, filter: { source: 'rod' }, labelTr: 'Oltayla balık tut' }],
    reward: { coins: 30, stars: 10 },
    prerequisites: [],
    minHarborLevel: 1,
    offerTr: 'Deden bu iskeleden hiç eli boş dönmezdi. Oltanı al, beş balık getir. Sonra konuşuruz.',
    doneTr: 'Fena değil. Elin biraz titrek ama olacak.',
  },
  {
    id: 'tobias-advice',
    step: 2,
    titleTr: "Tobias'ın Tavsiyesi",
    descTr: 'Tezgâhta Toptancı sekmesinden balık sat.',
    giver: 'tobias',
    objectives: [{ kind: 'sellAt', target: 'wholesaler', amount: 1, labelTr: 'Toptancıya balık sat' }],
    reward: { coins: 20, stars: 10 },
    prerequisites: ['first-catch'],
    minHarborLevel: 1,
    offerTr: 'Balık depoda para etmez. Toptancıya biraz sat. Az verir ama hemen verir.',
    doneTr: 'Gördün mü? Az ama nakit. Şimdi asıl işe bakalım.',
  },
  {
    id: 'mira-stall',
    step: 3,
    titleTr: "Mira'nın Tezgâhı",
    descTr: 'İskele başındaki balık tezgâhı yeniden çalışsın.',
    giver: 'tobias',
    objectives: [{ kind: 'build', target: 'stall', amount: 1, labelTr: 'Tezgâh çalışır durumda' }],
    reward: { coins: 50, stars: 30 },
    prerequisites: ['tobias-advice'],
    minHarborLevel: 1,
    offerTr: 'Mira tezgâhı yeniden açmak istiyor. Liman pazarsız olmaz. Bir bak bakalım ne durumda.',
    doneTr: 'Tezgâh ayakta, Mira da yerinde. Kızın gözü pek.',
  },
  {
    id: 'market-day',
    step: 4,
    titleTr: 'Pazar Günü',
    descTr: 'Tezgâhta balık sat; tezgâh toptancıdan iyi öder ve itibar getirir.',
    giver: 'tobias',
    objectives: [{ kind: 'sellAt', target: 'stall', amount: 20, labelTr: 'Tezgâhta balık sat' }],
    reward: { coins: 50, stars: 20 },
    prerequisites: ['mira-stall'],
    minHarborLevel: 1,
    offerTr: 'Tezgâhta satan, toptancıya satandan iyi kazanır. Yirmi balık sat, insanlar seni tanısın.',
    doneTr: 'Kasabada adın geçmeye başladı. İyi işaret.',
  },
  {
    id: 'own-boat',
    step: 5,
    titleTr: 'Kendi Teknen',
    descTr: 'İskeledeki tekne panosundan bir Kayık satın al.',
    giver: 'tobias',
    objectives: [{ kind: 'buy', target: 'rowboat', amount: 1, labelTr: 'Kayık satın al' }],
    reward: { coins: 100, stars: 50 },
    prerequisites: ['market-day'],
    minHarborLevel: BOAT_TYPES.rowboat.unlockHarborLevel,
    offerTr: 'Oltayla bir yere kadar. Kendi teknen olmalı. Panodan bir kayık al.',
    doneTr: 'Küçük ama sağlam. Denize saygılı ol, o da sana olur.',
  },
  {
    id: 'set-sail',
    step: 6,
    titleTr: 'Denize Açıl',
    descTr: 'Teknelerini sefere gönder; dönüşte balıklar depoya iner.',
    giver: 'tobias',
    objectives: [{ kind: 'trip', amount: 3, labelTr: 'Tekne seferi tamamla' }],
    reward: { coins: 100, stars: 30 },
    prerequisites: ['own-boat'],
    minHarborLevel: 1,
    offerTr: 'Tekne iskelede dururken balık tutmaz. Üç sefer yaptır, ambar dolsun.',
    doneTr: 'Dalga sesi, dolu ambar... Liman yeniden nefes alıyor.',
  },
  {
    id: 'need-depot',
    step: 7,
    titleTr: 'Depo Lazım',
    descTr: 'Kıyı arsasına bir Depo kur.',
    howToTr: `Sağ üstte ★ Liman (H) → Depo → Yer seç → arsayı seç → Onayla (${WAREHOUSE?.price ?? 0} ₵, ${WAREHOUSE?.buildSeconds ?? 0} sn)`,
    giver: 'tobias',
    objectives: [{ kind: 'build', target: 'warehouse', amount: 1, labelTr: 'Depo inşa et' }],
    reward: { coins: 200, stars: 50 },
    prerequisites: ['set-sail'],
    minHarborLevel: levelOf('warehouse', 1),
    offerTr: 'Balık koyacak yerin kalmadı. Kıyıya bir depo kur, yoksa tuttuğunu denize geri atarsın.',
    doneTr: 'Artık fazlan çürümez. Deden bu depoyu görse gülerdi.',
  },
  {
    id: 'reef-call',
    step: 8,
    titleTr: 'Resifin Çağrısı',
    descTr: 'Liman Sv.3 olunca tekne panosundan Bölge 2 lisansını al.',
    giver: 'tobias',
    objectives: [
      { kind: 'reachLevel', amount: 3, labelTr: "Liman Sv.3'e ulaş" },
      { kind: 'license', target: 'z2', amount: 1, labelTr: 'Bölge 2 lisansı al' },
    ],
    reward: { coins: 150, stars: 50 },
    prerequisites: ['need-depot'],
    minHarborLevel: 1,
    offerTr: 'Resifte daha değerli balıklar var. Önce liman büyüsün, sonra lisansını al.',
    doneTr: 'Resif cömerttir ama sabırsızları sevmez. Dikkatli git.',
  },
  {
    id: 'notice-board',
    step: 9,
    titleTr: 'Panodaki İlan',
    descTr: 'Meydandaki İlan Panosunu liman ekranından (H) ücretsiz onar.',
    giver: 'tobias',
    objectives: [{ kind: 'build', target: 'noticeBoard', amount: 1, labelTr: 'İlan Panosunu onar' }],
    reward: { coins: 50, stars: 30 },
    prerequisites: ['reef-call'],
    minHarborLevel: levelOf('noticeBoard', 1),
    unlocksOnAccept: { repair: 'noticeBoard' },
    unlockTr: 'Sipariş Panosu açılır · Corvin Hale sipariş bırakır',
    offerTr: "Meydandaki pano yıllardır çürüyor. Onar onu, tüccarlar yeniden ilan bıraksın. Saltmere'den Corvin Hale ilk gelecek olan.",
    doneTr: 'Corvin geldi bile. Kibar adamdır ama hesabını iyi bilir.',
  },
  {
    id: 'engine-sound',
    step: 10,
    titleTr: 'Motor Sesi',
    descTr: 'Tekne panosundan bir Motorbot satın al.',
    giver: 'tobias',
    objectives: [{ kind: 'buy', target: 'motorSkiff', amount: 1, labelTr: 'Motorbot satın al' }],
    reward: { coins: 300, stars: 80 },
    prerequisites: ['notice-board'],
    minHarborLevel: BOAT_TYPES.motorSkiff.unlockHarborLevel,
    offerTr: 'Kürekle resife gidilmez. Bir motorbot al, uzak sular seni bekler.',
    doneTr: 'Motor sesi... Bu limanda en son deden zamanında duymuştum.',
  },
  {
    id: 'corvin-order',
    step: 11,
    titleTr: "Corvin'in Siparişi",
    descTr: 'İlan Panosundaki siparişleri depodan eksiksiz teslim et.',
    giver: 'tobias',
    objectives: [{ kind: 'deliver', amount: 2, labelTr: 'Sipariş teslim et' }],
    reward: { coins: 300, stars: 80 },
    prerequisites: ['engine-sound'],
    minHarborLevel: levelOf('noticeBoard', 1),
    offerTr: 'Corvin panoya sipariş astı. İki siparişini eksiksiz teslim et, sözüne güvensin.',
    doneTr: "Corvin memnun. Saltmere'de adın duyulacak.",
  },
  {
    id: 'busy-market',
    step: 12,
    titleTr: 'Kalabalık Pazar',
    descTr: 'Liman ekranından (H) Balık Tezgâhını Sv.2’ye yükselt.',
    giver: 'tobias',
    objectives: [{ kind: 'upgrade', target: 'stall', amount: 2, labelTr: "Tezgâhı Sv.2'ye yükselt" }],
    reward: { coins: 300, stars: 80 },
    prerequisites: ['corvin-order'],
    minHarborLevel: levelOf('stall', 2),
    offerTr: 'Pazar kalabalıklaşıyor. Tezgâhı büyüt ki Mira yetişebilsin.',
    doneTr: 'Bak şu kalabalığa. Eskisi gibi, belki daha iyi.',
  },
  {
    id: 'big-catch',
    step: 13,
    titleTr: 'Büyük Av',
    descTr: 'Sat, inşa et, sipariş teslim et: itibar topla.',
    giver: 'tobias',
    objectives: [{ kind: 'reachLevel', amount: 4, labelTr: "Liman Sv.4'e ulaş" }],
    reward: { coins: 400, stars: 0 },
    prerequisites: ['busy-market'],
    minHarborLevel: 1,
    offerTr: 'Liman büyüdü ama daha bitmedi. Dördüncü seviyeye ulaş, herkes görsün.',
    doneTr: "Artık kimse bu limana 'son liman' demiyor.",
  },
  {
    id: 'light-the-lighthouse',
    step: 14,
    titleTr: 'Feneri Yeniden Yak',
    descTr: 'Kayalıktaki Deniz Fenerini liman ekranından (H) restore et.',
    giver: 'tobias',
    objectives: [{ kind: 'build', target: 'lighthouse', amount: 1, labelTr: 'Deniz Fenerini restore et' }],
    reward: { coins: 0, stars: 300 },
    prerequisites: ['big-catch'],
    minHarborLevel: levelOf('lighthouse', 1),
    unlockTr: 'MVP finali',
    offerTr: 'Kayalıktaki fener deden gittiğinden beri karanlık. Onu yeniden yak.',
    doneTr: 'Işık yeniden denizde. Deden... gurur duyardı.',
  },
];

// ── Daily quests (GDD 16.4) ─────────────────────────────────────────────────

export type DailyTier = 'easy' | 'medium' | 'hard';
export const DAILY_TIERS: readonly DailyTier[] = ['easy', 'medium', 'hard'];
export const DAILY_TIER_TR: Readonly<Record<DailyTier, string>> = { easy: 'Kolay', medium: 'Orta', hard: 'Zor' };

/** Content a daily needs before it can be drawn (GDD 16.4: filtered by what the player has). */
export type DailyNeed = 'boat' | 'fishOfTheDay';

export interface DailyQuestDef {
  readonly id: string;
  readonly tier: DailyTier;
  readonly objective: ObjectiveDef;
  readonly needs?: DailyNeed;
}

/**
 * The daily pool (GDD 16.4), all six, with the GDD's targets and nothing added. Tiers are the
 * approved design decision (P09.2, GDD 10 §16.4 table): Easy = 15 rod catches / sell 10 Fish of
 * the Day; Medium = 400 ₵ at the stall / 3 perfect hooks; Hard = 6 trips / 1 Rare fish.
 * Each morning draws one of each tier.
 */
export const DAILY_POOL: readonly DailyQuestDef[] = [
  { id: 'rod-15', tier: 'easy', objective: { kind: 'catch', amount: 15, filter: { source: 'rod' }, labelTr: 'Oltayla 15 balık tut' } },
  {
    id: 'fotd-10',
    tier: 'easy',
    needs: 'fishOfTheDay',
    objective: { kind: 'sell', amount: 10, filter: { fishOfTheDay: true }, labelTr: 'Günün Balığından 10 sat' },
  },
  { id: 'stall-400', tier: 'medium', objective: { kind: 'earn', amount: 400, filter: { channel: 'stall' }, labelTr: 'Tezgâhta 400 ₵ sat' } },
  { id: 'perfect-3', tier: 'medium', objective: { kind: 'perfectHit', amount: 3, labelTr: '3 Mükemmel vuruş yap' } },
  { id: 'trips-6', tier: 'hard', needs: 'boat', objective: { kind: 'trip', amount: 6, labelTr: '6 sefer tamamla' } },
  { id: 'rare-1', tier: 'hard', objective: { kind: 'catch', amount: 1, filter: { rarity: 'rare' }, labelTr: '1 Nadir balık tut' } },
];

/** Dailies open at harbor level 2 (GDD 16.1, 17.3). */
export const DAILY_MIN_LEVEL = 2;

/** Rewards by harbor level, easy / medium / hard (GDD 16.4). */
export const DAILY_REWARDS: Readonly<Record<2 | 3 | 4, { readonly coins: readonly number[]; readonly stars: readonly number[] }>> = {
  2: { coins: [30, 50, 80], stars: [10, 15, 25] },
  3: { coins: [50, 80, 130], stars: [15, 25, 40] },
  4: { coins: [80, 130, 220], stars: [20, 35, 55] },
};

/** Level 5+: level 4 × 1.6^(level − 4) (GDD 16.4). */
export const DAILY_REWARD_GROWTH = 1.6;

/** Bonus chest once all three are claimed: +50% of their total (GDD 16.4). The ad ×2 is not in the MVP build. */
export const DAILY_BONUS_RATE = 0.5;

/** What a daily pays at a harbor level, rounded down. Nothing below level 2. */
export function dailyReward(tier: DailyTier, harborLevel: number): QuestReward {
  if (!Number.isInteger(harborLevel) || harborLevel < DAILY_MIN_LEVEL) {
    return { coins: 0, stars: 0 };
  }
  const i = DAILY_TIERS.indexOf(tier);
  if (harborLevel <= 4) {
    const row = DAILY_REWARDS[harborLevel as 2 | 3 | 4];
    return { coins: row.coins[i], stars: row.stars[i] };
  }
  const factor = Math.pow(DAILY_REWARD_GROWTH, harborLevel - 4);
  const row = DAILY_REWARDS[4];
  return { coins: Math.floor(row.coins[i] * factor + 1e-6), stars: Math.floor(row.stars[i] * factor + 1e-6) };
}

/** Turkish quest states (P09: Kilitli / Yeni / Devam ediyor / Tamamlandı / Ödül alındı). */
export type QuestStatus = 'locked' | 'available' | 'in-progress' | 'completed' | 'claimed';
export const QUEST_STATUS_TR: Readonly<Record<QuestStatus, string>> = {
  locked: 'Kilitli',
  available: 'Yeni',
  'in-progress': 'Devam ediyor',
  completed: 'Tamamlandı',
  claimed: 'Ödül alındı',
};
