/**
 * Achievements (GDD 21 §21.17): separate from the daily quests. Each reads one counter of the
 * expansion's stats and unlocks once when the goal is reached.
 */
export type StatId =
  | 'fishCaught'
  | 'perfectHits'
  | 'speciesCaught'
  | 'legendaries'
  | 'records'
  | 'nightCatches'
  | 'rainCatches'
  | 'fightsWon'
  | 'coinsEarned'
  | 'tradeCoins'
  | 'contractsDone'
  | 'boatsOwned'
  | 'tripsDone'
  | 'upgradesDone'
  | 'buildingLevels'
  | 'harborLevel'
  | 'workersHired'
  | 'poisFound'
  | 'wrecksSalvaged'
  | 'treasuresDug'
  | 'portsVisited'
  | 'itemsCrafted'
  | 'batchesProcessed'
  | 'sideStepsDone'
  | 'bestRelation'
  | 'collectionsDone'
  | 'rodTier'
  | 'daysPlayed';

export type AchievementCategory = 'fishing' | 'collection' | 'economy' | 'fleet' | 'harbor' | 'exploration' | 'crafting' | 'people' | 'legend';
export const ACHIEVEMENT_CATEGORIES: readonly AchievementCategory[] = ['fishing', 'collection', 'economy', 'fleet', 'harbor', 'exploration', 'crafting', 'people', 'legend'];

export interface AchievementDef {
  readonly id: string;
  readonly cat: AchievementCategory;
  readonly stat: StatId;
  readonly goal: number;
  readonly tr: string;
  readonly en: string;
  readonly descTr: string;
  readonly descEn: string;
  readonly stars: number;
  readonly coins: number;
  readonly hidden?: boolean;
}

const A = (id: string, cat: AchievementCategory, stat: StatId, goal: number, tr: string, en: string, descTr: string, descEn: string, stars: number, coins = 0, hidden = false): AchievementDef => ({
  id, cat, stat, goal, tr, en, descTr, descEn, stars, coins, hidden,
});

export const ACHIEVEMENTS: readonly AchievementDef[] = [
  A('first-fish', 'fishing', 'fishCaught', 1, 'İlk Av', 'First Catch', 'İlk balığını yakala.', 'Catch your first fish.', 2),
  A('fish-50', 'fishing', 'fishCaught', 50, 'Usta Eller', 'Steady Hands', '50 balık yakala.', 'Catch 50 fish.', 5),
  A('fish-250', 'fishing', 'fishCaught', 250, 'Liman Efsanesi', 'Harbor Hero', '250 balık yakala.', 'Catch 250 fish.', 10),
  A('fish-1000', 'fishing', 'fishCaught', 1000, 'Bin Balık', 'A Thousand Fish', '1000 balık yakala.', 'Catch 1000 fish.', 25, 500),
  A('perfect-10', 'fishing', 'perfectHits', 10, 'Kusursuz', 'Flawless', '10 mükemmel vuruş yap.', 'Land 10 perfect hooks.', 5),
  A('perfect-100', 'fishing', 'perfectHits', 100, 'Kusursuz Kaptan', 'Flawless Captain', '100 mükemmel vuruş yap.', 'Land 100 perfect hooks.', 15),
  A('fight-25', 'fishing', 'fightsWon', 25, 'Güçlü Bilekler', 'Strong Wrists', '25 mücadeleyi kazan.', 'Win 25 fights.', 8),
  A('night-20', 'fishing', 'nightCatches', 20, 'Gece Kuşu', 'Night Owl', 'Gece 20 balık yakala.', 'Catch 20 fish at night.', 6),
  A('rain-20', 'fishing', 'rainCatches', 20, 'Islak Ama Mutlu', 'Wet but Happy', 'Yağmurda 20 balık yakala.', 'Catch 20 fish in the rain.', 6),
  A('species-10', 'collection', 'speciesCaught', 10, 'Meraklı', 'Curious', '10 farklı tür yakala.', 'Catch 10 different species.', 5),
  A('species-25', 'collection', 'speciesCaught', 25, 'Doğa Bilimci', 'Naturalist', '25 farklı tür yakala.', 'Catch 25 different species.', 15),
  A('species-all', 'collection', 'speciesCaught', 41, 'Tam Ansiklopedi', 'Complete Encyclopedia', 'Bütün türleri yakala.', 'Catch every species.', 60, 3000),
  A('records-10', 'collection', 'records', 10, 'Rekortmen', 'Record Breaker', '10 boy rekoru kır.', 'Break 10 size records.', 6),
  A('collection-1', 'collection', 'collectionsDone', 1, 'Koleksiyoncu', 'Collector', 'Bir koleksiyonu tamamla.', 'Complete a collection.', 10),
  A('collection-4', 'collection', 'collectionsDone', 4, 'Dört Kıyı', 'Four Shores', 'Dört koleksiyonu tamamla.', 'Complete four collections.', 30),
  A('coins-5k', 'economy', 'coinsEarned', 5000, 'Kasa Dolu', 'Full Till', 'Toplam 5.000 ₵ kazan.', 'Earn 5,000 ₵ in total.', 5),
  A('coins-50k', 'economy', 'coinsEarned', 50000, 'Liman Zengini', 'Harbor Tycoon', 'Toplam 50.000 ₵ kazan.', 'Earn 50,000 ₵ in total.', 20),
  A('trade-1k', 'economy', 'tradeCoins', 1000, 'Tüccar', 'Merchant', 'Ticarette 1.000 ₵ sat.', 'Sell 1,000 ₵ through trade.', 8),
  A('trade-10k', 'economy', 'tradeCoins', 10000, 'Tuz Yolu Ustası', 'Salt Road Master', 'Ticarette 10.000 ₵ sat.', 'Sell 10,000 ₵ through trade.', 20),
  A('contracts-5', 'economy', 'contractsDone', 5, 'Sözünün Eri', 'True to Your Word', '5 ticaret sözleşmesi tamamla.', 'Complete 5 trade contracts.', 10),
  A('boats-3', 'fleet', 'boatsOwned', 3, 'Küçük Filo', 'Little Fleet', '3 tekneye sahip ol.', 'Own 3 boats.', 8),
  A('trips-25', 'fleet', 'tripsDone', 25, 'Yorulmaz Filo', 'Tireless Fleet', '25 sefer tamamla.', 'Complete 25 trips.', 8),
  A('upgrades-5', 'fleet', 'upgradesDone', 5, 'Tersane Dostu', 'Shipyard Friend', '5 tekne yükseltmesi yap.', 'Make 5 boat upgrades.', 8),
  A('build-10', 'harbor', 'buildingLevels', 10, 'Mimar', 'Architect', 'Toplam 10 bina seviyesine ulaş.', 'Reach 10 building levels in total.', 10),
  A('level-3', 'harbor', 'harborLevel', 3, 'Canlanan Liman', 'Harbor Reborn', 'Liman Sv.3’e ulaş.', 'Reach harbor level 3.', 5),
  A('level-5', 'harbor', 'harborLevel', 5, 'Işıklı Liman', 'Harbor of Lights', 'Liman Sv.5’e ulaş.', 'Reach harbor level 5.', 20),
  A('workers-3', 'harbor', 'workersHired', 3, 'İşveren', 'Employer', '3 çalışan işe al.', 'Hire 3 workers.', 6),
  A('poi-5', 'exploration', 'poisFound', 5, 'Kâşif', 'Explorer', '5 keşif noktası bul.', 'Discover 5 points of interest.', 6),
  A('poi-all', 'exploration', 'poisFound', 21, 'Her Köşe', 'Every Corner', 'Bütün keşif noktalarını bul.', 'Discover every point of interest.', 25),
  A('ports-4', 'exploration', 'portsVisited', 4, 'Dört Liman', 'Four Ports', 'Dört limana da yanaş.', 'Dock at all four ports.', 8),
  A('wreck-1', 'exploration', 'wrecksSalvaged', 1, 'Batık Avcısı', 'Wreck Hunter', 'Bir batıktan kurtarma yap.', 'Salvage a wreck.', 6),
  A('wreck-8', 'exploration', 'wrecksSalvaged', 8, 'Derinlerin Efendisi', 'Master of the Deep', 'Bütün batıkları kurtar.', 'Salvage every wreck.', 30, 1000),
  A('treasure-1', 'exploration', 'treasuresDug', 1, 'Çarpı İşareti', 'X Marks the Spot', 'Bir hazine kaz.', 'Dig up a treasure.', 10, 0, true),
  A('treasure-3', 'exploration', 'treasuresDug', 3, 'Hazine Avcısı', 'Treasure Hunter', 'Üç hazineyi de kaz.', 'Dig up all three treasures.', 30, 0, true),
  A('craft-10', 'crafting', 'itemsCrafted', 10, 'Zanaatkâr', 'Craftsperson', '10 eşya üret.', 'Craft 10 items.', 6),
  A('process-25', 'crafting', 'batchesProcessed', 25, 'Tesis Müdürü', 'Plant Manager', '25 parti işle.', 'Process 25 batches.', 8),
  A('rod-master', 'crafting', 'rodTier', 3, 'Usta Olta', 'Master Rod', 'Usta Oltası’nı üret.', 'Craft the Master Rod.', 20),
  A('quests-6', 'people', 'sideStepsDone', 6, 'Yardımsever', 'Helping Hand', '6 karakter görevi adımı tamamla.', 'Complete 6 character quest steps.', 8),
  // The id is kept from the 21-step version: it is written in saves.
  A('quests-21', 'people', 'sideStepsDone', 34, 'Herkesin Dostu', 'Everyone’s Friend', 'Bütün karakter görevlerini tamamla.', 'Complete every character quest.', 30),
  A('friend-80', 'people', 'bestRelation', 80, 'Can Dostu', 'Best Friends', 'Bir karakterle 80 ilişkiye ulaş.', 'Reach 80 relationship with someone.', 10),
  A('legend-1', 'legend', 'legendaries', 1, 'Efsaneyle Tanış', 'Meet a Legend', 'Bir efsanevi balık yakala.', 'Catch a legendary fish.', 20, 0, true),
  A('legend-4', 'legend', 'legendaries', 4, 'Efsane Avcısı', 'Legend Hunter', 'Dört efsanevi türü de yakala.', 'Catch all four legendary species.', 50, 2000, true),
  A('days-28', 'legend', 'daysPlayed', 28, 'Dört Mevsim', 'Four Seasons', 'Bir yıl (28 gün) geçir.', 'Live through a year (28 days).', 15),
];
