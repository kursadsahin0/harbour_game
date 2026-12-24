# 21 — Genişleme Sistemleri (P15, tam oyun kapsamı)

**Durum:** P15'te uygulandı. Bu belge, MVP dışında kalan veya GDD'de hiç tanımlanmamış sistemlerin tek kaynağıdır.
- **Sayıların tek kaynağı:** `src/data/ext/*.ts`.
- **Kararlar:** [20 §20.6](20-open-decisions-and-risks.md).
- Her sayı başlangıç ayarıdır (tuning v1).

## 21.1 Tasarım ilkeleri
1. **Mevcut çekirdek korunur:** fiyat formülü, tezgâh, toptancı, filo seferleri, Z1 tablosu, günlük görevler, bölge kilitleri, gün döngüsü, 22:00 kuralı.
2. **Yeni sistemler olay veriyoluna bağlanır.** Birbirini doğrudan çağırmaz; tek koşul dili kullanılır (`src/systems/ext/conditions.ts`).
3. **Her açık dünya bölgesinin bir nedeni vardır:** kendine özgü balık, NPC, ticaret malı, keşif noktası ve batık.
4. **Ödüllerin çoğu para dışıdır:** eşya, tarif, koleksiyon, itibar. Para ödülleri küçük ve bir defalıktır (enflasyon önlemi).
5. **Rastgelelik deterministiktir.** Dünya içeriği seed 1303'ten, günlük içerik `seed ⊕ gün`'den türetilir.

## 21.2 Takvim, gün dilimi, mevsim
- **Gün dilimleri:**
  - şafak 06:00–09:00;
  - gündüz 09:00–17:00;
  - akşam 17:00–20:00;
  - gece 20:00–22:00 (ve gece geçişi).
- **Mevsim:** 7 oyun günü sürer; sıra İlkbahar → Yaz → Sonbahar → Kış. 1. gün İlkbahardır.
  - Formül: `mevsim = ⌊(gün−1)/7⌋ mod 4`.
- Saat HUD'u mevsimi de gösterir.

## 21.3 Balıkçılık (genişletilmiş)

### Olta noktaları
| Nokta | Bölge | Derinlik | Erişim |
|---|---|---|---|
| Last Harbor iskelesi (mevcut) | A | sığ | baştan |
| Sandpiper iskelesi | B | sığ | limana yürüyerek |
| Crowhead basamakları | C | sığ | limana yürüyerek |
| Saltmere rıhtımı | D | sığ (haliç) | limana yürüyerek |
| Gizli koylar (keşif) | A–D | sığ | keşfedilince |
| Açık deniz balık alanları (şamandıralı) | A–D | **derin** | kaptan teknesi durunca "E" |

- **Tablo seçimi:** tablo noktanın kendi tablosudur (`src/data/ext/fishingSpots.ts`).
- **Z1 korunur:** Last Harbor iskelesi tam olarak Z1 tablosunu kullanır. Yalnızca koşullu yeni türler (gece, ilkbahar) küçük ağırlıklarla eklenir; EV en fazla %3 değişir (test: `fishingSpots.test.ts`).

### Türler
- **Toplam:** 41 tür + efsaneviler (A: Yaşlı Boz; B, C ve D'nin birer efsanevisi).
- Her türün alanları:
  - TR ve EN adı, nadirlik, taban fiyatı, depo birimi;
  - boy aralığı (cm) ve ağırlık katsayısı;
  - mücadele gücü (0–3);
  - koşullar: gün dilimi, mevsim, hava, derinlik, en düşük olta;
  - kısa açıklama (TR ve EN).
- **Koşul dışı türler:** tablodan çıkarılır.
- **"Mevsiminde" türler:** ağırlığı ×1.5 olur.

### Oltalar
| Olta | Fiyat | Açılma | Bekleme | İsabet penceresi | Ek |
|---|---|---|---|---|---|
| Bambu | başlangıç | — | 2.0–5.0 sn | 0.90 sn | — |
| Fiberglas | 250 ₵ | Liman Sv.2 + Liman Ofisi | 1.6–4.0 | 1.05 | mücadele −1 vuruş |
| Karbon | 1.200 ₵ | Liman Sv.4 + Liman Ofisi | 1.3–3.2 | 1.20 | Rare+ ×1.2; mücadele −2 |
| Usta Oltası | üretilir (Atölye) | Karbon + tarif | 1.0–2.6 | 1.30 | Efsanevi şansı ×2; mücadele −3 |

GDD 03 §5.2 değerleriyle aynı. Usta Olta, Faz 2'den alınarak üretime bağlandı.

### Mücadele
- Gücü 1+ olan türde, isabetten sonra kısa bir mücadele başlar: 3 sn içinde gerekli sayıda dokunma/tıklama (E).
- Gereken vuruş = güce göre 0 / 4 / 6 / 9, sonra olta indirimi ve Sağlam Misina (−1) düşülür; en az 2.
- Perfect isabet +1 başlangıç vuruşu verir. Mücadelede kaçan balık yine de Perfect sayılır (günlük görev kuralı korunur).

### Sürüler
- Her olta noktasında günde 0–2 sürü olur; her biri 40 sn sürer ve yeri köpüren suyla görünür.
- Sürüde bekleme süresi yarıya iner, Rare+ ×2 (GDD 03 §5.3).
- Zamanları `seed ⊕ gün ⊕ nokta` ile belirlenir.

### Boy, ağırlık, rekor
- Boy, türün aralığında üçgen dağılımla seçilir. Ağırlık = katsayı × boy³.
- Fiyat boydan bağımsızdır; tezgâh ekonomisi değişmez.
- Rekorlar ansiklopediye işlenir.

## 21.4 Ansiklopedi ve koleksiyon
- **Kayıt:** her tür için ilk yakalama günü, toplam adet, en uzun boy, en ağır balık. Yakalanmamış türler "???" olarak görünür, ama bölge ve nadirlik ipucu verilir.
- **Bölge koleksiyonu (A, B, C ve D):** tamamlanınca o bölgenin balıkları tezgâhta kalıcı **+%5** satar (GDD 03 §13.5) ve +40 ★ verir.
- **Nadirler koleksiyonu** (bütün Rare+ türler): "Altın Olta Kancası" eşyası; Usta Oltası tarifinin bir parçası.
- **Efsaneviler koleksiyonu** (4 tür): 2.000 ₵ + "Efsane Avcısı" başarımı.
- **Ekran:** arama (ad) ve filtre (bölge, nadirlik, yakalanan/yakalanmayan); genel yüzde.

## 21.5 NPC'ler ve liman yaşamı
| NPC | Bölge | Rol | Kişilik | Hizmet | Zincir |
|---|---|---|---|---|---|
| Yaşlı Tobias | A | mentor | huysuz, sıcak | ana hikâye (mevcut) | "Yaşlı Boz'un Peşinde" |
| Mira | A | satıcı | neşeli, pazarlıkçı | — | "Tezgâhın Ruhu" (3 adım) |
| Pell | A | genç balıkçı | hevesli, sakar | işe alınabilir | "Pell'in Teknesi" (3) |
| Usta Ferro | A | tekne ustası | ağır, titiz | Tersane (yükseltme, tamir, boya) | "Usta İşi" (3) |
| Nell | B | koleksiyoncu | meraklı, dalgın | ansiklopedi ipuçları | "Kabuk ve Pul" (3) |
| Bram | C | emekli dalgıç | kısa konuşur, batıkları bilir | batık ipuçları | "Derinlerin Sesi" (3) |
| Corvin Hale | D | tüccar | kibar, hesapçı | ticaret sözleşmeleri | "Tuz Yolu" (3) |

**Rutin:**
- Her NPC'nin gün içinde 3–4 durağı vardır. Konum, saatin saf bir fonksiyonudur (`npcPositionAt`): duraklar arası yürüme 40 oyun dakikası sürer.
- İş duraklarında NPC sabit durmaz: duraktaki iki gezinme noktasına (1,5 karo) sırayla gider ve döner. Bir gezinme 30 oyun dakikasıdır: 6 dk gidiş, 9 dk bekleme, 6 dk dönüş, 9 dk bekleme. Son gezinme ayrılma saatinden önce biter, böylece sonraki durağa hep duraktan çıkılır. Gece durakları sabittir (uyku). 08:00–19:00 arasında kimse 45 oyun dakikasından uzun kıpırdamadan durmaz (test: `npcs.test.ts`). Yürüdüğü yöne döner.
- Tobias iskeledeki yerinden ayrılmaz (karesi katıdır, görevleri o noktaya bağlıdır); 7–13 saniyede bir öbür yana döner ya da el sallar.
- Gece kendi kapısına döner.
- Ekran dışındaki NPC çizilmez; durum tutulmadığı için kayıt da gerekmez.

**İlişki:**
- Puan 0–100; 5 kademe (20'şer).
- Kaynaklar: diyalog seçimi (+2…+5, günde bir kez), görev adımı (+10), hediye (sevdiği tür +6, diğerleri +2, günde 1).
- Kademe 3 ve 5 küçük kalıcı avantaj verir:
  - Mira: tezgâh +%3;
  - Ferro: tamir −%20;
  - Corvin: liman ücreti −%2;
  - Nell: ansiklopedide sonraki türün ipucu;
  - Bram: batık konumları;
  - Pell: işe alım ücretsiz.

## 21.6 Diyalog
- **Düğümler:** her düğümde bir konuşan, metin ve 0–4 seçenek var.
- **Seçenekler:**
  - koşullar: bayrak, görev durumu, ilişki, liman seviyesi, keşif, eşya, mevsim;
  - etkiler: bayrak, ilişki, görev başlat, eşya ver/al, para, tarif aç, ekran aç.
- **Giriş:** NPC'nin giriş listesindeki koşulu sağlayan ilk kök düğüm (öncelik sırası). Böylece ilerlemeye göre değişen ve tekrar konuşmaya uygun diyaloglar elde edilir.
- **Kayıt:** bayraklar ve "önemli kararlar" kayda girer.
- Metinler 2 satırı geçmez ve her zaman atlanabilir (GDD 08 §12.2).

## 21.7 Görevler
- **Ana hikâye:** mevcut 14 adım değişmez.
- **Karakter zincirleri:** 7 zincir, 34 adım: Tobias 4; Mira, Pell, Ferro, Nell, Bram ve Corvin 5'er. İlk 3 adım değişmez; 4. ve 5. adımlar önceki adım teslim edilince açılır:

| Adım | Görev | Hedef | Ödül |
|---|---|---|---|
| Tobias 4 | Ay ışığında | 1 Ay Pullu Mercan yakala | 250 ₵, 20 ★ |
| Mira 4 | Bereketli hafta | Tezgâhta 100 balık sat | 250 ₵, 15 ★ |
| Mira 5 | Mira'nın sofrası | 6 Çipura teslim et | 300 ₵, 25 ★ |
| Pell 4 | Sabır dersi | Oltayla 40 balık tut | 120 ₵, 10 ★ |
| Pell 5 | Pell denize açılıyor | 8 Kereste + 4 Halat teslim et | 25 ★, 2 Tamir Kiti |
| Ferro 4 | Yedekli çalış | 3 Tamir Kiti üret | 150 ₵, 10 ★, 6 Hurda Metal |
| Ferro 5 | Ustalık eseri | 1 Pirinç Pervane üret | 600 ₵, 35 ★ |
| Nell 4 | Küçük müze | 8 Deniz Kabuğu + 2 Cam Şamandıra teslim et | 200 ₵, 15 ★ |
| Nell 5 | İnci pullu | 1 İnci Orfozu yakala | 350 ₵, 30 ★, Lüks Yem |
| Bram 4 | Derindeki fener | 2 Fener Balığı yakala | 220 ₵, 20 ★ |
| Bram 5 | Soğuk suların kaptanı | Crowhead'de 30 balık tut | 300 ₵, 30 ★, 6 Buz |
| Corvin 4 | Büyük defter | Ticarette 1.500 ₵ satış | 250 ₵, 20 ★ |
| Corvin 5 | Dumanlı lezzet | 8 parti tütsüle | 500 ₵, 35 ★, 6 Teneke |

- Her yeni adım ayrıca +10 ilişki verir. Yeni adımlarda tükenen hedef (keşif noktası, batık, tekne yükseltmesi) kullanılmaz; böylece her şeyi önceden yapmış oyuncu kilitlenmez.
- **Tek seferlik görev toplamı: 50** (14 hikâye + 34 karakter + 2 gizli).
- **Gizli görev:** "Şişedeki Mektup". Bir keşif noktasında başlar ve hazineye götürür.
- **Yeni hedef türleri:**
  - `catchSpecies`, `catchRegion`, `discoverPoi`, `salvage`, `craft`, `process`;
  - `tradeSell`, `deliverItem`, `deliverFish`, `relation`, `upgradeBoat`, `collection`.
- **Görev günlüğü:** Günlük ekranında Hikâye, Karakter ve Gizli bölümleri; aktif hedef HUD izleyicisinde.

## 21.8 Tekneler
- **Yükseltmeler** (GDD 04 §6.4 aynen): Ambar +%25/sv, Motor sefer süresi −%12/sv, Ağ Uncommon+ ×1.15 / ×1.30 / ×1.50.
  - Maliyet tekne fiyatının oranıdır: Ambar ve Motor %30 / %60 / %100, Ağ %25 / %50 / %90.
- **Ön koşullar:**
  - Ağ Sv.n için Ağ Atölyesi Sv.n gerekir (**Ağ Atölyesi hatasının düzeltilmesi**);
  - Ağ Sv.2 ve 3 için "Ağ Takımı" (üretilir), Motor Sv.3 için "Pirinç Pervane" (hazine/üretim) gerekir.
- **Dayanıklılık:**
  - %100 ile başlar; her sefer −%6 (Takviye Kaplama varsa −%3).
  - %50 altında av −%15; %20 altında sefere çıkamaz.
  - Tamir: Tersane'de eksik % × tekne fiyatı × 0,4%, ya da Tamir Kiti (+%40).
- **Boya:** 6 renk, 80 ₵; yalnızca görsel.
- **Sınıf avantajı:**
  - Kayık yakıt yakmaz (mevcut).
  - Motorbot derin balık alanında olta mücadelesinde −1 vuruş.
  - Trol derin batıklarda kurtarma süresini yarıya indirir.

## 21.9 Binalar (yeni)
Hepsi köy ana karasındaki yeni "köy" arsalarına kurulur.

| Bina | Sv.1 | Sv.2 | Sv.3 | Bakım ₵/gün | İşlev |
|---|---|---|---|---|---|
| Baraka | 300 ₵, Liman Sv.1 | 900, Sv.3 | 2.000, Sv.4 | 0 / 5 / 10 | Çalışan kapasitesi 2 / 4 / 6 |
| Liman Ofisi | 600, Sv.2 | 1.800, Sv.3 | — | 5 / 10 | İşe alım, eğitim, olta dükkânı; Sv.2'de 4 aday ve Usta adaylar |
| Zanaat Atölyesi | 800, Sv.2 | 2.500, Sv.4 | — | 5 / 10 | Üretim (1 / 2 kuyruk yuvası) |
| Balık İşleme Tesisi | 1.500, Sv.3 | 4.000, Sv.4 | — | 10 / 20 | İşleme (Sv.1: temizleme, fileto, kurutma, tuzlama; Sv.2: tütsü ve konserve; 2 yuva) |
| Ticaret Merkezi | 2.000, Sv.3 | 5.000, Sv.5 | — | 10 / 20 | Liman ücreti %5 → %3 → %1; günlük sözleşme 1 → 2; kargo +40 |
| Ağ Atölyesi (mevcut + Sv.2/3) | 1.500, Sv.4 | 3.000, Sv.4 | 5.000, Sv.5 | 15 / 25 / 35 | Ağ yükseltme seviyesi tavanı; ağ üretimi |

### Bakım
- Bina ve tekne bakımları her gece 22:00'de tahsil edilir.
- **Borç yok kuralı (GDD 05 §7.6):** kasada ne varsa o kadarı alınır, eksik kalan silinir. Günlük Raporda "ödenemedi" olarak görünür.
- Önceki sürümlerde bakım gösteriliyor ama tahsil edilmiyordu; bu P15'te düzeltildi (D-P15-07).

## 21.10 Çalışanlar
| Rol | Atama | Etki / sv. (1→5) | Maaş ₵/gün (1→5) |
|---|---|---|---|
| Balıkçı | Tekne | Kapasite +0 / 5 / 10 / 15 / 20 %; nadir +0 / 3 / 6 / 9 / 12 % | 30 / 45 / 60 / 90 / 120 |
| Tayfa | Tekne | Sefer süresi −0 / 4 / 8 / 12 / 16 %; yakıt −10 % | 25 / 38 / 50 / 75 / 100 |
| Satıcı | Tezgâh | Kapasite +0 / 10 / 20 / 30 / 40 % | 25 / 38 / 50 / 75 / 100 |
| Depo görevlisi | Depo | Depo +10 / 20 / 30 / 40 / 50 birim | 20 / 30 / 40 / 60 / 80 |
| Usta | Atölye ve Tesis | Üretim süresi −10 / 15 / 20 / 25 / 30 % | 30 / 45 / 60 / 90 / 120 |
| Ticaret görevlisi | Ticaret | Satış +2 / 4 / 6 / 8 / 10 %, alış −2…−10 % | 30 / 45 / 60 / 90 / 120 |

- **Aday havuzu:** her sabah Liman Ofisi'nde 3 aday (Sv.2 binada 4).
- **Aday seviyesi:** Liman Sv.1–2'de yalnızca Sv.1; Sv.3+'ta Sv.2 olasılığı %30; Ofis Sv.2'de Sv.3 olasılığı %10.
- **Ücretler:** işe alım = 2 × maaş. Eğitim = 10 × yeni seviyenin maaşı, 1 gün sürer. Sınır: Baraka kapasitesi.
- **Maaş ödenemezse** çalışan ertesi gün çalışmaz (borç yok kuralı).
- **Çalışanlar isteğe bağlıdır;** tekneler mürettebatsız da sefere çıkar (mevcut kayıtlar bozulmaz, D-P15-06).

## 21.11 Günlük Rapor
- **Ne zaman:** her 22:00'de, gece geçişinin başında açılır. Oyun saati durmaz; rapor bir paneldir.
- **Gelir:** tezgâh, toptancı, sipariş, ticaret, görev ödülleri, hazine ve diğer.
- **Gider:** yakıt, bina bakımı, tekne bakımı, maaş, inşaat, satın alma ve diğer.
- **Net kazanç;** yakalanan balık, seferler, keşifler.
- **Yöntem:** bakiye değişimleri kategorilere ayrılarak toplanır. Kategorisi bilinmeyen değişim "Diğer"e düşer; böylece toplam her zaman gerçek bakiye farkına eşittir.
- Son 7 rapor saklanır.
- Rapor kapanınca, platform izin veriyorsa geçiş reklamı gösterilir (D-P11.1-01'in koşulu artık karşılanıyor).

## 21.12 Ticaret
- **Her limanda bir ticaret noktası vardır** (Last Harbor'da Ticaret Merkezi binasında, öncesinde iskele başında küçük bir tezgâh).
- **Mallar:** kereste, halat, katran, deniz kabuğu, cam şamandıra, hurda metal, buz, tuz, teneke, yelken bezi, inci, balık yağı.
- **Limanların ihtiyaçları** `src/data/ext/trade.ts` dosyasında tanımlı. Satılan mallar:
  - A: kereste, halat, katran;
  - B: kabuk, cam şamandıra;
  - C: hurda metal, buz;
  - D: tuz, teneke, yelken bezi.
- **Fiyat:** `taban × liman çarpanı × endeks`. Satılan her birim endeksi düşürür (−%1,2, taban 0,5); günde %15 toparlanır. Alım endeksi her alımda +%1,5 yükselir.
- **Alış-satış farkı:** aynı limanda alış ≥ satış × 1,25. Aynı yerde al-sat döngüsü her zaman zarar ettirir (test: `trade.test.ts`).
- **Balık satışı:** B, C ve D limanları depodaki balığı nadirlik ve tür grubuna göre çarpanla alır (0,9–1,35).
- **Liman itibarı:** her 50 ₵ işlem 1 puan; Sv.1–5 satışa +%0 / 2 / 4 / 6 / 8 ekler.
- **Sözleşmeler:** "N adet X'i Y limanına 2 gün içinde getir"; ödül değer × 1,3 + itibar.
- **Kargo:** eşya ambarıyla sınırlıdır.
- **Saltmere ticareti açıktır** (D-P13-07 güncellendi).

## 21.13 Keşif
- Her A–D bölgesinde 5–6 keşif noktası (POI) vardır.
- Kara noktaları, o bölgenin limanından yürüyerek erişilebilen hücrelerden seed 1303 ile seçilir. Deniz noktaları, erişilebilir su hücrelerinden seçilir (test: `poiPlacement.test.ts`).

| Tür | Ödül |
|---|---|
| Gizli koy | Yeni olta noktası (özel tablo) + 5 ★ |
| Manzara | 5 ★ + yakındaki batığı haritada işaretler |
| Toplama noktası | Günde bir 1–3 malzeme (dalgaodunu, kabuk, cam şamandıra, tuz kabuğu) |
| Kalıntı | Bir defalık koleksiyon eşyası + 50–150 ₵ |
| Bölge olayı | Belirli saat veya mevsimde özel ödül (ör. B'de gece kaplumbağaları) |

- **Bulma:** yürürken 1,6 karo, tekneyle 3 karo yakınına gelince. Bulunan nokta haritada görünür.
- **D-P13-05 güncellendi:** keşfe anlamlı ödüller eklendi.

## 21.14 Batıklar ve hazine
- **Batıklar:** A, B, C ve D'de 2'şer, toplam 8.
  - Sığ batık: Kanca (üretilir).
  - Derin batık: Dalış Takımı + en az Motorbot sınıfı kaptan teknesi.
- **Kurtarma:** tekne batığın yanında dururken "E". 1 oyun saati sürer (Trol ile 30 dk) ve kaptan teknesini değil, filonun en iyi teknesinin dayanıklılığını %5 düşürür.
- **İçerik:** her batığın sabit bir ödül tablosu vardır (eşsiz kalıntı, malzeme, harita parçası, bazen tekne parçası). 3 günde bir küçük "kalıntı" malzemesi yeniden çıkar.
- **Hazine haritaları:** 3 harita × 3 parça. Parçalar batıklardan, kalıntılardan ve NPC zincirlerinden gelir.
  - Tamamlanan harita bir kazı yerini ipucuyla ve haritada X ile gösterir. Kazı için Kürek gerekir.
  - Sandıkta 800–2.500 ₵, bir kalıntı ve bir tekne parçası bulunur:
    - Pirinç Pervane: Motor Sv.3 ön koşulu;
    - Fırtına Yelkeni: yağmurda sefer süresi −%10;
    - Altın Ağ: filo nadirliği ×1,05.

## 21.15 Üretim (crafting)
- **Tarif alanları:** girdiler, süre (oyun dakikası), maliyet (₵), açılma koşulu (bina, NPC zinciri, keşif), çıktı.
- **Kategoriler:** balıkçılık (Sağlam Misina, Usta Oltası, Lüks Yem), ağlar (Ağ Takımı), tekne parçaları (Takviye Kaplama, Tamir Kiti, Pirinç Pervane), liman ekipmanı (Fıçı, Buz Sandığı), keşif araçları (Kanca, Dalış Takımı, Kürek, Dürbün), koleksiyon (Balık Trofesi).
- **Kuyruk:** girdiler sıraya eklenirken tek işlemle düşülür; iptal edilirse tam iade edilir. Çıktı süre dolunca ambara girer. Ambar doluysa çıktı bekler, kaybolmaz.

## 21.16 Balık işleme
| Yöntem | Girdi | Süre | Malzeme | Ürün değeri (balık taban × birim ×) | Bina |
|---|---|---|---|---|---|
| Temizleme | her balık | 10 dk | — | 1,15 | Sv.1 |
| Fileto | Uncommon+ | 20 dk | — | 1,35 | Sv.1 |
| Kurutma | Common/Uncommon | 60 dk | — | 1,45 | Sv.1 |
| Tuzlama | her balık | 40 dk | 2 balık birimi başına 1 tuz | 1,70 | Sv.1 |
| Tütsüleme | her balık | 60 dk | 3 birim başına 1 kereste | 1,85 | Sv.2 |
| Konserve | Common/Uncommon | 30 dk | 4 birim başına 1 teneke | 2,00 | Sv.2 |

- Ürünler ticaret noktalarında satılır. Liman talebi ürüne göre değişir:
  - D: konserve ×1,3, tuzlu ×0,9;
  - B: tütsü ×1,3, fileto ×1,2;
  - C: kurutulmuş ×1,3, tuzlu ×1,2.
- Last Harbor ticaret noktası ürünleri ×1,0 ile alır.
- **Denge:** malzeme ve zaman dahil, işlemenin net kazancı ham tezgâh satışına göre %+10 ile +%45 arasındadır. Ancak tezgâh kapasitesine takılmaz (simülasyon: `processing.test.ts`).

## 21.17 Başarımlar
- 9 kategoride 40 başarım; bazıları gizli.
- Koşullar sayaçlardan ve durumdan okunur. Ödüller ★, küçük ₵ veya eşyadır.
- Açılınca bildirim gelir; kayıtta saklanır. Günlük görevlerden ayrı bir sistemdir.

## 21.18 Ses ve müzik
- Bütün sesler çalışma anında Web Audio ile üretilir; dosya ve lisans gerekmez (D-P15-09).
- **Efektler:** fırlatma, ısırma, makara, yakalama, para, menü, NPC, motor, kapı.
- **Ortam:** dalga, rüzgâr, yağmur, martı. Bölgeye göre karışım değişir.
- **Müzik:** bölgeye göre ölçek ve tempo seçen özgün, üretken (generative) bir ezgi.
- **Ayarlar:** genel, müzik ve efekt sesi; sessize alma. Platform duraklatması ve platform ses kapatma sinyali sesi keser.

## 21.19 Dil
- TR ve EN. Kaynak metin Türkçedir; İngilizce tablo `src/i18n/en.ts` dosyasındadır.
- Eksik anahtar testi (`i18n.test.ts`) bütün `t('…')` çağrılarını ve veri tablolarını tarar.
- Dil, ses gibi ayarlarla birlikte ayrı bir ayar anahtarında saklanır (`lastharbor.settings.v1`); yeni oyunda da korunur.
- İlk açılışta oyun her zaman Türkçe başlar (D-P15-17); İngilizce Ayarlar'dan seçilir ve seçim saklanır.

## 21.20 Eğitim
- Her adım ancak bir öncekinden sonra açılır, ve bir oyun olayıyla tamamlanır:
  1. hareket;
  2. iskeleye git;
  3. olta at;
  4. balık tut;
  5. depoya bak;
  6. tezgâhta sat;
  7. Tobias'la konuş;
  8. tekne al;
  9. kaptan teknesine bin;
  10. deniz haritasını aç;
  11. liman ekranından bir bina kur ya da yükselt;
  12. başka bir limana git (diğer limanlar liman Sv.3 ister; bu yüzden bina adımından sonra gelir).
- **İpucu konumu:** üstte, görev izleyicisinin altında, dokunmatik kontrollerin ve önemli düğmelerin dışında. Konum `tutorialLayout.ts` ile hesaplanır; 375 × 667, 667 × 375 ve 1280 × 720 testleri var.
- **Kayıt:** tamamlanan adımlar kaydedilir; ayarlardan sıfırlanabilir.

## 21.21 Kayıt (v4)
- **Şema:** v4 = v3 + zorunlu `ext` bloğu.
- **Migrasyon:** v3 → v4, `ext`'i güvenli varsayılanlarla oluşturur. Eski kayıttaki boyutsuz yakalamalar ansiklopediye işlenmez; v3'te tür kaydı yoktu.
- **Okuma:** `ext`'in her alt bölümü ayrı ve hoşgörülü okunur. Bozuk bir bölüm varsayılana döner ve uyarı yazılır; diğer bölümler korunur.
