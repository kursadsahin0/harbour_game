# P14 — Aşama 1: Kapsamlı Kod ve GDD Denetimi

**Tarih:** 2026-12-20
**Kapsam:** Master Development Prompt, Aşama 1. Salt okuma denetimi. Kaynak kod, test, build yapılandırması ve GDD değiştirilmedi.
**Durum:** ONAY BEKLİYOR

İlgili raporlar:
- [P14-gercek-eksikler-ve-icerik-matrisi.md](P14-gercek-eksikler-ve-icerik-matrisi.md)
- [P14-sistemler-arasi-baglanti-analizi.md](P14-sistemler-arasi-baglanti-analizi.md)
- [P14-gelistirme-roadmap.md](P14-gelistirme-roadmap.md)

---

## 0. Yöntem ve kanıt düzeyi

### 0.1 Okunanlar
- **Proje kuralları:** CLAUDE.md.
- **GDD:** `docs/game-design/` 01–20 ve README. Ayrıntılı okunan bölümler: 03, 04 §6.4, 05, 06, 07, 08, 09 §15, 10, 11, 15, 16 §27–28, 17, 20.
- **Plan ve raporlar:** P13.0 karar tablosu (D-P13-01…19), P13.6 raporu (D-P13-18 ölçümü), P13.8, P13.8.1, P14.1.
- **Kaynak kod:** `src/` altında 190 kaynak dosyası (~25.8 bin satır), 100 test dosyası.

### 0.2 Bu oturumda çalıştırılanlar
Komutlar salt okunur çalıştırıldı.

| Kontrol | Sonuç |
|---|---|
| `npx tsc --noEmit` | Hata yok (3,0 s) |
| `npx vitest run` | **100 dosya, 1.235 test, hepsi geçti** (32,4 s) |
| `git status` | **Proje bir git deposu değil.** Git diff alınamaz |
| `npm run build:*` | **Çalıştırılmadı.** Build `dist/`'i yeniden yazar; bu aşamada dosya değişikliği yapılmıyor |

Test sayısı 1.229'dan 1.235'e çıktı. Fark, P13.8.1 sonrasında çalışma ağacına giren ve onay kaydı olmayan "P13.9 UI style" değişikliklerinden geliyor (ör. `src/ui/uiTheme.test.ts`). Bu değişiklikler testleri geçiyor, ancak **hâlâ onaylanmadı** ve tarayıcıda doğrulanmadı.

### 0.3 Durum etiketleri
| Etiket | Anlamı |
|---|---|
| **TAMAM** | Kod var ve GDD ile örtüşüyor; davranış birim testleriyle kanıtlı |
| **KISMEN TAMAM** | Kod var ama GDD kapsamının bir kısmı eksik |
| **EKSİK** | GDD'de var, kodda yok |
| **GDD'DE YOK** | Master prompt istiyor ama GDD'de tanımı yok |
| **TEST EDİLMEDİ** | Kod var ama davranışı test veya gerçek cihazla kanıtlanmadı |
| **ESKİ / KULLANILMIYOR** | Kod var ama hiçbir yer kullanmıyor ya da etkisi yok |

Birim testi, oyunun gerçek oynanışta doğru hissettirdiğini kanıtlamaz. "TAMAM" etiketi yalnızca test edilen kuralı kapsar.

---

## 1. Korunacak kararların kodda doğrulanması

| Karar | Kod kanıtı | Test kanıtı | Durum |
|---|---|---|---|
| 256×256 dünya | `src/world/worldGrid.ts:13-14` | `worldGrid.test.ts` | TAMAM |
| Seed 1303 | `src/world/geography.ts:28` (`WORLD_SEED`) | `geography.test.ts` | TAMAM |
| Bölgeler A–E | `src/data/world/regions.ts:35-73` | `regionAccess.test.ts:82-95` | TAMAM |
| 4 liman; E'de liman yok | `src/data/world/ports.ts` (`DockId`) | `mapTravel.test.ts:32` | TAMAM |
| Başlangıç parası 150 ₵ | `src/data/economy.ts:12` | `economy.test.ts` | TAMAM |
| Depo 60 birim | `src/data/inventory.ts:11` (`[60, 210, 460, 960]`) | `depotState.test.ts` | TAMAM |
| Kayık 350 / Motorbot 1.800 / Trol 7.500 ₵ | `src/data/boats.ts:45,58,71` | `boats.test.ts` | TAMAM |
| İtibar eşikleri 200/600/1.500/3.500 ★ | `src/data/progression.ts:17-21` | `HarborProgress.test.ts` | TAMAM |
| Gün 320 + 20 = 340 s | `src/data/time.ts:24-29` | `GameClock.test.ts`, `WorldTime.test.ts` | TAMAM |
| **D-P13-08** (22:00'de son limana dönüş) | `src/systems/docking.ts:293-363` | `docking.test.ts:298` | TAMAM |
| **D-P13-09** (bölge seyahati görünür yolculuktur) | `src/systems/mapTravel.ts:7-11` (A* rota, ışınlama yok) | `mapTravel.test.ts:63-80` | TAMAM |
| **D-P13-18** (harita açıkken saat işler) | Kodda özel bir duraklatma yok | P13.6 tarayıcı ölçümü (§5). Birim testi yok | TEST EDİLMEDİ (otomatik test yok) |
| **D-P13-19** (çıkabilir, geri giremez) | `src/systems/regionAccess.ts:96-105` | `regionAccess.test.ts:114` | TAMAM |
| Save Schema v3 | `src/save/SaveData.ts:27` | `saveV3.test.ts`, `SaveMigration.test.ts` | TAMAM |
| Günlük görev dağılımı | `src/data/quests.ts:309-319` | `DailyQuestSystem.test.ts` | TAMAM. Altı görev master prompttaki tabloyla birebir aynı |
| Depo doluyken Perfect hit sayılır | `systems/questProgress.ts`, `GameEventBridge.perfectHit` | `perfectHit.test.ts:92` ("a Perfect hook with a full depot still moves the daily quest") | TAMAM |

**Sonuç:** Korunacak kararlardan yalnızca D-P13-18'in otomatik testi yok. Kod bu davranışı bilerek sağlıyor; kanıtı P13.6 tarayıcı ölçümü.

---

## 2. Sistem denetimi

Her satırda: durum, kaynak, GDD referansı ve test kanıtı.

### 2.1 Balıkçılık (olta)
| Özellik | Durum | Kaynak | GDD | Test |
|---|---|---|---|---|
| Fırlat-bekle-vur mini oyunu, Good/Perfect | TAMAM | `systems/FishingSystem.ts`, `fishingState.ts` | 03 §5.1 | `fishingState.test.ts`, `perfectHit.test.ts` |
| Nadirlik çarpanları (Perfect ×1.5, yağmur, fener; tavan ×4) | TAMAM | `data/fishing.ts:85-88`, `systems/fishRoll.ts` | 03 §13.3 | `fishRoll.test.ts` |
| Olta yalnızca bir noktadan atılabiliyor | KISMEN TAMAM | `systems/castRules.ts:45-53`. Kaynak yalnızca başlangıç iskelesi (`Dock`); hedef tek bir `HARBOR_LAYOUT.fishingSpot` dikdörtgeni | 03 §5; D-P13-04 ("yeni adalarda olta P13'te yok") | `castRules.test.ts` |
| 3 olta seviyesi | EKSİK | Yalnızca `BAMBOO_ROD` var (`data/fishing.ts:102`). Fiberglas ve karbon yalnızca yorumda geçiyor | 03 §5.2; 16 §27.2 | — |
| Balık sürüsü olayı | EKSİK | Kodda karşılığı yok | 03 §5.3; 16 §27.2 | — |
| Efsanevi Yaşlı Boz (yağmurda) | TAMAM | `data/fishing.ts:48`, `FishingSystem.ts:114-123` | 03 §13.4 | `fishRoll.test.ts` |

**Önemli bulgu:** 256×256 dünyada olta atılabilen tek yer, Last Harbor iskelesinin önündeki tek alan. Diğer bölgelerin balığı yalnızca filo seferleriyle, yani sahne dışında ve görünmeden geliyor. "Bölgesel balık" hedefi (Aşama 2), D-P13-04 kararının kaldırılmasını gerektiriyor.

### 2.2 Balık çeşitliliği
| Özellik | Durum | Kaynak | GDD | Test |
|---|---|---|---|---|
| 16 tür + Yaşlı Boz. Z1: 6 tür; Z2: 7 (İstavrit Z1 ile ortak); Z3: 5 (Uskumru Z2 ile ortak) | TAMAM (veri) | `data/fishing.ts:35-73`, `data/seaRegions.ts` | 03 §13.2 | `fishing.test.ts` (fiyat, ağırlık, EV) |
| Z3 (Açık Deniz) tabloları | ESKİ / KULLANILMIYOR | `data/seaRegions.ts:69-80` (`inMvp: false`, lisans fiyatı `null`); Trol'ün Z3 seferi tanımlı ama bölge kapalı | 03 §13.2 (Faz 2) | — |
| Bölgeye özgü balık kimliği | KISMEN TAMAM | Fiziksel bölge ile balık bölgesi eşlemesi: A→z1, B→z2, C→z3 (kapalı), D ve E→yok (`regions.ts:39-73`) | — | — |
| Boy, ağırlık, rekor | GDD'DE YOK | Tür başına yalnızca `units` (depo birimi) var | — | — |
| Zamana ve koşula bağlı dağılım | KISMEN TAMAM | Yalnızca yağmur (nadirlik ve efsanevi). Saat, gece ve mevsim yok | 03 §13.3; mevsim ve gece Faz 2b | — |
| Türe özgü davranış (mini oyunda) | GDD'DE YOK | Isırma zamanlaması oltaya bağlı, türe bağlı değil | — | — |

### 2.3 Balık ansiklopedisi ve koleksiyon
| Özellik | Durum | Kaynak | GDD | Test |
|---|---|---|---|---|
| Ansiklopedi | EKSİK | Kodda yok | 03 §13.5 (tek satır, Faz 2a) | — |
| İlk yakalama kaydı | EKSİK | Yok. `fish-caught` olayı var ama kalıcı tür kaydı tutulmuyor | 03 §13.5 | — |
| Bölge koleksiyonu bonusu (+%5) | EKSİK | — | 03 §13.5 | — |
| Rekorlar, tamamlama yüzdesi, detay ekranı | GDD'DE YOK | — | — | — |

### 2.4 NPC
| Özellik | Durum | Kaynak | GDD | Test |
|---|---|---|---|---|
| Yaşlı Tobias (görev veren, işaret, panel) | TAMAM (görsel ve görev bağı) | `entities/TobiasNpc.ts`, `ui/TobiasView.ts` | 08 §12.2 | `QuestSystem.test.ts` (kural). Görsel test yok |
| Tezgâh satıcısı (el sallar) | KISMEN TAMAM | `entities/SellerNpc.ts`. Yalnızca görsel; maaşı ve seviyesi yok (dosya yorumu, satır 7) | 08 §12.1 | — |
| Mira, Pell, Corvin | KISMEN TAMAM | Mira ve Corvin yalnızca görev metninde ve sipariş veren adı olarak geçiyor (`data/quests.ts:125-132`, `data/orderBoard.ts`). Pell hiç yok. Hiçbirinin sprite'ı yok | 08 §12.2; 16 §27.2 | — |
| Müşteriler, kedi, gezgin NPC'ler | EKSİK | Yok | 08 §12.1, §12.4 | — |
| NPC hareket ve rutin | EKSİK | Tobias yerinde salınıyor; rota ve rutin yok | 08 §12.3 | — |
| Diğer 3 limanda NPC | GDD'DE YOK | Sandpiper, Crowhead ve Saltmere'de yalnızca dekor (`ports.ts` `DockProp`) | — | — |

### 2.5 Diyalog
| Özellik | Durum | Kaynak | GDD | Test |
|---|---|---|---|---|
| Diyalog sistemi ve seçenekler | GDD'DE YOK / EKSİK | Tobias her görev adımında tek bir alıntı gösteriyor (`TobiasView.ts:134`); dallanma yok | 08 §12.2 yalnızca karakter tanımı | — |

### 2.6 Görevler
| Özellik | Durum | Kaynak | GDD | Test |
|---|---|---|---|---|
| Ana zincir, 14 adım ("Feneri Yeniden Yak") | TAMAM | `data/quests.ts:97-271`, 14 kimlik | 10 §16.3 | `QuestSystem.test.ts`, `QuestHub.test.ts` |
| Günlük görevler (3 kademe, 6 havuz, sandık) | TAMAM | `data/quests.ts:288-330`, `systems/DailyQuestSystem.ts` | 10 §16.4 | `DailyQuestSystem.test.ts` |
| Sipariş Panosu | TAMAM | `data/orderBoard.ts`, `systems/OrderBoardSystem.ts`, `orders.ts` | 06 §8.1 | `OrderBoardSystem.test.ts`, `orders.test.ts` |
| Eşzamanlı sipariş sınırı (GDD: 3) | TEST EDİLMEDİ | `data/orderBoard.ts` içinde adlandırılmış bir sınır sabiti bulunamadı; davranış bu denetimde doğrulanmadı | 16 §27.2 | Aşama 8'de doğrulanacak |
| Karakter görev zincirleri, bölgesel görevler | GDD'DE YOK | — | — | — |

### 2.7 Tekneler, yükseltmeler, filo
| Özellik | Durum | Kaynak | GDD | Test |
|---|---|---|---|---|
| 3 tekne sınıfı, ambar, mürettebat, sefer süreleri | TAMAM | `data/boats.ts:42-75` | 04 §6.3 | `boats.test.ts`, `BoatSystem.test.ts` |
| Seferler (durum makinesi, yakıt, bakım, ambar doldurma) | TAMAM | `systems/ExpeditionSystem.ts`, `boatCatch.ts` | 04 §6.2 | `ExpeditionSystem.test.ts`, `boatCatch.test.ts` |
| **Tekne yükseltmeleri (Ambar, Motor, Ağ)** | EKSİK | `data/boats.ts:7`: "boat upgrades are not part of this table yet" | 04 §6.4; 09 §15; 16 §27.2 (MVP) | — |
| **Ağ Atölyesi'nin etkisi** | **ESKİ / KULLANILMIYOR** | `data/buildings.ts:106-114`: 1.500 ₵ ve 15 ₵/gün bakımla inşa ediliyor, etki metni "Tekne ağ yükseltmelerini açar". `systems/buildingEffects.ts:48` `netUpgradesOpen` değerini hesaplıyor ama **hiçbir yer okumuyor** | 19.1 | — |
| Tekne satışı | TEST EDİLMEDİ | Bu denetimde ayrıca incelenmedi | 04 §6.5 | — |
| Kaptan teknesi (sınıf = filonun en iyi teknesi) | TAMAM | `data/captainBoat.ts`, `systems/seaTravel.ts` | D-P13-02 | `seaTravel.test.ts:51-59` |
| Tekne dayanıklılığı, tamir, görsel özelleştirme | EKSİK (Faz 2b) | — | 04 §6.8; 16 §27.3 (MVP dışı) | — |

**Oyuncuyu etkileyen hata:** Ağ Atölyesi para ve bakım ücreti alıyor ama hiçbir şey açmıyor. Kod değiştirilmedi; çözümü Aşama 6'ya önerildi.

### 2.8 Limanlar, liman geliştirme ve inşaat
| Özellik | Durum | Kaynak | GDD | Test |
|---|---|---|---|---|
| 4 liman ve yanaşma | TAMAM | `data/world/ports.ts`, `systems/docking.ts` | P13.5 | `docking.test.ts`, `ports.test.ts` |
| Diğer 3 limanda hizmet | EKSİK / GDD'DE YOK | Satış, NPC ve bina yalnızca Last Harbor'da; diğer limanlar yalnızca yanaşma ve dekor. Saltmere ticareti Faz 3'e kadar kapalı (D-P13-07) | 06 §8.2 (Faz 3) | — |
| Sabit arsalar, inşaat süresi, restorasyon | TAMAM | `data/buildings.ts`, `ConstructionSystem.ts`, `BuildingPlacement.ts` | 07 §9 | `ConstructionSystem.test.ts`, `BuildingPlacement.test.ts` |
| İskele, Tezgâh (3 sv.), Depo (3 sv.), İlan Panosu, Ağ Atölyesi, Fener | TAMAM | `data/buildings.ts:59-126` | 07 §19.1 | Aynı testler |
| İskele uzatmaları (+3) | TAMAM | `data/buildings.ts:57` | 07 §19.1 | — |
| **Baraka ve Liman Ofisi** | EKSİK | Kodda yok | 07 §19.1; 16 §27.2 (MVP) | — |
| Faz 2–3 binaları (Tütsühane, Buzhane, Konserve, Tersane…) | EKSİK (planlı) | — | 07 §19.2–19.3 | — |

### 2.9 Ticaret ve ekonomi
| Özellik | Durum | Kaynak | GDD | Test |
|---|---|---|---|---|
| Fiyat formülü, tezgâh kapasitesi, talep doygunluğu, toptancı %60, Günün Balığı | TAMAM | `data/economy.ts`, `systems/pricing.ts`, `MarketSystem.ts` | 05 §7.2–7.3 | `pricing.test.ts`, `MarketSystem.test.ts`, `economy.test.ts` |
| Giderler (bakım, yakıt) | TAMAM | `data/buildings.ts` `upkeepPerDay`, `data/boats.ts`, `ExpeditionSystem.ts` | 05 §7.5 | `ExpeditionSystem.test.ts` |
| Maaş | EKSİK | Çalışan sistemi yok | 05 §7.5; 08 §11 | — |
| Limanlar arası ticaret, fiyat endeksi, kargo | EKSİK (Faz 3) | — | 06 §8.2 | — |
| Ekonomi simülasyonu | KISMEN TAMAM | Birim testleri tek tek formülleri doğruluyor. Uzun vadeli simülasyon betiği yok | 05 §7.8 | — |

### 2.10 Keşif, batıklar, hazineler
| Özellik | Durum | Kaynak | GDD | Test |
|---|---|---|---|---|
| Bölge ve liman keşfi, kalıcı kayıt | TAMAM | `systems/Exploration.ts` (v3'te isteğe bağlı `exploration` alanı) | P13.6 | `Exploration.test.ts`, `saveExploration.test.ts` |
| Keşif ödülü | GDD'DE YOK (bilinçli karar) | D-P13-05: "Yok (0 ₵, 0 ★)" | P13.0 | — |
| Gizli noktalar, olaylar, ipuçları | GDD'DE YOK | — | — | — |
| Batıklar, hazineler, harita parçaları | GDD'DE YOK | Kodda hiçbir karşılığı yok | — | — |

### 2.11 Crafting ve balık işleme
| Özellik | Durum | Kaynak | GDD | Test |
|---|---|---|---|---|
| Crafting, tarifler, malzemeler | GDD'DE YOK | Kodda yok. GDD karar D9: bina malzemesi yalnızca coin | 20 D9 | — |
| Balık işleme (Tütsühane, Konserve, Yağ Presi) | EKSİK (Faz 2a/2b) | Kodda yok; `FishInventory` yalnızca ham balık tutuyor (`FishInventory.ts:9`) | 07 §19.2; 16 §28 | — |
| Tazelik | EKSİK (Faz 2, D6) | — | 09 §14.4 | — |

### 2.12 Başarımlar
| Özellik | Durum | Kaynak | GDD | Test |
|---|---|---|---|---|
| Başarım sistemi | EKSİK / GDD'DE YOK | Yalnızca 16 §28'de Faz 2a satırında bir kelime olarak geçiyor; tanımı yok | 16 §28 | — |

### 2.13 Kayıt (save/load)
| Özellik | Durum | Kaynak | GDD | Test |
|---|---|---|---|---|
| SaveManager, v1→v2→v3 migrasyonu, otomatik kayıt, bozuk kayıt koruması | TAMAM | `src/save/*` | 13 | 8 test dosyası (`SaveManager`, `SaveMigration`, `saveV2`, `saveV3`, `autosave`, `gameSave`, `p138SaveScenarios`, `saveExploration`) |
| Ek alan deseni | TAMAM | `SaveData.ts:140-149`: `exploration`, v3'e **isteğe bağlı ve ek alan** olarak eklendi; sürüm artırılmadı | 13 §23.5 | `saveExploration.test.ts` |

Bu desen, yeni sistemlerin (koleksiyon, NPC ilerlemesi, başarım) v3'ü kırmadan kaydedilmesi için bir emsal. Yine de her ekleme ayrı onay gerektirir.

### 2.14 Mobil UI
| Özellik | Durum | Kaynak | GDD | Test |
|---|---|---|---|---|
| Dokunmatik kontroller, responsive panel yerleşimi | KISMEN TAMAM | `ui/TouchControls.ts`, `controlLayout.ts`, `*Layout.ts` | 12 §26 | 15 UI test dosyası (yerleşim hesabı) |
| Gerçek telefonda test | TEST EDİLMEDİ | P13.8.1 §4 | 18 §30.7 | — |
| 375 px satır taşmaları, tutorial ipucu | TEST EDİLMEDİ | P13.8.1 §5–6. P13.9 değişiklikleri ipucunu kaldırdı ve satırları değiştirdi; bunlar onaysız | 12 §22.5 | `uiTheme.test.ts` (yeni, onaysız) |
| Tutorial | ESKİ / KULLANILMIYOR | İpucu P13.9'da kaldırıldı; `ui/hudLayout.ts:5,26` hâlâ ipucu kutusunu hesaba katıyor | 12 §22.5 | — |

### 2.15 Platform entegrasyonları
Ayrıntı [P14.1 raporunda](P14.1-platform-arastirmasi-ve-mimari-denetimi-raporu.md).

| Platform | Durum |
|---|---|
| Local | TAMAM |
| GamePix | KISMEN TAMAM, TEST EDİLMEDİ (gerçek platformda denenmedi) |
| CrazyGames | KISMEN TAMAM, TEST EDİLMEDİ |
| GameDistribution | EKSİK |
| Poki | EKSİK |

### 2.16 Master promptta yer almayan ama yayını etkileyen GDD MVP eksikleri
| Özellik | Durum | Kaynak | GDD |
|---|---|---|---|
| **Ses** (müzik, ~25 SFX, ortam) | EKSİK. Kodda ses yükleme ve çalma yok | `BootScene.ts` | 14; 16 §27.2 |
| **Yerelleştirme (EN)** | EKSİK. Tüm UI metni Türkçe, i18n katmanı yok. Dört platformda da yayın engeli (P14.1 R7) | Bütün `ui/*` | 12 §22.6; 17 §29.8 |
| Çalışanlar (2 rol, 3 seviye, eğitim, atama) | EKSİK | — | 08 §11; 16 §27.2 |
| Günlük Rapor ekranı | EKSİK | — | 12 §22.3; 15 (interstitial ona bağlı, D-P11.1-01) |
| Ödüllü teklifler (5'ten 1'i) | KISMEN TAMAM. Yalnızca `dailyChestX2` (`data/ads.ts:20-28`) | `data/ads.ts` | 15 §25.2 |
| Zoom 3 kademe ve pinch | KISMEN TAMAM. Denizde bir kademe (D-P13-10) | `HarborScene.ts` | 12 |

---

## 3. GDD ile kod arasındaki farklar

1. **GDD 16 §27.2 MVP listesi kodla örtüşmüyor:**
   - Kodda olmayan MVP maddeleri: 3 olta seviyesi, balık sürüsü, tekne yükseltmeleri, Baraka, Liman Ofisi, çalışanlar, Günlük Rapor, ses, EN dili, Pell, 4 ödüllü teklif ve gece interstitial'ı.
   - Bunlar ya MVP'ye geri alınmalı ya da GDD'de "ertelendi" olarak işaretlenmeli.
2. **GDD bir liman haritası tarif ediyor, kod açık dünya.** P13 açık dünyası GDD 11'e notlarla işlendi, ama 16 §27.2 hâlâ "1 liman haritası (~1.920×1.080)" diyor.
3. **Ağ Atölyesi:** GDD'ye göre bir işe yarıyor, kodda hiçbir etkisi yok (§2.7).
4. **Z3:** veri tanımlı, Trol'ün Z3 seferi var, ancak bölge `inMvp: false` ve lisans fiyatı yok. Fiziksel C bölgesine girilebiliyor, ama orada balık tutulamıyor.
5. **Master promptun Aşama 2–13 içeriğinin çoğu GDD'de tanımsız:** koleksiyon ayrıntısı, diyalog, karakter görevleri, batık, hazine, crafting, başarım. Her aşama, kod yazmadan önce GDD bölümü eklemeli (CLAUDE.md kural 1: "GDD önce").

## 4. Master prompt ile mevcut kararlar arasındaki çelişkiler

CLAUDE.md kural 9 gereği açıkça bildiriliyor. Hiçbiri kullanıcı onayı olmadan değiştirilmeyecek.

| # | Master prompt aşaması | Çelişen karar | Gereken karar |
|---|---|---|---|
| Ç1 | Aşama 2: bölgesel balık | **D-P13-04:** yeni adalarda olta yok | D-P13-04 kaldırılsın mı? Önerilen kapsam: her limanın iskelesinde bir olta noktası |
| Ç2 | Aşama 9–10: keşif ödülleri, hazineler | **D-P13-05:** keşif ödülü yok (0 ₵, 0 ★) | D-P13-05 kaldırılsın mı, yoksa ödüller yalnızca coin dışı mı olsun (koleksiyon eşyası) |
| Ç3 | Aşama 8: limanlar arası ticaret | **D-P13-07:** Saltmere ticareti Faz 3'e kadar kapalı | Saltmere ticareti açılsın mı |
| Ç4 | Aşama 11: malzemeli crafting ve onarım | **D9:** binalar yalnızca coin ile yapılır | D9 kalsın mı (crafting yalnızca ekipman ve yem için), yoksa değişsin mi |
| Ç5 | Aşama 6 (dayanıklılık), 12 (işleme) | GDD 16 §27.3: tazelik, işleme, kondisyon ve tamir MVP dışı | Bu aşamalar Faz 2 içeriğini MVP'ye çekiyor. Kapsam onayı gerekiyor |
| Ç6 | Aşama 2–13: her yeni sistem kaydedilecek | "Save Schema v3 izinsiz değiştirilmez" | v3'e isteğe bağlı ek alan deseni (`exploration` emsali) her aşamada ayrı onayla kullanılsın mı |
| Ç7 | Aşama 2–13: çok miktarda yeni metin | EN yayın engeli; i18n yok | Yeni metinler baştan çeviri tablosuna mı yazılsın (önerilen), yoksa sonra mı taşınsın |
| Ç8 | Her aşamada git status ve git diff | Proje git deposu değil | Git olmadan aşama sonu diff özeti çıkarılamaz |

## 5. Kullanılan skill'ler
- `router`: motor Phaser 4.2.1 (`package.json`) olarak belirlendi. Görev bir denetim ve dokümantasyon işi olduğundan kod skill'i yüklenmedi.
- `game-docs`: GDD mevcut ve kendi biçiminde (numaralı bölümler, `features/` düzeni yok). Skill kuralı gereği GDD yeniden yapılandırılmadı ve bu aşamada GDD'ye dokunulmadı.
- **Yüklenmeyenler:** `phaser-core`, `game-ui-ux`, `save-systems`, `performance-optimization`, `game-ai`. Kod yazılmadığı için yüklenmedi. İlgili aşamalarda yüklenecek (bkz. roadmap). "game-ai" katalogda var ve Aşama 4'te NPC rutinleri için yüklenecek.

## 6. Değiştirilen dosyalar
Yalnızca yeni rapor dosyaları oluşturuldu:
- `docs/plans/P14-kapsamli-kod-ve-GDD-denetimi.md`
- `docs/plans/P14-gercek-eksikler-ve-icerik-matrisi.md`
- `docs/plans/P14-sistemler-arasi-baglanti-analizi.md`
- `docs/plans/P14-gelistirme-roadmap.md`
- `docs/development/MASTER-ROADMAP-STATUS.md`

Kaynak kod, test, GDD ve build yapılandırması değiştirilmedi.
