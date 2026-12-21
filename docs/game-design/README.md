# LAST HARBOR — Game Design Document

> Sürüm: **v0.1 (P01 — GDD)** · Tarih: 2026-12-14 · Durum: Onay bekliyor
> Motor: Phaser 4.2 · Dil: TypeScript · Build: Vite · Paket: npm · Platform: web portalları — CrazyGames, GameDistribution, Poki, GamePix (+ SDK'sız yerel geliştirme modu); uygulanan adaptörler: GamePix, CrazyGames; platform başına ayrı build ([17 §29.6](17-technical-constraints.md))

## İçindekiler

| Dosya | GDD bölümleri |
|---|---|
| [01-vision.md](01-vision.md) | 1 High Concept · 2 Game Vision |
| [02-core-loop-and-mechanics.md](02-core-loop-and-mechanics.md) | 3 Core Gameplay Loop · 4 Gameplay Mechanics |
| [03-fishing-and-fish.md](03-fishing-and-fish.md) | 5 Fishing System · 13 Fish Types and Rarity |
| [04-boats.md](04-boats.md) | 6 Boat System |
| [05-economy.md](05-economy.md) | 7 Economy System · 20 Resource Management |
| [06-trading.md](06-trading.md) | 8 Trading System |
| [07-harbor-construction.md](07-harbor-construction.md) | 9 Harbor Construction · 10 Harbor Expansion · 19 Building Types |
| [08-workers-and-npcs.md](08-workers-and-npcs.md) | 11 Worker Management · 12 NPC System |
| [09-inventory-and-upgrades.md](09-inventory-and-upgrades.md) | 14 Inventory System · 15 Upgrade System |
| [10-quests-and-progression.md](10-quests-and-progression.md) | 16 Mission and Quest System · 17 Progression System |
| [11-world-weather-time.md](11-world-weather-time.md) | 18 Map and World Design · 21 Weather and Day/Night Cycle |
| [12-ui-ux-and-controls.md](12-ui-ux-and-controls.md) | 22 UI/UX Design · 26 Mobile and Desktop Controls |
| [13-save-system.md](13-save-system.md) | 23 Save and Progress System |
| [14-audio.md](14-audio.md) | 24 Sound and Music Direction |
| [15-monetization.md](15-monetization.md) | 25 Monetization Strategy (web platformları) |
| [16-mvp-and-roadmap.md](16-mvp-and-roadmap.md) | 27 MVP Scope · 28 Future Content Roadmap |
| [17-technical-constraints.md](17-technical-constraints.md) | 29 Technical Constraints |
| [18-acceptance-criteria.md](18-acceptance-criteria.md) | 30 Acceptance Criteria |
| [19-art-direction.md](19-art-direction.md) | Ek: Art Direction |
| [20-open-decisions-and-risks.md](20-open-decisions-and-risks.md) | Ek: Açık kararlar, riskler, varsayımlar |
| [21-expansion-systems.md](21-expansion-systems.md) | P15: Genişleme sistemleri (balık, ansiklopedi, NPC, diyalog, tekne, bina, çalışan, ticaret, keşif, batık, üretim, işleme, başarım, ses, dil, eğitim, kayıt v4) |

## Özet (tek sayfa)

**Fikir:** Terk edilmiş son bağımsız balıkçı limanını oltayla başlayıp bir ticaret limanına dönüştür.

**Çekirdek döngü:** Balık tut (olta/tekne) → Depola → Sat (tezgâh/toptancı/sipariş) → Yatırım yap (tekne, bina, yükseltme, çalışan) → daha fazla / daha değerli balık.

**MVP:** Liman Sv. 1–5, 2 deniz bölgesi, 3 tekne, 8 bina türü, 12 balık + 1 efsanevi, 2 çalışan rolü, 14 adımlı hikâye, günlük görevler, siparişler, gün/gece + yağmur, platformdan bağımsız kayıt + reklamlar. Deniz fenerinin restorasyonuyla ~80–130 dakikada biter.

## Temel sabitler (hızlı başvuru)

| Sabit | Değer | Kaynak |
|---|---|---|
| Oyun günü | 06:00–22:00 oynanır, 1 oyun saati = 20 sn; sefer penceresi 06:00–21:00 (300 sn) | [02](02-core-loop-and-mechanics.md) |
| Başlangıç sermayesi | 150 ₵ | [05](05-economy.md) |
| Fiyat formülü | taban × kanal × talep × olay | [05](05-economy.md) |
| Toptancı | %60, sınırsız | [05](05-economy.md) |
| Tezgâh kapasitesi | 80 / 135 / 215 birim/gün | [05](05-economy.md) |
| Bölge birim değeri | Z1 5.55 · Z2 16.1 · Z3 23.1 ₵ | [03](03-fishing-and-fish.md) |
| Tekneler | Kayık 350 · Motorbot 1.800 · Trol 7.500 ₵ | [04](04-boats.md) |
| Liman Sv. eşikleri | 200 / 600 / 1.500 / 3.500 ★ | [10](10-quests-and-progression.md) |
| MVP finali | Deniz Feneri 10.000 ₵ | [07](07-harbor-construction.md) |

## Sözlük
- **₵ (Coin):** Tek para birimi. **★ (İtibar):** Harcanmayan ilerleme puanı.
- **Birim (unit):** Depoda kaplanan yer; büyük balıklar >1 birim.
- **D (talep):** Türün günlük tezgâh talebi.
- **Yanaşma yeri (berth):** Bir teknenin iskelede kapladığı yer.
- **Z1/Z2/Z3:** Deniz bölgeleri.
- **Faz 2/3:** MVP sonrası yol haritası aşamaları.

## Platform durumu (P12.1)
- **Hedef platformlar:** CrazyGames, GameDistribution, Poki, GamePix + SDK'sız yerel geliştirme modu. Ortak `PlatformAdapter`, `PauseController`, `SaveManager` ([17 §29.6](17-technical-constraints.md), [13](13-save-system.md)).
- **Build'ler:** `npm run build:local` / `build:gamepix` / `build:crazygames` → `dist/<hedef>/`; her build yalnızca kendi SDK'sını içerir.
- **Uygulanan:** GamePix SDK v3 (P11) ve CrazyGames HTML5 SDK v3 (P12.1): lifecycle, reklam sırasında duraklatma, ödüllü "Günlük Sandık ×2". Gerçek GamePix Player ve gerçek CrazyGames ortamı testi **henüz yapılmadı**. CrazyGames bulut kaydı (Data modülü) bağlanmadı.
- **Uygulanmayan:** GameDistribution, Poki (P12.2+).
- **Ertelenen:** interstitial (Günlük Rapor ekranına kadar), diğer ödüllü teklifler ([20 §20.5](20-open-decisions-and-risks.md)).
- **Ekran yönü:** "Cihazı çevirin" uyarısı kaldırıldı; iki yön desteklenir ([12 §26.3](12-ui-ux-and-controls.md)).

## Belge kuralları
- Tüm denge sayılarının tek kaynağı bu GDD'dir; kodda `src/data/` altına taşınacaktır. Değişiklik olursa önce burada güncellenir.
- Bir sistem başka sistemi etkiliyorsa bağlantı ilgili dokümanın "bağlantılar" bölümünde yazılıdır.
