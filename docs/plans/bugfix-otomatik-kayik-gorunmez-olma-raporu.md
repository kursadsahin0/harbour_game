# Bugfix — Otomatik Seferdeki Kayığın Görünmez Olması

Durum: **düzeltildi, geliştirici onayı bekleniyor.** P13.6 çalışmalarına devam edilmedi, kapsam genişletilmedi.

## 1. Özet

| Konu | Sonuç |
|---|---|
| Belirti | Sefere gönderilen Kayık limandan çıkıyor, birkaç saniye sonra açık denizde, ekranın ortasında yok oluyor; dönüşte aynı noktada birden beliriyor |
| Kök neden | `boatPose` (P07) seferin ortasında teknenin görüntüsünü **bilerek** gizliyordu (`visible: false`). Gizlenme noktası `seaExit` rotasının sonu (38, 27,6): P07'de bu nokta harita kenarının dışıydı. P13.1'den beri aynı nokta açık dünyanın içinde, kameranın gördüğü sığ su. Sprite yok edilmiyor, kırpılmıyor, yanlış yere de konmuyordu |
| Düzeltme | Sefer ortasında tekne gizlenmiyor. Her yanaşma yerinin teknesi rota sonunun hemen ötesindeki kendi **balık istasyonuna** gidiyor, orada yerinde sallanarak bekliyor ve aynı noktadan eve dönüyor. Sefer süresi, av, ekonomi ve kayıt değişmedi |
| Testler | `npx tsc --noEmit` temiz. `npm test` **92 dosya / 1109 test geçti** (önce 90 / 1093; +2 dosya, +16 test). Yeni testlerin 14'ü eski kodla **kırılıyor**, düzeltmeyle geçiyor |
| Build | local, gamepix, crazygames başarılı. Her build yalnızca kendi SDK'sını içeriyor; `harborDev` hiçbir build'de yok; yeni npm bağımlılığı yok |
| Tarayıcı | Hata yeniden üretildi ve ölçüldü (§3). Düzeltme sonrası tam seferler zoom 1 ve zoom 2'de izlendi: **0 gizli kare** (§7). Gerçek telefonda test yapılmadı |

## 2. Kullanılan skill'ler

- **router**: Phaser 4.2.1 (`package.json`) + TypeScript. Görev: sprite yaşam döngüsü, görünürlük, kamera ve chunk incelemesi.
- **phaser-core**: Phaser nesne yaşam döngüsü (`setVisible`, `active`, `scene`, `destroy`), kamera `worldView` ölçümü, sahne `postupdate` olayıyla kare kare kayıt.
- **camera-systems**: kamera takibinin ve zoom'un tekne görünürlüğünü etkileyip etkilemediğinin ayrıştırılması (kamera uzaklaşıp geri döndüğünde aynı sprite).
- Yeni skill yüklenmedi. Skill–proje kararı çelişkisi: **yok**.

## 3. Sorunun yeniden üretilmesi

Ortam: Vite geliştirme sunucusu, 960×540 (zoom 1). Kayıt: sizin gün 3 kaydınız (Kayık 1, iskele 1). Test öncesinde anlık görüntüsü alındı, sonunda bayt bayt geri yüklendi (§9).

1. Oyunu başlat; `boat-1` (Kayık) iskelede `docked`.
2. Kayığı Z1'e sefere gönder. Filo panelinin kullandığı çağrı: `world.expeditions.dispatch('boat-1', 'z1')` → 75 s sefer.
3. Kaptan teknesini rotanın yanına (30, 26) götür ve tekneyi izle. Kamera kaptanı izliyor; filo teknelerini izleyen ayrı bir kamera modu yok.
4. Sahnenin `postupdate` olayında her kare kaydedildi: sefer durumu, geçen süre, sprite'ın `visible`, `active` ve `scene` değerleri, konumu, derinliği, kamera `worldView` içinde olup olmadığı.

### Kaybolma anı (ölçülen)

| Alan | Kaybolmadan önceki kare | Kaybolma karesi |
|---|---|---|
| Sefer durumu | `at-sea` | `at-sea` (sefer sürüyor) |
| Seferde geçen süre | 7 999 ms | **8 000 ms** (`LEG_MAX_MS`) |
| Dünya koordinatı | ≈ (38,0, 27,6), çıkış rotasının sonu | Sprite yuvaya (15,0, 20,6) taşınmış, gizli |
| Sahne koordinatı | ≈ (646, 579) | (390, 341) |
| `visible` | true | **false** |
| `active` / sahnede / yok edilmiş mi | true / evet / hayır | true / evet / **hayır** |
| Kamera görüş alanı | (64, 226, 960×540, zoom 1): **tekne içinde** | aynı |
| Derinlik | `base.y + 1` (doğru sıra) | 342 |

Dönüşte de simetrik olarak ölçüldü: seferin 67. saniyesinde (`returnsAt − 8 s`) tekne (38,5, 28,1) noktasında, kameranın içinde **birden belirdi** (ekran görüntüsü 03).

### Elenen olasılıklar

| Soru | Cevap (ölçüm) |
|---|---|
| Tekne nesnesi bellekte mi? | Evet, `BoatSystem.boats[0]` |
| Sefer aktif mi? | Evet, `at-sea`, `trip` dolu |
| Sprite yok edilmiş mi? | Hayır (`active: true`, `scene` dolu, display list'te) |
| Sprite görünmez mi yapılmış? | **Evet**: `HarborFleet.draw` → `setVisible(pose.visible)`, `boatPose` → `visible: false` |
| Kamera sınırları dışında mı? | Hayır, kaybolduğu an kameranın içinde |
| Yanlış chunk / hatalı dünya koordinatı? | Hayır. `HarborFleet` chunk sistemine bağlı değil, dünya → sahne dönüşümü `toScreen` ile doğru (dönüşte göründüğü yer rotayla birebir) |
| Derinlik yüzünden arkada mı? | Hayır, `visible` false |
| Sefer bittiği için mi kaldırıldı? | Hayır, sefer sürüyordu |
| Kamera takibi bıraktı mı? | Hayır, kamera kaptanı izliyor; tekne görüş alanındaydı |
| Offscreen culling? | Projede filo sprite'ları için culling yok |

## 4. Gerçek kök neden

`src/systems/boatRoute.ts` → `boatPose()` (P07):

```ts
// P07: "away at sea (hidden; the fleet screen shows progress)"
return { tx: berth.tx, ty: berth.ty, visible: false, moving: false, flip: false, loaded: false };
```

- P07'de tekne `seaExit` rotasıyla "haritanın sağ alt kenarından" çıkıyordu (GDD 11 §18.3). Rota sonu `tx 38` harita dışıydı. Gizlemek doğruydu, çünkü tekne gerçekten ekrandan çıkmış oluyordu.
- **P13.1 açık dünyası** haritayı −64…191 tile'a genişletti. `tx 38` artık dünyanın içinde, kaptanın gidebildiği sığ su (P13.1 raporu §235: "`seaExit` rotası `tx 38`'e gidiyor. Bu yalnızca görsel, değişmedi."). Gizleme kuralı ise güncellenmedi.
- Sonuç: kamera o bölgeyi gösterdiğinde (kaptan teknesiyle takip edildiğinde) tekne açık denizde, gözün önünde siliniyor.

## 5. Uygulanan düzeltme

| Dosya | Değişiklik |
|---|---|
| `src/data/harborLayout.ts` | `HARBOR_LAYOUT.seaStations`: yanaşma yeri başına bir balık istasyonu, rota sonunun hemen ötesindeki sığ suda (39,5, 27) · (41,3, 28,6) · (43,1, 27) · (44,9, 28,6) · (46,7, 27). Yeni yardımcılar `seaStation(i)` ve `tripRoute(berth, i)` = mevcut `berthRoute` + istasyon. `berthRoute` ve `seaExit` **aynen** kaldı |
| `src/systems/boatRoute.ts` | Sefer ortası artık `visible: true`, rotanın son noktasında (istasyon), `moving: false`, geliş yönüne bakar. Gidiş ayağının bittiği, dönüş ayağının başladığı nokta aynıdır, sıçrama olmaz |
| `src/entities/HarborFleet.ts` | `boatPose`'a `tripRoute(berth, boat.berth)` veriliyor; açıklama güncellendi |

- **Değişmeyenler**: sefer süresi ve ayak süreleri (`legDuration`, %20 / en çok 8 s), `ExpeditionSystem`, `BoatSystem`, av, depo, ekonomi, kayıt şeması, kaptan teknesi, kamera, chunk sistemi.
- **Neden istasyon?** Tek bir ortak nokta olsaydı aynı anda seferdeki tekneler üst üste binerdi. Yanaşma yeri benzersiz olduğundan istasyon da benzersizdir.
- İstasyonların hepsi A bölgesinde (her zaman açık), `ShallowWater` üzerinde ve birbirinden en az bir tekne sprite'ı kadar uzakta (test).
- Sprite yaşam döngüsü zaten doğruydu: tekne başına bir kez oluşturuluyor, hiç yok edilmiyor; yalnızca konum ve görünürlük değişiyor. Sprite ile sefer verisi ayrı: `HarborFleet` `BoatSystem`'i yalnızca okuyor.

## 6. Önceki ve sonraki davranış

| Sefer evresi | Önce | Sonra |
|---|---|---|
| `docked` | Yuvada görünür | Aynı |
| `at-sea`, gidiş (ilk %20, ≤ 8 s) | Rotada, dalga iziyle | Aynı rota + istasyona son kısa ayak |
| `at-sea`, sefer ortası | **Gizli** (sprite yuvaya alınıp saklanıyor) | **İstasyonunda görünür**, yerinde sallanıyor, dalga izi yok |
| `at-sea`, dönüş (son %20, ≤ 8 s) | Rota sonunda **birden beliriyor**, yüklü | İstasyondan yola çıkıyor, yüklü, kesintisiz |
| `unloading` | Yuvada görünür, yüklü | Aynı |
| `waiting-storage` | Yuvada görünür, kasa balonu | Aynı |
| `returned` | Yuvada görünür, tik balonu | Aynı |
| 22:00 (gece) | Seferler hemen biter, tekne yuvaya | Aynı (GDD 3.2/6.2 kuralı; bkz. §10) |

## 7. Düzeltme sonrası tarayıcı doğrulaması

| Senaryo | Kare | Gizli kare | En büyük kare adımı | Sonuç |
|---|---|---|---|---|
| Zoom 1, eski seferin sonu: dönüş → boşaltma → dönmüş | 960 | 0 | 1,75 px | **PASS** |
| Zoom 1, yeni sefer: 8 s sınırı geçildi (t = 10,2 s), sprite istasyonda (680, 587) | 613 | 0 | 1,78 px | **PASS** |
| Zoom 1, sefer sürerken 22:00: sefer bitti, tekne yuvada görünür; kaptan D-P13-08 ile son limana | 1 671 | 0 | — | **PASS** (mevcut gece kuralı) |
| Zoom 2 (1280×720), tam sefer: gidiş → istasyon → dönüş → boşaltma → dönmüş | 4 951 | 0 | 1,77 px | **PASS** |
| Zoom 2, kamera uzağa (20, −30) ve geri: chunk'lar boşaltılıp yeniden kuruldu; aynı sprite nesnesi, uzaktayken görünür (ekran dışı), dönünce ekranda (720, 514) | — | 0 | — | **PASS** |
| Dönüş yeri | — | — | — | Kendi yuvası (390,4, 339,8) = yuva 0 |

### Ekran görüntüleri (`docs/plans/bugfix-otomatik-kayik/`)

1. `01-once-sefer-basi-gorunur.jpg`: **önce**, t ≈ 5 s, Kayık çıkış rotasında görünür.
2. `02-once-sefer-ortasi-kayip.jpg`: **önce**, sefer ortası, Kayık denizde yok (gizli).
3. `03-once-donuste-birden-beliriyor.jpg`: **önce**, t = 67 s, Kayık (38,5, 28,1) noktasında birden belirdi.
4. `04-sonra-10sn-istasyonda-zoom1.jpg`: **sonra**, t = 10,2 s (eski 8 s sınırının ötesi), istasyonda görünür, zoom 1.
5. `05-sonra-istasyonda-zoom2.jpg`: **sonra**, istasyonda görünür, zoom 2 (kaptan teknesinin altındaki küçük kayık).
6. `06-sonra-donus-zoom2.jpg`: **sonra**, dönüşten hemen önce, zoom 2.
7. `07-sonra-iskelede-donmus.jpg`: **sonra**, iskelede, "döndü" tik balonuyla.

## 8. Yeni testler (+16)

### `src/systems/boatVisibility.test.ts` (11, saf)

| Test | Kapsam |
|---|---|
| Yuva 0–4: seferin her anında görünür, tek parça yol (5 test) | 75 / 66 / 20 / 5 s'lik seferlerde 60 fps adımlarla `visible` hep true; iki ayak sınırında da kare başına < 1 tile (ışınlama yok) |
| İstasyonda bekler, iki ayağın buluştuğu nokta | Sefer ortası = kendi istasyonu; gidiş sonu ve dönüş başı istasyonda |
| İstasyonlar ayrı, açık su, ev bölgesinde | Sığ su, tekne geçebilir, A bölgesi, ekranda bir sprite boyundan uzak, rota sonundan istasyona yol suda |
| Eski rota değişmedi | `tripRoute` = `berthRoute` + istasyon; bilinmeyen yuva → ilk istasyon |
| Chunk sınırı geçişi | Gidiş yolu birden fazla chunk'tan (CHUNK_SIZE 32) geçer, hiç boşluk yok |
| Negatif dünya koordinatları | Negatif yuva ve rotada seferin her anı görünür, sayılar sonlu, ortada rota sonunda |
| Zoom 1 ve 2 | Tekneye ortalanmış kamera her iki zoom'da tekneyi içerir; görüntü kameradan bağımsızdır |

### `src/entities/HarborFleet.test.ts` (5, gerçek `HarborFleet` + gerçek `GameWorld`; Phaser yerine yalnızca çizim yapan sahte sahne)

| Test | Kapsam |
|---|---|
| Başta, sefer boyunca, boşaltmada ve yuvada çizili | Kare kare 120 s: sprite hep görünür, gölge görünür, hiç yok edilmez; istasyon görüldü; kendi yuvasına döner; sprite sayısı sabit (yeniden oluşturma yok) |
| Depo doluyken bekleme | `waiting-storage` sırasında görünür, kasa balonu açık, yuvada |
| Birden fazla tekne aynı anda | 3 Kayık: hepsi görünür, her biri kendi yuvasının istasyonunda, konumlar farklı |
| Sprite yeniden oluşturulunca | Yeni `HarborFleet` aynı tekneyi aynı yere çizer; tekne/sefer verisi bayt bayt aynı kalır |
| Kamera bağımsızlığı | `HarborFleet` kamera girdisi almaz; görünürlük yalnızca sefer durumu |

**Eski kodla karşılaştırma**: `boatPose`'un eski gizleme satırı geçici olarak geri konunca bu testlerin 14'ü kırıldı (düzeltmeyle hepsi geçiyor).

### Değişen mevcut test (gevşetilmedi)

`src/systems/boatRoute.test.ts` › "sails out empty, is away mid-trip…": `expect(away.visible).toBe(false)` satırı **hatanın kendisini** doğruluyordu. Yerine daha sıkı bir beklenti kondu: sefer ortasında tekne rota sonundaki noktadadır ve `visible: true, moving: false, loaded: false`. Testin geri kalanı (gidiş başı, dönüş sonu, 8 s sınırında rota sonu) aynen duruyor. Başka hiçbir test değişmedi veya silinmedi.

## 9. Test, build ve regresyon sonuçları

- `npx tsc --noEmit`: temiz.
- `npm test`: **92 dosya / 1109 test geçti**. Regresyon:
  - kaptan teknesi hareketi ve yanaşma;
  - filo seferleri ve boşaltma, depo, balık envanteri, tekne ödülleri;
  - save v2 / v3 / v4 ve göçler (şema değişmedi);
  - kamera ve chunk testleri;
  - 22:00 D-P13-08 testleri;
  - gün/gece, P13.6 erişim ve harita testleri.
- Build'ler:

| Build | Sonuç | SDK | `harborDev` |
|---|---|---|---|
| `npm run build:local` | ✓ (~1,71 MB) | GamePix 0, CrazyGames 0 | yok |
| `npm run build:gamepix` | ✓ | yalnızca GamePix | yok |
| `npm run build:crazygames` | ✓ | yalnızca CrazyGames | yok |

- `package.json` ve `package-lock.json` değişmedi.
- Tarayıcı kaydınız: testten önce alınan anlık görüntü (gün 3, v3) sonunda bayt bayt geri yüklendi: `restoredExactly: true`, SHA-256 `ea762614…8ab02`. Sekme oyun dışı bir sayfada bırakıldı.

## 10. Bilinen sorunlar ve sınırlamalar

1. **Gece ve "Hemen Dön"**: 22:00'de (GDD: seferler gece hemen biter) veya ödüllü "Hemen Dön" ile sefer anında tamamlanır. Tekne istasyondan yuvasına **o karede** geçer. Önce de aynı geçiş vardı, ama tekne gizli olduğu için fark edilmiyordu. Bu mevcut yaşam döngüsü kuralıdır ve değiştirilmedi. Gece geçişinde kaptan da son limana taşındığından kamera genelde orada değildir.
2. İstasyonlar Z1 (Liman Sığlığı) için uygun bir yerde. Z2 seferindeki tekne de aynı istasyonda bekler. Bölgelerin dünyadaki gerçek konumuna giden ayrı rotalar P13.0'da P13.7'ye önerilmişti; bu düzeltme bunu yapmaz.
3. Filo tekneleri kaptan teknesine engel değil (P13.4'ten beri bilinçli). Kaptan, istasyondaki teknenin üzerinden geçebilir.
4. Dalga izi yalnızca ayaklarda var; istasyonda bekleyen tekne yalnızca sallanır. Balık tutma animasyonu yok (yeni özellik eklenmedi).
5. Filo teknesini takip eden ayrı bir kamera modu yok. "Takip" kaptan teknesiyle yanında seyrederek yapılıyor (sorun da böyle üretildi).
6. Gerçek telefonda test yapılmadı.

## 11. Değişen dosyalar

**Kod**
- `src/data/harborLayout.ts`: `seaStations`, `seaStation`, `tripRoute`
- `src/systems/boatRoute.ts`: sefer ortası görünür, istasyonda
- `src/entities/HarborFleet.ts`: `tripRoute` kullanımı, açıklama

**Test**
- `src/systems/boatVisibility.test.ts` (yeni)
- `src/entities/HarborFleet.test.ts` (yeni)
- `src/systems/boatRoute.test.ts` (§8'deki tek beklenti)

**Doküman**
- `docs/plans/bugfix-otomatik-kayik-gorunmez-olma-raporu.md` (bu rapor)
- `docs/plans/bugfix-otomatik-kayik/` (7 ekran görüntüsü)

GDD'ye dokunulmadı. P13.6 ve P13.7'ye geçilmedi.
