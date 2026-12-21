# P14 — Aşama 1: Sistemler Arası Bağlantı Analizi

**Tarih:** 2026-12-20
**Durum:** ONAY BEKLİYOR

Master promptun nihai hedefi şu: sistemler "birbirlerini besleyen tek bir oyun deneyimi" oluşturmalı. Bu belge bugünkü bağlantıları ve yeni sistemlerin hangi noktalardan bağlanacağını gösteriyor.

---

## 1. Mevcut omurga

### 1.1 Bileşim
`src/systems/GameWorld.ts` bütün çekirdek sistemleri tek yerde kuruyor:
- `FishInventory`, `EconomySystem`, `MarketSystem`, `GameClock`, `WeatherSystem`;
- `BoatSystem`, `ExpeditionSystem`, `ReputationSystem`, `ConstructionSystem`;
- `HarborProgress`, `QuestHub`, `GameEventBridge`, `DailyCycle`, `Exploration`.

Bu sistemler saf TypeScript; Phaser'a bağlı değiller (GDD 17 §29.2). Sahneler (`HarborScene`, `UiScene`) yalnızca durumu yansıtıyor.

### 1.2 Olay veriyolu
`src/systems/gameEvents.ts:14-51` aşağıdaki olayları tanımlıyor:

| Olay | Üreten | Dinleyen |
|---|---|---|
| `fish-caught` | Olta (`GameEventBridge.rodCatch`), seferler | Görevler (catch) |
| `fish-sold` | Market | Görevler (sell, sellAt, earn, Günün Balığı) |
| `coins-earned` | Satış, sipariş | Görevler (earn) |
| `order-delivered` | Sipariş Panosu | Görevler (deliver) |
| `boat-bought` | BoatSystem | Görevler (buy) |
| `trip-completed` | ExpeditionSystem | Görevler (trip) |
| `building-built` | ConstructionSystem | Görevler (build, upgrade), bina etkileri |
| `license-bought` | Bölge lisansı | Görevler (license) |
| `level-up` | HarborProgress | Görevler (reachLevel), UI |
| `perfect-fishing-hit` | Olta | Günlük görev (perfectHit) |
| `day-started`, `night-started` | DailyCycle | Günlük görev yenileme, otomatik kayıt |
| `weather-changed` | WeatherSystem | Olta nadirliği, UI |

**İtibar (★) veriyolundan beslenmiyor.** Doğrudan dört kaynaktan geliyor: tezgâh satışı (`HarborProgress.ts:91`), sipariş (`OrderBoardSystem.ts:185`), inşaat (`HarborProgress.ts:113`) ve görev ödülleri (`DailyQuestSystem.ts`, `QuestSystem`). Toptancı satışı ve yakalama ★ vermiyor.

Her olayın `key` alanı var. Aynı olay iki kez gelirse bir kez sayılıyor (`perfectHit.test.ts:117`).

### 1.3 Olay veriyolunda olmayanlar
- **Keşif:** `Exploration` bölge ve liman bulduğunda veriyoluna olay göndermiyor. Keşif görevleri ve başarımları için `region-discovered` ve `port-discovered` olayları gerekecek.
- **Yanaşma ve kalkış:** `docking.ts` olay üretmiyor. Liman NPC'leri ve liman görevleri için `docked` olayı gerekecek.
- **Panel açma ve sahne geçişi:** platform "gameplay stop" sinyali için de gerekiyor (P14.1 R1).

---

## 2. Bağlantı matrisi (bugün)

Satır: kaynak sistem. Sütun: etkilenen sistem.
- ✔ bağlı ve testli;
- ◐ bağlı ama dolaylı veya testsiz;
- ✘ bağlantı yok;
- — sistem yok.

| → | Ekonomi | Görev | İtibar/Seviye | Koleksiyon | NPC | Crafting | Keşif | Başarım |
|---|---|---|---|---|---|---|---|---|
| Balıkçılık | ✔ (satış) | ✔ | ◐ (yalnızca tezgâh satışı üzerinden) | — | ✘ | — | ✘ | — |
| Filo/sefer | ✔ | ✔ | ◐ (satış üzerinden) | — | ✘ | — | ✘ | — |
| İnşaat | ✔ (maliyet, bakım) | ✔ | ✔ | — | ◐ (Tobias görevleri) | — | ✘ | — |
| Sipariş Panosu | ✔ | ✔ | ✔ | — | ◐ (yalnızca ad) | — | ✘ | — |
| Keşif | ✘ (D-P13-05) | ✘ | ✘ | — | ✘ | — | ✔ | — |
| Hava | ◐ (yağmurda tezgâh etkisi kapalı, D18) | ✘ | ✘ | — | ✘ | — | ✘ | — |
| Bölge erişimi | ✘ | ◐ (reachLevel) | ✔ (seviye + sınıf) | — | ✘ | — | ✔ | — |

**Okuma:** Bugünkü döngü sağlam ama dar: balık → para → bina/tekne → itibar → seviye → yeni bölge. Açık dünya (keşif, 4 liman) bu döngüye henüz bağlı değil. Bir bölgeye gitmek oyuncuya keşif kaydı dışında bir şey kazandırmıyor.

---

## 3. Master prompt bağlantıları için bağlanma noktaları

| Hedef bağlantı | Bağlanma noktası | Yeni ihtiyaç | İlk aşama |
|---|---|---|---|
| Balıkçılık → koleksiyon | `fish-caught` olayı | Olaya `size/weight` ve `regionId` alanları; `Collection` sistemi | 2–3 |
| Balıkçılık → ekonomi | Mevcut `fish-sold` | Değişiklik yok; rekor ya da nadir balığa çarpan gerekirse `pricing.ts` üzerinden | 2 |
| Balıkçılık → NPC | `fish-caught`, `fish-sold` | NPC isteği görev hedefi olarak (`QuestHub` hedef türleri) | 5 |
| Balıkçılık → crafting | `FishInventory` | Ham balık + işlenmiş ürün + malzeme için ayrı bir eşya envanteri (balık deposuyla karışmamalı) | 11–12 |
| Keşif → koleksiyon / hazine / görev | `Exploration` | `region-discovered`, `port-discovered`, `poi-found` olayları | 9–10 |
| Ticaret → liman / tekne | `MarketSystem`, `pricing.ts` | Liman başına fiyat endeksi (GDD 06 §8.2); kargo ambar kapasitesi tekne sınıfından | 8 |
| Crafting → tekne / ekonomi | `BoatSystem`, `buildingEffects.ts` | Yükseltme ve parça kayıtları; `buildingEffects` deseni yeniden kullanılır | 6, 11 |
| Başarımlar → hepsi | `GameEventBridge` | Başarım sistemi aynı veriyolunu dinleyen ikinci bir tüketici olur; görev ilerleme kodu (`questProgress.ts`) koşul değerlendirmesi için yeniden kullanılabilir | 13 |

### 3.1 Mimari ilkeler (önerilen; her aşamada uygulanacak)
1. **Yeni sistem yeni olay türüyle bağlanır**, başka bir sistemi doğrudan çağırmaz. `GameEventBridge` deseni korunur.
2. **Koşul dili tektir.** Görevler, NPC istekleri ve başarımlar aynı hedef ve koşul tanımlarını (`ObjectiveKind`) kullanır. Üç ayrı koşul motoru yazılmaz.
3. **İçerik veridir.** Balıklar, NPC'ler, tarifler, başarımlar ve batıklar `src/data/` altında tablo olur; sistemler sayı içermez (mevcut `data/` + `systems/` ayrımı).
4. **Kayıt eklemelidir.** Her yeni sistem v3'e isteğe bağlı bir alan ekler, okurken bozuk veya eksik alanı boş kabul eder (`readExplorationSave` deseni). Her ekleme kullanıcı onayına sunulur (Ç6).
5. **Metin anahtarla yazılır.** E1 kararı verildiyse yeni metinler doğrudan çeviri tablosuna girer.

---

## 4. Bağlantı riskleri

| Risk | Açıklama | Önlem |
|---|---|---|
| Ekonomi şişmesi | Koleksiyon, keşif, hazine, başarım ve NPC görevleri aynı anda para dağıtırsa GDD 05'in denge hesabı (§7.7) bozulur | Ödüllerin bir kısmı para dışı olmalı (eşya, kozmetik, bilgi). Aşama 14 öncesi her aşamada tek simülasyon betiği |
| Görev çakışması | Günlük görev, ana zincir, NPC zinciri ve sipariş aynı olayı sayar | Bu bilinçli bir tasarım (tek olay, çok tüketici); ancak UI'da aynı anda en fazla N etkin hedef gösterilmeli |
| Depo baskısı | İşlenmiş ürün ve malzeme 60 birimlik depoya girerse balıkçılık tıkanır | Ayrı eşya envanteri (§3) |
| Performans | NPC rutinleri, keşif noktaları ve batıklar chunk sisteminin üstüne yeni nesneler ekler | Mevcut chunk ve görünürlük sistemine bağlanmalı (`world/chunks.ts`, `viewArea.ts`); her aşamada P13.8 ölçüm yöntemi |
