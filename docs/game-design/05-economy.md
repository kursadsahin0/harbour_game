# 05 — Economy System & Resource Management

> GDD Bölüm 7 ve 20 · Bağlı dokümanlar: [03 Fish](03-fishing-and-fish.md), [04 Boats](04-boats.md), [07 Construction](07-harbor-construction.md), [08 Workers](08-workers-and-npcs.md), [10 Progression](10-quests-and-progression.md)
>
> Bu dokümandaki tüm sayılar **ilk denge değerleridir (tuning v0.1)**. Kodda tek bir veri dosyasında (`src/data/balance.ts` vb.) tutulacak ve otomatik ekonomi simülasyon testleriyle (bkz. [18](18-acceptance-criteria.md)) doğrulanacaktır.

---

## 7. Economy System

### 7.1 Para birimleri ve değer kaynakları

| Kaynak | Simge | Kazanım | Harcama | MVP |
|---|---|---|---|---|
| Coin | ₵ | Satış, siparişler, görevler | Her şey | ✅ |
| İtibar (Reputation) | ★ | Tezgâh satışı, sipariş, görev, inşaat | **Harcanmaz** — Liman Seviyesi belirler | ✅ |
| Balık | — | Olta, tekne | Satış, sipariş, (Faz 2) işleme | ✅ |
| İşlenmiş ürün | — | İşleme binaları | Satış, ticaret | ❌ Faz 2 |
| Premium (ör. İnci) | — | IAP / nadir ödül | Kozmetik / hız | ❌ Açık karar |

### 7.2 Fiyat formülü (tek kaynak)

```
satışFiyatı = tabanFiyat(tür) × kanalÇarpanı × talepÇarpanı(tür, bugünSatılan) × olayÇarpanı
```

| Kanal | Kanal çarpanı | Kapasite | İtibar | Not |
|---|---|---|---|---|
| Balık Tezgâhı | 1.00 | Sınırlı (birim/gün) | 1 ★ / 10 ₵ | Satıcı çalışan gerekir |
| Toptancı (Wholesaler) | 0.60 | Sınırsız, anında | 0 | Her zaman açık (soft-lock önleyici) |
| Sipariş Panosu | 1.20–1.50 | Sözleşme başına | 1 ★ / 5 ₵ | Liman Sv. 3 |
| (Faz 3) Diğer limanlar | 0.7–1.6 (liman talep endeksi) | Kargo kapasitesi | Liman itibarı | Ticaret rotaları |

**Talep çarpanı (yalnızca tezgâh):** Her türün günlük talebi `D` (nadirliğe göre: Common 40, Uncommon 25, Rare 10, Epic 3, Legendary 1).
- Bugün satılan ≤ D → çarpan **1.00**
- D < satılan ≤ 2D → doğrusal olarak 1.00 → 0.60
- satılan > 2D → **0.60** (toptancı fiyatıyla eşit; tezgâh asla toptancıdan kötü değildir)
- Talep her sabah 06:00'da sıfırlanır.

**Gerekçe:** Tek türe yığılmayı cezalandırır, çeşitliliği (yeni bölgeler, ağ yükseltmeleri) ödüllendirir; ama oyuncuyu asla zarara sokmaz.

**Olay çarpanı:**
- **Günün Balığı:** Her sabah açılmış bölgelerden rastgele bir Common/Uncommon tür seçilir → o gün tezgâhta ×1.30 ve D ×2. MVP ✅
- (Faz 2) Festival günleri, kıtlık olayları.

### 7.3 Tezgâh satış kapasitesi (üretim–satış darboğazı)

NPC müşteriler tezgâha gelir, stoktaki türlerden (kalan talebe göre ağırlıklı) 1–4 birim alır.

| Tezgâh seviyesi | Müşteri aralığı (ort.) | Birim/müşteri (ort.) | Kapasite (birim/gün)* | Bakım/gün |
|---|---|---|---|---|
| Sv. 1 | 8.0 sn | 2.0 | **80** | 0 |
| Sv. 2 | 6.0 sn | 2.5 | **135** | 10 |
| Sv. 3 | 4.5 sn | 3.0 | **215** | 20 |
| (Faz 2) Balık Pazarı | 3 tezgâh × Sv. | — | 400–650 | 60 |

\* Gün boyu açık kalma süresi 06:00–22:00 = 320 sn. Satıcı seviyesi her seviye için (+%10 kapasite, +%2 fiyat).

Tezgâh stoğu **depodan otomatik** beslenir. Oyuncu isterse türleri "tezgâhta satma" olarak işaretleyebilir (siparişler için saklamak amacıyla).

### 7.4 Başlangıç sermayesi
**150 ₵.** Gerekçe: Tezgâh tamiri 150 ₵'dir; oyuncu ilk iki tutorial görevinden (+50 ₵) sonra tamiri yapıp ~50 ₵ ile kalır. Böylece ilk harcama kararı **zorlamasız** ama hemen gelir ve ilk dakikalardan "yatırım yaptım" hissi oluşur. Daha yüksek bir sermaye olta aşamasını gereksiz kılar; daha düşüğü ilk 5 dakikayı angaryaya çevirir.

### 7.5 Giderler

| Gider | Ne zaman | Değer | Amaç |
|---|---|---|---|
| Çalışan maaşı | Gece geçişi | 25–120 ₵/gün/çalışan ([08](08-workers-and-npcs.md)) | Ana sabit gider; büyümeyi "boş tekne/çalışan" israfına karşı duyarlı yapar |
| İşe alma ücreti | Anında | 2 × günlük maaş | Sürekli kovup almayı engeller |
| Tekne bakımı | Gece geçişi | 5 / 15 / 40 ₵ (Kayık / Motorbot / Trol) | Atıl tekneyi maliyetli yapar |
| Yakıt | Her sefer başında | 0 / 8 / 25 ₵ | Bölge seçimine maliyet bilinci katar |
| Bina bakımı | Gece geçişi | 0–40 ₵ ([07](07-harbor-construction.md)) | Gereksiz inşaatı caydırır |
| Bölge lisansı | Bir kerelik | Bölge 2: 600 ₵ | Bölge 2'ye geçişi bir "karar"a dönüştürür |

**Gider oranı hedefi:** Günlük giderler brüt gelirin **%10–25**'i. Altı → giderler anlamsız; üstü → oyuncu cezalandırıldığını hisseder.

### 7.6 Borç ve iflas yok kuralı
- Gece giderleri kasadan düşülür. Kasa yetmezse eksik kısım **Borç** olarak kaydedilir.
- Borç varken: yeni inşaat ve satın alma yapılamaz; gelen her gelirin %50'si önce borca gider. Çalışanlar çalışmaya devam eder.
- Oyuncu **hiçbir zaman** oyunu kaybetmez. Olta + toptancı her zaman gelir sağlar; ilk Kayık satılamaz.
- Gece raporunda giderler gelirden fazlaysa uyarı: "Bu gidişle borca gireceksin — boştaki tekne/çalışanları kontrol et."

### 7.7 Denge kuralları (sayıların gerekçesi)

| Kural | Hedef | Neden |
|---|---|---|
| G1 Geri ödeme süresi | Erken oyun 1–2 gün · orta 2–4 gün · geç 4–7 gün | Erken hızlı ödül, sonra derinleşen yatırım |
| G2 Sonraki büyük hedefin maliyeti | O anki günlük net gelirin **3–6 katı** | Her büyük hedef 2–5 oturum arası birikim gerektirir; ne anında ne bıktırıcı |
| G3 Bölge birim değeri | Her yeni bölge ~×3 (Z1 5.5 → Z2 16.1 → Z3 23.1*) | Yeni bölge açmak açıkça hissedilir |
| G4 Gider oranı | Brütün %10–25'i | Bkz. 7.5 |
| G5 Darboğaz rotasyonu | Her yatırım bir sonraki darboğazı ortaya çıkarır | iskele → depo → tezgâh → bölge → iskele... |
| G6 Reklamsız denge | Tüm ilerleme hedefleri reklamsız ulaşılabilir; reklamlar ≤ ~%20 hızlandırır | Oyuncu güveni, [15](15-monetization.md) |
| G7 Maliyet büyümesi | Bina seviyeleri ×2.5–3.5, tekne sınıfları ×4–5 | Gelirin üstel büyümesini dengeler |

\* Bölge 3'te artış bilinçli olarak düşük; büyüme kaynağı işleme ve ticarete kayar (Faz 2–3).

### 7.8 Örnek ekonomik ilerleme (ortalama oyuncu simülasyonu, MVP)

Varsayımlar: oyuncu ilk günlerde zamanının ~%50'sinde olta kullanır, sonra azalır; reklam izlemez; tezgâh fazlası toptancıya gider. Değerler **±%20** hedef aralığıdır.

| Gün | Ana olay | Brüt gelir ₵ | Gider ₵ | Net ₵ | Harcama ₵ | Gün sonu kasa ₵ | İtibar ★ | Liman Sv. |
|---|---|---|---|---|---|---|---|---|
| 1 | Tutorial, tezgâh tamiri | 260 (110 satış + 150 görev) | 25 | 235 | 150 | 235 | ~70 | 1 |
| 2 | **İlk Kayık** (14:00) | 383 | 60 | 323 | 350 | 208 | ~150 | 1 |
| 3 | 3 sefer görevi | 496 | 60 | 436 | — | 644 | ~230 | **2** |
| 4 | 2. Kayık + balıkçı | 720 | 95 | 625 | 410 | 859 | ~330 | 2 |
| 5 | Depo Sv. 1 | 920 | 105 | 815 | 800 | 874 | ~470 | 2 |
| 6 | **Bölge 2 lisansı** | 720 | 105 | 615 | 600 | 889 | ~620 | **3** |
| 7 | İskele uzatma 1 | 770 | 105 | 665 | 500 | 1.054 | ~720 | 3 |
| 8 | Birikim | 770 | 105 | 665 | — | 1.719 | ~800 | 3 |
| 9 | **Motorbot** + balıkçı | 1.540 | 190 | 1.350 | 1.860 | 1.209 | ~950 | 3 |
| 10 | Tezgâh Sv. 2 | 1.850 | 200 | 1.650 | 1.200 | 1.659 | ~1.150 | 3 |
| 11 | İlk siparişler | 1.950 | 200 | 1.750 | — | 3.409 | ~1.350 | 3 |
| 12 | Depo Sv. 2 | 1.950 | 220 | 1.730 | 2.500 | 2.639 | ~1.600 | **4** |
| 13 | İskele uzatma 2 | 1.950 | 200 | 1.750 | 1.500 | 2.889 | ~1.800 | 4 |
| 14 | 2. Motorbot | 3.090 | 280 | 2.810 | 1.860 | 3.839 | ~2.050 | 4 |
| 15 | Ağ Atölyesi | 3.100 | 300 | 2.800 | 1.500 | 5.139 | ~2.350 | 4 |
| 16 | Birikim | 3.100 | 300 | 2.800 | — | 7.939 | ~2.600 | 4 |
| 17 | **Trol** (1 Kayık satılır +175) | 4.970 | 480 | 4.490 | 7.445 | 4.984 | ~2.850 | 4 |
| 18 | Tezgâh Sv. 3 | 5.300 | 500 | 4.800 | 4.000 | 5.784 | ~3.150 | 4 |
| 19 | Birikim | 5.300 | 500 | 4.800 | — | 10.584 | ~3.400 | 4 |
| 20 | **Deniz Feneri restorasyonu** → MVP finali | — | — | — | 10.000 | ~580 | ≥3.500 (+500 inşaat, +300 görev) | **5** |

**Okuma notları:**
- MVP finali ortalama oyuncu için **~20 oyun günü ≈ 115 dakika**; optimal oyuncu ~14 gün (~80 dk). Hedef aralık: **80–130 dk**.
- Gün 17'deki satır G5 kuralını gösterir: iskele dolu olduğu için oyuncu Trol için Kayık satmak ile iskele uzatma 3 (4.000 ₵) arasında karar verir.
- Gün 9 ve 17'de net gelir sıçrar, ardından tezgâh darboğazı (toptancıya kaçan fazla) yeni yatırım ihtiyacı yaratır.

### 7.9 Para musluğu / gideri (faucet & sink) özeti

| Musluk (giriş) | Payı (MVP orta oyun, tahmini) | Gider (çıkış) | Payı |
|---|---|---|---|
| Tezgâh satışı | %55–65 | İnşaat / tekne / yükseltme | %75–85 |
| Toptancı | %20–30 | Maaşlar | %8–12 |
| Siparişler | %5–10 | Bakım + yakıt | %4–8 |
| Görevler | %5–10 (erken oyunda %30+) | Lisans / işe alma | %2–4 |

Uzun vadeli enflasyon kontrolü (Faz 2+): artan maaş seviyeleri, işleme hammadde maliyeti, gemi kondisyon/tamir, liman vergisi (Sv. 10+), prestij (ör. "Liman Yenileme") gibi gelecekteki sistemler açık karar olarak bırakılmıştır.

---

## 20. Resource Management

Oyuncunun yönettiği **kısıtlar**; her biri belirli bir yatırımla gevşetilir ve bir sonraki kısıta zemin hazırlar (G5).

| Kısıt | Ölçü | Gevşeten | Dolunca ne olur | UI geri bildirimi |
|---|---|---|---|---|
| Coin | ₵ | Satış | Satın alma yapılamaz | Buton gri + eksik tutar |
| Yanaşma yeri | Tekne sayısı | İskele uzatma | Yeni tekne alınamaz | "İskele dolu" etiketi |
| Depo | Birim | Depo seviyeleri | Tekneler boşaltamaz, bekler | Depo çubuğu kırmızı, tekne üstünde 📦 ikonu |
| Tezgâh kapasitesi | Birim/gün | Tezgâh seviyesi, satıcı seviyesi | Fazla stok depoda kalır | Günlük raporda "Satılamayan: X" |
| Talep | Birim/tür/gün | Çeşitlilik, Günün Balığı | Fiyat düşer (min %60) | Fiyat etiketinde ↓ ok |
| Mürettebat | Balıkçı sayısı | İşe alma | Tekne sefere çıkamaz | Tekne üstünde 👤✖ |
| Zaman | Gün içi süre | Motor yükseltme | 21:00 sonrası sefer yok | Saat göstergesi turuncu |
| (Faz 2) Tazelik | % | Buzhane, işleme | Değer kaybı | Balık ikonunda saat |
| (Faz 2) Konut | Çalışan sayısı limiti | İşçi Lojmanı | İşe alma kapalı | — |
| (Faz 3) Kargo | Birim | Kargo gemisi | Ticaret limiti | — |

**Tasarım ilkesi:** Herhangi bir anda oyuncunun **en fazla 1–2 aktif darboğazı** olmalı ve Günlük Rapor en kritik olanı önermeli ("Tezgâhın 64 birim satamadı — Tezgâh Sv. 2'yi düşün").
