# LAST HARBOR — Proje Çalışma Kuralları

## Proje
- Oyun: **LAST HARBOR** — Harbor Management / Fishing Simulation / Tycoon
- Platform: web oyun portalları — **CrazyGames, GameDistribution, Poki, GamePix** (masaüstü + mobil tarayıcı) + platform SDK'sı gerektirmeyen **yerel geliştirme modu**. Uygulanan adaptörler: GamePix, CrazyGames (bkz. GDD `17-technical-constraints.md` §29.6)
- Görsel stil: Premium Pixel Art (detaylı, atmosferik)
- Kontrol: Mouse ve touch
- Dil: EN (başlangıç), TR; RU önerisi açık karar (bkz. `docs/game-design/20-open-decisions-and-risks.md`)

## Teknoloji (sabit)
- Motor: **Phaser 4** (4.2.x; kullanıcı onaylı karar — bkz. GDD `17-technical-constraints.md`)
- Dil: **TypeScript**
- Build: **Vite**
- Paket yöneticisi: **YALNIZCA npm** (yarn, pnpm, bun yok)
- Ücretli servis / API / backend yok
- Yeni bağımlılık eklemeden önce gerekçe yaz; gereksiz bağımlılık ekleme

## Platform kuralları
- Platform SDK'ları oyun çekirdeğine (`src/systems`, `src/save`, `src/data`, sahneler, UI) doğrudan eklenemez; oyun platforma yalnızca ortak `PlatformAdapter` arayüzü üzerinden erişir.
- Her platformun SDK'sı yalnızca kendi adaptöründe bulunur (`src/platform/<Platform>Platform.ts` + SDK tip dosyası).
- Platform başına ayrı build alınır (`npm run build:<platform>` → `dist/<platform>/`).
- Bir platformun SDK'sı (script'i veya adaptör kodu) başka bir platformun build'ine giremez.
- Yerel geliştirme modu (`local`) hiçbir platform SDK'sı gerektirmez ve içermez.
- `SaveManager` ortak kalır; platforma özgü kayıt/senkronizasyon yalnızca adaptör üzerinden ve belgelenerek eklenir.
- `PauseController` ortak kalır; platform duraklatmaları `'platform'` nedeniyle ona bağlanır.
- Reklam davranışı ortak arayüz (`PlatformAdapter` + `AdService`) üzerinden yönetilir; ödül yalnızca platform reklamın tamamlandığını bildirirse verilir.
- Platform SDK'ları için uydurma API veya metod adı kullanılmaz; her SDK için güncel **resmî geliştirici belgeleri** esas alınır ve kaynak raporda belirtilir.
- Router (`router` skill'i) her yeni görev öncesinde çalıştırılır.

## Çalışma kuralları

1. **GDD önce.** GDD (`docs/game-design/`) tamamlanmadan ve onaylanmadan kaynak kod yazılmaz.
2. **Onay kapısı.** Kullanıcının onayı olmadan bir sonraki geliştirme aşamasına (P02, P03…) geçilmez.
3. **Gamedev router.** Her oyun geliştirme görevine başlamadan önce `gamedev` router skill'i (`router`) kullanılır.
4. **Motor/sürüm kontrolü.** Görev başında projedeki motor ve teknoloji sürümleri (`package.json`, GDD) kontrol edilir.
5. **Uzmanlaşmış skill'ler.** Göreve uygun skill'ler bulunur ve gerekli ölçüde tamamı okunur. Referanslar, örnekler ve ek kaynaklar incelenir.
6. **Skill'siz kod yok.** Skill talimatları uygulanmadan kod yazılmaya başlanmaz.
7. **İlgisiz skill yok.** Projede kullanılmayan skill'ler yüklenmez/çağrılmaz.
8. **Raporlama.** Her aşamada hangi skill'lerin kullanıldığı raporlanır.
9. **Çelişki bildirimi.** Skill talimatları ile proje kararları çelişirse bu açıkça bildirilir; kullanıcının onayı alınmadan teknoloji değiştirilmez.
10. **Körü körüne kopyalama yok.** Skill'lerdeki örnek kodlar mevcut proje mimarisine uyarlanır.
11. **Sürüm uyumu.** Skill'lerdeki teknik bilgilerin hedef Phaser sürümüyle (4.x) uyumlu olduğu doğrulanır.
12. **Mimari.** Modüler ve test edilebilir yapı: çekirdek simülasyon Phaser'dan bağımsız (saf TypeScript), sunum katmanı yalnızca durumu yansıtır (bkz. GDD `17-technical-constraints.md` §29.2).
13. **Mobil ve masaüstü.** Her UI/kontrol kararında touch ve mouse birlikte düşünülür.
14. **Rapor.** Bir görevin sonunda değiştirilen dosyalar ve kullanılan skill'ler listelenir.

## Dokümantasyon
- GDD: `docs/game-design/README.md` (indeks)
- Görsel referans: `docs/reference/last-harbor-reference.png` — **henüz eklenmedi**
