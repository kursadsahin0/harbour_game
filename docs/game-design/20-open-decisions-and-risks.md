# 20 — Open Decisions & Risks

> Karar verilmemiş tasarım konuları ve proje riskleri. Her karar için **öneri** verilmiştir; nihai onay geliştiriciye aittir.

---

## 20.1 Açık tasarım kararları

| # | Konu | Seçenekler | Öneri | Ne zamana kadar | Etkilediği |
|---|---|---|---|---|---|
| D1 | **Referans görsel** eksik | Görseli ekle / brief tarifleriyle devam | Görseli `docs/reference/` altına ekle; [19](19-art-direction.md) gözden geçirilsin | P02 başı | Sanat, palet |
| D2 | **Rusça dil desteği** | MVP'de RU / sonra | Önceki öneri (MVP'de RU) Yandex Games kitlesine dayanıyordu; hedef platformlar değişti (D-P11.1-04), öneri **yeniden değerlendirilmeli** — hedef portalların dil dağılımına göre | i18n başlamadan önce | i18n, font, UI metin alanları |
| D3 | Ekran yönü | Yalnızca yatay / yatay + dikey | **D-P15-18 ile değişti:** mobilde yalnızca yatay; GamePix build'inde iki yön kalır. Eski hâli — **Kapandı (P11.1, D-P11.1-03):** "Cihazı çevirin" uyarısı kaldırıldı; oyun iki yönde de mevcut responsive düzenle oynanır (GamePix kuralı). Dikeye özel yeni bir düzen tasarlanmadı | — | UI düzeni, kamera |
| D4 | Çevrimdışı kazanç | Yok / sınırlı (8 sa, %25) / tam | Faz 2'de sınırlı | Faz 2 | Ekonomi, retention, kayıt |
| D5 | Premium para birimi | Yok / İnci (kozmetik+hız) | Yok (MVP); Faz 2'de yalnızca kozmetik IAP | Faz 2 | Monetizasyon, ekonomi |
| D6 | Tazelik/bozulma | MVP'de / Faz 2 | Faz 2 (Buzhane ile birlikte) | Faz 2 | Envanter, ekonomi |
| D7 | Ölçekleme | Tam sayı ölçek + harita genişletme / esnek FIT | Tam sayı ölçek, kalan alanı dünya ile doldur | P02 (M0) | Render, UI |
| D8 | UI teknolojisi | Phaser içi UI kiti / DOM overlay | Phaser içi (pixel tutarlılığı, tek render yolu) | P02 (M0) | Mimari, i18n metin işleme |
| D9 | Bina inşaat malzemeleri | Yalnızca coin / ahşap-halat gibi malzemeler | Yalnızca coin (MVP sadeliği) | Faz 2 | Ekonomi, envanter |
| D10 | Dekorasyon için serbest yerleşim | Yok / yalnız dekor | Faz 2'de yalnız dekor | Faz 2 | İnşaat |
| D11 | Ses kaynağı | Özgün / lisanslı paket / prosedürel | Lisanslı CC0 + birkaç özgün parça (Ana Tema) | M6 | Ses, bütçe |
| D12 | Sanat üretimi | Tamamen özgün / paket + renk uyarlama / dış destek | Özgün stil çerçevesi + modüler tile set; ihtiyaç halinde dış destek | P02 öncesi | Takvim (en büyük risk) |
| D13 | Prestij / yeniden başlama | Var / yok | Faz 3 sonrası değerlendir | Faz 3 | Uzun vade |
| D14 | Liderlik tablosu | Yok / "Liman Değeri" | Faz 2'de opsiyonel | Faz 2 | Platform, hile |
| D15 | Tekne seferlerinde oyuncu müdahalesi | Yalnızca oto / mini olay (ör. "balık sürüsü bulundu, uzat?") | MVP'de yalnızca oto | Faz 2 | Tekne, aktif oyun |
| D16 | Bölge 3'ün MVP'deki görünürlüğü | Gizli / kilitli görünür | Kilitli görünür ("yakında") → merak | P02 | Deniz haritası |
| — | **P13 açık dünya kararları** | — | P13'e ait kararlar ayrı numaralanır (D-P13-xx) ve [`P13.0-acik-dunya-plani.md`](../plans/P13.0-acik-dunya-plani.md) §13'te tutulur. P13.6.1'de kesinleşenler: **D-P13-09** bölge seyahati = gerçek kaptan teknesi yolculuğu, ışınlama yok; **D-P13-18** deniz haritası açıkken oyun saati işler; **D-P13-19** erişim şartı kaybedilirse bölgeden çıkılabilir, geri girilemez | — | Deniz Haritası, kaptan teknesi |
| D18 | Yağmurun tezgâha etkisi (GDD 11 §21.2: müşteri aralığı +%15) | Kapasiteye çevir / kapalı tut | **Kapalı (P10.1 kullanıcı kararı).** Tezgâh bu sürümde zamanlı müşteriyle değil, günlük kapasiteyle (80/135/215) satıyor; +%15 aralığı kapasiteye çevirmek yeni bir yuvarlama/ekonomi kuralı olurdu. Çarpan `data/weather.ts`'de kayıtlı (`stallIntervalMultiplier` 1.15) ama hiçbir sistem okumuyor; kapasite değerleri değişmedi. Yağmurun balıkçılık etkileri (×1.10, Yaşlı Boz) açık. | Müşteri akışı modeli gelirse | Pazar, hava |

## 20.2 Riskler

| # | Risk | Olasılık | Etki | Azaltma |
|---|---|---|---|---|
| R1 | **Sanat üretim hacmi** tek geliştirici için çok büyük; "detaylı pixel art" hedefi takvimi kaydırır | Yüksek | Yüksek | MVP varlık bütçesi ([16 §27.4](16-mvp-and-roadmap.md)), modüler tile set, stil çerçevesini erkenden onaylama, gerekirse dış destek |
| R2 | Ekonomi dengesi: çok hızlı (bitiyor) veya çok yavaş (sıkıcı) | Orta | Yüksek | Data-driven denge + headless ekonomi simülasyon testi (AC-17), playtest, tek dosyadan ayar |
| R3 | Olta mini oyununun tekrarlayıcı hale gelmesi | Orta | Orta | Kısa çevrim, sürü olayı, nadir/efsanevi, tekneler devreye girince olta isteğe bağlı |
| R4 | Platform moderasyon gereksinimleri (CrazyGames, GameDistribution, Poki, GamePix: dil, reklam kuralları, boyut, SDK kullanımı) | Orta | Yüksek | Platform kontrol listesi ([15 §25.6](15-monetization.md), [17 §29.6](17-technical-constraints.md)); her adaptör yazılırken güncel resmi belgeden doğrulama; gerçek platform ortamında test |
| R5 | Düşük cihazlarda performans (su animasyonu, NPC'ler) | Orta | Orta | Bütçeler, Düşük kalite modu, havuzlama, ekran dışı güncelleme yok, erken cihaz testi |
| R6 | Pixel font glif kapsamı (Türkçe + Kiril) | Orta | Orta | Font seçiminde glif kontrolü; gerekirse özel bitmap font |
| R7 | Kapsam kayması (Faz 2 sistemlerinin MVP'ye sızması) | Yüksek | Yüksek | [16 §27.3](16-mvp-and-roadmap.md) "dahil değil" listesi; yeni özellik = yol haritasına kayıt |
| R8 | Mobil web'de dokunma hassasiyeti (kamera sürükleme vs seçme) | Orta | Orta | 8 px eşik, büyük hedefler, erken mobil test |
| R9 | Kayıt kaybı (tarayıcı verisi silinmesi, çoklu sekme, platform senkronizasyonunun garanti olmaması) | Düşük | Yüksek | `lastGood` yedek, geri okuma doğrulaması, bozuk kayıt kopyası, yeni sürümlü kaydın üzerine yazmama, migrasyon testleri; çoklu sekme bilinen sınırlama ([13 §23.8](13-save-system.md)) |
| R10 | Uzun vadede içerik açlığı (MVP sonrası) | Orta | Orta | Faz 2a planı hazır; MVP sonrası sandbox + günlük görevler |
| R11 | Reklam yoğunluğunun oyuncu deneyimini bozması | Düşük | Orta | Kendi sıklık sınırlarımız, ödüllü odaklı model |
| R12 | Phaser 4 API'si henüz olgun değil; sürüm değişikliği ve Phaser 3 kaynaklı örnek/eklenti uyumsuzluğu | Orta | Orta | Phaser 4.2.x'e sabitle (`package.json`); `phaser-core` skill'indeki Phaser 3→4 geçiş notlarını kullan; core katmanı motordan bağımsız olduğu için motor bağımlılığı sınırlı |

**Karar kaydı (D17):** Motor **Phaser 4** olarak onaylandı (kullanıcı kararı). Brief'teki "Phaser 3" tercihi bu kararla geçersiz.

## 20.3 Varsayımlar (doğrulanması gerekenler)
- A1: Oyun günü ≈ 5 dk 40 sn, web oturumu için doğru ritim (playtest).
- A2: Ortalama oyuncu ilk günlerde zamanının ~%50'sinde olta kullanır (ekonomi tablosu buna dayanır).
- A3: Web portalı kitlesi için 80–130 dk'lık MVP içeriği, yayın ve ilk geri bildirim için yeterli.
- A4: (P12.1'de güncellendi) Kayıt her platformda localStorage'dadır. GamePix'in localStorage senkronizasyonunun kayıt boyutumuzla sorunsuz çalıştığı **gerçek Player'da doğrulanmalı**. CrazyGames'te cihazlar arası kayıt yalnızca Data modülüyle mümkündür; bağlanmadı ([13 §23.2](13-save-system.md)). GameDistribution ve Poki'nin davranışı adaptörleri yazılırken doğrulanacak.

## 20.4 Karar kaydı — P11.1 (kullanıcı onaylı)

| # | Karar | Gerekçe / sonuç |
|---|---|---|
| D-P11.1-01 | **Interstitial hiçbir oyun akışına bağlanmaz**; Günlük Rapor / "Yeni Gün" ekranı tamamlanana kadar gösterilmez. Geçici bir deneme değil, ekran gelene kadar geçerli. | GDD yerleşimi o ekrana bağlı; rastgele yerde reklam oyun deneyimini bozar. Altyapı (`AdService`, `PlatformAdapter.showInterstitial`) hazır ve testli, çağıran yok ([15 §25.3](15-monetization.md)). |
| D-P11.1-02 | Ödüllü reklamlardan yalnızca **Günlük Sandık ×2** uygulanır; diğerleri ertelendi, sahte buton yok. | İlgili ekran/mekanikler yok ([15 §25.2](15-monetization.md)). |
| D-P11.1-03 | **"Cihazı çevirin" uyarısı kaldırıldı**; iki ekran yönü de desteklenir (mevcut responsive düzen). | GamePix kuralı. D3 kapandı, AC-34 güncellendi. **GamePix dışında D-P15-18 ile değişti.** |
| D-P11.1-04 | **GDD platformdan bağımsız**: hedefler CrazyGames, GameDistribution, Poki, GamePix + yerel geliştirme modu; her SDK kendi adaptöründe. | Yandex'e özel ifadeler kaldırıldı ([17 §29.6](17-technical-constraints.md)). |
| D-P11.1-05 | P11.1'de yalnızca GamePix ele alınır; diğer üç platform için kod/SDK/build yok. | Kapsam; diğerleri P12+. |

## 20.4a Karar kaydı — P12.1

| # | Karar | Gerekçe / sonuç |
|---|---|---|
| D-P12.1-01 | Platform **build anında** seçilir (`build:local`, `build:gamepix`, `build:crazygames` → `dist/<hedef>/`); çalışma anında algılama yok. | Bir platformun SDK'sı başka build'e giremez; testle doğrulanır ([17 §29.6](17-technical-constraints.md)). |
| D-P12.1-02 | `PlatformAdapter`'a yalnızca `init()` ve iki reklam nedeni (`unfilled`, `unavailable`) eklendi; gameplayStart/Stop ayrı metot olmadı. | Oyunda reklam dışında oynanış molası yok; CrazyGames adaptörü molayı reklam etrafında kendisi bildirir. Arayüz şişmedi, GamePix davranışı değişmedi. |
| D-P12.1-03 | Yerel geliştirme modu ayrı `LocalPlatform` adaptörüdür (SDK yok, reklam yok). | Yerel build hiçbir SDK kodu içermez. |
| D-P12.1-04 | CrazyGames **Data modülü bağlanmadı**; CrazyGames build'i ortak `SaveManager` + localStorage kullanır. | Kapsam dışı (gerçek bulut kayıt istenmedi); modül gönderimde "Progress Save" seçimi ve Preview testi gerektirir. Bağlama yolu [13 §23.2](13-save-system.md)'de. |
| D-P12.1-05 | CrazyGames `settings.muteAudio` henüz desteklenmiyor. | Oyunda ses yok; ses eklendiğinde Full Implementation için zorunlu (açık iş). |

## 20.5 Bekleyen işler — reklam teklifleri ve platformlar

Henüz uygulanmayanlar; her biri ön koşulu tamamlandığında ayrı onayla ele alınır.

| İş | Ön koşul | Not |
|---|---|---|
| Interstitial ("Yeni Gün" sonrası) | Günlük Rapor ekranı | Kurallar hazır (D-P11.1-01) |
| Ödüllü: Rapor Bonusu (+%25, günde 1) | Günlük Rapor ekranı | `src/data/ads.ts` `reportBonus` |
| Ödüllü: Hemen Dön (günde 3) | Filo panelinde anında dönüş mekaniği | `instantReturn` |
| Ödüllü: Şanslı Yem (günde 2) | Olta için şanslı yem mekaniği | `luckyBait` |
| Ödüllü: Kalabalık Saati (günde 2) | Tezgâhta müşteri akışı modeli (D18) | `rushHour` |
| GameDistribution / Poki adaptörleri | P12.2+ onayı | Build mekanizması hazır (P12.1): yeni hedef = adaptör + `targets/<hedef>.ts` + SDK etiketi |
| Gerçek CrazyGames ortamı testi | CrazyGames Developer Portal hesabı + Preview aracı | init, loading, gameplay, ödüllü reklam, Basic Launch'ta `adsDisabled` |
| CrazyGames Data modülü (bulut kayıt) | Karar + Preview testi | [13 §23.2](13-save-system.md) |
| CrazyGames `muteAudio` | Oyuna ses eklenmesi | Full Implementation şartı |
| Gerçek GamePix Player testi | GamePix geliştirici ortamına erişim | Lifecycle, reklam, pause/resume, localStorage senkronizasyonu |
| Çoklu sekme kayıt koruması | Karar | Seçenekler [13 §23.8](13-save-system.md) |

## 20.6 Karar kaydı — P15 (tam oyun kapsamı, kullanıcı talimatı 2026-12-20)

Kullanıcı, MVP dışı bırakılan ve GDD'de olmayan bütün sistemlerin tamamlanmasını istedi. Aşağıdaki eski kararlar sessizce yok sayılmadı; her birinin neden değiştiği burada kayıtlı. Ayrıntılar [21](21-expansion-systems.md).

| # | Karar | Değiştirdiği | Gerekçe |
|---|---|---|---|
| D-P15-01 | Yeni bölgelerde olta var: her limanın iskelesi, gizli koylar ve açık deniz balık alanları | **D-P13-04** ("yeni adalarda olta yok") | Bölgelere gitmenin oynanış nedeni olsun. Z1 tablosu Last Harbor'da aynen korunur |
| D-P15-02 | Keşif ödülleri var (★, malzeme, kalıntı, olta noktası, harita ipucu) | **D-P13-05** ("keşif ödülü yok") | Keşif yalnızca haritada alan açmakla kalmasın. Para ödülleri küçük ve bir defalık |
| D-P15-03 | Saltmere ve diğer limanlarda ticaret açık | **D-P13-07** ("Faz 3'e kadar kapalı") | Limanlar arası ekonomi. Kargo gemileri (Faz 3) yerine kaptan teknesinin eşya ambarı |
| D-P15-04 | MVP dışı bırakılan tazelik dışındaki Faz 2 öğeleri kapsama alındı: işleme, tekne dayanıklılığı/tamiri, mevsimler, ansiklopedi, başarımlar, Usta Olta | GDD 16 §27.3 | Kullanıcı kapsamı. **Tazelik/bozulma (D6) hâlâ kapsam dışı:** depo ve sipariş sistemini değiştirmesi gerekir, oyuncuyu bekleme ve kayba zorlar |
| D-P15-05 | Yeni binaların Sv.2'leri ve tekne parçaları üretilmiş malzeme ister. Mevcut binalar yalnızca coin ile yapılmaya devam eder | **D9** (kısmen) | Üretimi ekonomiye bağlamak; mevcut yapı maliyetleri değişmez |
| D-P15-06 | Çalışanlar isteğe bağlı bonus verir; tekneler mürettebatsız da sefere çıkar | GDD 08 §11 (mürettebat zorunlu) | Mevcut kayıtlar ve ekonomi bozulmasın; çalışan bir yatırım kararı olsun |
| D-P15-07 | Bina ve tekne bakımı her gece tahsil edilir (borç yok kuralı) | — (önceden tanımlıydı ama **tahsil edilmiyordu**: hata) | GDD 05 §7.5 zaten öngörüyordu; Günlük Rapor ve ekonomi dengesi |
| D-P15-08 | Kayıt şeması v4: v3 + `ext` bloğu, v3→v4 migrasyonu | Save Schema v3 | Yeni sistemlerin sayısı, isteğe bağlı alan emsalini aşıyor; açık bir sürüm ve migrasyon daha güvenli |
| D-P15-09 | Ses ve müzik Web Audio ile çalışma anında üretilir (dosya yok) | D11 (lisanslı CC0 paket önerisi) | Lisans riski sıfır, build boyutu artmaz, ücretli asset yok |
| D-P15-10 | Dil ve ses ayarları kayıttan ayrı, kendi anahtarında saklanır | — | Ayarlar oyuncunun tercihidir, yeni oyunda da korunur |
| D-P15-11 | Interstitial yalnızca Günlük Rapor kapanınca, AdService kurallarıyla | D-P11.1-01 (koşulu karşılandı) | Doğal mola; Poki "oyun içi zamanlayıcı" yasağına uymak için yalnızca bu molada |
| D-P15-12 | GameDistribution ve Poki adaptörleri ve build hedefleri eklendi | D-P11.1-05 | P14.1 araştırması. Gerçek platform testi yapılmadı |
| D-P15-13 | Far Waters (E) kilitli kalır | — | Mevcut bölge kilidi korunur (kullanıcı talimatı); E için içerik yok |
| D-P15-14 | Reklam sıklığını yöneten platformda (Poki) oyunun kendi reklam zamanlayıcıları (2 oyun günü, ödüllüden sonra 3 dk) uygulanmaz; adaptör `managesAdFrequency` bildirir. Öğretici ve "bir şey çalışırken reklam yok" kuralları her platformda kalır. GameDistribution'da pre-roll, oyuncunun başlangıç ekranındaki ilk dokunuşunda istenir | GDD 15 §25.3 (zamanlayıcı kuralları), D-P15-11 (kısmen) | Poki resmî belgesi oyun içi reklam zamanlayıcısını yasaklıyor; GD resmî belgesi pre-roll ve kullanıcı girdisiyle tetiklenen reklam istiyor. Sıklığı GD SDK'sı kendisi düzenliyor |
| D-P15-15 | Ödüllü reklam düğmesi 🎬 ikonu taşır ve yeşil değildir; `window.game` yalnızca geliştirme modunda atanır | P11 ödüllü düğme stili (▶, yeşil) | Poki kuralları ortak tasarım olarak benimsendi (P14.1 R8); portal build'leri temiz kalır (R9) |
| D-P15-16 | Kamera en az 576×324 sahne pikseli gösterir (eskiden 640×360; önce 512×288 denendi, kullanıcı "biraz daha uzak" istedi); zoom kesirli olabilir (1/16 adım, en çok 4). 1280×720'de 2 → 2,19; 667×375'te 1 → 1,125 | P1 "tam sayı zoom" kuralı (GDD 17, `display.ts`) | Kullanıcı isteği: "oyun biraz daha yakın olsun". Tam sayı zoom 640–1279 px pencereleri zoom 1'de bırakıp oyunu uzak gösteriyordu. Kesirli zoomda bazı piksel sütunları bir piksel geniş olabilir; tarayıcıda belirgin bozulma görülmedi |
| D-P15-17 | Oyun her yeni oyuncu için **Türkçe** açılır, tarayıcı dili ne olursa olsun. İngilizce Kaptan Günlüğü → Ayarlar'dan seçilir ve seçim cihazda kalır (bozuk ayar da Türkçeye döner). Başlık ekranı ve başlatma hata ekranı da çevrildi | P15 i18n ilk sürümü (tarayıcı diline göre TR/EN) | Kullanıcı isteği: "oyun Türkçe olsun, kullanıcı isterse İngilizceyi seçebilsin". Not: portal yayınında İngilizce varsayılan beklenebilir (P14.1 R7); gerekirse platform build'i başına ayrı karar verilir |
| D-P15-18 | Telefon ve tablette oyun **yalnızca yatay** oynanır: dokunmatik cihaz dik tutulunca tam ekran "Cihazını yan çevir" kartı çıkar ve oyun `PauseController`'ın `'orientation'` nedeniyle durur; yan çevrilince kart kalkar, yalnızca bu neden kalkar (reklam duraklatması sürer). Masaüstü pencereleri şekilleri ne olursa olsun engellenmez. `screen.orientation.lock()` kullanılmaz (portal iframe'inde çalışmaz). **GamePix build'inde kapalı** (`landscapeOnly('gamepix') = false`) | D-P11.1-03 (iki yön, uyarı yok) — GamePix dışında | Kullanıcı isteği: "oyun mobilde sadece yatay oynanabilsin". GamePix kuralı iki yönü şart koşuyor (P14.1 raporu, GamePix "Mobil / yön"); CrazyGames yönü gönderim formunda seçtiriyor. Kod: `src/core/orientationGate.ts` |
| D-P15-19 | Ekran yüksekliği 320 CSS pikselin altındaysa **bütün oyun orantılı küçülür** (ölçek = yükseklik/320, en az 0,80 — önce 0,70'ti, kullanıcı mobilde yazıları küçük buldu; 1/40 adım): oyun daha büyük bir sanal ekrana (ör. 820×210 → 1025×262) çizilir, tuval gerçek boyutta gösterilir. Phaser ölçek modu `RESIZE` → `NONE`; boyutu `src/core/uiScale.ts` yönetir. 320 px ve üstünde her şey eskisi gibi 1:1 | P1 `Scale.RESIZE` (tuval = pencere boyutu) | Kullanıcı: telefonda yatayda arayüz "hâlâ çok büyük yer kaplıyor" (Safari araç çubuklarıyla ~820×210). Bedeli: en küçük ölçekte 12 px yazı ekranda ~9,6 px olur |
| D-P15-20 | **Tam ekran:** telefon/tablette başlıktaki ilk başlatma dokunuşu sayfayı tam ekrana alır (oturumda bir kez); başlıkta ve HUD'da (Günlük altında) aç/kapa düğmesi. **CrazyGames build'inde kapalı** (`fullscreenAllowed('crazygames') = false`); tarayıcı desteklemezse düğme gizli. **iPhone:** yerel build'de düğme "Ana Ekrana Ekle" kartını açar; manifest (`display: fullscreen`) ve iOS web-app etiketleri yalnızca yerel build'e girer (portal build'lerine değil). Yatay build'lerde tam ekranda `screen.orientation.lock('landscape')` denenir, ret yok sayılır | Tam ekran yok (tarayıcı/portal çubukları açık) | Kullanıcı isteği: "oyun mobilde full ekran olabilsin". CrazyGames oyun içi tam ekran düğmesini yasaklıyor (P14.1 raporu). iPhone Safari sayfa tam ekranını desteklemiyor; tek yol ana ekran uygulaması (kaydı Safari'den ayrı). Kod: `src/core/fullscreen.ts`, `src/platform/webApp.ts` |
