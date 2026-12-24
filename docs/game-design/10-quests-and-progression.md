# 10 — Mission & Quest System, Progression System

> GDD Bölüm 16–17 · Bağlı dokümanlar: [05 Economy](05-economy.md), [07 Buildings](07-harbor-construction.md), [08 NPC](08-workers-and-npcs.md), [16 MVP](16-mvp-and-roadmap.md)

---

## 16. Mission and Quest System

### 16.1 Görev türleri

| Tür | Amaç | Kaynak | Sıklık | MVP |
|---|---|---|---|---|
| **Ana Görev Zinciri** (Story) | Yönlendirme + hikâye + tutorial | Tobias / hikâye NPC'leri | Doğrusal, bir anda 1 aktif | ✅ |
| **Günlük Görevler** (Daily Tasks) | Kısa vadeli hedef, oturum sebebi | Liman Ofisi | Her sabah 3 adet | ✅ (Sv. 2+) |
| **Siparişler** (Orders) | Ticaret provası | İlan Panosu | Max 3 eşzamanlı | ✅ (Sv. 3+) |
| Başarımlar (Achievements) | Uzun vadeli koleksiyon | Menü | Kalıcı | Faz 2 |
| Olay Görevleri (Events) | Sezonluk içerik | Takvim | Dönemsel | Faz 2+ |

### 16.2 Görev veri yapısı (data-driven)
```
Quest {
  id, type: 'story'|'daily'|'order',
  titleKey, descKey,               // i18n
  howToKey?,                       // isteğe bağlı adım adım yönerge (tek hedefli görevler; ör. Depo Lazım)
  giver: NpcId,
  objective: { kind: 'catch'|'sell'|'sellAt'|'earn'|'build'|'buy'|'trip'|'reachLevel'|'deliver'|'hire'|'upgrade',
               target?: Id, amount: number, filter?: {...} },
  reward: { coins?: number, rep?: number, unlock?: Id },
  prerequisites: QuestId[]
}
```
Görev sistemi **olay tabanlıdır**: oyun sistemleri `FishCaught`, `FishSold`, `BuildingCompleted`, `TripCompleted` gibi olaylar yayınlar; görev sistemi bunları dinler. Görev sistemi diğer sistemleri doğrudan çağırmaz (gevşek bağlılık, test edilebilirlik).

### 16.3 MVP Ana Görev Zinciri — "Feneri Yeniden Yak"

| # | Görev | Hedef | Ödül ₵ | Ödül ★ | Öğrettiği |
|---|---|---|---|---|---|
| 1 | İlk Av | Oltayla 5 balık tut | 30 | 10 | Olta mini oyunu |
| 2 | Tobias'ın Tavsiyesi | Toptancıya balık sat | 20 | 10 | Toptancı |
| 3 | Mira'nın Tezgâhı | Tezgâhı onar (150 ₵) | 50 | 30 | İnşaat, Satıcı |
| 4 | Pazar Günü | Tezgâhta 20 balık sat | 50 | 20 | Tezgâh, talep |
| 5 | Kendi Teknen | Kayık satın al (Pell katılır) | 100 | 50 | Tekne, mürettebat |
| 6 | Denize Açıl | 3 tekne seferi tamamla | 100 | 30 | Oto-Sefer |
| 7 | Depo Lazım | Depo inşa et | 200 | 50 | Depo/kapasite |
| 8 | Resifin Çağrısı | Liman Sv. 3'e ulaş, Bölge 2 lisansı al | 150 | 50 | Liman seviyesi, bölgeler |
| 9 | Panodaki İlan | İlan Panosunu onar (ücretsiz), Corvin ile tanış | 50 | 30 | Siparişler |
| 10 | Motor Sesi | Motorbot satın al | 300 | 80 | Tekne sınıfları |
| 11 | Corvin'in Siparişi | 2 sipariş tamamla | 300 | 80 | Sipariş teslimi |
| 12 | Kalabalık Pazar | Tezgâhı Sv. 2'ye yükselt | 300 | 80 | Darboğaz çözme |
| 13 | Büyük Av | Liman Sv. 4'e ulaş | 400 | 0 | — |
| 14 | Feneri Yeniden Yak | Deniz Fenerini restore et (10.000 ₵) | — | 300 | **MVP finali** |

Toplam ana görev ödülü: **2.050 ₵** ve **820 ★**. Ödüller erken oyunda gelirin büyük kısmıdır (ilk 3 gün ~%35) ve sonra önemsizleşir — tutorial'ın "taşıyıcı" rolü bilinçlidir.

### 16.4 Günlük görevler
- Her sabah 3 görev: **1 Kolay, 1 Orta, 1 Zor** (havuzdan, oyuncunun açtığı içeriğe göre filtrelenir).
- Ödül, o anki **Liman Seviyesine göre** tablo:

| Liman Sv. | Kolay | Orta | Zor | Her biri ★ |
|---|---|---|---|---|
| 2 | 30 ₵ | 50 ₵ | 80 ₵ | 10 / 15 / 25 |
| 3 | 50 | 80 | 130 | 15 / 25 / 40 |
| 4 | 80 | 130 | 220 | 20 / 35 / 55 |
| 5+ | Formül: Sv.4 × 1.6^(Sv−4) | | | |

- Havuz ve zorluk dağılımı (**kesin tasarım kararı**, P09.2): her sabah her kademeden rastgele 1 görev seçilir; aynı gün içinde set yeniden üretilmez.

| Kademe | Görev | Not |
|---|---|---|
| Kolay | Oltayla 15 balık tut | Yalnız olta avları |
| Kolay | Günün Balığından 10 adet sat | Günün Balığı varsa havuza girer |
| Orta | Tezgâhta 400 ₵ satış yap | Yalnız tezgâh geliri |
| Orta | 3 Perfect (mükemmel) vuruş yap | Vuruş anında sayılır; balığın depoya girmesi şart değil, Good/başarısız sayılmaz |
| Zor | 6 sefer tamamla | Tekne varsa havuza girer |
| Zor | 1 Rare (nadir) balık tut | Yalnız Rare kademesi |

- Üç görev tamamlanınca **bonus sandık**: +%50 toplam ödül (ödüllü reklamla ×2 seçeneği, [15](15-monetization.md)).

### 16.5 Görev UI
Sol kenarda katlanabilir görev izleyici (aktif ana görev + 3 günlük, ilerleme çubukları). Tamamlanınca "Topla" butonu (ödül otomatik verilmez → küçük tatmin anı).

---

## 17. Progression System

### 17.1 İlerleme eksenleri

| Eksen | Ölçü | Ne sağlar |
|---|---|---|
| **Liman Seviyesi** | İtibar ★ | Kilit açma (ana eksen) |
| Ekonomik güç | Günlük net gelir | Daha büyük yatırımlar |
| Filo | Tekne sayısı/sınıfı | Üretim |
| Altyapı | Bina seviyeleri | Kapasite |
| Hikâye | Ana görev ilerlemesi | Anlam, yeni karakterler |
| (Faz 2) Ansiklopedi | Yakalanan türler | Kalıcı küçük bonuslar |

### 17.2 İtibar kaynakları
| Kaynak | Oran |
|---|---|
| Tezgâh satışı | 1 ★ / 10 ₵ |
| Sipariş teslimi | 1 ★ / 5 ₵ |
| Bina inşaatı/yükseltmesi | 1 ★ / 20 ₵ harcanan (tekneler hariç) |
| Görevler | Sabit (tablolar) |
| Toptancı | 0 ★ (bilinçli: toptancı "kolay yol"dur, ilerleme vermez) |

### 17.3 Liman Seviyeleri

| Sv. | Gerekli ★ (kümülatif) | Açılanlar | Evre |
|---|---|---|---|
| 1 | 0 | Bambu olta, Tezgâh onarımı, Kayık, Acemi çalışanlar | I |
| 2 | 200 | Depo Sv.1, İskele uzatma 1, Fiberglas olta, Günlük görevler, Ambar/Kürek yükseltmeleri | I |
| 3 | 600 | Bölge 2 lisansı, Motorbot, Tezgâh Sv.2, Depo Sv.2, İlan Panosu, İskele uzatma 2, Çırak/Usta adaylar | I |
| 4 | 1.500 | Trol, Tezgâh Sv.3, Depo Sv.3, Ağ Atölyesi, Karbon olta, İskele uzatma 3, Deniz Feneri | I |
| 5 | 3.500 | **MVP sonu.** (Faz 2: Bölge 3 lisansı, Buzhane, tazelik) | I→II |
| 6 | 7.000 | Doğu Kıyısı arazisi, Balık Pazarı, Tütsühane | II |
| 7 | 12.000 | Tersane, Mekanik, Kıdemli adaylar | II |
| 8 | 20.000 | Gırgır, Usta olta, Bölge 4 | II |
| 9 | 32.000 | Derin Su Rıhtımı, İkinci İskele | II |
| 10 | 50.000 | Konserve Fabrikası, Moral sistemi | II |
| 11–12 | 75k / 110k | Bölge 5, Balık Yağı Presi | II |
| 13–20 | ~×1.45 / sv | Ticaret evresi: Kargo, rotalar, limanlar, Konteyner | III |

**Eşik gerekçesi:** Eşikler yaklaşık ×2.2–2.5 artar (200→600→1.500→3.500→7.000), gelirin (dolayısıyla itibarın) büyüme hızıyla paralel. Sonuç: her seviye **2–5 oyun günü** sürer ([05 §7.8](05-economy.md) tablosuyla uyumlu: Sv.2 gün 3, Sv.3 gün 6, Sv.4 gün 12, Sv.5 gün ~20).

### 17.4 Seviye atlama anı
Tam ekran kısa kutlama: "Liman Seviyesi 3!" + açılan içeriklerin kartları + Tobias'ın tek satırlık yorumu. Doğal bir duraklama anıdır ama interstitial **gösterilmez**; seviye atlama ödül anıdır.

### 17.5 Evre geçişleri (uzun vade)
- **Evre I → II (Sv.5):** Deniz feneri yanar, limana ilk turist teknesi gelir, harita görsel olarak "canlı" paletine geçer.
- **Evre II → III (Sv.13):** Blackwater Şirketi rakip olarak ortaya çıkar; Ticaret Ofisi açılır.
- (Açık karar) **Prestij / yeniden başlama** sistemi: Sv.20 sonrası.
