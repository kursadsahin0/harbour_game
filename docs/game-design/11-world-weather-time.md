# 11 — Map and World Design, Weather and Day/Night Cycle

> GDD Bölüm 18 ve 21 · Bağlı dokümanlar: [02 Core Loop](02-core-loop-and-mechanics.md), [03 Fishing](03-fishing-and-fish.md), [07 Construction](07-harbor-construction.md), [19 Art](19-art-direction.md)

---

## 18. Map and World Design

### 18.1 Dünya: Gri Kıyı (The Gray Coast)
Ilıman, hafif kuzeyli bir kıyı: kayalık burunlar, çam ağaçları, ahşap evler, gri-mavi deniz, sabah sisleri. Akdeniz parlaklığı ile Kuzey Atlantik melankolisi arasında. Bu kimlik, palet ve atmosfer için referanstır (bkz. [19](19-art-direction.md)).

### 18.2 İki harita katmanı

| Katman | Görünüm | İçerik | MVP |
|---|---|---|---|
| **Liman Haritası** (ana sahne) | 3/4 top-down, kaydırılabilir/zoom | İskele, binalar, tekneler, NPC'ler, su | ✅ |
| **Deniz Haritası** (UI katmanı) | Stilize eski deniz haritası (parşömen) | Balıkçılık bölgeleri, seferdeki tekneler, (Faz 3) limanlar ve rotalar | ✅ (Z1–Z2 + kilitli Z3) |

**Gerekçe:** Teknelerin açık denizdeki yolculuğunu gerçek zamanlı haritada çizmek performans ve sanat maliyeti açısından pahalıdır. Liman haritası "yaşam alanı", deniz haritası "strateji katmanı"dır.

**P13 açık dünya notu** (ayrıntı ve karar kayıtları: [`docs/plans/P13.0-acik-dunya-plani.md`](../plans/P13.0-acik-dunya-plani.md) §6, §13): filo seferleri yukarıdaki gibi UI katmanında kalır. Oyuncunun **kaptan teknesi** ise sürekli dünyada gerçek zamanlı seyreder (D-P13-01).
- **Bölge erişimi** = liman seviyesi + tekne sınıfı; lisans yalnızca balık tutma hakkıdır (D-P13-12).
- **Bölge seyahati** (D-P13-09): deniz haritasından seçilen erişilebilir bölgeye mevcut kaptan teknesiyle, güvenli rota ve otomatik pilotla, görünür bir yolculuk yapılır. Işınlama veya anında hızlı seyahat yoktur. Erişim kontrolü elle seyirde ve harita seyahatinde aynıdır.
- **Şartların kaybı** (D-P13-19): kaptan bulunduğu bölgenin şartlarını kaybederse bölgeden ayrılabilir, şartlar yeniden karşılanmadan geri giremez; kayıt/yükleme sonrasında da aynıdır; 22:00'de D-P13-08 uygulanır (tekne son yanaştığı limana döner, oyuncu karaya iner).
- **Harita açıkken saat** (D-P13-18): oyun saati işler, yalnızca oyuncu ve tekne hareketi durur ([12 §22.1](12-ui-ux-and-controls.md)).

### 18.3 MVP Liman Haritası düzeni

Boyut: **~1.920 × 1.080 dünya pikseli** (16 px tile → 120 × 68 tile), varsayılan zoom'da ekran ~640 × 360 dünya pikseli gösterir → harita ~3 × 3 ekran.

```
 ┌──────────────────────────────────────────────────────────────┐
 │  çam ormanı / tepe            köy evleri (dekor)   [Kilitli: │
 │                                                    Doğu Kıyısı]
 │   Liman Ofisi ●     Meydan ● İlan Panosu      ┌─ Depo arsası │
 │   (Tobias'ın evi)    kuyu, fıçılar            │              │
 │  ────── kıyı yolu ──────────────────────────── Ağ Atölyesi   │
 │   İskele Barakası   Balık Tezgâhı (iskele başı)   arsası     │
 │  ═══════ ESKİ İSKELE ═══════╗ (uzatmalar →)                 │
 │   ~~  ~ yanaşma 1  yanaşma 2 ║ yan.3 yan.4 yan.5  ~~   ~~    │
 │ ~~~  ~~~   olta noktası ◎    ║  ~~~   ~~~  ~~~  ~~~   ▲ Kayalık│
 │ ~~~ ~~~  ~~~ (balık sürüsü alanı) ~~~  ~~~  ~~~   Deniz Feneri│
 │ ~~~ ~~~ ~~~ ~~~ ~~~ ~~~ ~~~ açık deniz → (tekne çıkışı) ~~~~  │
 └──────────────────────────────────────────────────────────────┘
```

- Kara: üst ~%45, deniz: alt ~%55 (su animasyonu ekranın büyük kısmında görünür → atmosfer).
- Tekneler haritanın sağ alt köşesinden çıkar/girer.
- Kamera sınırları harita dışına taşmayı engeller. Başlangıç kamerası: iskele + tezgâh + Tobias.

### 18.4 Deniz bölgeleri (Fishing Zones)

| Bölge | Ad | Kilit | Erişen tekne | Özel | Faz |
|---|---|---|---|---|---|
| Z1 | Liman Sığlığı (Harbor Shallows) | Sv.1 | Olta, Kayık, Motorbot | Balık sürüsü olayları | MVP |
| Z2 | Kıyı Resifi (Coastal Reef) | Sv.3 + 600 ₵ lisans | Motorbot, Trol | Epic: Ay Pullu Mercan | MVP |
| Z3 | Açık Deniz (Open Sea) | Sv.5 + lisans | Trol+ | Fırtınada kapanır | Faz 2 |
| Z4 | Derin Hendek (Deep Trench) | Sv.8 | Gırgır+ | Gece bonusu | Faz 2 |
| Z5 | Kuzey Buz Suları (Northern Ice) | Sv.11 | Gırgır+ | Soğuk sezon | Faz 2–3 |

### 18.5 Ticaret haritası (Faz 3)
Deniz haritası genişler; Saltmere, Ironbay, Coralis, Frostholm limanları ([06 §8.2](06-trading.md)). Kargo gemileri rota çizgisi üzerinde ilerleyen simgelerle gösterilir.

---

## 21. Weather and Day/Night Cycle

### 21.1 Gün döngüsü
Zamanlama [02 §3.2](02-core-loop-and-mechanics.md)'de tanımlıdır (1 oyun saati = 20 sn; 06:00–22:00 oynanır; gece geçişi ~20 sn + rapor).

| Dilim | Saat | Görsel | Kural etkisi |
|---|---|---|---|
| Şafak | 06:00–08:00 | Pembe-turuncu tint, sis katmanı | — |
| Gündüz | 08:00–17:00 | Nötr, tam renk | — |
| Gün batımı | 17:00–20:00 | Turuncu-mor tint, uzun gölge hissi | — |
| Alacakaranlık | 20:00–22:00 | Mavi tint, fenerler ve pencereler yanar | 21:00 sonrası sefer başlamaz |
| Gece (geçiş) | 22:00–06:00 | Koyu lacivert, yıldızlar, (restore edildiyse) fener ışık hüzmesi | Simülasyon hızlandırılır, rapor |

**Teknik:** Renk değişimi tam ekran **tint/overlay** katmanı + önceden çizilmiş ışık sprite'ları (pencere, fener) ile yapılır; gerçek zamanlı ışıklandırma/shader **gerekmez** (Canvas renderer uyumlu, düşük cihaz dostu). WebGL varsa isteğe bağlı hafif renk matrisi.

### 21.2 Hava durumu (MVP)

| Hava | Olasılık (gün başına) | Görsel | Etki |
|---|---|---|---|
| Açık | %55 | Parlak su, martılar | — |
| Bulutlu | %25 | Bulut gölgeleri kayar, soluk palet | — |
| Yağmur | %20 | Yağmur partikülleri, su halkaları, ıslak zemin tint | Nadirlik ×1.10; **Yaşlı Boz** (efsanevi) yalnızca yağmurda; tezgâh müşteri aralığı +%15 (daha az müşteri) |

- Hava sabah belirlenir ve gün boyu sürer (MVP). HUD'da ikon + sabah raporunda "Yarın: tahmin" (Faz 2).
- Yağmurun hem artısı (nadirlik) hem eksisi (müşteri) olması bilinçlidir → "Bugün olta günü" kararı.

### 21.3 Hava durumu (Faz 2)
| Hava | Etki |
|---|---|
| Sis | Sefer süresi +%15; deniz feneri restore edildiyse etkisiz |
| Fırtına | Z3+ seferleri iptal, küçük tekneler limanda kalır, Fırtına Vatozu (efsanevi) |
| Sıcak dalga | Tazelik kaybı ×1.5, Common talep +%20 |
| Mevsimler | 4 mevsim × 7 gün; mevsimsel türler (ör. Palamut sonbaharda ×2) |

### 21.4 Sistem bağlantıları
- **Zaman** = ekonominin saatidir: maaş/bakım, talep sıfırlama, günlük görev yenileme, aday havuzu, kayıt.
- **Hava** = balık tablosuna çarpan + tezgâh müşteri aralığı. Başka hiçbir sisteme dokunmaz (çelişki önleme).
- **Deniz Feneri** = gece görseli + (Faz 2) gece balıkçılığı + sis etkisini kaldırma.
