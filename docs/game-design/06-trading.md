# 06 — Trading System

> GDD Bölüm 8 · Bağlı dokümanlar: [05 Economy](05-economy.md), [04 Boats](04-boats.md), [11 World](11-world-weather-time.md), [16 Roadmap](16-mvp-and-roadmap.md)

Ticaret üç katmanda kademeli açılır. Her katman bir öncekinin mantığını genişletir, böylece oyuncu yeni bir sistemi sıfırdan öğrenmez.

| Katman | Sistem | Faz | Kilit |
|---|---|---|---|
| T1 | Yerel satış: Tezgâh + Toptancı | MVP | Sv. 1 |
| T2 | **Sipariş Panosu** (sözleşmeler) | MVP | Sv. 3 |
| T3 | **Ticaret Rotaları** (kargo gemileri, diğer limanlar) | Faz 3 | Sv. 13 |

T1 ayrıntıları [05 — Economy](05-economy.md) içindedir.

---

## 8.1 Sipariş Panosu (MVP)

Limanın girişindeki **İlan Panosu** (ücretsiz; Sv. 3'te ana görevle onarılır) açıldığında NPC tüccarlar sipariş bırakır. Siparişler ticaret rotalarının "küçük ölçekli provası"dır: belirli ürün, belirli miktar, süre, prim.

### Sipariş yapısı
```
Sipariş {
  tüccar: NPC (ör. Corvin Hale — Saltmere tüccarı)
  istenen: [{tür, miktar}]  (1–2 kalem)
  süre: 1–3 oyun günü (gece geçişleri sayılır)
  ödül: Σ(taban fiyat × miktar) × prim (1.20–1.50) + itibar (1 ★ / 5 ₵)
  ceza: yok (süre dolunca sipariş kaybolur)
}
```

### Üretim kuralları
- Panoda aynı anda **en fazla 3** sipariş. Her sabah boş yuvalar dolar.
- Miktar = ilgili türün o anki **günlük üretim tahmininin %30–80'i** (oyuncunun tekneleri ve açık bölgelere göre). Böylece siparişler oyuncuyu kendi kapasitesine göre zorlar, imkânsız olmaz.
- Prim, nadirlik ve süreyle ters orantılı: kısa süreli + nadir tür → ×1.50; uzun süreli + common → ×1.20.
- En az bir sipariş her zaman oyuncunun **şu anda** tutabildiği türlerden olur.

### Teslimat
- Depodaki stoktan tek dokunuşla teslim. Kısmi teslim yok (basitlik).
- Siparişe ayrılan stok, oyuncu isterse "rezerve" edilir ve tezgâha gönderilmez.

### Örnek siparişler (Sv. 3, Motorbot sahibi)
| Tüccar | İstek | Süre | Hesap | Ödül |
|---|---|---|---|---|
| Corvin Hale | 30 × Çipura | 2 gün | 30 × 18 × 1.30 | **702 ₵** + 140 ★ |
| Corvin Hale | 3 × Ahtapot + 20 × Uskumru | 2 gün | (165 + 160) × 1.35 | **439 ₵** + 88 ★ |
| Köy Lokantası | 60 × Sardalya | 3 gün | 60 × 4 × 1.20 | **288 ₵** + 58 ★ |

**Ekonomik rol:** Siparişler gelirin ~%5–10'u ama **itibarın önemli bir kaynağıdır** (tezgâhın 2 katı oran) ve tezgâhta doygunluğa uğrayan türler için alternatif satış kanalıdır.

---

## 8.2 Ticaret Rotaları (Faz 3)

### Kavram
Oyuncu kargo gemileriyle Gri Kıyı'daki diğer limanlara mal taşır. Her limanın farklı talep profili vardır; fiyatlar arz/talep endeksine göre günlük değişir.

### Limanlar (özgün)
| Liman | Profil | Çok talep eder | Satar (geri dönüş yükü) | Mesafe |
|---|---|---|---|---|
| **Saltmere** | Kalabalık şehir | Common balık, konserve | Tuz (tütsü/konserve girdisi) | 1 gün |
| **Ironbay** | Sanayi limanı | Balık yağı, konserve | Yakıt (indirimli), metal | 2 gün |
| **Coralis** | Lüks tatil adası | Rare/Epic/Efsanevi, tütsülenmiş balık | Turist (Faz 3 turizm) | 2 gün |
| **Frostholm** | Kuzey limanı | Tütsülenmiş balık | Buz (tazelik) | 3 gün |

### Fiyat endeksi
```
limanFiyatı = tabanFiyat × limanProfilÇarpanı (0.8–1.4) × endeks (0.7–1.3)
endeks(t+1) = endeks(t) + 0.15 × (1.0 − endeks(t)) − satılanMiktar / limanTalebi × 0.1 + gürültü(±0.03)
```
Oyuncu bir limana çok satarsa o limanın endeksi düşer, zamanla 1.0'a geri döner → oyuncuyu rotaları çeşitlendirmeye iter (tezgâh talep doygunluğunun büyük ölçekli karşılığı).

### Kargo gemileri
| Gemi | Fiyat ₵ | Kargo (birim) | Hız | Mürettebat | Yakıt/sefer |
|---|---|---|---|---|---|
| Coaster / Kıyı Gemisi | 12.000 | 200 | 1× | 2 | 60 |
| Freighter / Yük Gemisi | 60.000 | 800 | 1.2× | 5 | 200 |
| Container Ship / Konteyner Gemisi | 250.000 | 3.000 | 1.4× | 10 | 600 |

### Rota döngüsü
Yükle (depodan) → Yolculuk (gün cinsinden; gece geçişlerinde ilerler) → Sat (limanın o günkü fiyatıyla, %5 liman ücreti) → İsteğe bağlı dönüş yükü al → Dön.

### Liman itibarı
Her limanla ayrı itibar; yükseldikçe: daha iyi sözleşmeler, liman ücreti indirimi, özel ürünler.

### Riskler (Faz 3, hafif)
Fırtına gecikmesi (+1 gün), korsan yok (ton gereği). Kayıp yok; yalnızca gecikme.

---

## 8.3 Diğer sistemlerle bağlantılar
- **Ekonomi:** Fiyat formülünün kanal çarpanı ticaret için liman fiyatıyla değiştirilir; formülün yapısı aynı kalır.
- **Depo:** Sipariş ve kargo yükleri depodan çıkar → depo kapasitesi ticaret ölçeğini de sınırlar.
- **İşleme (Faz 2):** İşlenmiş ürünler ticaretin asıl kârlı malıdır (bozulmaz, yüksek değer/birim).
- **Progression:** Sipariş Panosu Sv. 3, Ticaret Ofisi Sv. 13; liman itibarı ayrı ilerleme ekseni.
- **NPC:** Tüccar NPC'ler haritada görünür (Corvin'in teknesi siparişler varken iskelede durur).
