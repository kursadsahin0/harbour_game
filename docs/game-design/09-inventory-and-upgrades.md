# 09 — Inventory System & Upgrade System

> GDD Bölüm 14–15 · Bağlı dokümanlar: [03 Fish](03-fishing-and-fish.md), [04 Boats](04-boats.md), [05 Economy](05-economy.md), [07 Buildings](07-harbor-construction.md)

---

## 14. Inventory System

### 14.1 Model
LAST HARBOR'da envanter **oyuncu çantası değil, limanın ortak deposudur.** Tek bir havuz vardır (Baraka + Depo kapasitelerinin toplamı).

```
Inventory {
  capacity: number            // birim; binalardan hesaplanır, saklanmaz
  stacks: Map<FishId, number> // tür → adet
  reserved: Map<FishId, number> // siparişe ayrılan
  stallExcluded: Set<FishId>  // tezgâha gönderilmeyecek türler
}
kullanılan = Σ(adet × tür.birim)
```

- **Birim (unit):** Küçük balık 1, Levrek/Ahtapot/Istakoz 2, Kılıç 4, Orkinos 6. Büyük balıklar daha değerlidir ama depoyu daha çok doldurur (değer/birim yine de yüksek).
- Aynı türler tek yığında tutulur (tazelik sistemi gelene kadar balıklar ayırt edilmez).
- Kapasite asla aşılmaz: olta yakalaması depo doluysa "Depo dolu — balığı toptancıya hemen sat?" seçeneği sunulur (tek dokunuş, %60). Tekneler ise boşaltma için bekler.

### 14.2 Akışlar
```
Olta ──────────┐
               ├─▶ Depo ─┬─▶ Tezgâh (otomatik, tezgâh stoğu = depodan anlık çekim)
Tekne (boşalt)─┘         ├─▶ Toptancı (manuel; "Tümünü sat" / tür bazında / "Fazlayı sat")
                         ├─▶ Sipariş teslimi
                         └─▶ (Faz 2) İşleme binaları / (Faz 3) Kargo
```

### 14.3 Depo UI
- Izgara görünüm: tür ikonu, adet, nadirlik çerçevesi, o anki tezgâh fiyatı (talep oku ile).
- Üstte doluluk çubuğu: yeşil < %70 < sarı < %90 < kırmızı.
- Hızlı aksiyonlar: **"Fazlayı Toptancıya Sat"** = tezgâhın bugün kalan kapasitesinin üzerindeki common stoğu satar (akıllı varsayılan, oyuncuyu mikro yönetimden kurtarır).

### 14.4 Tazelik (Faz 2)
- Her yığın "yaş" kovalarına ayrılır (0, 1, 2+ gün). Tezgâh fiyatı: 0 gün %100, 1 gün %75, 2+ gün %50.
- Buzhane: kovalar 2 kat yavaş ilerler. İşlenmiş ürünler bozulmaz.
- MVP'de yok; nedeni: erken oyunda ceza hissi yaratmadan çekirdek döngünün test edilmesi.

### 14.5 Diğer envanter türleri (Faz 2+)
İşlenmiş ürünler (tütsü, konserve, yağ), hammadde (tuz, buz), yem (consumable, nadirlik bonusu), koleksiyon/trofe (efsanevi balıklar).

---

## 15. Upgrade System

### 15.1 Yükseltme kategorileri

| Kategori | Neyi yükseltir | Nerede | Kilit kaynağı | Doküman |
|---|---|---|---|---|
| Olta | Bekleme süresi, vuruş penceresi, nadirlik | Liman Ofisi → Ekipman | Liman Sv. | [03 §5.2](03-fishing-and-fish.md) |
| Tekne: Ambar | Kapasite +%25/sv | Tekne Paneli | Sv. 2 | [04 §6.4](04-boats.md) |
| Tekne: Motor/Kürek | Sefer süresi −%12/sv | Tekne Paneli | Sv. 2 | [04 §6.4](04-boats.md) |
| Tekne: Ağ | Nadirlik ×1.15/1.30/1.50 | Tekne Paneli | Ağ Atölyesi | [04 §6.4](04-boats.md) |
| Bina seviyeleri | Kapasite, verim | Bina Paneli | Liman Sv. | [07](07-harbor-construction.md) |
| İskele uzatma | Yanaşma yeri | İskele Paneli | Liman Sv. | [07](07-harbor-construction.md) |
| Çalışan eğitimi | Rol etkisi | Liman Ofisi | — | [08 §11.4](08-workers-and-npcs.md) |
| (Faz 2) Liman araştırmaları | Global pasif bonuslar | Liman Ofisi Sv.2 | Sv. 6+ | — |

### 15.2 Maliyet formülleri (tek kaynak)
- **Tekne yükseltmeleri:** teknenin fiyatına oran (Ambar/Motor %30/%60/%100, Ağ %25/%50/%90). Yeni tekne sınıfı eklenince maliyetler kendiliğinden ölçeklenir.
- **Bina seviyeleri:** el ile tanımlı tablo (×2.5–3.5 artış). Neden formül değil: az sayıda bina var, her biri ekonomik rolüne göre özel ayarlanmalı.
- **Eğitim:** 10 × yeni seviye maaşı.

### 15.3 Yükseltme değerlendirme kuralları
1. Her yükseltmenin **önizlemesi** olmalı: "Günlük sefer: 4 → 5", "Kapasite: 12 → 15", "Tahmini +67 ₵/gün". Özellikle sefer sayısı tam sayı olduğu için süre azaltıcılar eşik etkisi yaratır; UI bunu açıkça göstermeli.
2. Geri ödeme süresi, aynı anda erişilebilen "yeni tekne al" seçeneğinden kısa olmamalı (G1 ile uyum; [04 §6.4](04-boats.md)).
3. Yükseltmeler **anında** uygulanır (tekne denizdeyse bir sonraki seferde).
4. Hiçbir yükseltme geri alınamaz; tekne satışında %50 değeri iade edilir.

### 15.4 MVP yükseltme listesi (özet)
- Olta: Fiberglas (250), Karbon (1.200)
- Kayık: Ambar 105/210/350 · Kürek 105/210/350 · Ağ 88/175/315
- Motorbot: Ambar 540/1.080/1.800 · Motor 540/1.080/1.800 · Ağ 450/900/1.620
- Trol: Ambar 2.250/4.500/7.500 · Motor 2.250/4.500/7.500 · Ağ 1.875/3.750/6.750
- Tezgâh Sv.2/3, Depo Sv.1/2/3, İskele uzatma 1/2/3
- Çalışan eğitimi Sv.2/3

(Not: [05 §7.8](05-economy.md) örnek ilerleme tablosu tekne yükseltmelerini dahil etmez — yükseltmeleri alan oyuncu aynı hedeflere ~%10–15 daha hızlı ulaşır, bu da "optimal oyuncu ~14 gün" tahminine dahildir.)
