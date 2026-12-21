# 19 — Art Direction (Ek bölüm)

> Bağlı dokümanlar: [11 World](11-world-weather-time.md), [12 UI](12-ui-ux-and-controls.md), [16 MVP varlık bütçesi](16-mvp-and-roadmap.md)
>
> ⚠️ **Referans görsel eksik:** `docs/reference/last-harbor-reference.png` P01 sırasında projede bulunamadı. Bu doküman brief'te tarif edilen referans özelliklerine dayanır. Görsel eklendiğinde bu doküman gözden geçirilmeli (palet, piksel yoğunluğu, perspektif açısı).

---

## 19.1 Hedef görünüm
**Yoğun detaylı, atmosferik, izometrik (2:1) pixel art liman.** Ekrana bakıldığında "yaşayan bir liman" hissi: su sürekli hareket eder, martılar uçar, insanlar yürür, tekneler sallanır, kasalar ve ağlar her köşededir. Basit, düz renkli veya geometrik yer tutucu görseller **final kalite kabul edilmez** ([18 AC-42](18-acceptance-criteria.md)).

### Korunacak referans özellikleri (brief'ten)
| Özellik | Uygulama |
|---|---|
| Ahşap iskeleler | Tahta tahta okunur, yıpranmış, direkli, halat ve lastik usturmaçalı |
| Suda yüzen tekneler | 2–4 karelik sallanma animasyonu, su çizgisinde köpük |
| Balıkçı tekneleri ve büyük gemiler | Kayık → Motorbot → Trol boyut hiyerarşisi net (≈ 24 / 40 / 64 px uzunluk) |
| Balık tezgâhları | Buz üstünde balık sırası, tente, fiyat tahtası |
| Kasalar, ağlar, variller, ekipman | Bol dekor sprite'ı (kasa, fıçı, ağ yığını, halat bobini, şamandıra, çapa, fener) |
| Deniz canlıları ve hareketli su | Animasyonlu su tile'ları, zıplayan balık, yengeç, (Faz 2) yunus |
| Küçük karakterler ve NPC'ler | ~16×24 px, okunur siluet, rol renk kodu (balıkçı: sarı yağmurluk, satıcı: önlük) |
| Yoğun detay | Her tile'da mikro detay (çatlak, yosun, çivi), ama okunurluğu bozmayacak kontrastla |
| Canlı ama dengeli palet | Doygun vurgu renkleri (balık, tente, bayrak) + doygunluğu düşük çevre (ahşap, taş, deniz) |
| Uyumlu sprite + çevre | Tek palet, tek piksel ölçeği, tek ışık yönü |

**Kopyalama yasağı:** Referanstaki kompozisyon, bina tasarımları ve karakterler kopyalanmaz; yalnızca kalite seviyesi ve ruh referans alınır. LAST HARBOR'ın kimliği: Gri Kıyı (gri-mavi deniz, çam, kayalık burun, deniz feneri, kuzey-ılıman ahşap mimari).

## 19.2 Teknik sanat kuralları

| Kural | Değer |
|---|---|
| Sanal çözünürlük | 640 × 360 |
| Tile boyutu | 16 × 16 |
| Perspektif | İzometrik 2:1, ortografik; tüm varlıklarda aynı açı. Dünya tile ızgarası + projeksiyon (`src/render/iso.ts`) |
| Işık yönü | Sol üstten; gölgeler sağ alta, ayrı yarı saydam gölge sprite'ı yok — palet içi koyu tonla |
| Kontur | Pure black yok; nesne renginin en koyu tonu (seçici kontur — selout) |
| Palet | Özel palet, **~48 renk** (MVP), ramp'ler: ahşap (6), taş (5), su (6), yeşillik (5), ten (4×3), vurgu (kırmızı, turuncu, sarı, mavi, mor), UI |
| Ölçek | Tüm sprite'lar 1× piksel ölçeğinde çizilir; oyunda yalnızca tam sayı veya kamera zoom ile büyütülür; sprite içi yeniden ölçek yok |
| Animasyon | Su 8 kare / 125 ms; yürüme 4 kare / 150 ms; tekne sallanma 4 kare / 250 ms; martı kanat 4 kare |
| Gün/gece | Ayrı gece sprite'ı çizilmez; tint overlay + ışık sprite'ları (pencere, fener, iskele lambası) |
| Atlas | TexturePacker benzeri araç (derleme dışı) veya Aseprite export; 2048² sayfa, 1 px extrude/padding |

## 19.3 Renk dili
- **Deniz:** Gri-mavi/teal ramp; sığ su açık turkuaz, derin su koyu lacivert → bölgelerin derinliği renkle okunur.
- **Ahşap:** Sıcak kahverengi + gri yıpranmış tonlar (harap = gri ağırlıklı, onarılmış = sıcak kahve ağırlıklı → restorasyon renkle anlatılır).
- **Vurgu:** Tente kırmızı-beyaz, yağmurluk sarısı, bayraklar, balıkların parlak pulları.
- **UI:** Ahşap çerçeve + parşömen iç; nadirlik renkleri [03 §13.1](03-fishing-and-fish.md).

## 19.4 Harap → Onarılmış görsel anlatım
| Durum | Görsel ipuçları |
|---|---|
| Harap | Kırık tahtalar, delikler, yosun, soluk/gri palet, eğik direkler, boş tente iskeleti |
| Onarılmış Sv.1 | Yeni tahta yamaları (daha açık ton), temiz tente, birkaç kasa |
| Sv.2–3 | Daha büyük, daha süslü; bayrak, lamba, daha çok ürün/kasa; çalışan sayısı görsel olarak artar |

## 19.5 Üretim notları (tek geliştirici)
- Önce **stil çerçevesi (style frame):** tek bir 640×360 ekran görüntüsü kalitesinde sahne (iskele + tezgâh + 1 tekne + su + 3 NPC) — bütün varlıklar bundan türetilir. P02 öncesinde/başında onaylanması önerilir.
- Modüler tile set + dekor sprite'ları ile tekrar kullanım; benzersiz el çizimi binalar az sayıda.
- Hazır asset paketleri kullanılacaksa: lisans (ticari kullanım, web portallarında dağıtım) kontrolü ve palete yeniden renklendirme zorunlu; stil karışıklığı en büyük risk.
- Gray-box (geçici) görseller yalnızca geliştirme sırasında; M6 kilometre taşında tamamen değiştirilir.

## Prototip kararı: izometrik görünüm

Prototipte görünüm izometriğe (2:1 elmas tile) alındı. Kamera ve oyun mantığı tile koordinatlarında kalır; dünya piksel boyutu `src/render/iso.ts` içinde hesaplanır. Derinlik, nesnenin taban çizgisine göre sıralanır. Işık sol üsttendir: üst yüzler açık, sol yüzler orta, sağ yüzler gölgeli tonda çizilir.
