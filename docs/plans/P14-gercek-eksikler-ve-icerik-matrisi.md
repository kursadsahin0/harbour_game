# P14 — Aşama 1: Gerçek Eksikler ve İçerik Matrisi

**Tarih:** 2026-12-20
**Durum:** ONAY BEKLİYOR
**Kanıtlar:** [P14-kapsamli-kod-ve-GDD-denetimi.md](P14-kapsamli-kod-ve-GDD-denetimi.md)

Bu belge iki soruya cevap veriyor: oyunda bugün ne kadar içerik var, ve master promptun hedeflerine göre gerçekte ne eksik. Sayılar koddan sayıldı.

---

## 1. Mevcut içerik envanteri

| İçerik | Bugün | Kaynak |
|---|---|---|
| Balık türü | 16 + 1 efsanevi. Erişilebilen: 13 (Z1 6 + Z2'nin 6 yeni türü + Yaşlı Boz). Z3'ün 4 yeni türü kapalı | `data/fishing.ts`, `data/seaRegions.ts` |
| Olta | 1 (Bambu) | `data/fishing.ts:102` |
| Olta noktası | 1 (Last Harbor iskelesi) | `systems/castRules.ts:45` |
| Balık bölgesi (açık) | 2 (z1, z2) | `data/seaRegions.ts` |
| Fiziksel bölge | 5 (A–E); E ve C'nin kuzey şeridi kilitli | `data/world/regions.ts` |
| Liman | 4; hizmeti olan 1 | `data/world/ports.ts` |
| Tekne sınıfı | 3 | `data/boats.ts` |
| Tekne yükseltmesi | 0 | `data/boats.ts:7` |
| Bina | 6 (+3 iskele uzatması) | `data/buildings.ts` |
| Ana görev | 14 | `data/quests.ts` |
| Günlük görev havuzu | 6 | `data/quests.ts:309-319` |
| Sipariş veren | 2 ad (sprite yok) | `data/orderBoard.ts` |
| Görünür NPC | 2 (Tobias, satıcı) + martılar | `entities/` |
| Diyalog satırı | Görev başına 1 Tobias alıntısı | `data/quests.ts` |
| Hava durumu | 3 (Açık, Bulutlu, Yağmur) | `data/weather.ts` |
| Ses dosyası | 0 | — |
| Dil | 1 (TR) | — |
| Ödüllü reklam teklifi | 1 | `data/ads.ts` |
| Başarım, koleksiyon, tarif, işlenmiş ürün, batık, hazine | 0 | — |

**Tahmini oyun süresi:** GDD 16 §28, MVP için 1,5–2 saat öngörüyor. MVP'nin bir kısmı eksik olduğundan gerçek süre muhtemelen daha kısa. Bu, oynanarak ölçülmedi. Bugüne kadarki en uzun ölçülü oturum 12,6 dakika (P13.8.1).

---

## 2. Eksikler matrisi

Öncelik ölçütü:
- **P0:** yayın engeli ya da oyuncuyu doğrudan etkileyen hata;
- **P1:** GDD MVP maddesi;
- **P2:** master promptun içerik hedefi;
- **P3:** cila.

| # | Eksik | Tür | Öncelik | Master aşaması | GDD | Karar gerekli mi |
|---|---|---|---|---|---|---|
| E1 | İngilizce dil ve i18n katmanı | Yayın engeli | **P0** | Yok (öneri: Aşama 2'den önce) | 12 §22.6, 17 §29.8 | Ç7 |
| E2 | Ağ Atölyesi para alıyor ama etkisi yok | Hata | **P0** | 6 | 07 §19.1 | Hayır |
| E3 | Git deposu yok | Süreç | **P0** | Her aşama | — | Ç8 |
| E4 | Onaysız P13.9 UI değişiklikleri ağaçta | Süreç | **P0** | Aşama 2 öncesi | — | Evet (kabul veya geri alma) |
| E5 | Ses (müzik, SFX, ortam) | MVP / yayın kalitesi | P1 | 14 | 14 | CrazyGames ses kapatma ayarı ile birlikte |
| E6 | Tekne yükseltmeleri (Ambar, Motor, Ağ) | MVP | P1 | 6 | 04 §6.4, 09 §15 | Hayır (GDD'de formül var) |
| E7 | 3 olta seviyesi | MVP | P1 | 2 | 03 §5.2 | Hayır |
| E8 | Balık sürüsü olayı | MVP | P1 | 2 | 03 §5.3 | Hayır |
| E9 | Baraka, Liman Ofisi | MVP | P1 | 7 | 07 §19.1 | Hayır |
| E10 | Günlük Rapor ekranı | MVP; interstitial ona bağlı | P1 | 14 | 12 §22.3, D-P11.1-01 | Hayır |
| E11 | Çalışanlar (Balıkçı, Satıcı) | MVP | P1 | Master promptta yok | 08 §11 | **Evet:** yapılsın mı, ertelensin mi |
| E12 | Mira, Pell, Corvin; müşteriler, kedi | MVP NPC | P1 | 4 | 08 §12 | Hayır |
| E13 | Tutorial (ipucu P13.9'da kaldırıldı) | MVP | P1 | 14 | 12 §22.5 | E4'e bağlı |
| E14 | Diğer limanlarda olta | İçerik | P2 | 2 | — | **Ç1 (D-P13-04)** |
| E15 | Boy, ağırlık, rekor, ilk yakalama | İçerik | P2 | 2–3 | Yok | GDD eklemesi |
| E16 | Ansiklopedi ve koleksiyon ödülleri | İçerik | P2 | 3 | 03 §13.5 | GDD genişletme, Ç6 |
| E17 | Diğer 3 limanda NPC ve hizmet | İçerik | P2 | 4, 7 | Yok | GDD eklemesi |
| E18 | Diyalog sistemi, karakter görev zincirleri | İçerik | P2 | 5 | Yok | GDD eklemesi |
| E19 | Limanlar arası ticaret | İçerik | P2 | 8 | 06 §8.2 (Faz 3) | **Ç3 (D-P13-07)** |
| E20 | Keşif noktaları ve ödülleri | İçerik | P2 | 9 | Yok | **Ç2 (D-P13-05)** |
| E21 | Batık ve hazine | İçerik | P2 | 10 | Yok | GDD eklemesi, Ç2 |
| E22 | Crafting | İçerik | P2 | 11 | Yok | **Ç4 (D9)** |
| E23 | Balık işleme | İçerik | P2 | 12 | 07 §19.2 (Faz 2) | Ç5 |
| E24 | Başarımlar | İçerik | P2 | 13 | 16 §28 (yalnızca ad) | GDD eklemesi |
| E25 | Z3 (Açık Deniz) açılışı | İçerik | P2 | 2 veya 9 | 03 §13.2 (Faz 2) | **Evet:** lisans fiyatı GDD'de yok |
| E26 | 4 ödüllü teklif + interstitial | Monetizasyon | P2 | 15 | 15 §25.2 | P14.1 R2 (platform politikaları) |
| E27 | GameDistribution ve Poki adaptörleri | Platform | P1 | 15 | 17 §29.6 | P14.1 R1, R2 |
| E28 | D-P13-18 için otomatik test | Test | P3 | 14 | — | Hayır |
| E29 | Uzun vadeli ekonomi simülasyonu | Denge | P2 | 8, 14 | 05 §7.8 | Hayır |
| E30 | 30 dakikalık oturum, gerçek telefon, release performans ölçümü | Doğrulama | P1 | 17 | 18 §30.9 | Hayır |

---

## 3. Bölge başına içerik matrisi (bugün → hedef)

| Bölge | Liman | Balık bölgesi | Olta | NPC | Hizmet | Keşif | Hedef kimlik (öneri) |
|---|---|---|---|---|---|---|---|
| A: Last Harbor & Grey Coast | Last Harbor | z1 | ✔ (1 nokta) | Tobias, satıcı | Hepsi | Kayıt | Restorasyon merkezi |
| B: Sandpiper Islands | Sandpiper Landing | z2 (yalnızca filo) | ✘ (D-P13-04) | ✘ | ✘ | Kayıt | Resif türleri, kabuklular, sığ sular |
| C: Grey Wind Rocks | Crowhead Steps | z3 (kapalı) | ✘ | ✘ | ✘ | Kayıt | Açık deniz, büyük av, batıklar |
| D: Saltmere | Saltmere Quay | yok | ✘ | ✘ | ✘ (D-P13-07) | Kayıt | Ticaret limanı, işlenmiş ürün pazarı |
| E: Far Waters | yok | yok | ✘ | ✘ | ✘ | Kayıt (kilitli) | Geç oyun, efsanevi ve gizli içerik |

"Hedef kimlik" sütunu yalnızca öneri; GDD'de yok. İlgili aşamanın GDD adımında kullanıcı onayına sunulacak.

---

## 4. Eksiklerin ölçeği

İçeriği başlıca iki kaynak sınırlıyor:

1. **Sanat:** her yeni balık, NPC, bina ve eşya için pixel-art sprite gerekiyor. Proje sprite'larını kodla üretiyor (`src/assets/sprites/*`, ~3 bin satır). Ücretli asset kullanılmayacak. Bu yüzden her aşamada sprite üretimi, iş yükünün büyük bir kısmını oluşturacak.
2. **Metin:** E1 çözülmeden eklenen her Türkçe metin, sonradan taşınacak borcu büyütür.

Bu iki sınır, [roadmap](P14-gelistirme-roadmap.md) sıralamasının temel gerekçesi.
