# 16 — MVP Scope & Future Content Roadmap

> GDD Bölüm 27–28 · Bağlı dokümanlar: tümü

---

## 27. MVP Scope

### 27.1 MVP'nin amacı
**Çekirdek döngünün (balık tut → depola → sat → yatırım yap) 80–130 dakika boyunca eğlenceli olduğunu kanıtlamak.** MVP, Evre I'in (Restorasyon) tamamıdır ve deniz fenerinin yeniden yakılmasıyla tatmin edici bir sonla biter. Sonrasında oyuncu sandbox olarak devam edebilir.

### 27.2 MVP'ye DAHİL

| Alan | Kapsam |
|---|---|
| Harita | 1 liman haritası (~1.920×1.080 dünya px), 3/4 top-down, kaydırma + 3 kademe zoom |
| Balıkçılık | Olta mini oyunu (fırlat-bekle-vur), 3 olta seviyesi, balık sürüsü olayı |
| Balıklar | 12 normal tür (Z1: 6, Z2: 6 yeni + İstavrit ortak; Common→Epic) + 1 efsanevi (Yaşlı Boz) = 13 |
| Bölgeler | Z1 Liman Sığlığı, Z2 Kıyı Resifi (lisanslı); Z3 kilitli görünür ("yakında") |
| Tekneler | Kayık, Motorbot, Trol + 3 yükseltme hattı (Ambar, Motor, Ağ) |
| Binalar | İskele (+3 uzatma), Baraka, Liman Ofisi, Tezgâh (3 sv.), Depo (3 sv.), İlan Panosu, Ağ Atölyesi, Deniz Feneri |
| Ekonomi | Tek para birimi, tezgâh (kapasite + talep doygunluğu), toptancı, Günün Balığı, maaş/bakım/yakıt, borç kuralı |
| Ticaret | Sipariş Panosu (3 eşzamanlı sipariş) |
| Çalışanlar | 2 rol (Balıkçı, Satıcı), 3 seviye, aday havuzu, eğitim, atama |
| NPC | Tobias, Mira, Pell, Corvin; çalışanlar; müşteriler; martı, kedi; zıplayan balık, yengeç |
| Görevler | 14 adımlı ana zincir, günlük görevler (3/gün + bonus sandık) |
| İlerleme | İtibar + Liman Sv. 1–5 |
| Zaman/Hava | Gün döngüsü (tint + ışık sprite'ları), Açık/Bulutlu/Yağmur |
| UI | HUD, alt eylem çubuğu, tüm MVP panelleri, Günlük Rapor, seviye atlama, tutorial |
| Kayıt | Ortak SaveManager + localStorage (platform senkronizasyonu varsa platformun işi), sürümlü şema, otomatik kayıt |
| Ses | 4 müzik parçası + stingerlar, ~25 SFX, ortam katmanları |
| Monetizasyon | Ödüllü reklamlar (5 teklif), gece geçişi interstitial |
| Diller | EN + TR (RU: güçlü öneri — bkz. açık kararlar) |
| Platform | Masaüstü + mobil tarayıcı, yatay yön, mouse + touch |

### 27.3 MVP'ye DAHİL DEĞİL (bilinçli olarak)
Tazelik/bozulma, işleme binaları, Balık Pazarı, Buzhane, Z3–Z5, Gırgır+ tekneler, kargo gemileri ve ticaret rotaları, moral/trait sistemi, tekne kondisyonu/tamir, fırtına/sis/mevsimler, gece balıkçılığı, arazi genişlemeleri, dekorasyon, IAP, premium para, liderlik tablosu, başarımlar, balık ansiklopedisi, çevrimdışı kazanç, dikey ekran.

### 27.4 MVP içerik/varlık bütçesi (tek geliştirici için ölçek kontrolü)

| Varlık | Adet |
|---|---|
| Tile set (kara, kıyı, iskele, su animasyonlu) | ~1 atlas, ~250 tile |
| Bina sprite'ı (harap + Sv.1–3 durumları) | ~20 |
| Tekne sprite'ı (3 tür × boş/yüklü × 2 yön + dalga izi) | ~15 |
| Karakter (4 hikâye + 4 çalışan varyantı + 4 müşteri varyantı) × 4 yön × 4 kare yürüme + boşta | ~12 set |
| Balık ikonları + yakalama kartı görseli | 13 |
| Ortam canlıları (martı, kedi, zıplayan balık, yengeç) | 4 animasyon seti |
| UI kit (panel 9-slice, butonlar, ikonlar ~60) | 1 atlas |
| Portre (hikâye NPC'leri + çalışan portreleri) | ~10 |
| Efektler (su sıçraması, toz, parıltı, coin, yağmur) | ~8 |

### 27.5 MVP başarı (go/no-go) kriterleri
- Playtest (≥ 8 kişi, hedef kitle): ≥ %75'i ilk Kayığı 15 dk içinde alır; ≥ %50'si 45 dk oynamaya gönüllü devam eder; "sıkıcı" geri bildirimi olta için < %30.
- Teknik: [18 — Acceptance Criteria](18-acceptance-criteria.md) tamamı geçer.
- Ekonomi simülasyon testi: bot oyuncu feneri 14–24 oyun gününde restore eder.

### 27.6 MVP geliştirme kilometre taşları (öneri, P02+ için)
| # | Kilometre taşı | Çıktı |
|---|---|---|
| M0 | Proje iskeleti | Vite + Phaser + TS, Boot/Preload/Harbor sahneleri, platform adaptörü (mock), test altyapısı |
| M1 | Simülasyon çekirdeği | Zaman, RNG, envanter, ekonomi, balık tabloları — headless, testli |
| M2 | Olta dikey dilimi | Gray-box harita + olta mini oyunu + depo + toptancı |
| M3 | Tekne + tezgâh | Kayık seferleri, tezgâh + müşteriler, Günlük Rapor |
| M4 | İnşaat + çalışanlar + ilerleme | Arsalar, binalar, işe alma, itibar/seviye |
| M5 | Görevler + siparişler + Z2 | Ana zincir, günlük görevler, Motorbot/Trol |
| M6 | Sanat entegrasyonu | Final pixel art, gün/gece, hava, ses |
| M7 | Platform | Platform adaptörleri (GamePix uygulandı; CrazyGames, GameDistribution, Poki sonra), kayıt, reklamlar, i18n, performans, yayın |

> Not: Sanat üretimi M2'den itibaren paralel yürümeli; gray-box (geçici) görseller yalnızca geliştirme aracıdır, **final kalite olarak kabul edilmez**.

---

## 28. Future Content Roadmap

| Faz | Ad | Liman Sv. | Ana içerik | Tahmini ek oyun süresi |
|---|---|---|---|---|
| **1 (MVP)** | Restorasyon | 1–5 | Yukarıdaki kapsam | 1.5–2 saat |
| **2a** | Açık Deniz | 5–8 | Z3, tazelik + Buzhane, fırtına/sis, Tütsühane, Doğu Kıyısı, Balık Pazarı, moral/trait, ansiklopedi, başarımlar, çevrimdışı kazanç (karar sonrası) | +4–6 saat |
| **2b** | Sanayi | 8–12 | Z4–Z5, Gırgır, Tersane + kondisyon, Konserve, Yağ Presi, İkinci İskele, mevsimler, gece balıkçılığı, dekorasyon, IAP | +6–10 saat |
| **3** | Ticaret Baronu | 13–20 | Kargo gemileri, 4 liman + rotalar + fiyat endeksi, liman itibarı, Blackwater rakip hikâyesi, Konteyner limanı, yönetici otomasyonu | +10–20 saat |
| **4 (Canlı)** | Sezonlar | — | Etkinlikler (Hamsi Festivali, Kış Fırtınası), sezonluk efsaneviler, kozmetikler, liderlik tabloları, prestij (açık karar) | Sürekli |

**Yol haritası ilkesi:** Her faz önce **yeni bir darboğaz/karar** ekler, sonra içerik. Yeni sistemler mevcut formüllere çarpan veya yeni kanal olarak bağlanır (fiyat formülü, balık tablosu, envanter akışı değişmez).
