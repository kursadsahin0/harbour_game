# 08 — Worker Management & NPC System

> GDD Bölüm 11–12 · Bağlı dokümanlar: [04 Boats](04-boats.md), [05 Economy](05-economy.md), [07 Buildings](07-harbor-construction.md), [10 Quests](10-quests-and-progression.md)

---

## 11. Worker Management

### 11.1 Roller

| Rol | Görevi | Nereye atanır | MVP |
|---|---|---|---|
| **Balıkçı** (Fisherman) | Tekne mürettebatı | Tekne (Kayık/Motorbot 1, Trol 2) | ✅ |
| **Satıcı** (Seller) | Tezgâhı işletir | Tezgâh (1 kişi) | ✅ |
| Hamal (Porter) | Boşaltma süresini kısaltır | İskele | Faz 2 |
| Mekanik (Mechanic) | Tekne tamiri | Tersane | Faz 2 |
| İşleme İşçisi | İşleme binalarını çalıştırır | Tütsühane vb. | Faz 2 |
| Kaptan (Captain) | Tekneye özellik (trait) verir | Tekne | Faz 2 |
| Yönetici (Manager) | Otomasyon (oto-sipariş, oto-satış kuralları) | Liman Ofisi | Faz 3 |

### 11.2 Seviye, maaş ve etki (MVP)

| Seviye | Unvan | Balıkçı maaşı ₵/gün | Satıcı maaşı ₵/gün | Balıkçı etkisi | Satıcı etkisi |
|---|---|---|---|---|---|
| 1 | Acemi (Novice) | 30 | 25 | — | — |
| 2 | Çırak | 45 | 38 | +%5 kapasite, nadir ağırlık +%3 | +%10 kapasite, +%2 fiyat |
| 3 | Usta (Skilled) | 60 | 50 | +%10, +%6 | +%20, +%4 |
| 4 | Kıdemli | 90 | 75 | +%15, +%9 | +%30, +%6 |
| 5 | Uzman (Expert) | 120 | 100 | +%20, +%12 | +%40, +%8 |

**Gerekçe:** Satıcı seviyesi tezgâh yükseltmesine alternatif bir yoldur (Sv.3 Satıcı + Sv.1 Tezgâh ≈ 96 birim/gün), ama maaş olarak kalıcı gider getirir → "tek seferlik yatırım mı, kalıcı gider mi?" kararı. Balıkçı seviyesi daha küçük ama her tekneye taşınabilir bir bonustur.

### 11.3 İşe alma
- **Liman Ofisi → İşe Al:** Her sabah 3 aday yenilenir (rol + seviye + isim + portre).
- Aday seviyeleri Liman Seviyesine göre: Sv.1–2 → yalnızca Acemi; Sv.3+ → Çırak/Usta şansı; Sv.6+ → Kıdemli (Faz 2).
- **İşe alma ücreti** = 2 × günlük maaş. Tutorial'daki ilk Satıcı (Mira) ve ilk Balıkçı (Pell) ücretsizdir.
- MVP'de çalışan sayısı limiti yok (doğal sınır: tekne ve tezgâh sayısı). Faz 2'de İşçi Lojmanı ile limit.

### 11.4 Eğitim
- Liman Ofisinden: Seviye N → N+1 eğitim ücreti = **10 × yeni seviyenin günlük maaşı** (ör. Balıkçı 1→2: 450 ₵).
- Eğitim 1 oyun günü sürer (çalışan o gün çalışmaz → fırsat maliyeti).
- MVP'de maks. seviye 3, Faz 2'de 5.

### 11.5 Atama
- Tekne/tezgâh panelinden "Mürettebat ata" → boştaki uygun çalışanlar listesi. Otomatik atama: yeni tekne alınınca boştaki balıkçı varsa otomatik atanır.
- Boşta (atanmamış) çalışan maaş almaya devam eder → Günlük Raporda "Boşta çalışan" uyarısı.
- İşten çıkarma: ücretsiz, anında. Geri iade yok.

### 11.6 Faz 2 genişlemeleri
- **Moral (0–100):** Maaşın piyasa ortalamasına oranı, Meyhane, dinlenme günleri. Moral < 40 → verim −%20.
- **Özellikler (Traits):** "Erkenci" (06:00'da +1 sefer şansı), "Fırtına Kurdu" (fırtınada çalışır), "Konuşkan" (satıcı +%5 fiyat), "Tembel" (ucuz ama yavaş).
- **Deneyimle seviye:** Eğitim ücretine ek olarak çalışarak XP kazanma.

---

## 12. NPC System

### 12.1 NPC türleri

| Tür | Örnekler | Davranış | Sayı (aynı anda) | MVP |
|---|---|---|---|---|
| **Hikâye karakterleri** | Tobias, Mira, Corvin | Diyalog, görev verme, sabit konum + kısa rutinler | 3 | ✅ |
| **Çalışanlar** | İşe alınan balıkçı/satıcılar | Görev yeri ↔ tekne/tezgâh arasında yürür; seferde görünmez | ≤ 12 (MVP) | ✅ |
| **Müşteriler** | Köylüler, turistler | Harita kenarından gelir → tezgâh kuyruğu → satın alır → gider | ≤ 8 | ✅ |
| **Ortam NPC'leri** | Martılar, kedi, çocuklar, balıkçı yaşlılar | Süs; rastgele dolaşma, tıklanınca küçük tepki | ≤ 10 | ✅ (martı, kedi) |
| **Tüccarlar** | Saltmere/Coralis tüccarları | Sipariş varken teknesiyle iskelede durur | 1–2 | ✅ (Corvin) |
| **Deniz canlıları** | Yunus, zıplayan balık, yengeç, denizanası | Süs; su yüzeyinde kısa animasyonlar | ≤ 6 | ✅ (zıplayan balık, yengeç) |

### 12.2 Hikâye karakterleri (özgün)

| Karakter | Rol | Kişilik | İşlev |
|---|---|---|---|
| **Yaşlı Tobias** (Old Tobias) | Emekli balıkçı, dedenin dostu, mentor | Huysuz ama sıcak, kısa cümleler | Tutorial, ana görev zinciri, ipuçları |
| **Mira** | İlk satıcı | Neşeli, pazarlıkçı | Tezgâh tutorial'ı, satış ipuçları |
| **Pell** | İlk balıkçı | Genç, hevesli, sakar | Tekne tutorial'ı |
| **Corvin Hale** | Saltmere tüccarı | Kibar, hesapçı | Sipariş Panosu, ileride ticaret rotaları |
| *Müfettiş Vell* | Kıyı otoritesi | Bürokrat | Faz 2: lisanslar, liman vergisi |
| *Blackwater Ticaret Şirketi* | Rakip şirket | Soğuk, kurumsal | Faz 3: rakip teklifler, hikâye çatışması |

Diyaloglar kısa (≤ 2 satır/balon), her zaman atlanabilir, i18n anahtarlarıyla tutulur.

### 12.3 NPC hareket sistemi
- **Waypoint grafiği:** Harita üzerinde el ile yerleştirilmiş düğümler ve kenarlar (iskele, meydan, bina kapıları). NPC'ler en kısa yolu grafik üzerinde bulur (küçük grafik → BFS/Dijkstra, maliyetsiz).
- Hareket: 4 yönlü yürüme animasyonu (4 kare), sabit hız, tile'lara snap yok (yumuşak).
- Derinlik sıralaması: Y koordinatına göre (3/4 perspektif).
- **Performans:** Ekran dışındaki NPC'ler animasyon güncellemesi almaz; sadece konumları ilerler. NPC sprite'ları nesne havuzundan (object pool) gelir.

### 12.4 Müşteri simülasyonu (Tezgâh ile bağlantı)
- Müşteri **simülasyon katmanında** bir olaydır (tezgâh kapasitesi formülü, [05 §7.3](05-economy.md)); görsel NPC bu olayın temsilidir.
- Görsel müşteri sayısı simülasyondan bağımsız olarak sınırlanabilir (düşük cihazda 3, normalde 8) → **görsel kalite ekonomiyi etkilemez**.
- Hızlandırılmış zamanda (gece geçişi) görsel NPC üretilmez, yalnızca simülasyon çalışır.

### 12.5 Diğer sistemlerle bağlantılar
- Çalışanlar = Ekonomide maaş gideri + Tekne/Tezgâh çalışma koşulu.
- Hikâye NPC'leri = Görev sisteminin arayüzü.
- Müşteriler = Tezgâh kapasitesinin görselleştirilmesi.
- Tüccarlar = Sipariş/Ticaret sisteminin arayüzü.
