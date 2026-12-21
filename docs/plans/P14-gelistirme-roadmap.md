# P14 — Aşama 1: Geliştirme Roadmap'i (gerçek eksiklere göre güncellendi)

**Tarih:** 2026-12-20
**Durum:** ONAY BEKLİYOR. Bu bir öneri; aşamaların sırası ve kapsamı kullanıcı onayıyla kesinleşir.

Master promptun 18 aşaması korunuyor. Değişiklikler üç başlıkta:
1. Aşama 2'den önce bir **hazırlık kapısı** öneriliyor.
2. Her aşamanın kapsamı Aşama 1 bulgularına göre daraltıldı veya genişletildi.
3. Master promptta olmayan ama GDD'de MVP sayılan eksikler aşamalara yerleştirildi.

---

## 0. Aşama 2'den önce: Hazırlık kapısı (öneri: "Aşama 1.5")

Bu işler küçük ama sonraki her aşamayı etkiliyor.

| # | İş | Neden şimdi | Karar sahibi |
|---|---|---|---|
| H1 | **Git deposu başlatmak** ve mevcut ağacı ilk commit olarak kaydetmek | Master prompt her aşamada `git status` ve diff özeti istiyor; GamePix ve CrazyGames entegrasyonunun geri dönüş noktası yok | Kullanıcı |
| H2 | Onaysız **P13.9 UI değişikliklerine** karar vermek (kabul veya geri alma) | Testler geçiyor (1.235) ama tarayıcıda doğrulanmadı; tutorial ipucu kaldırıldı | Kullanıcı |
| H3 | **i18n altyapısı:** metin anahtarları + TR/EN tablosu; mevcut metinlerin taşınması | EN, dört platformda da yayın engeli. Aşama 2–13 yüzlerce yeni metin ekleyecek; altyapı sonra kurulursa hepsi iki kez yazılır | Kullanıcı (Ç7) |
| H4 | **Çelişki kararları** Ç1–Ç6 (D-P13-04, D-P13-05, D-P13-07, D9, MVP kapsamı, v3 ek alan deseni) | Aşama 2, 8, 9, 10, 11 ve 12'nin kapsamını belirliyor | Kullanıcı |
| H5 | **Ağ Atölyesi hatası:** etkisi olmayan bina | Oyuncu para kaybediyor. Kısa vadeli düzeltme: kart metnini "yakında" yapıp inşayı kapatmak; asıl çözüm Aşama 6'da | Kullanıcı (geçici çözüm isteniyor mu) |

Önerilen skill'ler: H3 için `game-ui-ux` (metin uzunluğu, taşma) ve `phaser-core`.

---

## 1. Aşamalar (güncellenmiş kapsam)

| Aşama | Rapor | Güncellenmiş kapsam | Bağımlılık | Skill'ler |
|---|---|---|---|---|
| **2. Balık çeşitliliği** | P15 | Diğer 3 limana olta noktası (D-P13-04 kalkarsa); bölge başına yeni türler (B: resif, C: açık deniz, D: kıyı); boy ve ağırlık aralığı; türe özgü ısırma ve davranış parametresi; **3 olta seviyesi (E7)**; **balık sürüsü olayı (E8)**; Z3 kararı (E25). Mevcut olta hissi ve Z1 EV değeri (5,55 ₵/birim) korunur | H3, H4 (Ç1) | `phaser-core`, `game-feel`, `procedural-gen` (deterministik boy), `create-game-assets` (balık sprite'ları) |
| **3. Ansiklopedi ve koleksiyon** | P16 | `Collection` sistemi (`fish-caught` olayını dinler); ilk yakalama, rekorlar, bölge koleksiyonu ödülü (GDD 03 §13.5: +%5 tezgâh); v3'e isteğe bağlı `collection` alanı | Aşama 2, Ç6 | `save-systems`, `game-ui-ux` |
| **4. NPC** | P17 | GDD'deki Mira, Pell ve Corvin'in sprite'ları ve yerleri; her limana 1–2 NPC; basit gün rutini (saat dilimine göre konum). Çalışanlar (E11) kararı burada verilir | H3 | `game-ai` (rutin ve FSM), `create-game-assets` |
| **5. Diyalog ve görev zincirleri** | P18 | Veri odaklı diyalog düğümleri (seçenekli); karakter zincirleri mevcut `QuestHub` ve `ObjectiveKind` üzerine kurulur; yeni hedef türleri (keşif, koleksiyon). Günlük görevlere dokunulmaz | Aşama 4 | `dialogue-systems`, `game-ui-ux` |
| **6. Tekne geliştirme** | P19 | **GDD 04 §6.4 / 09 §15 yükseltmeleri (E6):** Ambar, Motor, Ağ; **Ağ Atölyesi'ni gerçek etkiye bağlamak (E2)**; istatistik ekranı. Dayanıklılık ve görsel özelleştirme Ç5 kararına bağlı. Rota algoritması (`boatRoute.ts`, `mapTravel.ts`) değişmez | H5, Ç5 | `game-ui-ux`, `save-systems` |
| **7. Liman geliştirme** | P20 | **Baraka ve Liman Ofisi (E9)**; diğer limanlarda arsa ve hizmet (mevcut `ConstructionSystem` + `BuildingPlacement` ile; ikinci bir sistem yazılmaz) | Aşama 4 | `game-ui-ux` |
| **8. Ticaret** | P21 | GDD 06 §8.2 fiyat endeksi; liman başına alım ve satım; özel sipariş; eşzamanlı sipariş sınırının doğrulanması; **ekonomi simülasyon betiği (E29)** | Ç3 (D-P13-07) | — (genre: ekonomi; katalogda tycoon için yalnızca Roblox skill'i var, bu bir boşluk) |
| **9. Keşif** | P22 | Keşif noktası (POI) verisi, seed 1303'ten deterministik yerleşim; `region-discovered` ve `poi-found` olayları; keşif kaydı UI'ı | Ç2 (D-P13-05) | `procedural-gen`, `level-design` |
| **10. Batık ve hazine** | P23 | POI altyapısının üzerine batık ve hazine; harita parçaları; ödüller para dışı ağırlıklı | Aşama 9 | `procedural-gen` |
| **11. Crafting** | P24 | Ayrı eşya envanteri (balık deposundan bağımsız); veri odaklı tarifler; işlemsel (atomik) üretim, çifte tüketim testi | Ç4 (D9) | `survival-crafting` (tarif ve malzeme yapısı), `save-systems` |
| **12. Balık işleme** | P25 | GDD 07 §19.2 binaları (ör. Tütsühane) işleme istasyonu olarak; ham ve işlenmiş satış tercihi; simülasyon | Aşama 11, Ç5 | — |
| **13. Başarımlar** | P26 | Veriyolunu dinleyen başarım sistemi; koşullar `questProgress` ile ortak; bildirimler | Aşama 2–12 olayları | `save-systems`, `game-ui-ux` |
| **14. Bütünleştirme ve cila** | P27 | Denge; **ses (E5)**; **Günlük Rapor (E10)**; **tutorial (E13)**; D-P13-18 testi (E28); erişilebilirlik | Hepsi | `audio-design`, `game-feel`, `performance-optimization`, `game-ui-ux` |
| **15. Platform SDK** | P28 | P14.1 raporunun P14.2–P14.9 planı: GameDistribution ve Poki adaptörleri; gameplay stop sinyali (R1); reklam politikası kararı (R2); ödüllü reklam UI kuralları (R8) | H1 | `phaser-core` |
| **16. Yayın paketleri** | P29 | Metadata EN/TR; görseller gerçek oyundan | E1 | `create-game-assets` |
| **17. Nihai QA** | P30 | 30+ dakika oturum; gerçek telefon; release build performans ölçümü (E30) | Hepsi | `performance-optimization` |
| **18. Yayın öncesi denetim** | P31 | Platform başına durum tablosu; yükleme ve gönderim yok | Hepsi | — |

---

## 2. Sıralama gerekçesi
1. **Hazırlık kapısı önce:** git olmadan diff raporu, i18n olmadan yeni metin, çelişki kararları olmadan Aşama 2'nin kapsamı belirlenemez.
2. **Balık → koleksiyon → NPC → diyalog sırası korunuyor.** Her biri öncekinin olayını ve verisini kullanıyor.
3. **Tekne yükseltmeleri (Aşama 6) GDD'de formülüyle hazır.** Kararı bekleyen bir yanı olmadığı için, kullanıcı isterse öne alınabilir.
4. **Keşif (9–10) ve crafting (11–12) en çok karar bekleyen aşamalar.** Kararlar H4'te erken alınırsa beklemezler.
5. **Ses ve Günlük Rapor Aşama 14'te.** Ancak ses CrazyGames Full Launch için de gerekli (`muteAudio`, D-P12.1-05); Aşama 15'ten önce bitmeli.

## 3. Aşama başına sabit iş akışı
Master prompt §3:
- GDD incelemesi → **GDD bölümü yazımı** (kural 1) → kod incelemesi;
- plan → test planı → geliştirme;
- `tsc` → testler → regresyon → ilgili build'ler → git diff;
- rapor → `docs/development/MASTER-ROADMAP-STATUS.md` güncellemesi → onay.

## 4. Kapsam riski
Aşama 2–13 birlikte GDD'nin Faz 2a, 2b ve 3'ünü (GDD 16 §28: +20–36 saat oyun içeriği) tek seferde hedefliyor. Tek geliştirici ve kodla üretilen sanat için bu, projenin en büyük takvim riski (GDD 20, D12). Öneri: her aşamada önce **dikey dilim** (1 bölge, 1 NPC, 3 tarif), onaydan sonra içerik genişletme.
