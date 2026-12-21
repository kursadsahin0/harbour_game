# LAST HARBOR — Tam Geliştirme Raporu (P15)

**Tarih:** 2026-12-21

**Kapsam:** "LAST HARBOR — COMPLETE GAME DEVELOPMENT PROMPT", tek geliştirme geçişi.

**Sonuç:**
- tsc temiz;
- **111 test dosyası, 1.345 test geçti** (başlangıçta 100 dosya, 1.235 test vardı; hiçbiri silinmedi);
- beş build alındı: local, GamePix, CrazyGames, GameDistribution, Poki.

**Yapılmayanlar:**
- Gerçek telefon testi ve gerçek platform ortamı testi yapılmadı (§9).
- Hiçbir platforma giriş, yükleme veya yayın yapılmadı.
- Git işlemi yapılmadı; proje bir git deposu değil.

---

## 1. Kullanılan skill'ler

| Skill | Ne için |
|---|---|
| `router` | Motor tespiti (Phaser 4.2.1, `package.json`) ve skill seçimi |
| `game-docs` | GDD 21, karar kayıtları D-P15-01…15, GDD 17 güncellemesi |
| `phaser-core` | Sahne yaşam döngüsü, registry, metin yaması (`setText`), sahneler arası olaylar |
| `game-ui-ux` | Panel düzeni, güvenli alan, 40 px dokunma hedefi, mobil sığdırma, joystick/tutorial çakışması |
| `save-systems` | Save v4 şeması, v3→v4 migrasyonu, bozuk kayıt / yedeğe dönüş testleri |
| `audio-design` | Bus düzeni (master / music→duck / sfx / ambience), kare slider eşlemesi, limiter, ducking |

- **Okunmayan skill'ler:**
  - `dialogue-systems`: diyalog ve görev zinciri bu skill okunmadan, mevcut veri odaklı mimariye göre yazıldı;
  - `create-game-assets`: yeni köylü ve bina sprite'ları da bu skill okunmadan, mevcut prosedürel sprite deseniyle üretildi.
- Bu ikisi CLAUDE.md kural 6'ya ("skill'siz kod yok") göre bir eksikliktir ve açıkça bildiriliyor.
- **Platform skill'i yok:** web portalları için katalogda skill bulunmuyor. GameDistribution ve Poki adaptörleri doğrudan resmî belgelerden yazıldı (§6).

## 2. Eklenen özellikler ve sistemler

Ayrıntılı tasarım GDD `21-expansion-systems.md` dosyasında; karar kayıtları `20-open-decisions-and-risks.md` §20.6'da (D-P15-01…15).

| Alan | Ne yapıldı | Ana dosyalar |
|---|---|---|
| Balıkçılık | 41 tür; dört bölgeye dağıldı: 14 sıradan, 11 seyrek, 7 nadir, 5 epik, 4 efsanevi. Her türün: <br>• boyu ve ağırlığı (cm → kg); <br>• gün dilimi, hava ve mevsim koşulu; <br>• derinliği; <br>• mücadele zorluğu. <br>5 balık noktası (iskele uçları, dış iskele, koylar); günlük ve kayıttan sonra aynı kalan sürüler; rekorlar | `data/ext/species.ts`, `fishingSpots.ts`, `calendar.ts`, `systems/ext/spotFishing.ts`, `spotCast.ts` |
| Oltalar | 4 seviye: Bambu (başlangıç), Fiberglas, Karbon, Usta (üretilir). Her birinin fiyatı, açılma koşulu, nadir şans bonusu, mücadele avantajı ve görseli var | `data/ext/rods.ts`, `assets/sprites/fishing.ts` |
| Ansiklopedi | Gerçek kayıt verisi: ilk yakalama günü, sayı, boy ve ağırlık rekoru. Bilinmeyen türler gizli. Filtreler: Tümü / A / B / C / D / ★. Arama yapılabilir. Bölge koleksiyonu tamamlanınca ödül alınır | `systems/ext/Collection.ts`, `ui/extScreens.ts` |
| NPC ve liman yaşamı | 7 kasabalı (Tobias, Mira, Pell, Ferro, Nell, Bram, Corvin). Saatlik rutin ve yürüme yolları var; hepsi yürünebilir karelerde, gün boyu (test) | `data/ext/npcs.ts`, `entities/TownNpcs.ts` |
| Diyalog ve görevler | Seçimli diyalog ağaçları; kararlar ve yakınlık kayda yazılır. 7 kasabalı zinciri (3'er adım) + şişedeki notla başlayan gizli harita zinciri (2 adım) = 23 adım. Görev günlüğü | `data/ext/dialogue.ts`, `quests.ts` |
| Tekneler | Ambar, motor ve ağ yükseltmeleri (3 seviye). Yakıt, bakım, dayanıklılık (her sefer aşınır; tamir edilir; %20 altında sefere çıkmaz). 6 boya | `data/ext/boatUpgrades.ts` |
| Binalar | Barınak, Liman Ofisi, Zanaat Atölyesi, Balık İşleme Tesisi, Ticaret Evi; Ağ Atölyesi'nin etkisi bağlandı; depo yükseltmeleri | `data/buildings.ts`, `entities/HarborBuildings.ts` |
| Çalışanlar | 6 rol, aday havuzu, işe alma, eğitim, gece maaşı (borç yok). Yatak sayısını Barınak belirler | `data/ext/workers.ts` |
| Günlük Rapor | Gerçek defter: kategoriler her zaman gerçek bakiye değişimine eşit (test). Bugün / Dün / 7 gün | `systems/ext/Ledger.ts` |
| Ticaret | 4 liman, alış-satış farkı ×1,25. Satışla düşen ve gece toparlanan fiyat endeksi. Liman itibarı ve sözleşmeler. Aynı limanda al-sat her zaman zarar ettirir (test) | `data/ext/trade.ts` |
| Keşif | 21 ilgi noktası, 8 batık (doğru ekipman ve oyun süresi gerekir), 3 kazı yeri (üç harita parçası ve kürek gerekir). Hepsi bir kez ödül verir | `data/ext/pois.ts` |
| Üretim | 14 tarif, kategoriler, zamanlı kuyruk; iptal edilince her şey geri verilir | `data/ext/recipes.ts`, `systems/ext/ItemBag.ts` |
| İşleme | 6 yöntem (temizlenmiş, fileto, kurutulmuş, tuzlanmış, tütsülenmiş, konserve); ürünler limanlarda satılır | `data/ext/items.ts` (53 eşya) |
| Başarımlar | 43 başarım, kategorili; günlük görevlerden ayrı, bir kez açılır | `data/ext/achievements.ts` |
| Ses | Dosyasız, çalışma anında üretilen ses: <br>• dalga ve martı ambiyansı; <br>• pentatonik üretken müzik (gece ve yağmurda değişir); <br>• olta, vuruş, para, arayüz efektleri. <br>Ayarlar: ana ses, müzik, efekt, ambiyans, sessiz. Ses platform pause'unda kesilir | `audio/AudioEngine.ts`, `settings/Settings.ts` |
| i18n | TR + EN. Bütün `t()` anahtarları ve çekirdek veri metinleri çevrili (test). Oyun içinden canlı dil değişimi; tercih kalıcı | `i18n/render.ts`, `enCore.ts`, `enExt.ts`, `phaserText.ts` |
| Eğitim | 12 adımlı, sırayla ilerleyen ipuçları. Joystick ve eylem düğmesiyle çakışmaz (test). Ayarlardan yeniden başlatılır veya kapatılır | `systems/ext/Tutorial.ts`, `ui/tutorialLayout.ts` |
| Arayüz | Tek bir genişletme görünümü: sekmeler, filtreler, sayfalama, arama, Esc ve ← → tuşları. Bütün paneller 320×480'den 1280×720'ye kadar sığar (test + tarayıcı) | `ui/ExtView.ts`, `extLayout.ts`, `extScreens.ts`, `ExtHud.ts` |
| Platformlar | GameDistribution ve Poki adaptörleri ile build hedefleri (§6) | `src/platform/*` |

**Korunan sabitler** (değiştirilmedi, mevcut testler hâlâ geçiyor):
- 256×256 dünya, seed 1303, A–E bölgeleri, 4 liman;
- 150 ₵ başlangıç, depo 60;
- tekneler 350 / 1.800 / 7.500 ₵;
- itibar eşikleri 200 / 600 / 1.500 / 3.500 ★;
- 340 s gün;
- D-P13-08 / 09 / 18 / 19;
- depo doluyken Perfect hit sayılır;
- günlük görev tablosu.

**Bilinçli olarak değiştirilen eski kararlar** (belgeli):
- D-P13-04, D-P13-05, D-P13-07;
- MVP dışı kapsam (D-P15-04);
- GDD 15 reklam zamanlayıcıları, yalnızca Poki'de (D-P15-14).

Far Waters (E) kilitli kaldı (D-P15-13).

## 3. Güncellenen GDD bölümleri

- `21-expansion-systems.md`: yeni bölüm; bütün yeni sistemler, sayılar ve kurallar.
- `20-open-decisions-and-risks.md`: §20.6, D-P15-01 … D-P15-15.
- `17-technical-constraints.md`: §29.6 platform durumu (beş hedef); mimari kutusu.
- `README.md`: indeks.

## 4. Kayıt (save) değişiklikleri

- **Şema v4** (D-P15-08): v3'ün bütün alanları aynen korunur. Yeni `ext` bloğu:
  - eşyalar, oltalar, rekorlar, ilişkiler ve kararlar;
  - görev adımları;
  - tekne yükseltmeleri, dayanıklılık ve boya;
  - çalışanlar, defter, ticaret endeksleri;
  - keşif, kuyruklar, başarımlar, eğitim.
- **v3 → v4 migrasyonu:**
  - beş yeni bina "yapılmamış" olarak eklenir;
  - boş bir genişletme bloğu eklenir.
- **Testler** (`save/saveV4.test.ts`):
  - v3 kaydı aynı para, depo, filo ve binalarla açılır;
  - genişletme verisi gidip geri gelir;
  - bozuk bir `ext` bölümü yalnızca o bölümü varsayılana döndürür;
  - `ext` bloğu olmayan v4 reddedilir ve yedek denenir;
  - yarım kalmış yazma son iyi kayda döner;
  - SaveManager ilk yazmada v3'ü yedek olarak tutar.
- Eski v1, v2 ve v3 zinciri testleri korunuyor.
- Dil ve ses ayarları kayıttan ayrıdır (`lastharbor.settings.v1`, D-P15-10).

## 5. İstenen 25 test senaryosu

| # | Senaryo | Testler |
|---|---|---|
| 1 | Yeni oyun | `docking.test.ts` (başlangıç noktası, tekne Last Harbor'da), `DailyCycle.test.ts` (gün 1, 06:00) |
| 2 | Balık yakalama | `fishingState.test.ts`, `fishRoll.test.ts` |
| 3 | Farklı bölgelerde balıkçılık | `ext/spotCast.test.ts` (noktalar, koşullar, sürüler, mücadele) |
| 4 | Balık satma | `MarketSystem.test.ts` |
| 5 | Depo doluluğu | `depotState.test.ts`, `FishInventory.test.ts` |
| 6 | Perfect hit | `perfectHit.test.ts` (depo dolu da sayılır) |
| 7 | Tekne satın alma | `BoatSystem.test.ts` |
| 8 | Tekne yükseltme | `ext/Expansion.test.ts` (ambar, ağ, aşınma, tamir) |
| 9 | Liman seyahati | `mapTravel.test.ts`, `seaTravel.test.ts` |
| 10 | Bölge kilitleri | `regionAccess.test.ts`, `mapTravel.test.ts` |
| 11 | NPC diyalogları | `ext/Expansion.test.ts` (seçim kaydı), `data/ext/npcs.test.ts` (rutinler) |
| 12 | Görev zincirleri | `ext/Expansion.test.ts` |
| 13 | Ticaret | `ext/Expansion.test.ts` (al-sat istismarı yok, endeks, geçersiz miktarlar) |
| 14 | Crafting | `ext/Expansion.test.ts` |
| 15 | Balık işleme | `ext/Expansion.test.ts` |
| 16 | Başarımlar | `ext/Expansion.test.ts` |
| 17 | Günlük rapor | `ext/Expansion.test.ts` (kategoriler bakiye değişimine eşit) |
| 18 | Dil değiştirme | `i18n/i18n.test.ts` (eksik anahtar yok; ekranlarda Türkçe kalmıyor), `settings/Settings.test.ts`; tarayıcıda canlı geçiş |
| 19 | Ses ayarları | `settings/Settings.test.ts` (kalıcılık, kazanç eşlemesi) |
| 20 | Save/load ve migrasyon | `saveV4.test.ts`, `SaveMigration.test.ts`, `p138SaveScenarios.test.ts` |
| 21 | Gün sonu | `DailyCycle.test.ts`, `ext/Expansion.test.ts` (gece maaşı, borç yok) |
| 22 | 22:00'de denizden dönüş | `WorldTime.test.ts` (22:00 gecesi bir kez). Doğrudan dönüş kuralı (D-P13-08) HarborScene'de; **birim testi yok**, P13.5.1'de tarayıcıda doğrulandı |
| 23 | Harita açıkken oyun saati | **Birim testi yok.** Tarayıcıda bu görevde yeniden ölçüldü: saat harita, günlük, rapor ve ticaret açıkken ilerliyor (D-P13-18) |
| 24 | Mobil UI | `extLayout.test.ts` (6 ekran boyutu), `tutorialLayout.test.ts`, mevcut `*Layout.test.ts`; tarayıcı (§7) |
| 25 | Platform build'leri | `targets/builds.test.ts` (beş build gerçekten alınıyor; her build yalnızca kendi SDK'sını içeriyor), `targets.test.ts`, `indexHtml.test.ts` |

Bu görevde eklenen test dosyaları:
- `saveV4.test.ts`
- `ext/Expansion.test.ts`
- `ext/spotCast.test.ts`
- `data/ext/npcs.test.ts`
- `poiPlacement.test.ts`
- `extLayout.test.ts`
- `tutorialLayout.test.ts`
- `i18n.test.ts`
- `Settings.test.ts`
- `GameDistributionPlatform.test.ts`
- `PokiPlatform.test.ts`

Mevcut testlerde değişiklik:
- `targets.test.ts`: önceden "tam olarak üç hedef" ve "poki bir hedef değil" diyordu. Artık beş hedefi doğruluyor; P14.1 R4 bu değişikliği öngörmüştü.
- `builds.test.ts`: GD ve Poki eklendi. Ayrıca her build'in diğer iki platformun kodunu da içermediği kontrol ediliyor.
- Hiçbir beklenti gevşetilmedi.

## 6. Platform entegrasyonu

| Platform | Adaptör | SDK kaynağı (resmî, 2026-12-21'de okundu) | Durum |
|---|---|---|---|
| GamePix | `GamePixPlatform.ts` (değişmedi) | partners.gamepix.com SDK v3 | Mock testleri geçiyor; gerçek Player testi yok |
| CrazyGames | `CrazyGamesPlatform.ts` (değişmedi) | docs.crazygames.com SDK v3 | Mock testleri geçiyor; Preview testi yok |
| GameDistribution | **Yeni:** `GameDistributionPlatform.ts`, `gamedistribution.ts` | github.com/GameDistribution/GD-HTML5 wiki: SDK-Implementation, Rewarded-Ads | Mock ve build testleri geçiyor; iframe aktivasyonu yok |
| Poki | **Yeni:** `PokiPlatform.ts`, `poki.ts` | developers.poki.com/guide/sdk-html5 | Mock ve build testleri geçiyor; Inspector testi yok |

**GameDistribution:**
- **Sayfa kurulumu:**
  - Önce `GD_OPTIONS` (gameId, onEvent), ardından resmî yükleyici snippet'i gelir (`main.min.js`, `gamedistribution-jssdk`).
  - `onEvent` küçük bir kuyruğa yazar. Adaptör açılınca kuyruğu boşaltıp canlı dinler; böylece oyundan önce gelen pre-roll pause'u kaybolmaz (R5).
- **Pause:** `SDK_GAME_PAUSE` oyunu durdurur ve sesi keser (PauseController, `'platform'`); `SDK_GAME_START` devam ettirir.
- **Ödüllü reklam:** ödül yalnızca o reklam sırasında `SDK_REWARDED_WATCH_COMPLETE` geldiyse verilir.
- **Pre-roll:** başlık ekranındaki ilk dokunuşta istenir (D-P15-14).
- **Oyun kimliği:**
  - `GD_GAME_ID` ortam değişkeninden okunur. Yalnızca 32 karakterlik onaltılık değer kabul edilir; başka değer sayfaya yazılamaz (test).
  - Değişken yoksa build uyarıyla, boş kimlikle alınır.

**Poki:**
- **Yaşam döngüsü:** `init()` (hata olsa da oyun yüklenir) → `gameLoadingFinished()` → ilk dokunuşta `gameplayStart()`.
- **Reklam molaları:**
  - Her molada önce `gameplayStop()`, sonda `gameplayStart()`.
  - Pause ve ses kesme yalnızca reklam gerçekten başlarsa uygulanır.
  - Ödül yalnızca `rewardedBreak` `true` dönerse verilir.
- **Sıklık:** Poki reklam sıklığını kendisi yönetir. AdService'in kendi zamanlayıcıları bu platformda kapalı (`managesAdFrequency`); öğretici kuralı korunur.
- **Sayfa kaydırma:** ok tuşları, boşluk ve tekerlek sayfayı kaydırmaz.

**Her iki platform için ortak:**
- Ödüllü düğme 🎬 ikonlu ve yeşil değil (D-P15-15).
- Portal build'lerinde `window.game` yok.

**Komutlar:**
- `npm run build:gamedistribution`, `npm run build:poki`;
- `dev:gamedistribution`, `dev:poki`;
- `npm run build` beş hedefin hepsini alır.

## 7. Arayüz kontrolleri (tarayıcı, yerel geliştirme sunucusu)

| Boyut | Ne kontrol edildi | Sonuç |
|---|---|---|
| 1280×720 | HUD; bütün eski paneller (depo, pazar, filo, Tobias, ilan panosu, liman, görevler, harita); bütün yeni ekranlar (günlük ve sekmeleri, tersane, ticaret, ofis, atölye, tesis, diyalog) | Taşma yok. EN modunda ekranlarda Türkçe kalmadı (otomatik tarama) |
| 667×375 (yatay telefon) | HUD; tutorial ipucu; günlük; ansiklopedi | İpucu joystick ile E düğmesinin arasında; çakışma yok. **Bulunan ve düzeltilen hata:** arama düğmesi ★ filtresinin üstüne biniyordu (testi eklendi) |
| 375×667 (dikey) | HUD; 15 ekranın hepsi (otomatik sınır taraması) | Görünür hiçbir öğe ekranın dışına taşmıyor. İpucu joystick bölgesinin üstünde. Sekmeler iki satıra sarılıyor |
| 360×640 | HUD ve 15 ekran (otomatik sınır taraması); ticaret ekranı ekran görüntüsü | Taşma yok; konsol hatası yok |

**Bu kontrollerde düzeltilen diğer hata:** hava durumundaki "Açık" (Clear), ayarlardaki "Açık" (On) ile aynı anahtarı kullanıyordu. Saat göstergesi EN modunda "On" yazıyordu. Ayrıldı ve regresyon testi eklendi.

**Sınırlar:**
- Kontroller masaüstü tarayıcıdaki görünüm alanı öykünmesiyle yapıldı; **gerçek telefon kullanılmadı.**
- Dokunma hareketleri gerçek cihazda denenmedi.

## 8. Build ve performans sonuçları

| Komut | Sonuç |
|---|---|
| `npx tsc --noEmit -p .` | Hata yok |
| `npx vitest run` | 111 dosya, **1.345 test geçti**, 0 hata (≈31 s) |
| `npm run build` (beş hedef) | Hepsi başarılı. Her biri tek JS paketi: 1,95–1,96 MB ham, **≈557 kB gzip**. `dist/<hedef>/` ≈ 1,9 MB. GD build'i `GD_GAME_ID` olmadan alındı (boş kimlik) |

**Performans:**
- Bu görevde FPS veya bellek **ölçülmedi.**
- Paket, P14.1'deki 0,47 MB gzip değerinden 0,56 MB'a çıktı.
- Yeni ekranlar anlık çizim modeliyle çiziliyor; ses ve müzik dosya indirmiyor.
- Poki'nin önerdiği ilk indirme ≤ 5 MB sınırının altında.

## 9. Kalan işler ve bilinen sorunlar

**Doğrulanmamış:**
- Gerçek telefon ve tablet testi; dokunma ve performans.
- 30 dakikalık kesintisiz oturum.
- Release build'de FPS ve bellek ölçümü.
- Gerçek platform ortamları: GamePix Player, CrazyGames Preview, GD iframe aktivasyonu, Poki Inspector.
- Ses yüksekliği (LUFS) ve kulakla dinleme testi (audio-design adım 8).

**Kodda bilinen boşluklar:**
- D-P13-08 (22:00 dönüşü) ve D-P13-18 (harita açıkken saat) hâlâ birim testi yerine tarayıcı ölçümüne dayanıyor.
- Görevler sekmesi oyunun başında "Henüz görev yok" diyor. Ana hikâye ayrıca gösteriliyor; kasabalı görevleri ancak onlarla konuşunca geliyor. Davranış doğru, ancak yeni oyuncuya ipucu zayıf olabilir.
- Ansiklopedi araması klavyesiz cihazda `window.prompt` kullanıyor. Çalışıyor ama görsel olarak oyun dışı bir kutu.
- CrazyGames Full Launch için eksikler:
  - `muteAudio` ayarı;
  - menülerde `gameplayStop/Start`;
  - Data modülü (bulut kayıt).
- Reklam ile ilgili eksikler:
  - Poki'nin "ödüllü düğmenin yanında eşit devam düğmesi" kuralı: sandık zaten ödendiği için ayrı bir devam düğmesi yok, panel kapatılarak devam ediliyor. Poki incelemesinde yorumlanabilir.
  - "Reklam şu an kullanılamıyor" mesajı Poki'nin "reklam engellendi mesajı gösterme" kuralı açısından gözden geçirilmeli.
- `dialogue-systems` ve `create-game-assets` skill'leri okunmadan yazılan kod sonradan bu skill'lere göre gözden geçirilmeli (§1).

## 10. Yayın öncesi gerekenler

Ayrıntı: `docs/publishing/LAST-HARBOR-publishing-kit.md`.

1. **Hesaplar** (kullanıcının yapması gerekir; bu görevde yapılmadı):
   - GameDistribution oyun kimliği alınmalı; "Rewarded Ads" bayrağı açılmalı;
   - Poki for Developers başvurusu yapılmalı;
   - CrazyGames ve GamePix geliştirici panelleri açılmalı.
2. **Görseller ve videolar:**
   - Hiçbiri üretilmedi.
   - Ölçüler platform başına listelendi: CrazyGames 3 kapak + 2 video; GD 512×512, 512×384, 200×120; Poki ≥ 628×628 kare.
3. **Metinler:** EN/TR kısa ve uzun açıklama, kontroller ve etiketler hazır.
4. **Gerçek ortam testleri:** §9'daki platform araçlarında yapılmalı.
5. **Arşiv biçimi ve boyut sınırları:** GamePix ve GD belgelerinde yok; panellerden doğrulanmalı.

## 11. Değiştirilen ve eklenen dosyalar

Bu görevde 96 dosya değişti ya da eklendi.

**Silinen:** `src/i18n/en.ts` (yerini `enCore.ts` + `enExt.ts` aldı).

**Belgeler:**
- `docs/game-design/17-technical-constraints.md`, `20-open-decisions-and-risks.md`, `21-expansion-systems.md` (yeni), `README.md`
- `docs/publishing/LAST-HARBOR-publishing-kit.md` (yeni)
- bu rapor
- `docs/development/MASTER-ROADMAP-STATUS.md`

**Yapılandırma:** `package.json` (yalnızca script'ler; **yeni bağımlılık yok**), `vite.config.ts`

**Veri:**
- `src/data/buildings.ts`, `fishing.ts`
- `src/data/ext/` (yeni): achievements, boatUpgrades, calendar, dialogue, fishingSpots, items, npcs (+test), poiPlacement.test, pois, quests, recipes, rods, species, trade, workers

**Sistemler:**
- `src/systems/`: BoatSystem, ConstructionSystem (+test), ExpeditionSystem, FishingSystem, GameWorld, MarketSystem, fishingState, harborEvents
- `src/systems/ext/` (yeni): Collection, Expansion (+test), ItemBag, Ledger, Tutorial, extTargets, spotCast (+test), spotFishing

**Kayıt:**
- `src/save/`: SaveData, SaveMigration, SaveSerializer, captureSave, saveTestKit
- güncellenen testler: p138SaveScenarios, saveExploration, saveV2, saveV3
- yeni: saveV4.test

**Sahneler ve varlıklar:**
- `src/scenes/`: HarborScene, UiScene, keys; `src/main.ts`
- `src/entities/`: HarborBuildings, TownNpcs (yeni)
- `src/assets/sprites/`: buildings, fishing, npcs, registry

**Arayüz:**
- `src/ui/`: QuestView, screenKit
- yeni: ExtHud, ExtView, extLayout (+test), extScreens, tutorialLayout (+test)

**Ses, ayarlar, dil:**
- `src/audio/AudioEngine.ts` (yeni)
- `src/settings/Settings.ts` (+test) (yeni)
- `src/i18n/`: index; yeni: enCore, enExt, render, phaserText, i18n.test

**Platform:**
- değişen: `src/platform/AdService.ts`, `indexHtml.test.ts`
- yeni: `GameDistributionPlatform.ts` (+test), `gamedistribution.ts`, `PokiPlatform.ts` (+test), `poki.ts`
- `src/platform/targets/`: sdkTags, types, targets.test, builds.test; yeni: gamedistribution, poki
