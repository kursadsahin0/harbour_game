# 01 — High Concept & Game Vision

> GDD Bölüm 1–2 · Durum: **Taslak v0.1 (P01)** · Bağlı dokümanlar: [02](02-core-loop-and-mechanics.md), [16](16-mvp-and-roadmap.md), [19](19-art-direction.md)

---

## 1. High Concept

**LAST HARBOR**, oyuncunun dedesinden kalan, terk edilmiş ve çürümeye yüz tutmuş bir balıkçı limanını önce yaşayan bir balıkçı köyüne, sonra bölgenin en büyük ticaret limanına dönüştürdüğü, **2D detaylı pixel art bir liman yönetimi / balıkçılık / tycoon** oyunudur.

| Alan | Karar |
|---|---|
| Tür | Harbor Management + Fishing Sim + Economy/Tycoon (hafif idle öğeli) |
| Kamera | Top-down 3/4 açılı (ortografik), kaydırılabilir & yakınlaştırılabilir liman haritası |
| Platform | Web oyun portalları: CrazyGames, GameDistribution, Poki, GamePix (masaüstü + mobil tarayıcı); ayrıntı [17 §29.6](17-technical-constraints.md) |
| Kontrol | Mouse ve touch, tek parmakla oynanabilir |
| Oturum | 5–20 dakikalık oturumlar; bir oyun günü ≈ 5 dk 40 sn |
| Hedef kitle | 12+ yaş, rahat (cozy) yönetim oyunu sevenler, idle/tycoon oyuncuları, mobil web oyuncuları |
| Ton | Sakin, atmosferik, umutlu; deniz, rüzgâr, martılar. Stres yok, iflas/game over yok |

**Tek cümle (elevator pitch):**
> "Son balıkçı limanını kurtar: oltayla başla, filonu kur, pazarı canlandır, deniz feneri yeniden yandığında liman da yeniden doğsun."

**Hikâye zemini (özgün):**
Gri Kıyı (*Gray Coast*) boyunca büyük balıkçılık şirketleri denizi tüketip gitmiştir. Geriye kalan tek bağımsız liman, oyuncunun dedesine ait olan **Last Harbor**'dır: çökmüş bir iskele, kırık bir tezgâh, sönmüş bir deniz feneri. Emekli balıkçı **Yaşlı Tobias** oyuncuyu karşılar ve ona ilk oltayı verir. Oyunun uzun vadeli hedefi limanı bölgenin ticaret merkezine dönüştürmek ve kıyıdaki diğer limanlarla ticaret ağı kurmaktır.

**Benzersiz satış noktaları (USP):**
1. **İki katmanlı balıkçılık:** Aktif (oltayla, zamanlama mini oyunu) + pasif (teknelerin otomatik seferleri). Aktif oyun her aşamada ödüllendirilir (nadir balık şansı, "balık sürüsü" olayları).
2. **Görünür, yaşayan liman:** Her satın alma haritada fiziksel karşılığı olan bir değişikliktir — yeni tekne iskeleye yanaşır, çalışanlar yürür, müşteriler tezgâha gelir.
3. **Anlamlı ekonomi:** Darboğazlar (iskele yeri, depo, tezgâh kapasitesi, talep doygunluğu) oyuncuyu sürekli "neye yatırım yapmalıyım?" sorusuyla karşı karşıya bırakır.
4. **Restorasyon hissi:** Harap → canlı dönüşüm, pixel art'ın en güçlü olduğu "önce/sonra" duygusunu kullanır.

---

## 2. Game Vision

### 2.1 Deneyim hedefleri (Design Pillars)

| # | Sütun | Anlamı | Tasarımda ne demek |
|---|---|---|---|
| P1 | **Büyümeyi gör** | İlerleme ekranda görünmeli | Her yatırım haritaya sprite/animasyon ekler; sayılar tek başına ödül değildir |
| P2 | **Her zaman bir sonraki hedef** | Oyuncu hiç "ne yapacağım?" dememeli | Ana görev zinciri + günlük görevler + siparişler; kısa (dakika), orta (gün), uzun (hafta) hedefler |
| P3 | **Rahat ama düşündüren** | Ceza yok, ama karar var | İflas/game over yok; darboğazlar ve fırsat maliyeti üzerinden strateji |
| P4 | **Elle dokunulan deniz** | Aktif oyun hep değerli | Olta mini oyunu, balık sürüsü olayları, efsanevi balıklar yalnızca aktif oyunla |
| P5 | **Atmosfer** | Pixel art + ses + gün döngüsü | Hareketli su, ışık değişimi, yağmur, martılar, ahşap gıcırtısı |

### 2.2 Oyuncu fantezisi
"Ben bu limanı sıfırdan ayağa kaldırdım." Oyuncu kendini önce bir balıkçı, sonra bir işletmeci, en sonunda bir ticaret baronu olarak hisseder. Bu üç kimlik oyunun üç ana evresine karşılık gelir (bkz. [10 — Progression](10-quests-and-progression.md)):

| Evre | Kimlik | Liman Seviyesi | Odak |
|---|---|---|---|
| I. Restorasyon | Balıkçı | 1–5 | Olta, kayık, tezgâh, ilk depo, deniz feneri |
| II. İşletme | Liman işletmecisi | 6–12 | Filo, balık pazarı, işleme tesisleri, çalışan yönetimi |
| III. Ticaret | Ticaret baronu | 13–20 | Kargo gemileri, ticaret rotaları, yeni bölgeler, konteyner limanı |

**MVP yalnızca Evre I'i kapsar** (Liman Seviyesi 1→5, deniz fenerinin restorasyonu ile biter).

### 2.3 Oyuncunun ne yapmaması gerektiği (anti-hedefler)
- Uzun süre hiçbir şey yapamadan beklemek (beklemeyi her zaman alternatif bir aktivite doldurmalı).
- Ekonomide geri dönülemez bir çıkmaza girmek (soft-lock). Kural: **Olta + toptancı her zaman çalışır**, oyuncu her durumda para kazanabilir.
- Reklam izlemeye zorlanmak. Ekonomi **reklamsız** dengelenir; reklamlar yalnızca hızlandırıcıdır.
- Karmaşık menülerde kaybolmak. Her sistem haritadaki bir bina/nesneye dokunularak açılır.

### 2.4 Başarı ölçütleri (yayın sonrası hedef KPI'lar — tahmini)
| Metrik | Hedef | Gerekçe |
|---|---|---|
| İlk tekne satın alma oranı | ≥ %70 | Çekirdek döngünün ilk "aha" anı; tutorial'ın başarısını ölçer |
| D1 retention | ≥ %25 | Web portallarında casual/idle türü için makul hedef (doğrulanmalı; platformların ölçüm imkânına bağlı) |
| Ortalama oturum | ≥ 12 dk | ~2 oyun günü |
| MVP finaline ulaşma (deniz feneri) | ≥ %20 | Çekirdek döngünün 90–120 dk sürdürülebildiğinin kanıtı |
