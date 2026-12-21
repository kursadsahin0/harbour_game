# 02 — Core Gameplay Loop & Gameplay Mechanics

> GDD Bölüm 3–4 · Bağlı dokümanlar: [03 Fishing](03-fishing-and-fish.md), [04 Boats](04-boats.md), [05 Economy](05-economy.md), [11 World/Time](11-world-weather-time.md)

---

## 3. Core Gameplay Loop

### 3.1 Çekirdek döngü (dakikalar ölçeği)

```
   ┌──────────────┐     ┌──────────────┐     ┌──────────────┐     ┌──────────────┐
   │  BALIK TUT   │ ──▶ │  DEPOLA      │ ──▶ │    SAT       │ ──▶ │  YATIRIM YAP │
   │ olta / tekne │     │ depo/kapasite│     │ tezgâh/toptan│     │ tekne/bina/  │
   └──────────────┘     └──────────────┘     └──────────────┘     │ yükseltme    │
          ▲                                                       └──────┬───────┘
          └────────── daha fazla / daha değerli balık ◀───────────────────┘
```

1. **Balık tut** — Oyuncu iskeleden oltayla balık tutar (aktif) ve teknelerini sefere gönderir (pasif).
2. **Depola** — Yakalanan balık limanın deposuna girer. Depo doluysa tekneler boşaltamaz ve bekler.
3. **Sat** — Balık tezgâhta NPC müşterilere tam fiyatla (zamanla, kapasiteli) veya toptancıya anında %60 fiyatla satılır.
4. **Yatırım yap** — Para; tekne, bina, yükseltme ve çalışan için harcanır. Bu yatırımlar döngünün bir sonraki turunda daha fazla gelir üretir.

### 3.2 Günlük döngü (oyun günü ≈ 5 dk 40 sn)

| Faz | Oyun saati | Gerçek süre | Olanlar |
|---|---|---|---|
| Sabah | 06:00 | — | Günlük görevler yenilenir, "Günün Balığı" ilan edilir, aday çalışan havuzu yenilenir, talep sıfırlanır |
| Gündüz | 06:00–21:00 | 300 sn | Tekneler sefere çıkabilir; tezgâh açık; olta |
| Akşam | 21:00–22:00 | 20 sn | Yeni sefer başlatılamaz (dönüşler sürer), tezgâh açık |
| Gece geçişi | 22:00–06:00 | ~20 sn (+ rapor ekranı) | Devam eden seferler anında tamamlanır, giderler kesilir, **Günlük Rapor** gösterilir, otomatik kayıt |

**Zaman sabiti:** 1 oyun saati = 20 gerçek saniye (gündüz). Bu değer `balance.ts` içinde tek bir sabittir (bkz. [17](17-technical-constraints.md)).

### 3.3 Orta döngü (günler ölçeği)
Sabah hedef seç → gün boyunca gelir üret → gece raporunda gelir/gideri gör → büyük yatırım için birikim yap → yatırımı yap → yeni darboğaz ortaya çıkar → yeni hedef.

### 3.4 Uzun döngü (haftalar ölçeği)
Liman Seviyesi atla → yeni bölge/tekne/bina kilidi aç → ana görev zincirinin sonraki bölümü → evre değişimi (Restorasyon → İşletme → Ticaret).

### 3.5 Döngünün "eğlenceli" olduğunu kanıtlayacak hipotezler (MVP'de test edilecek)
- H1: Oyuncu olta mini oyununu ilk 10 dakikada sıkılmadan oynar ve ilk kayığı alır.
- H2: İlk kayığın seferden dolu dönmesi tatmin edici bir "pasif gelir" anı yaratır.
- H3: Darboğazlar (tezgâh kapasitesi, depo, iskele) oyuncuya anlaşılır ve ilginç kararlar sunar.
- H4: Deniz feneri gibi büyük hedef, 60+ dakika oynamaya motive eder.

---

## 4. Gameplay Mechanics (genel bakış)

Bu bölüm tüm mekaniklerin listesi ve birbirleriyle ilişkisidir. Ayrıntılar ilgili dokümanlardadır.

### 4.1 Mekanik envanteri

| Mekanik | Kısa tanım | MVP | Doküman |
|---|---|---|---|
| Olta mini oyunu | Fırlat → bekle → zamanında dokun | ✅ | [03](03-fishing-and-fish.md) |
| Tekne seferleri | Tekne → bölge → yakala → dön → boşalt | ✅ | [04](04-boats.md) |
| Depo kapasitesi | Birim bazlı stok limiti | ✅ | [09](09-inventory-and-upgrades.md) |
| Tezgâh satışı | Kapasiteli, tam fiyat, talep doygunluğu | ✅ | [05](05-economy.md) |
| Toptancı satışı | Sınırsız, anında, %60 fiyat | ✅ | [05](05-economy.md) |
| Sipariş panosu | Süreli teslimat sözleşmeleri | ✅ | [06](06-trading.md) |
| İnşaat (sabit arsa) | Önceden tanımlı arsalara bina | ✅ | [07](07-harbor-construction.md) |
| Çalışanlar | Balıkçı & satıcı, maaş, seviye | ✅ (2 rol) | [08](08-workers-and-npcs.md) |
| Yükseltmeler | Tekne, olta, bina | ✅ | [09](09-inventory-and-upgrades.md) |
| Görevler | Ana zincir + günlük görevler | ✅ | [10](10-quests-and-progression.md) |
| Liman Seviyesi / İtibar | Kilit açma ilerlemesi | ✅ (1–5) | [10](10-quests-and-progression.md) |
| Gün/gece | Görsel + kural etkisi | ✅ | [11](11-world-weather-time.md) |
| Hava durumu | Açık/bulutlu/yağmur (MVP) | ✅ (kısmi) | [11](11-world-weather-time.md) |
| Balık tazeliği / bozulma | Zamanla değer kaybı | ❌ Faz 2 | [09](09-inventory-and-upgrades.md) |
| İşleme (tütsü, konserve) | Hammadde → ürün | ❌ Faz 2 | [07](07-harbor-construction.md) |
| Ticaret rotaları | Kargo gemisi → diğer limanlar | ❌ Faz 3 | [06](06-trading.md) |
| Çevrimdışı kazanç | Oyun kapalıyken gelir | ❌ Açık karar | [20](20-open-decisions-and-risks.md) |

### 4.2 Sistemler arası bağlantı haritası

```
 Zaman/Gün ──▶ tetikler ──▶ Giderler, Görev yenileme, Talep sıfırlama, Kayıt
     │
     ▼
 Hava ──▶ tekne süresi / nadir şansı (küçük)
     
 Olta ─┐                      ┌──▶ Tezgâh (kapasite, talep) ──▶ Para + İtibar
       ├──▶ Depo (kapasite) ──┤
 Tekne ┘        ▲             ├──▶ Toptancı (sınırsız %60) ──▶ Para
   ▲            │             └──▶ Sipariş (süreli, primli) ──▶ Para + İtibar
   │      boşaltma bekler
   │
 Çalışan (Balıkçı) ── tekneyi çalıştırır      Çalışan (Satıcı) ── tezgâhı çalıştırır
   │
 Para ──▶ İnşaat / Tekne / Yükseltme / Maaş
 İtibar ──▶ Liman Seviyesi ──▶ kilit açar (bina, tekne, bölge, görev)
 Görevler ──▶ Para + İtibar + yönlendirme
```

### 4.3 Çelişki önleme kuralları (tasarım invariantları)
1. **Tek para birimi (Coin, ₵)** MVP'de. Premium para birimi MVP'de yok (bkz. [15](15-monetization.md)).
2. **İtibar yalnızca harcanmaz**, sadece birikir ve seviye belirler. Böylece "itibar mı harcayayım seviye mi atlayayım" çelişkisi oluşmaz.
3. **Fiyatın tek kaynağı:** `satışFiyatı = taban fiyat × kanal çarpanı × talep çarpanı × (olay çarpanı)`. Hiçbir sistem fiyatı başka yoldan değiştirmez.
4. **Yakalamanın tek kaynağı:** Hem olta hem tekne aynı "bölge balık tablosu"ndan çeker; farkları yalnızca çarpanlarla tanımlanır.
5. **Bina yerleşimi arsa bazlıdır**; serbest yerleşim yoktur (çakışma/yol bulma sorunlarını önler).
6. **Kaybetme durumu yok.** Para negatife düşmez; ödenemeyen maaş "borç" olur ve borç varken inşaat yapılamaz (bkz. [05 §7.6](05-economy.md)).
7. **Gece kuralı:** 21:00 sonrası sefer başlatılamaz; devam eden seferler gece geçişinde tamamlanır. Bu yüzden "gece kaybolan sefer" durumu oluşmaz.
