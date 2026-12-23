# LAST HARBOR: /brag planı (TR, dikey 1080×1920, ~20 sn, 30 fps)

## Açı
"Dedenden kalan son liman": restorasyon hikâyesi (GDD USP #4: harap → canlı, önce/sonra).
Ton: `cinematic`'e yakın, sıcak ve "cozy": büyük tipografi, yumuşak geçişler, 96 BPM akustik ve pixel melodi.

## Malzeme (hazır)
- Gerçek oyun, sanal zamanlı Playwright düzeneği: `work/tools/rig.mjs` + `lib.mjs` (540×960 @2x, kamera zoom 2'ye kilitli, piksel ölçeği tam sayı)
- Taze oyun: yıkık fener, tek iskele, Tobias'ın görevi ("Deden bu iskeleden hiç eli boş dönmezdi. Oltanı al, beş balık getir.")
- Balık tutma akışı: `fishDriver` ile at, "Mükemmel vuruş!", "Yakalandı: Altın Kaya Balığı (Nadir)"
- Gelişmiş liman kaydı: `work/save-after.json` (fener onarılmış, 11 bina, 5 tekne). Yüklemek için Playwright init script'iyle `localStorage['last-harbor.save']` değerine yazılacak.

## Storyboard (vuruşlar 96 BPM, 1 vuruş = 0.625 sn)
| # | Süre | Görüntü | Metin (okunabilir bant y 250–1536) |
|---|---|---|---|
| 1 Kanca | 0–2.5 | Başlık ekranı, gün batımı ve fenere yavaş zoom | "Dedenden sana bir liman kaldı." |
| 2 Gerçek | 2.5–5 | Taze liman, yıkık fener, boş iskele | "…ve neredeyse hiçbir şey kalmadı." |
| 3 Tobias | 5–7.5 | Tobias diyaloğu (gerçek UI) | Oyunun kendi repliği |
| 4 Olta | 7.5–11.25 | Atış, ısırma, "Mükemmel vuruş!", yakalama | "Oltayla başla." |
| 5 Büyüme | 11.25–15 | save-after: tekneler, binalar, pazar; kamera iskele boyunca kayar | "Filonu kur. Pazarı canlandır." |
| 6 Fener | 15–18.75 | Gece, onarılmış fenerin ışığı (setWeather/skipMinutes) | "Fener yeniden yandığında…" |
| 7 Kapanış | 18.75–21.25 | Logo ve alt başlık | "LAST HARBOR · Unutulmuş limanı yeniden canlandır · Tarayıcıda oyna" |

## Kalan adımlar
1. Klipleri çek (`rig.rec`): title, fresh, tobias, fish, after-pan, night-lighthouse
2. HTML kompozisyonu (Trebuchet MS, renkler #f6e8c6 / #ffd76a / #0b3d47), karelerin zamanın saf fonksiyonu olması
3. Müzik ve SFX'i ffmpeg ile sentezle, 96 BPM ızgarasına oturt
4. Geçiş anlarından durağan kareler al, Reels güvenli bölgesini kontrol et
5. `brag.mp4`'ü render et, `brag.jpg` posterini 0. kareye göm, `share-copy.txt` yaz
