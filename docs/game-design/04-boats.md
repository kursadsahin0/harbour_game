# 04 — Boat System

> GDD Bölüm 6 · Bağlı dokümanlar: [03 Fishing](03-fishing-and-fish.md), [05 Economy](05-economy.md), [07 Construction](07-harbor-construction.md), [08 Workers](08-workers-and-npcs.md)

---

## 6.1 Temel kavramlar

- **Tekne** limanın ana pasif gelir kaynağıdır. Her tekne bir **iskele yanaşma yeri (berth)** kaplar.
- Tekne çalışmak için **mürettebat** (Balıkçı çalışan) ister. Mürettebatı eksik tekne sefere çıkamaz.
- Tekne bir **bölgeye** atanır ve **Oto-Sefer** açıkken gün boyunca otomatik olarak tekrar tekrar sefere çıkar.
- Tekne sınıfları: **Balıkçı tekneleri** (MVP) ve **Kargo gemileri** (Faz 3, ticaret için; balık tutmaz).

## 6.2 Sefer (Trip) durum makinesi

```
 Docked(idle) ─[mürettebat ✓, saat<21:00, depo yeri ✓]→ Departing → Traveling → Fishing → Returning → Unloading → Docked
       ▲                                                                                     │
       └──────────── Oto-Sefer açıksa otomatik tekrar ◀──────────────────────────────────────┘
 Unloading: depo doluysa "Waiting for storage" durumunda bekler (görsel uyarı ikonu).
```

- **Sefer süresi** = gidiş + balıkçılık + dönüş (bölge ve tekneye göre tablodaki toplam). Görselde tekne sprite'ı haritanın kenarından çıkar ve geri döner; açık denizdeki kısım deniz haritası UI'ında ilerleme çubuğu olarak görünür.
- **Boşaltma** 5–8 sn sürer (iskelede hamallık animasyonu).
- **Yakalama**, sefer tamamlandığında hesaplanır (bkz. [03 §5.4](03-fishing-and-fish.md)). Böylece gece geçişinde anında tamamlanan seferler aynı sonucu verir.
- **Kural:** 21:00'dan sonra yeni sefer başlamaz. 22:00'de hâlâ denizde olan tekneler gece geçişinde anında döner ve boşaltır (depo yeri yoksa yük sabaha kadar teknede bekler).

## 6.3 Tekne tablosu

Zaman: 1 oyun günü = 300 sn sefer başlatma penceresi (06:00–21:00). Sefer sayısı = bu pencerede başlatılabilen sefer sayısı.

| Tekne (EN / TR) | Fiyat ₵ | Kilit | Kapasite | Mürettebat | Bölgeler | Sefer süresi | Boşaltma | Yakıt/sefer | Bakım/gün | Sefer/gün |
|---|---|---|---|---|---|---|---|---|---|---|
| Rowboat / Kayık | 350 | Sv. 1 | 12 | 1 | 1 | Z1: 75 sn | 5 sn | 0 | 5 | Z1: 4 |
| Motor Skiff / Motorbot | 1.800 | Sv. 3 | 24 | 1 | 1–2 | Z1: 55 sn · Z2: 90 sn | 5 sn | 8 | 15 | Z1: 6 · Z2: 4 |
| Trawler / Trol Teknesi | 7.500 | Sv. 4 | 70 | 2 | 1–3 | Z2: 100 sn · Z3: 150 sn | 8 sn | 25 | 40 | Z2: 3 · Z3: 2 |
| *Purse Seiner / Gırgır* (Faz 2) | 30.000 | Sv. 8 | 250 | 4 | 2–4 | Z3: 160 sn | 12 sn | 90 | 120 | Z3: 2 |
| *Factory Ship / Fabrika Gemisi* (Faz 3) | 150.000 | Sv. 14 | 800 | 8 | 3–5 | — | — | — | — | — |

### 6.3.1 Tekne başına günlük üretim (temel, yükseltmesiz, tam tezgâh fiyatıyla)

| Tekne @ bölge | Birim/gün | ₵/birim | Brüt ₵/gün | Yakıt+bakım | Mürettebat maaşı* | Net ₵/gün | Geri ödeme |
|---|---|---|---|---|---|---|---|
| Kayık @ Z1 | 48 | 5.55 | 266 | 5 | 30 | **231** | 1.5 gün |
| Motorbot @ Z1 | 144 | 5.55 | 799 | 63 | 30 | 706 | 2.5 gün |
| Motorbot @ Z2 | 96 | 16.1 | 1.546 | 47 | 30 | **1.469** | 1.2 gün (+600 lisans → 1.6) |
| Trol @ Z2 | 210 | 16.1 | 3.381 | 115 | 60 | **3.206** | 2.3 gün |

\* Acemi Balıkçı maaşı 30 ₵/gün (bkz. [08](08-workers-and-npcs.md)).

**Önemli:** Bu "teorik" değerler tezgâhın tüm balığı tam fiyatla sattığını varsayar. Gerçekte tezgâh kapasitesi ve talep doygunluğu nedeniyle fazlanın bir kısmı toptancıya %60'la gider. Gerçekçi net gelir tahmini [05 §7.8](05-economy.md) tablosundadır.

### 6.3.2 Tasarım gerekçesi
- **Kayık** ilk 10–15 dakikada alınabilmeli ve 1–2 günde kendini ödemelidir → oyuncuya pasif gelirin hazzını erken verir.
- **Motorbot** Bölge 2'nin kapısıdır; kendisi ucuzdur, ama lisans + depo + tezgâh yükseltmesi zorunlu kıldığı için **gerçek** maliyeti ~4.000–5.000 ₵'dir.
- **Trol** coin başına Motorbot'tan daha *az* verimlidir (3.206/7.500 < 1.469/1.800), ama **yanaşma yeri başına** 2× daha verimlidir. Yanaşma yeri (iskele) kıt olduğundan oyuncu "ucuz ve çok" ile "pahalı ve az yer kaplayan" arasında gerçek bir karar verir.

## 6.4 Tekne yükseltmeleri

Her tekne kendi yükseltmelerine sahiptir (3 seviye). Maliyetler teknenin fiyatına oranla tanımlanır, böylece her tekne sınıfı otomatik olarak ölçeklenir.

| Yükseltme | Etki / seviye | Sv.1 | Sv.2 | Sv.3 |
|---|---|---|---|---|
| Ambar (Hold) | Kapasite +%25 (doğrusal, aşağı yuvarlanır) | %30 | %60 | %100 |
| Motor / Kürek (Engine) | Sefer süresi −%12 (çarpımsal) | %30 | %60 | %100 |
| Ağ (Nets) | Uncommon+ ağırlık ×1.15 / ×1.30 / ×1.50 | %25 | %50 | %90 |

Örnek — Kayık (350 ₵): Ambar Sv.1 = 105 ₵ → kapasite 12→15 → +12 birim/gün ≈ +67 ₵/gün → geri ödeme 1.6 gün. Kürek Sv.1 = 105 ₵ → 75→66 sn → günde 4→5 sefer → +12 birim/gün.

**Kural:** Yükseltme geri ödeme süresi her zaman yeni tekne almaktan biraz daha uzun ya da eşit olmalı ki "yeni tekne mi, yükseltme mi?" kararı yanaşma yeri dolana kadar anlamlı olsun.

## 6.5 Tekne satışı
- Satış fiyatı = (tekne fiyatı + yapılan yükseltmeler) × %50.
- Atanmış balıkçılar boşa çıkar (kovulmaz).
- Tutorial'daki ilk Kayık satılamaz (soft-lock önleme: her zaman en az 1 tekne).

## 6.6 Yanaşma yeri (berth) ve iskele
- Başlangıç iskelesi: **2 yanaşma yeri**. İskele uzatmaları: +1 yer (500 / 1.500 / 4.000 ₵) → MVP'de en fazla **5 yer**.
- Faz 2: İkinci iskele (büyük tekneler için derin su yanaşması), Faz 3: Kargo rıhtımı.
- Ayrıntılar: [07 — Harbor Construction](07-harbor-construction.md).

## 6.7 Görsel ve etkileşim
- Haritada her tekne kendi yanaşma yerinde durur; sefere çıkarken limandan dalgalar bırakarak çıkar.
- Tekneye dokun → **Tekne Paneli:** durum, bölge seçimi, Oto-Sefer anahtarı, mürettebat, yükseltmeler, "Hemen Dön" (ödüllü reklam).
- Her tekne türü için gerekli sprite'lar: boş/yüklü, sağa/sola, dalga izi, (Motorbot+) egzoz dumanı.

## 6.8 Faz 2+ genişlemeleri
- **Tekne kondisyonu & tamir:** Sefer başına −%2 kondisyon, %50 altında süre +%20; Mekanik çalışan tamir eder.
- **Fırtına riski:** Fırtınada Z3+ seferleri iptal / küçük tekneler hasar alır.
- **Kaptan:** Teknelere kaptan atanması, bonus özellikler (trait).
- **Kargo gemileri:** bkz. [06 — Trading](06-trading.md).
