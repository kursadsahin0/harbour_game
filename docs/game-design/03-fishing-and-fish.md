# 03 — Fishing System & Fish Types and Rarity

> GDD Bölüm 5 ve 13 · Bağlı dokümanlar: [04 Boats](04-boats.md), [05 Economy](05-economy.md), [11 World](11-world-weather-time.md)

---

## 5. Fishing System

Balıkçılığın iki kaynağı vardır ve **ikisi de aynı bölge balık tablosundan** çeker:

| | Olta (aktif) | Tekne (pasif) |
|---|---|---|
| Kim yapar | Oyuncu | Balıkçı çalışan + tekne |
| Nerede | İskele ucu (Bölge 1: Liman Sığlığı) | Teknenin izinli olduğu bölgeler |
| Hız | ~7 sn/atış, tek balık | Sefer başına 12–70 birim |
| Özel | Perfect vuruş → nadirlik bonusu; Efsanevi balıklar yalnızca oltayla | Otomatik, oyuncu başka işle uğraşırken çalışır |
| Erken oyun rolü | Ana gelir | — |
| Geç oyun rolü | Nadir/efsanevi avı, günlük görevler, olaylar | Ana gelir |

### 5.1 Olta mini oyunu (MVP)

Tek parmakla, 3 adımlı, mobil dostu:

1. **Fırlat (Cast):** İskele ucundaki oltaya dokun ve basılı tut → güç çubuğu dolup boşalır → bırak. Mesafe yalnızca görseldir + "sürü" olayına isabet için kullanılır (bkz. 5.3). Süre: ~1 sn.
2. **Bekle (Wait):** Şamandıra suda sallanır. Bekleme süresi rastgele **2.0–5.0 sn** (olta seviyesiyle kısalır). Bu sırada küçük "sahte vuruş" kıpırdamaları olur (yanıltma, stres değil).
3. **Vur (Hook):** Şamandıra aniden batar + "!" simgesi + ses. Oyuncunun ekrana dokunma penceresi:
   - **Perfect:** ilk 0.30 sn → balık yakalanır, Uncommon+ ağırlıkları ×1.5
   - **Good:** 0.30–0.90 sn → balık yakalanır
   - **Miss:** pencere dışı veya erken dokunma → balık kaçar
4. **Çek (Reel):** 1.5 sn otomatik çekme animasyonu, balık sprite'ı + nadirlik efekti ile "yakalama kartı" gösterilir.

**Toplam çevrim ≈ 7 sn**, ortalama başarı ≈ %80 (Perfect ≈ %30, Good ≈ %50, Miss ≈ %20 – playtest ile doğrulanacak).

**Gerekçe:** Mobil web'de sürükleme/çoklu dokunuş gerektiren mekanikler hatalı algılanır; tek dokunuşlu zamanlama hem mouse hem touch'ta eşit hissettirir.

### 5.2 Olta seviyeleri

| Olta | Maliyet | Kilit | Bekleme süresi | Good penceresi | Ek etki |
|---|---|---|---|---|---|
| Bambu Olta | Başlangıç | — | 2.0–5.0 sn | 0.30–0.90 | — |
| Fiberglas Olta | 250 ₵ | Liman Sv. 2 | 1.6–4.0 sn | 0.30–1.05 | — |
| Karbon Olta | 1.200 ₵ | Liman Sv. 4 | 1.3–3.2 sn | 0.30–1.20 | Rare+ ağırlık ×1.2 |
| (Faz 2) Usta Olta | 6.000 ₵ | Liman Sv. 8 | 1.0–2.6 sn | 0.25–1.30 | Efsanevi şansı ×2 |

### 5.3 Aktif oyunu geç oyunda da değerli tutan öğeler
- **Balık sürüsü (Fish Shoal) olayı:** Gündüz rastgele (ortalama oyun günü başına 2 kez) iskele yakınında köpüren su alanı belirir, 40 sn sürer. Sürüye isabet eden atışlar: bekleme süresi yarıya iner ve Rare+ ağırlıklar ×2. MVP'de var.
- **Efsanevi balıklar:** Yalnızca oltayla, özel koşullarda (bkz. 13.4).
- **Günlük görevler** sık sık olta hedefi içerir.

### 5.4 Tekne ile balıkçılık (özet)
Tekne bir bölgeye gider, kapasitesi dolana kadar bölge tablosundan balık çeker, döner ve depoya boşaltır. Ayrıntılar: [04 — Boat System](04-boats.md).

Tekne yakalama algoritması:
```
kalan = kapasite
while kalan > 0:
    tür = ağırlıklıSeç(bölgeTablosu, nadirlikÇarpanları[ağ, balıkçı, fener, hava])
    if tür.birim <= kalan: ekle(tür); kalan -= tür.birim
    else: ekle(bölgenin en ucuz 1 birimlik türü); kalan -= 1
```
Seeded RNG kullanılır (testlerde tekrarlanabilirlik için, bkz. [17](17-technical-constraints.md)).

---

## 13. Fish Types and Rarity

### 13.1 Nadirlik kademeleri

| Kademe | Renk (UI) | Simge şekli* | Tipik taban fiyat | Günlük tezgâh talebi (D) |
|---|---|---|---|---|
| Common | Kırık beyaz `#D8D3C4` | ● daire | 3–20 ₵ | 40 |
| Uncommon | Yeşil `#6DBE5A` | ◆ elmas | 12–35 ₵ | 25 |
| Rare | Mavi `#4A90D9` | ★ yıldız (4 köşe) | 40–150 ₵ | 10 |
| Epic | Mor `#A05BD6` | ★ yıldız (5 köşe) | 200–400 ₵ | 3 |
| Legendary | Altın `#F2B33D` | ♛ taç + parıltı | 1.000+ ₵ | 1 |

\* Renk körlüğü için nadirlik yalnızca renkle değil, şekille de gösterilir.

### 13.2 Balık listesi

`Birim` = depoda kapladığı yer. `Ağırlık` = bölge tablosundaki göreli çekilme olasılığı (%).

**Bölge 1 — Liman Sığlığı (Harbor Shallows)** · olta + Kayık + Motorbot

| Balık (EN / TR) | Nadirlik | Taban ₵ | Birim | Ağırlık |
|---|---|---|---|---|
| Anchovy / Hamsi | Common | 3 | 1 | 30 |
| Sardine / Sardalya | Common | 4 | 1 | 30 |
| Horse Mackerel / İstavrit | Common | 5 | 1 | 25 |
| Red Mullet / Barbunya | Uncommon | 12 | 1 | 10 |
| Blue Crab / Mavi Yengeç | Uncommon | 15 | 1 | 4 |
| Golden Goby / Altın Kaya Balığı | Rare | 40 | 1 | 1 |

Beklenen değer (EV): Σ(ağırlık × fiyat) = **5.55 ₵/balık = 5.55 ₵/birim**

**Bölge 2 — Kıyı Resifi (Coastal Reef)** · Motorbot + Trol Teknesi · Lisans gerekir

| Balık (EN / TR) | Nadirlik | Taban ₵ | Birim | Ağırlık |
|---|---|---|---|---|
| Mackerel / Uskumru | Common | 8 | 1 | 35 |
| Horse Mackerel / İstavrit | Common | 5 | 1 | 10 |
| Sea Bream / Çipura | Uncommon | 18 | 1 | 25 |
| Sea Bass / Levrek | Uncommon | 22 | 2 | 18 |
| Octopus / Ahtapot | Rare | 55 | 2 | 7 |
| Lobster / Istakoz | Rare | 80 | 2 | 4 |
| Moonscale Snapper / Ay Pullu Mercan | Epic | 200 | 1 | 1 |

EV: **20.81 ₵/çekiliş**, ortalama 1.29 birim/çekiliş → **≈16.1 ₵/birim**

**Bölge 3 — Açık Deniz (Open Sea)** · Faz 2 · Trol Teknesi+

| Balık | Nadirlik | Taban ₵ | Birim | Ağırlık |
|---|---|---|---|---|
| Bonito / Palamut | Common | 20 | 2 | 40 |
| Bluefish / Lüfer | Uncommon | 35 | 2 | 30 |
| Mackerel / Uskumru | Common | 8 | 1 | 16 |
| Swordfish / Kılıç Balığı | Rare | 150 | 4 | 10 |
| Bluefin Tuna / Orkinos | Epic | 400 | 6 | 4 |

EV ≈ **23.1 ₵/birim**

**Fiyat tasarım gerekçesi:** Her yeni bölgenin birim değeri bir öncekinin ~3 katıdır (5.5 → 16 → 23 ve sonraki bölgelerde 35+). Bölge 3'te artış oranının düşük olması bilinçlidir: o aşamada büyüme kaynağı artık tek tek balık değil, **işleme ve ticaret**tir (Faz 2–3).

### 13.3 Nadirlik çarpanları (hepsi çarpımsal, yalnızca Uncommon+ ağırlıklarına uygulanır)

| Kaynak | Çarpan | MVP |
|---|---|---|
| Olta Perfect vuruş | ×1.5 | ✅ |
| Balık sürüsü (yalnızca Rare+) | ×2.0 | ✅ |
| Karbon olta (Rare+) | ×1.2 | ✅ |
| Tekne ağı Sv. 1/2/3 | ×1.15 / ×1.30 / ×1.50 | ✅ |
| Balıkçı yeteneği | +%3 / seviye | ✅ |
| Restore edilmiş deniz feneri | ×1.10 | ✅ |
| Yağmur | ×1.10 | ✅ |

Ağırlıklar çarpıldıktan sonra tablo yeniden normalize edilir. **Üst sınır:** herhangi bir türün olasılığı ×4'ten fazla artamaz (ekonomi kırılmasını önler).

### 13.4 Efsanevi balıklar
| Balık | Bölge | Koşul | Değer | MVP |
|---|---|---|---|---|
| The Old Gray / Yaşlı Boz (dev orfoz) | 1 | Yalnızca olta, yağmurlu havada, %0.2 / başarılı atış | 1.000 ₵ **veya** müzeye bağış (Faz 2) | ✅ |
| Storm Ray / Fırtına Vatozu | 3 | Fırtınada olta (Faz 2 fırtına sistemi) | 3.000 ₵ | ❌ |
| Lantern Leviathan / Fener Yılanı | 4 | Gece balıkçılığı, deniz feneri Sv. 2 | 8.000 ₵ | ❌ |

Efsanevi yakalama: tam ekran kısa kutlama animasyonu + "Balık Ansiklopedisi"ne kayıt (Faz 2).

### 13.5 Balık Ansiklopedisi (Faz 2)
Yakalanan her tür ilk yakalandığında kaydedilir; tamamlanan bölge koleksiyonları kalıcı küçük bonuslar verir (ör. Bölge 1 tamam → Bölge 1 balıklarına +%5 tezgâh fiyatı).
