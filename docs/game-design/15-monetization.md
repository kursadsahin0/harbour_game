# 15 — Monetization Strategy (web platformları)

> GDD Bölüm 25 · Bağlı dokümanlar: [05 Economy](05-economy.md), [13 Save](13-save-system.md), [17 Technical](17-technical-constraints.md)
>
> Hedef platformlar ve adaptör mimarisi: [17 §29.6](17-technical-constraints.md). Reklam kuralları oyunun kendi kurallarıdır ve her platformda aynıdır; platformların kendi zorunlu kuralları (sıklık, yerleşim, reklam sırasında duraklatma) bunlara **ek olarak** uygulanır.
>
> ⚠️ Platform kuralları ve SDK API'leri zamanla değişir; her platformun güncel gereksinimleri o platformun adaptörü yazılırken resmi belgesinden doğrulanmalıdır. Bugün yalnızca **GamePix** adaptörü uygulanmıştır.

---

## 25.1 İlkeler
1. **Reklamsız dengeli ekonomi.** Tüm içerik reklam izlemeden ulaşılabilir (G6). Reklamlar zamandan tasarruf ettirir, toplamda ≤ ~%20.
2. **Ödüllü reklam > geçiş reklamı.** Gelirin ana kaynağı oyuncunun kendi seçtiği ödüllü reklamlardır.
3. **Oyun akışını bölme.** Geçiş reklamları yalnızca doğal duraklama noktalarında.
4. **Pay-to-win yok** MVP'de; IAP (Faz 2) kozmetik + kolaylık odaklı.

## 25.2 Ödüllü reklamlar (Rewarded Video) — MVP

| Teklif | Nerede | Ödül | Günlük limit | Ekonomik etki (tahmini) |
|---|---|---|---|---|
| **Rapor Bonusu** | Günlük Rapor | Günün net gelirinin **+%25**'i (min 50 ₵) | 1 | ~%10–15 hız |
| **Hemen Dön** | Tekne Paneli | Denizdeki tekne anında döner (yük hesaplanır) | 3 | ~%3–5 |
| **Şanslı Yem** | Olta | Sonraki 10 atış otomatik Perfect çarpanı | 2 | Aktif oyuncu için nadir balık |
| **Kalabalık Saati** | Tezgâh Paneli | 60 sn boyunca müşteri aralığı ÷2 | 2 | ~%3–5 |
| **Günlük Sandık ×2** | 3 günlük görev bitince | Bonus sandık ödülü ×2 | 1 | ~%2–4 |

Toplam günlük maksimum etki ≈ **%20–25** (hedefle uyumlu). Limitler gün değişince sıfırlanır, `save.ads` içinde tutulur.

### Uygulama durumu (P11/P11.1)

| Teklif | Durum | Neden |
|---|---|---|
| **Günlük Sandık ×2** | **Uygulandı** (GamePix) — Görevler panelinde, 3 günlük görev bitip bonus sandık açılınca "▶ Reklam izle: sandık ×2" | — |
| Rapor Bonusu | **Ertelendi** | Günlük Rapor ekranı yok |
| Hemen Dön | **Ertelendi** | Anında dönüş mekaniği yok |
| Şanslı Yem | **Ertelendi** | Şanslı yem mekaniği yok |
| Kalabalık Saati | **Ertelendi** | Tezgâh müşteri akışıyla değil günlük kapasiteyle satıyor (D18) |

Ertelenen teklifler için oyunda **buton veya çalışmayan UI yoktur**; limitleri `src/data/ads.ts`'de kayıtlı ama `inGame: false`. Bekleyen işler listesi: [20 §20.5](20-open-decisions-and-risks.md). Platform SDK'sı yoksa (yerel geliştirme) ödüllü buton hiç gösterilmez.

**Uygulama kuralları:**
- Reklam sırasında simülasyon ve ses **duraklatılır**; kapanınca devam eder. GamePix'te bunu SDK'nın pause/resume olayları tetikler. CrazyGames'in pause olayı yoktur: adaptör reklam **gerçekten başladığında** (`adStarted`) duraklatır, bittiğinde/hata verdiğinde (`adFinished`/`adError`) devam ettirir; dolmayan istekte oyun hiç duraklamaz. Her iki durumda da duraklatma ortak `PauseController`'a `'platform'` nedeniyle gider.
- Ödül yalnızca platform reklamın **tamamlandığını** bildirirse verilir (GamePix: `result.success === true`; CrazyGames: yalnızca `adFinished`). Reklam başarısız / iptal / bulunamadı / reklam engelleyici / kapalı → ödül yok, nazik mesaj, limit düşmez. CrazyGames'te `adError` her istekte verilir (verilmezse SDK hata yerine `adFinished` çağırır).
- Aynı ödül iki kez alınamaz: ödül, teklif + oyun günü başına sabit bir kimlikle verilir (`ad:<teklif>:<gün>`), kayıt/yüklemeden sonra da geçerlidir. Aynı anda tek reklam isteği yapılır.
- Reklam butonları ▶️ ikonu ile net işaretlenir; asla "tuzak" konumunda değil.

## 25.3 Geçiş reklamları (Interstitial) — MVP

- **Yalnızca gece geçişinde**, Günlük Rapor **kapandıktan sonra** (oyuncu "Yeni Gün" dediğinde).
- **Uygulama durumu (karar D01, P11.1; P12.1'de değişmedi):** Günlük Rapor / "Yeni Gün" ekranı henüz yok. Bu yüzden interstitial **hiçbir oyun akışına bağlı değildir ve gösterilmez** (GamePix `ads.interstitial`, CrazyGames `requestAd('midgame')` adaptörlerde hazır ve testli). Bu geçici bir deneme değil, **Günlük Rapor ekranı tamamlanana kadar geçerli bir karardır**; başka bir yere "geçici olarak" bağlanmaz. Kurallar ve platform çağrısı (`AdService.playInterstitial`, `PlatformAdapter.showInterstitial`) kodda hazır ve testli, çağıran yok.
- Kendi kısıtlarımız (platformun zorunlu minimum aralığına ek olarak):
  - Tutorial bitmeden (ana görev 6 tamamlanmadan) **gösterilmez**.
  - En fazla **2 oyun gününde bir** (~11–12 dk) ve son ödüllü reklamdan ≥ 3 dk sonra.
  - Seviye atlama, efsanevi av ve fener anlarında **asla**.
- Faz 2 IAP "Reklamsız" satın alındığında kapatılır (ödüllüler kalır, isteğe bağlı oldukları için).

## 25.4 Banner reklamlar
**MVP'de yok.** Gerekçe: Yatay ekranda dikey alan dar; banner HUD/eylem çubuğunu sıkıştırır ve dokunma hatalarına yol açar. Platformların banner seçenekleri ve gelir etkisi yayın sonrası değerlendirilebilir (açık karar).

## 25.5 Uygulama içi satın almalar (Faz 2, platforma bağlı)

| Ürün | İçerik | Tür |
|---|---|---|
| Reklamsız | Geçiş reklamlarını kalıcı kapatır | Kalıcı |
| Kurucu Paketi | Özel tekne görünümü + 5.000 ₵ + 1 Usta balıkçı | Tek seferlik |
| Kozmetik paketler | Tekne boyaları, bayraklar, liman dekorları | Kalıcı |
| (Açık karar) Premium para birimi | "İnci" — kozmetik + inşaat hızlandırma | Tüketilebilir |

IAP yalnızca hedef platform sunucu doğrulaması gerektirmeyen bir ödeme API'si sunuyorsa ve o platformun adaptörüne eklenirse yapılır (ücretli backend kullanmama kısıtı, [17](17-technical-constraints.md)). Hiçbir platform için uygulanmadı; ayrıntılar ilgili SDK belgelerinden doğrulanmalı.

## 25.6 Platform entegrasyonu (kontrol listesi)

Platformdan bağımsız gereksinimler ve adaptör sorumlulukları [17 §29.6](17-technical-constraints.md)'dadır. Durum (✅ yerelde/mock ile doğrulandı, ⏳ gerçek platformda doğrulanmadı):

**GamePix (P11):**
- [x] SDK v3 `<script>`, öncesinde `GamePixConfig = { lifecycle: 'manual' }`, oyun paketinden önce ✅
- [x] `loading` (0–100) → `loaded()` bir kez → `gameStart()` ilk dokunuştan sonra bir kez ✅
- [x] `pause`/`resume` olayları ortak `PauseController`'a bağlı; reklam sırasında oyun + ses duruyor ✅
- [x] Ödüllü reklam yalnızca `success === true` ile ödül ✅
- [x] SDK yoksa oyun tam oynanabilir, reklam yok ✅
- [x] "Cihazı çevirin" uyarısı yok (GamePix kuralı: iki yönde de oynanabilir) ✅
- [ ] Gerçek GamePix Player üzerinde test (lifecycle, reklam, pause/resume, localStorage senkronizasyonu) ⏳ **yapılmadı**
- [ ] Dil algılama — oyunda henüz i18n yok

**CrazyGames (P12.1; HTML5 SDK v3, yerelde 3.8.2 yüklendi; kaynak: docs.crazygames.com/sdk/intro, /sdk/game, /sdk/video-ads, /requirements/ads, /requirements/technical):**
- [x] SDK script'i (`https://sdk.crazygames.com/crazygames-sdk-v3.js`) yalnızca CrazyGames build'inde, oyun paketinden önce ✅
- [x] `await SDK.init()` başta bir kez; ortam `local`/`crazygames` değilse (ör. `disabled`) SDK hiç kullanılmaz ✅
- [x] `game.loadingStart()` / `loadingStop()` yükleme etrafında birer kez ✅
- [x] `game.gameplayStart()` ilk dokunuştan sonra; reklam sırasında `gameplayStop()` → sonra tekrar `gameplayStart()` ✅
- [x] Ödüllü reklam `requestAd('rewarded', {adStarted, adFinished, adError})`; ödül yalnızca `adFinished` ✅ (gerçek SDK'nın yerel modunda da denendi)
- [x] Duraklatma/ses kapama reklam başladığında, devam bittiğinde; aynı anda tek reklam ✅
- [x] Ödüllü reklam isteğe bağlı, ▶ ile işaretli, oynanış ekranında değil (Görevler paneli), günlük limitli (GDD §25.2) ✅
- [x] SDK yoksa/engellendiyse oyun tam oynanabilir, reklam butonu gösterilmez ✅
- [ ] Gerçek CrazyGames ortamı (Developer Portal + Preview aracı) testi ⏳ **yapılmadı** — CrazyGames geliştirici hesabı gerekir
- [ ] `settings.muteAudio` desteği (Full Implementation şartı) — oyunda henüz ses yok; ses eklendiğinde zorunlu
- [ ] Data modülü (bulut kayıt) — bağlanmadı ([13 §23.2](13-save-system.md))
- [ ] İlk indirme boyutu ≤ 50 MB (mobil ana sayfa için ≤ 20 MB) — bugün ~0,45 MB gzip ✅ (gerçek ölçüm Preview'da)
- Basic Launch sırasında (ve Kids modunda) reklamlar CrazyGames tarafından kapalıdır (`adsDisabled`). İlk denemede ödül verilmez, "Reklam şu an kullanılamıyor" mesajı gösterilir ve ödüllü buton o oturum boyunca **gizlenir** (CrazyGames: etkisiz ödüllü buton bırakılmaz). Reklam engelleyici (`adblock`) için de aynısı; oyun engelleyiciyle tam oynanabilir kalır. Not: buton ilk denemeden önce görünür, çünkü SDK reklamların kapalı olduğunu ancak istek sonrasında bildirir (açık iş: `ad.hasAdblock()` ile önceden kontrol).

**GameDistribution, Poki:** uygulanmadı (P12.2+). Kontrol listeleri adaptörleri yazılırken güncel resmi belgelerden çıkarılacak.

**Ortak:**
- [ ] Dış bağlantı yok, başka oyun/platform tanıtımı yok (platform SDK script'i hariç)
- [ ] Oyun içi tüm metinlerin seçilen dilde olması
- [ ] (Opsiyonel) Liderlik tablosu, oyun içi değerlendirme isteği — yalnızca platform sunuyorsa

## 25.7 Monetizasyonun diğer sistemlerle bağlantısı
- Ekonomi: Reklam ödülleri **günlük net gelire oranlı** → her aşamada anlamlı, hiçbir aşamada kırıcı değil.
- Kayıt: Reklam limitleri ve son gösterim zamanı kayıtta.
- UI: Ödüllü teklifler yalnızca bağlam panellerinde; genel "mağaza" ekranı MVP'de yok.
