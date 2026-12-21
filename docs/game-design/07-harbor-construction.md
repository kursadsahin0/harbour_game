# 07 — Harbor Construction, Harbor Expansion & Building Types

> GDD Bölüm 9, 10 ve 19 · Bağlı dokümanlar: [05 Economy](05-economy.md), [10 Progression](10-quests-and-progression.md), [11 World](11-world-weather-time.md), [19 Art](19-art-direction.md)

---

## 9. Harbor Construction

### 9.1 Yerleşim modeli: Sabit arsalar (Build Plots)
Liman haritasında önceden tasarlanmış **arsalar** vardır. Her arsa belirli bina türlerini kabul eder (ör. kıyı arsası: depo/atölye; iskele arsası: tezgâh; kayalık: deniz feneri).

**Neden serbest grid yerleşimi değil?**
1. Detaylı pixel art'ta binalar zemine, iskeleye ve suya el ile "oturtulmuş" görünmelidir; serbest yerleşim bunu öldürür.
2. NPC yürüme yolları önceden tanımlanabilir → yol bulma (pathfinding) maliyeti ve hatası yok, düşük cihazlarda performans.
3. Mobilde sürükle-bırak yerleşim hatalı dokunuşlara açıktır.
4. Tek geliştirici için test yüzeyi küçülür.

(Faz 2+'da yalnızca **dekorasyon** için serbest yerleşim açık karar olarak bırakılmıştır.)

### 9.2 İnşaat akışı
1. Boş arsaya dokun → **İnşaat Paneli**: arsaya uygun binalar, maliyet, kilit seviyesi, etki önizlemesi.
2. "İnşa et" → coin düşülür → **inşaat süresi** başlar (iskele/iskele üstü işler; sprite: iskele kafesi + çalışan animasyonu).
3. Tamamlanınca: bina sprite'ı + toz/parıltı efekti + itibar (+1 ★ / 20 ₵) + varsa görev ilerlemesi.

**İnşaat süreleri (MVP):** Sv. 1 binalar 10 sn, Sv. 2 yükseltmeler 30 sn, Sv. 3 ve Deniz Feneri 60 sn (gerçek zaman, gece geçişinde anında tamamlanır). Gerekçe: anlık inşaat "kazanılmış" hissettirmez, uzun bekleme ise web oturumunda sıkar. Ödüllü reklamla anında bitirme yok (süreler zaten kısa).

Aynı anda **1 inşaat** (MVP). Faz 2: İnşaat ekibi yükseltmesiyle 2.

### 9.3 Restorasyon kavramı
MVP'deki birçok bina "harap" halde başlar (kırık tezgâh, çökmüş fener). Harap → onarılmış geçişi oyunun görsel vaadidir. Her harap bina için **iki sprite durumu** zorunludur.

---

## 19. Building Types

### 19.1 MVP binaları

| Bina | Arsa | Kilit | Sv.1 | Sv.2 | Sv.3 | Etki | Bakım/gün (Sv.1/2/3) |
|---|---|---|---|---|---|---|---|
| **Eski İskele** (Old Pier) | Hazır | — | 2 yanaşma | Uzatma 1: 500 ₵ (Sv.2) · Uzatma 2: 1.500 ₵ (Sv.3) · Uzatma 3: 4.000 ₵ (Sv.4) | | +1 yanaşma yeri / uzatma (max 5) | 0 |
| **İskele Barakası** (Dock Shed) | Hazır | — | 60 birim depo | — | — | Başlangıç deposu | 0 |
| **Liman Ofisi** (Harbor Office) | Hazır | — | Çalışan işe alma, Günlük Rapor, görevler | Faz 2 | | Yönetim merkezi (Tobias'ın evi) | 0 |
| **Balık Tezgâhı** (Fish Stall) | İskele başı | Sv.1 | Onarım 150 ₵ | 1.200 ₵ (Sv.3) | 4.000 ₵ (Sv.4) | 80 / 135 / 215 birim/gün | 0 / 10 / 20 |
| **Depo** (Warehouse) | Kıyı | Sv.2 | 800 ₵ | 2.500 ₵ (Sv.3) | 7.000 ₵ (Sv.4) | +150 / +400 / +900 birim (toplam) | 10 / 20 / 40 |
| **İlan Panosu** (Notice Board) | Meydan | Sv.3 | Ücretsiz (görev) | — | — | Sipariş Panosu ([06](06-trading.md)) | 0 |
| **Ağ Atölyesi** (Net Workshop) | Kıyı | Sv.4 | 1.500 ₵ | Faz 2 | | Tekne **Ağ** yükseltmelerini açar | 15 |
| **Deniz Feneri** (Lighthouse) | Kayalık | Sv.4 | Restorasyon 10.000 ₵ | Faz 2: gece balıkçılığı | | Nadirlik ×1.10, +300 ★ görev, **MVP finali** | 30 |

Toplam depo: Baraka 60 + Depo (150 / 400 / 900) → **60 / 210 / 460 / 960 birim**.

**Maliyet gerekçeleri:**
- Tezgâh Sv.2 (1.200) ≈ Motorbot'la gelen günlük net artışın ~1 katı → Motorbot alan oyuncu bir gün içinde tezgâh darboğazını çözebilir.
- Depo Sv.1 (800) ≈ 2 Kayıklı oyuncunun ~1.3 günlük neti; depo olmadan 2 Kayık + olta stoku 60 birimi gün ortasında doldurur.
- Seviye çarpanları ×2.5–3.5 (G7).
- Deniz Feneri gelir üretmez; **anlam** üretir (hikâye, görsel dönüşüm, kalıcı bonus). Fiyatı, o anki günlük netin ~2 katıdır (Trol sonrası ~4.800 ₵/gün) → 2–3 günlük son hedef.

### 19.2 Faz 2 binaları (İşletme evresi, Sv. 6–12)

| Bina | İşlev | Bağlandığı sistem |
|---|---|---|
| **Balık Pazarı** (Fish Market) | 3 tezgâh yuvası, 400–650 birim/gün, müşteri yoğunluğu | Ekonomi, NPC |
| **Buzhane** (Ice House) | Tazelik kaybını yavaşlatır | Envanter (tazelik) |
| **Tütsühane** (Smokehouse) | 2 common balık → 1 tütsülenmiş (2.6× tek balık değeri, bozulmaz) | İşleme, Ticaret |
| **Konserve Fabrikası** (Cannery) | Toplu işleme, yüksek kapasite | İşleme, Ticaret |
| **Balık Yağı Presi** (Oil Press) | Satılamayan fazlayı ürüne çevirir | Talep doygunluğu |
| **Tersane** (Boatyard) | Tekne tamiri, Gırgır satın alma | Tekne kondisyonu |
| **İkinci İskele** (Deep Pier) | Büyük tekneler için 4 yanaşma | Tekne |
| **İşçi Lojmanı** (Workers' Lodge) | Çalışan limiti | Çalışan |
| **Meyhane** (Tavern) | Moral, özel aday çalışanlar | Çalışan, NPC |
| **Yakıt Deposu** (Fuel Depot) | Yakıt −%25 | Ekonomi |
| **Akvaryum / Müze** | Efsanevi balık sergisi, turist geliri | Balık ansiklopedisi |

### 19.3 Faz 3 binaları (Ticaret evresi, Sv. 13–20)
Kargo Rıhtımı, Gümrük Binası, Ticaret Ofisi (rotalar), Konteyner Vinci, Kuru Havuz, Liman Kulesi (otomasyon/yönetici).

### 19.4 Dekorasyon (Faz 2)
Fener direkleri, banklar, çiçek saksıları, bayraklar. Küçük günlük itibar (+1–5 ★/gün), tamamen kozmetik + IAP kozmetik paketleriyle uyumlu.

---

## 10. Harbor Expansion

Genişleme **üç eksende** olur:

### 10.1 Yerinde büyüme (MVP)
Aynı harita üzerinde: harap binaları onarmak, arsaları doldurmak, iskeleyi uzatmak. MVP haritası ~3 ekran genişliğinde tek bir liman alanıdır (bkz. [11](11-world-weather-time.md)).

### 10.2 Liman bölgeleri açma (Faz 2)
Harita kenarlarındaki kilitli alanlar (sis/çit ile gösterilir) **arazi satın alma** ile açılır:

| Bölge | Kilit | Maliyet (taslak) | İçerik |
|---|---|---|---|
| Doğu Kıyısı (East Shore) | Sv. 6 | 25.000 ₵ | Balık Pazarı, Buzhane, Tütsühane arsaları |
| Derin Su Rıhtımı (Deep Water Quay) | Sv. 9 | 80.000 ₵ | İkinci İskele, Tersane |
| Sanayi Burnu (Industrial Point) | Sv. 13 | 300.000 ₵ | Konserve, Kargo Rıhtımı, Vinç |

Her yeni alan haritayı genişletir ve kamera sınırlarını büyütür. Teknik olarak her alan ayrı bir tilemap chunk'ıdır (yalnızca görünürse çizilir).

### 10.3 Deniz bölgeleri ve dünya (MVP: kısmi)
Balıkçılık bölgeleri (Z1–Z5) ve Faz 3'te ticaret limanları deniz haritasında açılır. Bkz. [11 — Map and World Design](11-world-weather-time.md).

### 10.4 Genişleme kuralları
- Her genişleme yeni **arsa** + yeni **darboğaz** getirir (ör. yeni alan → daha fazla bina → daha fazla bakım ve çalışan).
- Genişlemeler Liman Seviyesi ile kilitlidir; para tek başına yetmez (oyuncunun mekanikleri sindirmesini garanti eder).
