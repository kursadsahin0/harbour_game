# LAST HARBOR — Master Roadmap Durumu (checkpoint)

**Son güncelleme:** 2026-12-21, P15 (tam geliştirme geçişi) sonu

Yeni oturumda okuma sırası:
1. Master prompt;
2. bu dosya;
3. son aşama raporu;
4. git durumu (bkz. "Git durumu").

## Aşama durumu
| Aşama | Durum | Rapor |
|---|---|---|
| 1. Kapsamlı GDD ve kod denetimi | **TAMAMLANDI — ONAY BEKLİYOR** | `docs/plans/P14-kapsamli-kod-ve-GDD-denetimi.md` (+ eksikler, bağlantılar, roadmap) |
| 1.5. Hazırlık kapısı (öneri) | Önerildi, onay bekliyor | `docs/plans/P14-gelistirme-roadmap.md` §0 |
| P15. Tam geliştirme (COMPLETE GAME DEVELOPMENT PROMPT) | **TAMAMLANDI — GERÇEK CİHAZ VE PLATFORM TESTİ BEKLİYOR** | `docs/development/LAST-HARBOR-COMPLETE-DEVELOPMENT-REPORT.md`, yayın materyalleri `docs/publishing/LAST-HARBOR-publishing-kit.md` |
| 2–18 (eski roadmap) | P15 ile tek geçişte karşılandı; ayrıntı P15 raporu §2 | — |

**Önceki işler:**
- P13.1–P13.8: tamamlandı.
- P13.8.1: "KOD UYGULAMASI KABUL EDİLDİ — DOĞRULAMA EKSİKLERİ VAR".
- P14.1: platform araştırması raporu yazıldı.

## Devam eden aşama
Yok. P15 bitti; kullanıcı onayı bekleniyor.

## Son değişiklikler (P15)
- **Oyun sistemleri:**
  - 41 tür, 4 olta, ansiklopedi;
  - 7 kasabalı, diyalog ve görev zincirleri;
  - tekne yükseltme, dayanıklılık ve boya;
  - 5 yeni bina, çalışanlar;
  - gerçek Günlük Rapor;
  - 4 limanlı ticaret;
  - keşif, batık ve hazine;
  - üretim, işleme, başarımlar;
  - eğitim.
- **Ses ve dil:** çalışma anında üretilen ses ve ayarlar; TR + EN.
- **Kayıt:** Save v4 ve v3→v4 migrasyonu.
- **Platform:** GameDistribution ve Poki adaptörleri ile build'leri.
- **Kararlar:** D-P15-01…15 (GDD 20 §20.6); tasarım GDD 21.

## Çalıştırılan testler (2026-12-21, P15)
| Komut | Sonuç |
|---|---|
| `npx tsc --noEmit -p .` | Hata yok |
| `npx vitest run` | 111 dosya, 1.345 test geçti |
| `npm run build` (local, gamepix, crazygames, gamedistribution, poki) | Beşi de başarılı; her paket ≈557 kB gzip. GD build'i `GD_GAME_ID` olmadan (boş kimlik) |

## Açık hatalar ve doğrulanmamış konular
- **Kapananlar:**
  - Ağ Atölyesi'nin etkisi (ağ yükseltme seviyesi);
  - İngilizce;
  - tutorial ipucu (geri geldi, joystick ile çakışmıyor);
  - 375 px taşmaları: 360×640, 375×667, 667×375 ve 1280×720'de 15 ekran tarandı, taşma yok.
- **Doğrulanmamışlar:**
  - 30 dakikalık oturum;
  - gerçek telefon ve tablet testi;
  - release build FPS ve bellek ölçümü;
  - ses yüksekliği (LUFS) ölçümü;
  - gerçek platform araçları: GamePix Player, CrazyGames Preview, GD iframe aktivasyonu, Poki Inspector.
- **Otomatik testi olmayanlar:** D-P13-08 (22:00 dönüşü) ve D-P13-18 (harita açıkken saat); bu görevde yalnızca tarayıcıda doğrulandı.
- Diğerleri: P15 raporu §9.

## Sonraki işler
- Gerçek cihaz testi.
- Platform hesapları; GD oyun kimliği (kullanıcı).
- Görsel ve video üretimi (yayın materyalleri §4).
- Platform araçlarında test.
- D-P13-08 ve D-P13-18 için birim testleri.

## Korunacak kararlar
- **Dünya:** 256×256, seed 1303. Bölgeler A–E; 4 liman, E'de liman yok.
- **Ekonomi:** 150 ₵ başlangıç; depo 60 birim; tekneler 350 / 1.800 / 7.500 ₵; itibar eşikleri 200 / 600 / 1.500 / 3.500 ★.
- **Zaman:** gün döngüsü 340 s.
- **Kararlar:** D-P13-08, D-P13-09, D-P13-18, D-P13-19.
- **Kayıt:** Save Schema v4. v3 kayıtları migrasyonla açılır.
- **Günlük görev dağılımı:** depo dolu olsa da Perfect hit sayılır.
- **Çelişkiler Ç1–Ç8:** P15 talimatıyla çözüldü ve belgelendi.
  - D-P13-04, -05, -07, D9 (kısmen) ve MVP kapsamı değişti (D-P15-01…05).
  - Save v4 (D-P15-08).
  - i18n tamamlandı.
  - Git zorunlu değil.
- **Platform kararları:** reklam sıklığı ve GD pre-roll D-P15-14'te; ödüllü düğme stili D-P15-15'te.

## Git durumu
**Proje bir git deposu değil.** Aşama sonu git diff özeti çıkarılamıyor. Değişiklikler bu dosyada ve aşama raporlarında elle listeleniyor.
