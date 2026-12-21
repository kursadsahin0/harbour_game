# 17 — Technical Constraints

> GDD Bölüm 29 · Bağlı dokümanlar: [13 Save](13-save-system.md), [15 Monetization](15-monetization.md), [18 Acceptance](18-acceptance-criteria.md)
>
> Bu doküman **mimari kısıtları ve hedefleri** tanımlar; kaynak kod içermez. Uygulama P02+ aşamalarında yapılacaktır.

---

## 29.1 Teknoloji yığını (sabit kararlar)

| Alan | Karar |
|---|---|
| Motor | **Phaser 4** (kararlı 4.x; skill'lerin doğruladığı sürüm 4.2.1, P02'de npm'den teyit edilip `package.json`'da sabitlenir). Karar: kullanıcı tarafından Phaser 4 olarak onaylandı (brief'teki Phaser 3 tercihi bu kararla değişti). |
| Dil | **TypeScript** (`strict: true`) |
| Build | **Vite** |
| Paket yöneticisi | **Yalnızca npm** (`package-lock.json` commit edilir; yarn/pnpm/bun yok) |
| Test | **Vitest** (Vite ile yerel uyum; tek dev bağımlılık eklemesi gerekçeli) |
| Yayın platformları | **CrazyGames, GameDistribution, Poki, GamePix** (web portalları) + SDK'sız **yerel geliştirme modu**. Ayrıntı: §29.6 |
| Platform SDK | Her platformun SDK'sı npm paketi değil, platformun sağladığı `<script>` ile yüklenir ve **yalnızca kendi adaptöründe** kullanılır. Bugün uygulanan: **GamePix SDK v3** |
| Backend | **Yok.** Ücretli servis/API yok. Kayıt ortak `SaveManager` ile localStorage'a ([13](13-save-system.md)) |

### İzin verilen bağımlılıklar
- Çalışma zamanı: `phaser` (yalnızca).
- Geliştirme: `typescript`, `vite`, `vitest`; opsiyonel `eslint` + `prettier` (kod kalitesi). Başka her bağımlılık bir gerekçe notuyla eklenir.
- UI framework (React/Vue vb.) **yok**; UI Phaser içinde küçük bir iç UI kitiyle.

## 29.2 Mimari: Simülasyon / Sunum ayrımı

```
┌──────────────────────────── Phaser (Sunum) ────────────────────────────┐
│ Scenes: Boot → Preload → Harbor (dünya) + UI (overlay) + Fishing overlay │
│ Views: BoatView, BuildingView, NpcView, WaterView, HUD, Panels          │
│        ▲ olayları dinler / komut gönderir                               │
└────────┼────────────────────────────────────────────────────────────────┘
         │  EventBus (tipli olaylar)  +  Command API
┌────────┴────────── Core Simulation (saf TypeScript, Phaser bağımlılığı YOK) ──┐
│ GameState · TimeSystem · RNG(seeded) · FishingSystem · BoatSystem ·           │
│ InventorySystem · MarketSystem · ConstructionSystem · WorkerSystem ·          │
│ QuestSystem · ProgressionSystem · WeatherSystem · EconomyLedger               │
│ Data: fish, zones, boats, buildings, quests, balance (data-driven, tipli)     │
└────────┬──────────────────────────────────────────────────────────────────────┘
         │
┌────────┴──────────── Platform katmanı (ortak arayüzler) ─────────────┐
│ PlatformAdapter: init, reportLoading, loaded, gameStart,              │
│                  onPause/onResume, showRewarded, showInterstitial     │
│ PauseController: duraklatma nedenleri ('platform'; WorldTime'da       │
│                  'hidden') — tek ortak duraklatma yaklaşımı            │
│ AdService: oyunun reklam kuralları (limit, tek ödül, interstitial)    │
│ SaveManager + KeyValueStorage: kayıt (localStorage)                   │
│ Adaptörler (build başına biri): LocalPlatform · GamePixPlatform ·     │
│   CrazyGamesPlatform (src/platform/targets/<hedef>.ts seçer)          │
│ GameDistribution / Poki adaptörleri (P15)                             │
└───────────────────────────────────────────────────────────────────────┘
```

**Kurallar:**
1. Core katmanı `phaser`, `window`, `document` **import etmez** → Node'da (Vitest) headless çalışır.
2. Simülasyon **sabit adımlı tick** ile ilerler (ör. 10 Hz = 100 ms). Render kare hızından bağımsız; düşük FPS ekonomiyi değiştirmez.
3. Tüm rastgelelik tek **seeded RNG**'den (ör. mulberry32 — kendi küçük implementasyonu, bağımlılık yok).
4. Gece geçişi = simülasyonu yüksek hızla tick'lemek (görsel olmadan) → aynı kodu kullanır, ayrı "hızlı yol" mantığı yok (tutarlılık).
5. Sistemler birbirini doğrudan değil, **olaylar** ve okuma amaçlı **seçiciler (selectors)** ile bilir. Durum değişimi yalnızca komutlarla (`buyBoat`, `startTrip`, `sellWholesale`...).
6. Tüm denge sayıları `data/` altında; kodda sihirli sayı yok.
7. Sunum katmanı yalnızca durumu yansıtır; oyun kuralı içermez.

## 29.3 Test edilebilirlik
- Core sistemlerin her biri için birim testleri (Vitest).
- **Ekonomi simülasyon testi:** Basit bir bot politikası (ör. "en kısa geri ödemeli yatırımı yap") ile N oyun günü headless simüle edilir; [05 §7.8](05-economy.md) hedef aralıkları ve MVP finali süresi doğrulanır. Denge değişikliklerinde regresyon koruması.
- Kayıt migrasyon testleri, deterministik replay testleri (aynı seed + komutlar = aynı sonuç).
- Hedef: core katmanında satır kapsamı ≥ %80.

## 29.4 Render ve görsel
- `pixelArt: true` (antialias kapalı). **Phaser 4.2'de `roundPixels` varsayılanı `false`'tur; `roundPixels: true` config'te açıkça belirtilir** (aksi halde piksel titremesi olur).
- **Sanal çözünürlük 640 × 360**, `Scale.FIT` + ortalama; mümkünse tam sayı ölçek (en yakın tam sayıya `zoom`), kalan alan harita ile doldurulur (siyah bant yerine dünya genişler — açık karar: tam sayı ölçek mi esnek mi). **Güncel (D-P15-16):** kamera en az 576×324 sahne pikseli gösterir; zoom kesirli (1/16 adım, en çok 4).
- Renderer: `Phaser.AUTO` (WebGL öncelikli). Phaser 4.2'de Canvas yalnızca yedek ve **kullanımdan kaldırılmış** kabul edilir; Canvas'a özel davranış tasarlanmaz.
- **Phaser 3 özel pipeline / renderer plugin / `Mesh`/`Plane` kullanılmaz** (Phaser 4'te kaldırıldı). Görsel efektler `preFX`/`postFX` yerine Phaser 4 filter API'siyle (`enableFilters()`) yazılır; Phaser 4.2 düz texture'lı üçgenler için `Mesh2D` sunar. Shader'a zorunlu bağımlılık yok.
- Derinlik: Y-sıralama (3/4 perspektif). Statik katmanlar (zemin tile'ları) tek tilemap katmanında tutulur. `RenderTexture` önbellek olarak kullanılırsa Phaser 4'te her `draw()`/`fill()` sonrası `render()` çağrılır, aksi halde doku boş kalır.
- Su: animasyonlu tile'lar (8 kare, tile animasyonu) + az sayıda üst-katman sprite (köpük, parıltı).

## 29.5 Performans bütçeleri

| Metrik | Hedef |
|---|---|
| FPS | Orta masaüstü 60; düşük Android (2–3 GB RAM, 2019 orta segment) ≥ 30 sabit |
| Aynı anda animasyonlu sprite | ≤ 150 (Düşük kalite modunda ≤ 80) |
| Texture atlas sayfası | ≤ 2048 × 2048, toplam ≤ 4 sayfa (MVP) |
| İlk indirme (ilk etkileşime kadar) | Hedef ≤ 8 MB; toplam oyun ≤ 20 MB (MVP) |
| İlk etkileşime kadar süre | 4G'de ≤ 5 sn (hedef) |
| JS bundle (gzip) | Phaser dahil ≤ ~1.5 MB |
| Bellek | ≤ 300 MB (mobil tarayıcı sekme limitlerine güvenli mesafe) |
| Simülasyon tick | ≤ 1 ms / tick (masaüstü), gece geçişi hızlı simülasyonu ≤ 200 ms |

**Teknikler:** Nesne havuzları (NPC, partikül, coin), ekran dışı nesnelerin animasyonunu durdurma, atlas + tek draw call'a yakın batch, ses tembel yükleme, `Düşük kalite` modu (partikül ÷2, ortam NPC'leri ÷2, gün/gece tint basitleştirme), sekme gizlenince oyun döngüsünü duraklat (`visibilitychange`; Phaser 4.2'deki güncel API P02'de skill ve kaynak koduyla doğrulanacak, `game.loop.sleep()` varsayılmayacak).

## 29.6 Yayın platformları ve platform adaptörleri

**Hedef platformlar (öncelik sırasıyla):** 1. CrazyGames · 2. GameDistribution · 3. Poki · 4. GamePix. Ayrıca platform SDK'sı olmadan çalışan **yerel geliştirme modu** her zaman korunur.

**Uygulama durumu (P15):** beş build hedefi var: `local`, `gamepix`, `crazygames`, `gamedistribution`, `poki` (`npm run build:<hedef>` → `dist/<hedef>/`). GameDistribution adaptörü (`GameDistributionPlatform.ts`, `gamedistribution.ts`) ve Poki adaptörü (`PokiPlatform.ts`, `poki.ts`) resmî belgelere göre yazıldı (kaynaklar dosya başlıklarında, 2026-12-21). GD oyun kimliği build sırasında `GD_GAME_ID` ortam değişkeninden okunur; yoksa build boş kimlikle uyarı verir. Her iki platform da **yalnızca mock SDK ve build testleriyle** doğrulandı; GD iframe aktivasyonu ve Poki Inspector testi yapılmadı. Kararlar: D-P15-12, D-P15-14, D-P15-15.

**Önceki durum (P12.1):** **GamePix** (P11) ve **CrazyGames** (P12.1) adaptörleri ile SDK'sız **yerel** adaptör uygulandı. GameDistribution ve Poki için SDK, script, reklam bağlantısı, platforma özel kod veya build **yoktur** (P12.2+). Gerçek GamePix Player ve gerçek CrazyGames ortamı (Preview aracı) üzerinde test **henüz yapılmadı**; doğrulamalar mock SDK'lar, GamePix'in yerel simülasyonu ve CrazyGames SDK'nın `local` ortamıyla (localhost) yapıldı.

**Build hedefleri (P12.1):** Platform **build anında** seçilir; çalışma anında algılama veya birden çok SDK yükleme yoktur.

| Hedef | Komut | Çıktı | SDK script'i | Adaptör |
|---|---|---|---|---|
| local | `npm run build:local` (Vite modu `localdev`; Vite `local` mod adını `.env.local` için ayırır) | `dist/local/` | yok | `LocalPlatform` |
| gamepix | `npm run build:gamepix` | `dist/gamepix/` | `GamePixConfig` + GamePix SDK v3 | `GamePixPlatform` |
| crazygames | `npm run build:crazygames` | `dist/crazygames/` | CrazyGames HTML5 SDK v3 | `CrazyGamesPlatform` |

`npm run build` üçünü sırayla alır; `npm run dev` yerel hedefle, `npm run dev:gamepix` / `dev:crazygames` platform hedefiyle çalışır. Mekanizma: `vite.config.ts` modu hedefe çevirir; `@platform-target` takma adı `src/platform/targets/<hedef>.ts`'e bağlanır (diğer adaptörler pakete hiç girmez); `index.html`'deki `<!-- platform-sdk -->` işareti yalnızca o hedefin script'leriyle değiştirilir (`src/platform/targets/sdkTags.ts`); `base: './'` tüm build'lerde. `src/platform/targets/builds.test.ts` üç build'i bellekte alıp her birinde yalnızca doğru SDK script'inin ve adaptörün olduğunu doğrular.

**Mimari ilkeler:**
1. Oyun çekirdeği (`src/systems`, `src/save`, `src/data`) hiçbir platform SDK'sına bağlı değildir; sahneler ve UI platforma yalnızca `PlatformAdapter`, `AdService` ve `PauseController` üzerinden erişir.
2. Her platformun SDK'sı **kendi adaptöründe** izole edilir (`src/platform/<Platform>Platform.ts`); SDK global nesnesine başka hiçbir dosya dokunmaz.
3. Bir platformun SDK'sı başka platformun build'ine girmez: her platform için ayrı build, yalnızca o platformun `<script>`'i ve adaptörüyle (yukarıdaki tablo; testle doğrulanır).
4. SDK yoksa (yerel geliştirme, engellenmiş script) adaptör no-op çalışır: oyun tam oynanabilir, kayıt çalışır, reklam butonu gösterilmez, hiçbir ilerleme reklama bağlı değildir.

**Her platform adaptörünün sorumlulukları** (`PlatformAdapter` arayüzü):
- **Yaşam döngüsü:** SDK başlatma (`init()`, tek sefer, asla reddetmez; gerektirmeyen platformda anında biter), yükleme ilerlemesi (0–100, yalnızca artan), "yüklendi/hazır" bildirimi tek sefer, gerçek oynanışın başlangıcı (menü değil, ilk dokunuştan sonra) tek sefer. SDK hazır olmadan hiçbir SDK çağrısı ve reklam yapılmaz.
- **Duraklatma:** platformun pause/resume (veya eşdeğer) olaylarını ortak `PauseController`'a `'platform'` nedeniyle iletmek. Olaylar tekrar gelebilir; idempotent olmalı. Duraklatmada WorldTime, seferler, inşaat, oyuncu hareketi, olta mini oyunu ve girdi durur; ses kapanır; devam edince oyuncunun kendi ses tercihi korunur. Sekme gizlenme duraklatması (`'hidden'`) ayrı bir nedendir; iki neden birbirini kaldırmaz.
- **Reklamlar:** ödüllü ve geçiş reklamını tek sonuç tipiyle (`AdOutcome`: tamamlandı / değil + neden: `no-sdk`, `not-loaded`, `busy`, `not-completed`, `unfilled` (dolmadı/çok erken), `unavailable` (reklam engelleyici/reklamlar kapalı), `error`) bildirmek; aynı anda tek reklam; "tamamlandı" yalnızca platform açıkça başarı bildirirse.
- **Kayıt:** ortak `SaveManager` değişmez. Adaptör, platformun localStorage'ı senkronize edip etmediğini **belgeler**; platform ayrı bir kayıt API'si sunuyorsa bu, o adaptör yazılırken ayrıca tasarlanır ve [13](13-save-system.md)'e eklenir. Platformlar arası bulut kayıt **garanti edilmez**.
- **Platform kuralları:** o platformun yayın kuralları (reklam sıklığı, yükleme ekranı, yasaklı içerik, dış bağlantı) adaptör yazılırken güncel resmi belgeden çıkarılıp §25.6 kontrol listesine eklenir.

**GamePix adaptörünün davranışı (P11):** SDK v3, `GamePixConfig = { lifecycle: 'manual' }` ile, oyun paketinden önce yüklenir; `loading` → `loaded()` → `gameStart()`; `events.on('pause'|'resume')`; `ads.reward()` / `ads.interstitial()` sonuçları `success === true` ise tamamlandı sayılır; reklam etrafındaki duraklatmayı SDK tetikler. localStorage'ı SDK kendisi senkronize eder ([13 §23.2](13-save-system.md)). GamePix kuralı gereği oyun iki ekran yönünde de oynanabilir; "cihazı çevirin" uyarısı yoktur ([12 §26.3](12-ui-ux-and-controls.md)).

**CrazyGames adaptörünün davranışı (P12.1, HTML5 SDK v3):** Script `https://sdk.crazygames.com/crazygames-sdk-v3.js` yalnızca bu build'de. `init()` → `await SDK.init()`; ardından `SDK.environment` `local` (localhost: reklam yerine açıklama katmanı) veya `crazygames` değilse (ör. başka alan adında `disabled`, burada tüm çağrılar hata fırlatır) adaptör SDK yokmuş gibi çalışır. Gerçek SDK, init bitmeden `game`/`ad` modüllerine erişilince `sdkNotInitialized` fırlatır; adaptör bu yüzden modüllere yalnızca init sonrasında dokunur. Yükleme: ilk `reportLoading` → `game.loadingStart()`, `loaded()` → `game.loadingStop()` (yüzde gönderilmez). Oynanış: `gameStart()` → `game.gameplayStart()`; reklam çalarken `gameplayStop()`, bitince tekrar `gameplayStart()` (sekme değişimi CrazyGames'te bildirilmez). Reklam: `ad.requestAd('rewarded' | 'midgame', { adStarted, adFinished, adError })`; `adStarted` → `onPause`, `adFinished`/`adError` → `onResume`; ödül yalnızca `adFinished`; hata kodları `unfilled`/`adCooldown` → `unfilled`, `adblock`/`adsDisabled` → `unavailable`, diğerleri → `error`. Kullanılmayanlar (bilinçli): `user`, `data` (bkz. [13 §23.2](13-save-system.md)), `banner`, satın almalar, `happytime`, `reportGameCompletedPercentage`, `settings.muteAudio` (oyunda henüz ses yok). Sitelock yok. CrazyGames yönlendirme ekranını kendisi gösterir; oyun yön kilidi uygulamaz.

**Tüm platformlar için ortak uyumluluk:**
- Reklam ve sekme gizlenmesinde ses + oyun duraklatma.
- Dil: platform/tarayıcı dilinden; desteklenmeyen dil → EN (i18n henüz uygulanmadı).
- Harici kaynak (CDN font vb.) yok — tüm varlıklar pakette. **Tek istisna:** o build'in platform SDK `<script>`'i (platformlar SDK'nın kendi adresinden yüklenmesini şart koşar).
- Göreli yollar (`base: './'` Vite ayarı) — oyun alt dizinden/iframe'den servis edilir.
- iframe içinde çalışma, `touch-action`, kaydırma/zoom engelleme.
- Arşiv boyutu ve dosya sayısı limitleri — yayın öncesi güncel belgelerden kontrol.

## 29.7 Klasör yapısı (öneri)
```
/src
  /core        simülasyon sistemleri (Phaser'sız)
  /data        denge ve içerik verileri (tipli)
  /platform    PlatformAdapter, PauseController, AdService + platform adaptörleri (Local, GamePix, CrazyGames)
    /targets   build hedefleri (local, gamepix, crazygames) + SDK script etiketleri
  /save        şema, serileştirme, migrasyonlar
  /scenes      Phaser sahneleri
  /views       dünya nesnelerinin görsel temsilleri
  /ui          iç UI kiti + paneller
  /i18n        en.json, tr.json, (ru.json)
/tests         Vitest (core, save, economy-sim)
/public/assets atlaslar, tilemap'ler, ses, fontlar
/docs          GDD ve diğer dokümanlar
```

## 29.8 Yerelleştirme teknik kuralları
- Tüm kullanıcıya görünen metinler anahtar tabanlı (`ui.hud.coins`), kodda sabit metin yok.
- Parametreli metinler (`{count} balık`) ve çoğul kuralları (RU için 3 form) basit bir iç yardımcıyla.
- Bitmap font(lar): Latin + Latin Extended-A (Türkçe) + Kiril glifleri.

## 29.9 Tarayıcı desteği
Son 2 sürüm: Chrome, Firefox, Safari (iOS 15+), Edge. Samsung Internet ve diğer Chromium tabanlı tarayıcılar en iyi çaba.
