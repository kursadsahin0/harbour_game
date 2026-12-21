# 14 — Sound and Music Direction

> GDD Bölüm 24 · Bağlı dokümanlar: [11 Weather/Time](11-world-weather-time.md), [17 Technical](17-technical-constraints.md)

---

## 24.1 Ses kimliği
**"Sıcak akustik + hafif chiptune dokusu."** Akustik gitar, akordeon, mandolin, yumuşak synth pad, tahta perküsyon; melodilerde 8-bit pulse/triangle dalgalarıyla pixel art'a göz kırpan, ama yorucu olmayan bir ses. Referans hissi: rahat, nostaljik liman sabahı. Tam chiptune değil (uzun oturumlarda yorar).

## 24.2 Müzik

| Parça | Ne zaman | Tempo / ruh hali | Süre (loop) | MVP |
|---|---|---|---|---|
| Ana Tema "Last Harbor" | Ana menü | Umutlu, melankolik | 1:30 | ✅ |
| Sabah | 06:00–12:00 | Yavaş, hafif | 2:00 | ✅ |
| Öğleden sonra | 12:00–18:00 | Orta tempo, hareketli | 2:00 | ✅ |
| Akşam | 18:00–22:00 | Sıcak, sakin | 2:00 | ✅ |
| Yağmur varyasyonu | Yağmurda | Daha az enstrüman, piyano/pad | 2:00 | Faz 2 |
| Kutlama stingerları | Seviye atlama, efsanevi av, fener | Kısa (3–6 sn) | — | ✅ |

- Parçalar arası **crossfade** (3 sn). Aynı tempo ailesi → geçişler doğal.
- Müzik varsayılan ses seviyesi %60; çoğu oyuncu sessiz/arka planda oynar, oyun **sesiz de tamamen oynanabilir** olmalı (tüm sesli ipuçlarının görsel karşılığı var).

## 24.3 Ortam sesi (Ambience) — katmanlı
| Katman | Koşul |
|---|---|
| Dalga / su çarpması (temel loop) | Her zaman |
| Martılar (rastgele tekil) | Gündüz, açık/bulutlu |
| Ahşap gıcırtısı, halat | Kamera iskeleye yakınken (zoom'a göre ses) |
| Kalabalık mırıltısı | Tezgâhta müşteri varken |
| Yağmur | Yağmurda |
| Cırcır böceği / gece | Alacakaranlık |

## 24.4 Efekt sesleri (SFX) — MVP listesi
Olta fırlatma (vınlama), şamandıra suya düşme, ısırık ("bloop" + çan), vuruş başarılı / Perfect (parlak ding) / kaçırma (yumuşak, cezalandırmayan), makara, balık çırpınma, coin (küçük/büyük), satış kasası, buton tık / panel aç-kapat, inşaat çekiç/testere, inşaat tamam, tekne kalkış (kürek / motor), tekne dönüş çanı, depo dolu uyarısı (nazik), görev tamam, seviye atlama, gün başlangıcı (liman çanı), gün sonu.

**~25 SFX**, her biri < 1.5 sn (ortam ve stinger hariç).

## 24.5 Teknik
- Formatlar: **OGG (Vorbis) + M4A/AAC** yedek (Safari/iOS). Müzik 96–112 kbps mono/stereo, SFX 64 kbps mono.
- Toplam ses bütçesi hedefi: **≤ 4 MB** (MVP). Müzik parçaları tembel yükleme (ilk sahnede yalnızca sabah parçası + SFX atlası).
- Phaser 4.2 Sound Manager (Web Audio, HTML5 Audio yedek; ses API'sinin ayrıntıları P02'de doğrulanacak). Mobilde ilk kullanıcı dokunuşuyla ses kilidi açılır.
- **Platform gereksinimi (tüm hedef platformlar):** Reklam gösterilirken, platform duraklatırken ve sekme gizliyken **tüm ses duraklatılmalı** ([15](15-monetization.md), [17](17-technical-constraints.md)).
- Ses kanalları: Master / Müzik / Efekt / Ortam — Ayarlar'da ayrı kaydırıcılar (MVP: Müzik + Efekt).
- Aynı SFX'in eşzamanlı örnek sınırı (ör. coin max 3) → ses yığılması ve performans koruması.

## 24.6 Kaynak / lisans
Tek geliştirici için seçenekler: (a) özgün beste (freelancer), (b) CC0 / ticari kullanımlı lisanslı paketler (lisans her dosya için `docs/licenses` altında kaydedilmeli), (c) prosedürel SFX araçları (jsfxr benzeri — derleme dışı araç, oyuna bağımlılık olarak eklenmez). **Karar bekliyor** ([20](20-open-decisions-and-risks.md)).
