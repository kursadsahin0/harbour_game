# 12 — UI/UX Design & Mobile and Desktop Controls

> GDD Bölüm 22 ve 26 · Bağlı dokümanlar: [17 Technical](17-technical-constraints.md), [19 Art](19-art-direction.md), [15 Monetization](15-monetization.md)

---

## 22. UI/UX Design

### 22.1 İlkeler
1. **Dünya önce:** Ekranın ≥ %75'i oyun dünyası. UI kenarlarda, ince.
2. **Nesneye dokun → panel:** Her sistem haritadaki nesnesinden açılır (tekne → Tekne Paneli). Alt menü yalnızca kısayol.
3. **Tek seferde bir panel** (modal-hafif). Panel açıkken simülasyon **durmaz** (yalnızca Günlük Rapor ve Ayarlar duraklatır). Bu kural Deniz Haritası için de geçerlidir (P13.0 D-P13-18): harita açıkken oyuncu ve tekne hareketi durur, oyun saati, gün/gece, seferler ve inşaat işlemeye devam eder.
4. **Her sayı bir bağlam taşır:** fiyatın yanında talep oku, yükseltmenin yanında "önce → sonra".
5. **Okunabilirlik > süs:** pixel art çerçeveler, ama metin boyutu mobilde en az 8 sanal px @ 640×360 (≈ ekranda 16–20 CSS px).

### 22.2 Ekran yerleşimi (yatay, 16:9)

```
┌──────────────────────────────────────────────────────────────────────┐
│ ₵ 1.245  ★ Sv.3 ▓▓▓▓░░ 820/1500   ☀ 14:20  Gün 9          [⚙] [🔊]   │ ← Üst HUD
│┌─────────┐                                                           │
││Görevler ││                                                           │
││▸ Motor  ││                  (OYUN DÜNYASI)                           │
││  Sesi   ││                                                           │
││□ 15 balık│                                                          │
││□ 400₵ sat│                                          📦 Depo 142/210  │ ← Depo çubuğu
│└─────────┘                                                           │
│  [🎣 Olta]  [⛵ Filo]  [🏗 İnşa]  [👥 Çalışan]  [🗺 Deniz]  [📋 Pano]   │ ← Alt eylem çubuğu
└──────────────────────────────────────────────────────────────────────┘
```

| Bölge | İçerik |
|---|---|
| Üst HUD | Coin (değişince sayaç animasyonu), Liman Sv. + itibar çubuğu, hava ikonu, saat + gün, ayarlar, ses |
| Sol | Katlanabilir görev izleyici |
| Sağ alt | Depo doluluk çubuğu (dokununca Depo paneli) |
| Alt | Eylem çubuğu: Olta (kamerayı iskele ucuna götürür), Filo listesi, İnşa modu (arsaları vurgular), Çalışanlar, Deniz Haritası, Sipariş Panosu |

### 22.3 Ana ekranlar / paneller

| Panel | Açılış | İçerik |
|---|---|---|
| Tekne Paneli | Tekneye dokun / Filo | Durum, bölge seçimi (beklenen ₵/sefer ile), Oto-Sefer, mürettebat, yükseltmeler, "Hemen Dön" (ödüllü) |
| Bina Paneli | Binaya dokun | Seviye, etki, yükseltme önizlemesi, bakım |
| İnşa Paneli | Boş arsaya dokun | Uygun binalar, kilitli olanlar (gereken Sv. ile) |
| Depo Paneli | Depo çubuğu / Baraka | Izgara, toptancıya sat, tezgâh hariç tut, rezerve |
| Tezgâh Paneli | Tezgâh | Bugün satılan, talep durumu (tür başına çubuk), Günün Balığı |
| Çalışanlar | Liman Ofisi / alt çubuk | Kadro, aday havuzu, eğitim, atama |
| Deniz Haritası | Alt çubuk (bugün: HUD 🗺 Harita düğmesi / `M`) | Bölgeler, seferdeki tekneler (ilerleme), kilitli bölgeler. P13.6: bölge erişimi ve kilit nedenleri, keşif, aktif limanlar, kaptanın konumu; seçilen erişilebilir bölgeye **kaptan teknesiyle gerçek yolculuk** başlatır, ışınlama yok (P13.0 D-P13-09) |
| Sipariş Panosu | İlan Panosu / alt çubuk | 3 sipariş, teslim butonu, kalan süre |
| **Günlük Rapor** | Gece geçişi | Gelir (kanal bazında), giderler, net, en iyi av, darboğaz önerisi, yarının havası (Faz 2), ödüllü "+%25 bonus" |
| Seviye Atlama | İtibar eşiği | Açılan içerik kartları |
| Ayarlar | ⚙ | Ses/müzik, dil, grafik kalitesi (Düşük/Normal), kayıt bilgisi |

### 22.4 Geri bildirim (juice)
- Coin kazanımı: dünyadan HUD'a uçan coin partikülleri (maks. 10 parça, havuzlu).
- Balık yakalama: kart + nadirlik parıltısı; Rare+ için ekran kenarı parlaması ve özel ses.
- Uyarılar: nesnenin üstünde ikon (📦 depo dolu, 👤✖ mürettebat yok, 💤 boşta). Toast mesajları max 2 eşzamanlı, 2.5 sn.
- Buton durumları: normal / basılı / devre dışı (+ neden etiketi: "Sv. 3 gerekli", "120 ₵ eksik").

### 22.5 Onboarding (Tutorial)
- Ana görev zincirinin ilk 6 adımı tutorial'dır ([10 §16.3](10-quests-and-progression.md)).
- Yöntem: **parmak/ok işaretçisi + Tobias diyalog balonu**, yalnızca ilgili nesne vurgulanır, diğer UI söndürülmez (kısıtlayıcı değil; oyuncu keşfetmekte özgür).
- Hiçbir tutorial adımı 2 diyalog balonundan uzun değildir. "Atla" seçeneği yalnızca ikinci oyunda (kayıt varsa) gösterilir.

### 22.6 Erişilebilirlik ve yerelleştirme
- Nadirlik: renk + şekil ([03 §13.1](03-fishing-and-fish.md)).
- Tüm metinler i18n anahtarlarıyla; diller: **EN (başlangıç), TR, RU (açık karar, hedef platformlara göre yeniden değerlendirilecek, bkz. [20](20-open-decisions-and-risks.md))**. Metin kutuları RU/TR'nin ~%30 daha uzun metinlerine göre esnek tasarlanır.
- Sayı biçimi dile göre (EN 1,245 · TR/RU 1.245 / 1 245).
- Font: Latin Extended (ş ğ ı İ ç ö ü) **ve** Kiril destekli pixel/bitmap font zorunlu.

---

## 26. Mobile and Desktop Controls

### 26.1 Girdi eşlemesi

| Eylem | Masaüstü (mouse) | Mobil (touch) |
|---|---|---|
| Seç / etkileşim | Sol tık | Dokun |
| Kamera kaydır | Sol tık sürükle (boş alanda) veya kenar/klavye (WASD/oklar — opsiyonel) | Tek parmak sürükle |
| Zoom | Fare tekerleği (imlece doğru) | İki parmak pinch |
| Olta: fırlat | Basılı tut & bırak | Basılı tut & bırak |
| Olta: vur | Tık (her yerde) | Dokun (her yerde) |
| Bilgi / ipucu | Hover → 400 ms sonra tooltip **ve** uzun basma | Uzun basma (500 ms) |
| Panel kapat | ✕, panel dışına tık, Esc | ✕, panel dışına dokunma |
| Geri | Esc | (Tarayıcı geri tuşu yakalanmaz) |

### 26.2 Kurallar
- **Hover'a bağlı bilgi yok:** Hover'da görünen her bilgi uzun basmayla da erişilebilir.
- **Dokunma hedefi:** en az 44 × 44 CSS px; sanal çözünürlükte buton min. 24 × 24 px @ 640×360 (ölçekleme ≥ ×2 varsayımı ile). Alt çubuk butonları 32 × 32.
- **Sürükleme eşiği:** 8 px'den kısa hareket = dokunma (kamerayı kaydırırken yanlışlıkla bina seçmeyi önler).
- **Olta vuruşu** ekranın herhangi bir yerine dokunarak yapılır (hedef küçük nesneye isabet şartı yok).
- **Zoom seviyeleri:** 3 kademe (×1, ×1.5, ×2 sanal), tam sayıya yakın ölçek korunur (pixel art netliği). Pinch serbest ama bırakınca en yakın kademeye snap.
- Çoklu dokunuş: yalnızca pinch; üç parmak vb. yok.

### 26.3 Ekran yönü
- **Mobilde yalnızca yatay (P15, karar D-P15-18).** Dokunmatik cihaz dik tutulunca tam ekran "Cihazını yan çevir" kartı çıkar ve oyun durur; yan çevrilince devam eder. Masaüstü pencereleri engellenmez. **GamePix build'inde** aşağıdaki eski kural geçerlidir.
- **İki yön de desteklenir (P11.1, karar D-P11.1-03; artık yalnızca GamePix build'i).** "Cihazı çevirin" uyarısı **yoktur** ve oyun yön nedeniyle durmaz (GamePix kuralı: oyun her iki yönde oynanabilmeli). Ekran zorla döndürülmez.
- Düzen yatay için tasarlandı; dikeyde aynı responsive düzen kullanılır (HUD köşelere, joystick ve E butonu alt köşelere, paneller ekrana sığacak şekilde). Dar dikey ekranda saat/hava göstergesi üst sıraya sığmazsa görev izleyicinin altına iner. Dikeye özel yeni bir düzen tasarlanmadı.
- **Çok alçak ekran (yükseklik < 320 px, karar D-P15-19):** bütün oyun orantılı küçülür (en çok %20), böylece paneller ve düğmeler ekranın daha küçük bir kısmını kaplar. Kod ve test: `src/core/uiScale.ts`.
- **Alçak yatay ekran (yükseklik < 360 px; ör. araç çubukları açık Safari'de telefon, ~820×210).** Joystick (yarıçap 44) ve E butonu (yarıçap 40) alt köşelere iner; E butonu sağdaki sütunun (cüzdan, liman rozeti, Harita, Günlük) soluna geçer. Kod ve test: `src/ui/controlLayout.ts`. Oyun alanı çentik/kamera boşluğu ve ana ekran çubuğu altına girmez (`index.html`, `env(safe-area-inset-*)`).
- Doğrulama: tarayıcı emülasyonu (375×667 dahil); gerçek mobil cihaz testi henüz yapılmadı.

### 26.4 Tarayıcıya özgü
- Bağlam menüsü (sağ tık / uzun basma) oyun alanında engellenir.
- Sayfa kaydırma ve çift dokunma zoom'u CSS `touch-action: none` ile kapatılır.
- Sekme gizlendiğinde (`visibilitychange`) oyun ve ses duraklar, otomatik kayıt yapılır.
- **Tam ekran (karar D-P15-20).** Telefon ve tablette başlık ekranındaki ilk başlatma dokunuşu oyunu tam ekrana alır (oturumda bir kez; oyuncu çıkarsa geri zorlanmaz). Başlıkta dil düğmelerinin solunda ve oyun içinde Günlük düğmesinin altında küçük bir tam ekran düğmesi aç/kapa yapar. CrazyGames build'inde yoktur (oyun içi tam ekran düğmesi yasak); tarayıcı desteklemiyorsa (`allow="fullscreen"` vermeyen iframe) düğme gizlenir. **iPhone Safari** sayfa tam ekranına hiç izin vermez: yerel (Netlify) build'inde düğme kalır ve dokununca "Ana Ekrana Ekle" adımlarını anlatan bir kart açar; ana ekran simgesinden açılan oyun, durum çubuğu üstte kalacak şekilde tam ekrana yakın açılır (manifest + `apple-mobile-web-app-capable`, simge oyunun fener sprite'ından build sırasında üretilir, `src/platform/webApp.ts`). Ana ekran uygulamasının kaydı Safari'dekinden ayrıdır; kart bunu söyler. Yalnızca yatay build'lerde tam ekrandayken ekran yatay kilitlenmeye çalışılır. Kod: `src/core/fullscreen.ts`, `src/ui/FullscreenButton.ts`.
- **Açılış (splash) ekranı.** Başlıktan önce ~2 sn: başlığın alacakaranlık manzarası kararmış hâlde, ortada fener ve "LAST HARBOR"; dokunma, tık, Enter veya Space atlar. Doku üretimi ve yükleme ilerlemesi burada yapılır. Kod: `src/scenes/SplashScene.ts`, ortak çizim `src/scenes/titleBackdrop.ts`.
