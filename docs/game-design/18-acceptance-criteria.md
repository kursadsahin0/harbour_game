# 18 — Acceptance Criteria (MVP)

> GDD Bölüm 30 · Her kriter **test edilebilir** biçimde yazılmıştır: [O] otomatik test, [M] manuel/playtest, [P] performans ölçümü.

---

## 30.1 Çekirdek döngü
- **AC-01 [M]** Yeni oyuncu, tutorial yönlendirmesiyle ilk Kayığı 15 dakika içinde satın alabilir.
- **AC-02 [O]** Olta, tekne, depo, tezgâh, toptancı zinciri uçtan uca çalışır: yakalanan her balık depoya girer, satılınca coin artar, stok azalır.
- **AC-03 [O]** Hiçbir oyun durumunda oyuncu kalıcı olarak gelir elde edemez duruma düşmez (olta + toptancı her zaman erişilebilir, ilk Kayık satılamaz).

## 30.2 Balıkçılık
- **AC-04 [M]** Olta mini oyunu mouse ve touch ile aynı şekilde oynanır; vuruş penceresi dokunuşu ekranın herhangi bir yerinde kabul eder.
- **AC-05 [O]** Perfect / Good / Miss pencereleri tablodaki sürelerle (±16 ms) uygulanır.
- **AC-06 [O]** 100.000 çekilişlik istatistik testinde her türün görülme oranı tablo ağırlığından ±%1 sapar (çarpanlar uygulanmadan).
- **AC-07 [O]** Nadirlik çarpanları bir türün olasılığını ×4'ten fazla artıramaz.
- **AC-08 [O]** Yaşlı Boz yalnızca yağmurda, yalnızca oltayla çıkar.

## 30.3 Tekneler
- **AC-09 [O]** Tekne durum makinesi: Docked → … → Docked geçişleri tanımlı sırada; mürettebatsız tekne sefere çıkamaz; 21:00 sonrası sefer başlamaz.
- **AC-10 [O]** Temel değerlerle Kayık @Z1 günde 4, Motorbot @Z2 günde 4, Trol @Z2 günde 3 sefer yapar.
- **AC-11 [O]** Depo doluyken tekne "Waiting for storage" durumuna geçer ve yer açılınca otomatik boşaltır.
- **AC-12 [O]** Gece geçişinde denizdeki tüm tekneler tamamlanır; sonuç normal zamanda tamamlanmış seferle aynı dağılımdadır.

## 30.4 Ekonomi
- **AC-13 [O]** Satış fiyatı yalnızca fiyat formülüyle hesaplanır; tezgâh fiyatı asla toptancı fiyatının (%60) altına düşmez.
- **AC-14 [O]** Talep çarpanı D'ye kadar 1.0, 2D'de 0.6; her sabah sıfırlanır.
- **AC-15 [O]** Tezgâh Sv.1/2/3 günlük kapasitesi 80/135/215 birim (±%5, seviye 1 satıcı).
- **AC-16 [O]** Kasa negatife düşmez; ödenemeyen gider borç olur; borç varken satın alma/inşaat engellenir; gelirlerin %50'si borca gider.
- **AC-17 [O] Ekonomi simülasyonu:** Referans bot (reklamsız) Liman Sv.2'ye gün 2–4'te, Sv.3'e gün 5–8'de, Sv.4'e gün 10–14'te ulaşır ve deniz fenerini gün 14–24 arasında restore eder.
- **AC-18 [O]** Günlük gider / brüt gelir oranı referans bot simülasyonunda gün 3'ten itibaren %8–25 aralığındadır.

## 30.5 İnşaat, çalışan, ilerleme
- **AC-19 [O]** Binalar yalnızca uygun arsalara, yalnızca gerekli Liman Seviyesinde inşa edilebilir; aynı anda 1 inşaat.
- **AC-20 [O]** İtibar yalnızca tanımlı kaynaklardan gelir; toptancı itibar vermez; itibar azalmaz.
- **AC-21 [O]** Seviye eşikleri 200/600/1.500/3.500'de tetiklenir ve ilgili içerikleri açar.
- **AC-22 [O]** Çalışan maaşları gece kesilir; boştaki çalışan da maaş alır; işe alma ücreti 2× maaş.
- **AC-23 [O]** Ana görev zinciri 14 adımı sırayla ilerler; ödüller "Topla" ile bir kez verilir.
- **AC-24 [O]** Günlük görevler her sabah 3 adet (Kolay/Orta/Zor) yenilenir ve oyuncunun açmadığı içeriğe dair görev üretmez.
- **AC-25 [O]** Siparişler oyuncunun mevcut üretim kapasitesine göre üretilir; en az biri mevcut tutulabilen türlerdendir.

## 30.6 Kayıt
- **AC-26 [O]** Kaydet → yükle sonrası oyun durumu (türetilmiş değerler hariç) birebir aynıdır.
- **AC-27 [M]** Sekme kapatılıp açıldığında en fazla son 60 sn'lik ilerleme kaybolur (önemli işlemler anında kaydedilir).
- **AC-28 [O]** Kayıt boyutu Sv.5'teki tipik bir durumda < 20 KB.
- **AC-29 [O]** v1 örnek kaydı tüm migrasyonlardan geçerek güncel sürümde açılır.

## 30.7 UI/UX ve kontroller
- **AC-30 [M]** Tüm etkileşimler yalnızca touch ile yapılabilir; hover'a bağlı bilgi yoktur.
- **AC-31 [M]** Dokunma hedefleri ekran üzerinde ≥ 44 CSS px; yatayda ~640×360 CSS px mantıksal çözünürlüklü küçük bir telefon ekranında metinler okunur.
- **AC-32 [M]** 8 px altındaki hareket dokunma sayılır; kamera sürüklerken yanlışlıkla nesne seçilmez.
- **AC-33 [M]** EN ve TR'de hiçbir metin taşmaz/kesilmez; Türkçe karakterler doğru görünür.
- **AC-34 [M+O]** (P15, D-P15-18 ile değişti) GamePix dışındaki build'lerde dokunmatik cihaz dik tutulunca "Cihazını yan çevir" kartı görünür ve oyun durur; yan çevrilince kart kalkar ve oyun devam eder; reklam duraklatması bu sırada kalkmaz; masaüstü penceresi hiç engellenmez. Otomatik kısım: `src/core/orientationGate.test.ts`, `src/platform/indexHtml.test.ts` (kart başta gizli, yön kilidi yok). Manuel kısım: tarayıcı emülasyonu (bkz. P15 test notu); **gerçek mobil cihazda henüz test edilmedi**.
  - **GamePix build'i** (P11.1, karar D03 ile değişti) Hiçbir ekran yönünde "Cihazı çevirin" uyarısı gösterilmez ve oyun yön nedeniyle durmaz. Yatay ve dikey ekranda oyun alanı taşmaz; joystick, E butonu, HUD ve paneller kullanılabilir kalır; çalışırken yön değişince düzen yeniden yerleşir. Otomatik kısım: `src/platform/indexHtml.test.ts` ve `src/platform/targets/builds.test.ts` (uyarı yok), `src/ui/clockText.test.ts` (dar ekranda saat göstergesi depo sayacını örtmez). Manuel kısım: tarayıcı emülasyonunda 1280×720, 667×375, 375×667, 568×320 (P11.1); **gerçek mobil cihazda henüz test edilmedi**.

## 30.8 Platform & monetizasyon
- **AC-35 [M]** Her uygulanan platform adaptöründe: yükleme/hazır bildirimi, oynanış başlangıcı, reklam ve platform duraklatmasında ses+oyun duraklatma, dil algılama çalışır. **GamePix:** lifecycle ve pause/resume mock SDK ve GamePix yerel simülasyonuyla doğrulandı; gerçek GamePix Player'da **doğrulanmadı**. **CrazyGames (P12.1):** init, loadingStart/Stop, gameplayStart/Stop ve reklam sırasında duraklatma mock SDK testleriyle (`src/platform/CrazyGamesPlatform.test.ts`) ve gerçek SDK v3'ün `local` ortamında (localhost) doğrulandı; gerçek CrazyGames ortamında (Preview aracı) **doğrulanmadı**. Dil algılama hiçbir platformda yok (i18n henüz yok). GameDistribution ve Poki uygulanmadı.
- **AC-36 [O]** Ödüllü reklam ödülü yalnızca başarı geri çağrısında verilir (GamePix `success === true`, CrazyGames `adFinished`); iptal, hata, dolmayan reklam, reklam engelleyici → ödül yok; aynı anda tek reklam; günlük limitler uygulanır. (`GamePixPlatform.test.ts`, `CrazyGamesPlatform.test.ts`, `AdService.test.ts`.)
- **AC-37 [O]** Interstitial tutorial bitmeden ve 2 oyun gününden sık gösterilmez; seviye atlama/efsanevi av anlarında gösterilmez. (Kurallar `AdService` testleriyle doğrulandı; interstitial Günlük Rapor ekranı gelene kadar hiçbir akışa bağlı değil — karar D01, [15 §25.3](15-monetization.md).)
- **AC-38 [M]** SDK yüklenemediğinde oyun reklamsız olarak tam oynanabilir.
- **AC-38a [O]** (P12.1) Her platform için ayrı build alınır (`build:local`, `build:gamepix`, `build:crazygames` → `dist/<hedef>/`); yerel build hiçbir SDK içermez, her platform build'i yalnızca kendi SDK script'ini ve adaptörünü içerir; tüm yollar göreli. (`src/platform/targets/builds.test.ts`, `targets.test.ts`.)

## 30.9 Performans
- **AC-39 [P]** Referans düşük Android cihazda MVP sonu limanında (5 tekne, ~12 NPC, yağmur) ≥ 30 FPS, 5 dk boyunca.
- **AC-40 [P]** İlk etkileşime kadar indirme ≤ 8 MB; toplam paket ≤ 20 MB.
- **AC-41 [P]** Gece geçişi hızlı simülasyonu ≤ 200 ms (masaüstü).

## 30.10 Sanat kalitesi
- **AC-42 [M]** Hiçbir final ekranda geçici geometrik/düz renkli yer tutucu görsel yoktur.
- **AC-43 [M]** Tüm sprite'lar ortak palet ve piksel ölçeğine uyar (karışık piksel boyutu yok, alt piksel bulanıklığı yok).
- **AC-44 [M]** Her harap bina onarım sonrası görsel olarak farklı bir sprite'a geçer.

## 30.11 GDD (P01) kabul kriterleri
- [x] 30 bölümün tamamı `docs/game-design/` altında belgelendi.
- [x] Ekonomi sayıları gerekçeli ve örnek ilerleme tablosuyla gösterildi.
- [x] MVP kapsamı dahil/hariç olarak açıkça belirlendi.
- [x] Sistemler arası bağlantılar ve çelişki önleme kuralları yazıldı.
- [x] Açık kararlar ve riskler listelendi.
- [ ] Görsel referans (`docs/reference/last-harbor-reference.png`) incelenip sanat yönü buna göre doğrulanacak — **dosya mevcut değil** ([20](20-open-decisions-and-risks.md)).
