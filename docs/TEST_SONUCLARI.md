# Test Sonuçları (güncel — 70 bölüm turu)
- `npx vitest run` (tam paket): **111 dosya / 708 test, 708 geçti, 0 başarısız** (bu turun son commit öncesi koşusu).
- `npm run build:web`: geçti. `tsc` (web-app, server, shared, match-engine): temiz.
- Gerçek PostgreSQL (yerel geçici küme): `tests/pg-integration.test.ts` 7/7 geçti — migration 001–004, kısıtlar (FK/UNIQUE/CHECK/kısmi indeks), eşzamanlı çift yazımda tek kazanan, yedekle/geri yükle.
- GitHub Actions: Android APK+AAB derlemesi her push'ta başarılı (kalıcı imza sırrı yoksa TEST imzası, TEST etiketli).
- **Yapılmayan / koşulmayan:** gerçek Android cihaz/emülatör, FCM, AdMob SSV, Play Billing, gerçek VPS, çoklu worker yük testi, gerçek RTL dili, ekran görüntüsü yenileme.

# Test Sonuçları (güncel — 64/64)
- Temiz klonda `npm ci` → `npm run typecheck` → `npm run build:web`: geçti.
- `npx vitest run`: 84 dosya / 589 test geçti (bu sayı commit anındaki değerdir).
- Gerçek PostgreSQL: `tests/pg-integration.test.ts` yerel geçici PG 16 kümesinde 6/6 geçti (PG yoksa test ATLANDI görünür, geçti sayılmaz).
- Tarayıcı: Playwright/Chromium ile derlenmiş web uygulaması 390×844 ve 768×1024'te açıldı; ekran görüntüleri (mobil 390×844 + tablet 768×1024) `docs/screenshots/v3`; sayfa hatası 0.
- **Yapılmayan:** gerçek Android cihaz/emülatör, FCM, AdMob, Play Billing, gerçek VPS.

---
(Aşağıdaki bölüm eski bir turun çıktısıdır.)

# Test Sonuçları
Çalıştırma: bu geliştirme ortamında (Linux, Node 20+). **Gerçek Android cihazda veya gerçek VPS'te test EDİLMEDİ.**

## Otomatik testler (`npm test`)
```
The CJS build of Vite's Node API is deprecated. See https://vite.dev/guide/troubleshooting.html#vite-cjs-node-api-deprecated for more details.

 RUN  v2.1.9 /home/claude/futbol-imparatorlugu

 ✓ tests/shared.test.ts (16 tests) 68ms
 ✓ tests/engine.test.ts (11 tests) 10504ms
   ✓ Maç motoru > farklı tohumlar farklı sonuç/olay üretir; aynı takımlar aynı skoru sürekli tekrarlamaz 2701ms
   ✓ Maç motoru > istatistikler gerçek olaylardan türetilir ve tutarlıdır 792ms
   ✓ Maç motoru > güçlü takım daha sık kazanır ama garanti değildir 2961ms
   ✓ Maç motoru > kırmızı kartlı oyuncu sahaya dönmez, sakatlıklar ve cezalar kaydedilir 2153ms
   ✓ Maç motoru > eleme maçında uzatma ve penaltılar kazanan belirler 1428ms
 ✓ tests/server.test.ts (4 tests) 10033ms
   ✓ sunucu > kulüp adları benzersiz olmak zorunda değil; giriş çalışır 346ms
   ✓ sunucu > canlı maç: sunucu otoriter, rakip yoksa AI etiketli, komut sunucuda doğrulanır 9399ms
 ✓ tests/game.test.ts (4 tests) 2747ms
   ✓ oyun döngüsü > bir sezon oynanır, yükselme/düşme ve yeni sezon çalışır 2718ms

 Test Files  4 passed (4)
      Tests  35 passed (35)
   Start at  21:44:16
   Duration  25.25s (transform 436ms, setup 0ms, collect 1.12s, tests 23.35s, environment 1ms, prepare 194ms)
```
Kapsam: ortak kütüphane (oyuncu üretimi, genel güç, kart kademeleri, ekonomi, puan durumu eşitlik kuralları), maç motoru (determinizm/yeniden oynatma, istatistiklerin olaylardan türemesi, kartlar/sakatlık/ceza, uzatma+penaltı), oyun döngüsü (bir tam sezon, yükselme/düşme, yeni sezon, transfer fiyat sınırı, antrenman potansiyel sınırı), sunucu (büyük/küçük harf duyarsız benzersiz kullanıcı adı, aynı kulüp adı, giriş, admin yetkisi, Socket.IO canlı maç + AI etiketi + komut doğrulama).
Ayrıca: `tsc --noEmit` web-app ve server için hatasız; `vite build` başarılı; Playwright ile tarayıcıda giriş → kulüp → maç → rapor akışı elle sürüldü, konsol hatası yok.

## Maç motoru denge simülasyonu (`N=300`, `npm run balance`)
```
60 vs 60                   gol/maç 2.81 | İ.saha %44 B %23 Dep %34 | şut 27.8 isabet 11.6 xG 3.19 | ev.pos %51 pas %82 | faul 21.5 sarı 3.5 kırmızı 0.13 pen 0.39 korner 8.4 ofs 4.1 sakat 0.45 | 1-1:11% 1-0:9% 0-2:8% 2-1:8% 2-0:8% | 25.0ms/maç
70 vs 75 (ev 70)           gol/maç 2.81 | İ.saha %26 B %21 Dep %53 | şut 28.2 isabet 12.0 xG 3.40 | ev.pos %49 pas %84 | faul 21.4 sarı 3.5 kırmızı 0.15 pen 0.29 korner 8.7 ofs 4.5 sakat 0.42 | 0-2:11% 1-1:11% 2-1:11% 1-2:10% 0-1:10% | 21.5ms/maç
80 vs 80                   gol/maç 2.66 | İ.saha %36 B %26 Dep %38 | şut 29.2 isabet 12.4 xG 3.65 | ev.pos %50 pas %86 | faul 21.4 sarı 3.6 kırmızı 0.17 pen 0.29 korner 9.3 ofs 4.4 sakat 0.38 | 1-1:12% 0-1:12% 1-0:8% 1-2:8% 2-1:7% | 21.6ms/maç
75 (ev) vs 90              gol/maç 3.52 | İ.saha %7 B %10 Dep %83 | şut 33.0 isabet 14.3 xG 4.48 | ev.pos %44 pas %87 | faul 21.5 sarı 3.6 kırmızı 0.16 pen 0.37 korner 10.1 ofs 4.7 sakat 0.34 | 0-3:14% 0-2:12% 1-3:9% 0-1:8% 1-4:8% | 23.1ms/maç
90 (ev) vs 75              gol/maç 3.74 | İ.saha %86 B %10 Dep %5 | şut 33.2 isabet 14.6 xG 4.61 | ev.pos %57 pas %87 | faul 21.8 sarı 3.6 kırmızı 0.18 pen 0.45 korner 10.3 ofs 4.7 sakat 0.39 | 3-0:15% 2-0:11% 4-0:10% 5-0:8% 2-1:7% | 19.3ms/maç
yüksek pres vs düşük       gol/maç 2.79 | İ.saha %45 B %27 Dep %28 | şut 29.3 isabet 12.5 xG 3.61 | ev.pos %52 pas %84 | faul 21.1 sarı 3.3 kırmızı 0.14 pen 0.37 korner 9.2 ofs 4.4 sakat 0.48 | 1-1:15% 2-1:11% 1-0:10% 1-2:8% 2-0:6% | 21.1ms/maç
hücum vs savunma           gol/maç 2.95 | İ.saha %29 B %28 Dep %43 | şut 28.8 isabet 12.5 xG 3.53 | ev.pos %50 pas %85 | faul 21.5 sarı 3.6 kırmızı 0.19 pen 0.31 korner 9.0 ofs 4.2 sakat 0.46 | 1-1:14% 1-2:9% 0-1:9% 0-2:8% 0-0:7% | 20.7ms/maç
4-3-3 vs 5-3-2             gol/maç 2.40 | İ.saha %44 B %24 Dep %32 | şut 26.4 isabet 11.0 xG 3.06 | ev.pos %51 pas %84 | faul 21.1 sarı 3.4 kırmızı 0.17 pen 0.21 korner 8.0 ofs 4.3 sakat 0.42 | 1-0:15% 1-1:14% 0-1:11% 2-1:9% 2-0:7% | 19.7ms/maç
kimya 95 vs 15             gol/maç 2.84 | İ.saha %51 B %20 Dep %30 | şut 28.6 isabet 11.9 xG 3.51 | ev.pos %51 pas %85 | faul 21.7 sarı 3.7 kırmızı 0.12 pen 0.33 korner 8.7 ofs 4.3 sakat 0.39 | 1-0:12% 2-1:11% 1-2:9% 0-1:9% 1-1:8% | 19.6ms/maç
```
Yorum: ~2.8 gol/maç, ~%23–26 beraberlik, eşit takımlarda iç saha avantajı küçük, 75 vs 90 → güçlü takım ~%83–86 kazanır (garanti değil), kart/penaltı/korner/ofsayt gerçekçi aralıkta. **Sakatlık (~0.4/maç) ve şut sayısı (~28) hâlâ biraz yüksek** — ince ayar gerekli.

## Ekonomi simülasyonu (`npm run economy`, 8 sezon)
- *Pasif* oyuncu: para birikir (~1.6M) ama takım güçlenmez → alt sıralarda kalır.
- *Sadece stadyum*: gelir yüksek (4.7M) ama güç artmaz.
- *Sadece antrenman*: gelişim çok yavaş — **antrenman etkisi hâlâ zayıf, dengelenmeli.**
- *Transfer odaklı*: 5. sezonda lig şampiyonu, yükselme, üst ligde orta sıra → ilerleme **transfer pazarından** geliyor. Üst ligde para daralıyor (denge açık).
Bu sonuçlar bir tasarım uyarısıdır: antrenman ve akademi, transferle yarışabilecek şekilde güçlendirilmeli.
