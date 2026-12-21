# 13 — Save and Progress System

> GDD Bölüm 23 · Bağlı dokümanlar: [17 Technical](17-technical-constraints.md), [15 Monetization](15-monetization.md)

---

## 23.1 Hedefler
1. Oyuncu ilerlemesini **asla** kaybetmemeli (sekme kapatma, tarayıcı çökmesi, cihaz değişimi).
2. Kayıt küçük olmalı (hedef **< 20 KB** JSON, sert limit 50 KB) — platformların depolama/senkronizasyon sınırlarına güvenli mesafe; tek anahtarlı JSON hem localStorage hem olası platform senkronizasyonu için hafif kalır.
3. Kayıt şeması **sürümlü** olmalı; eski kayıtlar migrasyonla açılmalı.
4. Kayıt sistemi oyun mantığından bağımsız ve test edilebilir olmalı.

## 23.2 Depolama katmanları

Kayıt **platformdan bağımsızdır**: tüm platformlarda ve yerel geliştirme modunda aynı ortak `SaveManager`, aynı şema ve aynı depolama (tarayıcı `localStorage`) kullanılır. Platform farkı yalnızca o depolamanın platform tarafından **senkronize edilip edilmediğidir**; bu, ilgili platform adaptörünün belgelenmiş davranışıdır ([17 §29.6](17-technical-constraints.md)).

| Katman | Ne zaman | Not |
|---|---|---|
| **localStorage** (sabit anahtarlar: `last-harbor.save`, `last-harbor.save.lastGood`, `last-harbor.save.corrupt`) | Her ortamda birincil ve tek kayıt yeri | Tarayıcı verisi silinirse kaybolur. Yalnızca bilinen anahtarlarla `getItem`/`setItem`; anahtar taraması yok. IndexedDB kullanılmaz |
| **Platform senkronizasyonu** | Yalnızca platform bunu kendisi yapıyorsa | Oyun ayrı bir bulut API'si çağırmaz. GamePix SDK'sı localStorage'ı kendisi senkronize eder; CrazyGames build'i bugün yalnızca yerel kayıt kullanır (aşağıda) |
| Bellek | — | Kayıt yapılmadan önceki anlık durum |

**Yerel kayıt ile platform senkronizasyonu farkı:**
- Yerel kayıt (localStorage) her zaman vardır ve oyunun tek doğrudan yazdığı yerdir.
- Platform senkronizasyonu, varsa, platformun kendi altyapısıdır; **oyun tarafından garanti edilmez**. Cihazlar arası taşınma, çakışma çözümü ve platformlar arası kayıt aktarımı **yoktur**. Bir platformdaki kayıt başka bir platformda görünmez (farklı alan adları/iframe'ler).
- **GamePix:** SDK v3, oyun paketinden önce yüklendiğinde localStorage'ı Player ile kendisi senkronize eder. GamePix'in kendi kılavuzu bunu hafif kayıtlar için önerir, karmaşık veriler için garantili bir bulut veritabanı değildir. Bu yüzden SDK, kayıt okunmadan önce yüklenir (index.html sırası) ve kayıt küçük tutulur. Gerçek GamePix Player üzerinde senkronizasyon **henüz test edilmedi**.
- **CrazyGames (P12.1, resmî belge: docs.crazygames.com/sdk/data, 2026-12-15):** SDK v3'ün **Data modülü** (`SDK.data`) localStorage ile aynı API'ye sahiptir (`getItem`/`setItem`/`removeItem`/`clear`, yalnızca string). Giriş yapmış kullanıcıda veri CrazyGames hesabına yedeklenir ve **cihazlar arasında senkronize edilir**; misafir kullanıcıda veriyi localStorage'da tutar, kullanıcı sonradan giriş yaparsa misafir verisini hesaba taşır, çıkış yapınca misafir verisine döner. Kayıtlar 1 sn (bazen 30 sn'ye kadar) geciktirilerek gönderilir; sınır **1 MB** (`dataLimitExcedeed`). Modül, gönderim formunda **"Progress Save"** seçeneği işaretlenmezse kapalıdır ve `dataModuleDisabled` fırlatır; yerelde her zaman çalışır, bu yüzden gerçek davranış yalnızca Preview aracında doğrulanabilir. CrazyGames, modül kullanılıyorsa **tamamen ona güvenilmesini** ve eski localStorage anahtarlarının bir kez modüle kopyalanmasını ister. Bir çakışma çözümü belgede **yoktur** (hesap verisi varsa o yüklenir).
  - **Uygulama durumu:** Data modülü **bağlanmadı**. CrazyGames build'i bugün diğer platformlar gibi ortak `SaveManager` + tarayıcı `localStorage` kullanır: kayıt yalnızca o tarayıcıda kalır, cihazlar arası senkronizasyon **yoktur**. Çevrimdışı oynanışta yerel kayıt her zamanki gibi çalışır.
  - **Bağlama yolu (ileride, onayla):** `SaveManager` değişmez; CrazyGames adaptörüne `SDK.data`'yı saran bir `KeyValueStorage` (aynı üç sabit anahtar) eklenir ve `main.ts` bu build'de onu verir. Gereken: `SDK.init()` kayıt okunmadan önce beklenir (Data modülü init'te veriyi önceden yükler), ilk çalıştırmada mevcut `localStorage` anahtarları modüle bir kez kopyalanır, `dataLimitExcedeed`/`dataModuleDisabled` hataları yakalanıp localStorage'a düşülür, gönderimde "Progress Save" seçilir ve Preview aracında test edilir. Kayıt boyutu (bugün birkaç KB) 1 MB sınırının çok altındadır.
- **GameDistribution, Poki:** kayıt/senkronizasyon davranışları **henüz uygulanmadı ve belirlenmedi**; adaptörleri yazılırken güncel resmi belgelerden doğrulanacak. O zamana kadar bu platformlarda yalnızca yerel kayıt varsayılır.

**Çakışma çözümü:** Tek kayıt kaynağı olduğu için yükleme sırasında kaynak karşılaştırması yoktur. Bir platform ileride ayrı bir bulut kayıt API'si sunar ve kullanılırsa, çakışma kuralı o adaptörle birlikte tasarlanır (açık iş, [20](20-open-decisions-and-risks.md)).

**Platform soyutlaması:** Oyun kodu hiçbir platform SDK'sını doğrudan çağırmaz. Kayıt `SaveManager` + `KeyValueStorage` arayüzü (`src/save/`) üzerinden gider; platformla ilgili diğer işler `PlatformAdapter` üzerinden ([17 §29.2, §29.6](17-technical-constraints.md)).

## 23.3 Ne zaman kaydedilir
- **Gece geçişi** sonunda (birincil kayıt noktası).
- Önemli işlemlerden sonra: satın alma, inşaat başlangıcı/bitişi, görev ödülü toplama, seviye atlama (debounce: en fazla 10 sn'de bir).
- `visibilitychange → hidden`, `pagehide` ve platform duraklatmasında (localStorage'a senkron yazma; platform senkronizasyonu platformun işidir).
- `beforeunload` tek başına güvenilmez; yukarıdaki noktalar ve periyodik kayıt kaybı ~60 sn ile sınırlar.
- Periyodik: her 60 sn (değişiklik varsa).

## 23.4 Kayıt şeması (taslak)

> **Uygulanan şema (P11):** `schemaVersion: 1`, tanımı `src/save/SaveData.ts` (tek kaynak). Aşağıdaki taslak P01 tasarımıdır; oyunda karşılığı olmayan alanlar (`playtimeSec`, `seed`, `workers`, `candidates`, `stats`, `settings`, `debt`) **kaydedilmez**, çünkü bu sistemler henüz yoktur. Sistemler eklendikçe şema sürümü artırılıp migrasyon yazılır.

```jsonc
{
  "v": 1,                         // şema sürümü
  "savedAt": 1765700000000,
  "playtimeSec": 5400,
  "seed": 918273,                 // RNG durumu
  "time": { "day": 9, "minuteOfDay": 860 },
  "weather": "rain",
  "coins": 1245, "debt": 0, "rep": 820,
  "inventory": { "sardine": 34, "sea_bream": 12 },
  "reserved": { "sea_bream": 12 },
  "stallExcluded": [],
  "demandToday": { "sardine": 18 },
  "fishOfDay": "mackerel",
  "rodLevel": 2,
  "buildings": [{ "plot": "p_stall", "type": "stall", "lvl": 2, "buildEndsAt": null }],
  "pierExtensions": 1,
  "boats": [{ "id": "b1", "type": "rowboat", "up": { "hold": 1, "engine": 0, "nets": 0 },
              "zone": 1, "auto": true, "state": "fishing", "stateEndsAtMin": 872, "cargo": null }],
  "workers": [{ "id": "w1", "role": "fisher", "lvl": 1, "name": "pell", "assign": "b1", "trainEndsDay": null }],
  "candidates": [ /* günün adayları */ ],
  "quests": { "storyIndex": 10, "storyProgress": 0, "daily": [/* ... */], "orders": [/* ... */] },
  "flags": { "tutorialDone": true, "zone2": true },
  "stats": { "fishCaught": 812, "coinsEarned": 15400 },
  "settings": { "music": 0.6, "sfx": 0.8, "lang": "tr", "quality": "normal" },
  "ads": { "lastInterstitialAt": 0, "rewardedToday": { "instantReturn": 1 } }
}
```

**Kural:** Türetilmiş değerler (depo kapasitesi, günlük kapasite, yanaşma yeri) **kaydedilmez**, yüklemede veriden hesaplanır. Böylece denge değişiklikleri eski kayıtlara otomatik yansır.

## 23.5 Sürümleme ve migrasyon
- `migrations: Record<number, (old) => new>`; yüklemede `v` güncel olana kadar sırayla uygulanır.
- Her migrasyon için birim testi (eski örnek kayıt → yeni şema).
- Bozuk/okunamayan kayıt: yedek (bir önceki sürüm, localStorage'da `lastGood` anahtarı) denenir; o da yoksa oyuncuya bilgi verilip yeni oyun. Bozuk kaydın bir kopyası `last-harbor.save.corrupt` anahtarında saklanır.
- Oyunun desteklediğinden **yeni** sürümlü bir kayıt yüklenmez ve **üzerine yazılmaz** (o oturumda kayıt kapalı). Başarısız migrasyon saklanan kaydı değiştirmez.
- Yazma: önceki geçerli kayıt `lastGood`'a kopyalanır, yeni kayıt yazılır ve geri okunarak doğrulanır; değişmeyen veri tekrar yazılmaz; aynı anda ikinci yazma reddedilir.

## 23.6 Çevrimdışı ilerleme
**MVP'de yok** — oyun kapalıyken zaman durur. Açık karar ([20](20-open-decisions-and-risks.md)): Faz 2'de sınırlı çevrimdışı kazanç (ör. son 8 saat, %25 verimle, tezgâh satışı hariç yalnızca toptancı fiyatı). Şema, `savedAt` sayesinde buna hazırdır.

## 23.7 Hile / bütünlük
Tek oyunculu, liderlik tablosu yok → hile koruması **düşük öncelik**. Liderlik tablosu eklenirse (Faz 2+, ancak hedef platform bunu sunuyorsa ve adaptörü yazılırsa) yalnızca makul aralık kontrolleri yapılır.

## 23.8 Bilinen sınırlamalar
- **Çoklu sekme:** Oyun aynı tarayıcıda iki sekmede açılırsa iki oturum aynı anahtara yazar; son yazan kazanır, diğer sekmenin ilerlemesi kaybolabilir. Çözüm seçenekleri (henüz uygulanmadı): (a) `storage` olayıyla başka sekmenin yazdığını fark edip bu sekmede kaydı kapatmak ve oyuncuyu uyarmak; (b) `BroadcastChannel`/kilit anahtarıyla tek aktif sekme. Web portallarında oyun tek iframe'de oynandığı için risk düşük kabul edildi; gereksiz senkronizasyon sistemi kurulmadı.
- Platform senkronizasyonu oyun tarafından doğrulanamaz (bkz. §23.2).
