# Ekonomi Düzeltmesi V4.3.128

## 1. Örnek rapordaki sorunun nedeni (ölçülerek bulundu)

Örnek: 38/38 galibiyet, gelir 479.751, gider 2.041.689, "Diğer gerçek giderler" 1.659.390, yaklaşan yenileme 90.687.436 (34 oyuncu).

1. **Sözleşme yenileme fiyatı eski maaşı taban alıyordu.** `contracts.demand()` içinde `maaş × 0,9` tabanı vardı. V4.3.115 ve öncesinde maaş piyasa değerinin %0,4'ü/hafta idi; bu şişkin maaşlar yeni formülün (yaklaşık 203 bin) çok üstünde bir yenileme fiyatı üretiyordu (99 GEN: ~24 milyon). 34 oyuncu × ~2,7 milyon ≈ 90,7 milyon. Yani hata hesap hatası değil, eski maaşın yeni fiyata taşınmasıydı. İmzalı sözleşmelere dokunulmadı; yalnızca **yeni teklif fiyatı** formül değerinin en fazla %15 üstüyle sınırlandı.
2. **"Diğer gerçek giderler" şişkinliği:** `extendContract` işlemi maaş × 10 tutarını `other` kategorisine yazıyordu; ayrıca kredi, etkinlik, işletme, üretim, ücret, gözcü/kamp/analiz ve profil ücretleri de `groupOf` içinde "diğer"e düşüyordu. Bunlar artık ayrı gruplarda (Kredi, İşletme, Etkinlik, Üretim, Bonus, Gözcü/Analiz, Profil) ve sözleşme uzatması "Sözleşmeler" altında. Uzatma bedeli artık formül maaşı (en fazla ×1,3) üzerinden 1 yıllık sözleşme ücretidir.
3. **Lig ödül eğrisi tepede neredeyse düzdü:** 2. sıra, 1.nin ~%96'sını alıyordu; gelir farkı yalnızca ~%3. Yeni eğri: 1. = 1,00, 2. = 0,62, 3. = 0,45, sonrası yumuşak azalış, taban oranı 0,30→0,12 (son sıra yine taban alır, toparlanabilir).
4. **Gelir kadro kalitesiyle büyümüyordu**, sözleşme maliyeti GEN ile büyüyordu; yüksek GEN kadrolar yapısal olarak zarardaydı. Eklenen "cazibe çarpanı" (en iyi 14 oyuncunun ortalaması; 70→×1,0 … 99→×4,2) bilet, TV ve sponsor gelirine uygulanır. Kadro cazibesi yüksek ve stadyumu büyükse dolu seyirciyi aşan bilet geliri için seyirci baskı katsayısı (`crowd`) eklendi (stadyum yatırımıyla gelir patlamasını sınırlamak için).
5. Yıllık maliyet eğrisinin üst ucu düşürüldü (75→21.000 … 99→56.000 haftalık-eşdeğeri tablo).

**Yaklaşan yenilemeler:** yalnızca sözleşmesi bu sezon biten oyuncular "yaklaşan" sayılır, ≥2 sezon kalanlar ayrı not olarak gösterilir, zorunlu gider sayılmaz. Raporda sezon sonuna kalan gün, sayı ve toplam ayrı satırda yer alır. Yenileme isteğe bağlıdır, otomatik düşülmez.

**Rapor doğruluğu:** her işlem satırında `#id · referans` gösterilir (defter kaydı anahtarı). Defter kayıtlarına `key` alanı eklendi. Açılış + gelir − gider = kapanış mutabakatı mevcut raporda korunur.

## 2. Simülasyon yöntemi ve sınırları (dürüst not)

- Test koşum düzeneği: `tests/ecosim*.ts`, `vitest.ecosim.config.ts` (üretim kodundan ayrı, yalnızca test). Her senaryo 10 ardışık sezon, GEN 45/55/65/75/85/90/95/99 × sıralama 1./2./3./orta/son, **yönetici Gold'u, Elmas ve reklam ödülü yok**.
- Maç sonuçları: gerçek maç motoru gerçek maçlarda değil; sıralama puan tablosuna **test amaçlı** zorlanmıştır (G/B/M planı sentetik), bot maçları hızlı sahte motorla koşulur. Yani sıralama–gelir ilişkisi doğrudur, ancak maç olayları (sakatlık/ceza) gerçek dağılımla birebir değildir. Üretim sonuçlarına dokunulmadı.
- Senaryolar: v1 1. lig 22 kişi eski maaşlı; v2 1. lig **34 kişilik kadro**; v3 3. lig + stadyum yatırımı + yönetici sv25; v4 2. lig + yönetici sv40; v5 4. lig yeni maaşlı.
- Yükseltme/sezon: o sezon kadronun bir sonraki GEN seviyesine bir oyuncu yükseltme fiyatından kaç adet alınabildiği (kendi piyasa değer eğrisi kullanılır).
- **Doğrulanmayan:** gerçek cihazda test, gerçek PostgreSQL/sunucu doğrulaması, canlı hesaplar. Ekonomi hâlâ istemci kayıtlı save üzerinden yürüyor; sunucu tarafı doğrulanmış finans defteri bu sürümde **eklenmedi** (önceden "yüksek risk" olarak raporlanan konu duruyor).

## 3. Önce → Sonra sonuçları

Sütunlar: sezon geliri, sözleşme gideri (yıl), net kâr % (işletme/operasyon harcamasından önceki, yani hedef %20–30 + ~%25 işletme-gelişim payı), 10. yıl sonu bakiye, sezon başına karşılanabilir anlamlı yükseltme, yaklaşan yenileme tahmini.


### Senaryo v1: 1. lig, 22 kişi, eski (V4.3.115-) maaşlarla başlayan kadro, yönetici sv10

| GEN | Sıra | Gelir (önce→sonra) | Sözleşme gideri (önce→sonra) | Net kâr % (önce→sonra) | 10. yıl bakiye (önce→sonra) | Yükseltme/sezon (önce→sonra) | Yaklaşan yenileme tahmini (önce→sonra) |
|---|---|---|---|---|---|---|---|
| 45 | first | 2.18M→2.18M | 47k→47k | %97→%97 | 20.91M→20.91M | 2334.46→2334.46 | 24k→24k |
| 45 | second | 2.18M→1.92M | 47k→47k | %97→%96 | 20.99M→18.45M | 2332.16→2050.92 | 24k→24k |
| 45 | third | 2.15M→1.80M | 47k→47k | %96→%96 | 20.69M→17.20M | 2299.33→1911.42 | 24k→24k |
| 45 | mid | 1.65M→1.40M | 47k→47k | %96→%95 | 15.72M→13.21M | 1747.78→1468.54 | 24k→24k |
| 45 | last | 350k→319k | 51k→51k | %82→%81 | 2.98M→2.67M | 319.94→285.64 | 27k→27k |
| 55 | first | 2.19M→2.19M | 110k→109k | %94→%94 | 20.73M→20.73M | 398.57→398.60 | 57k→57k |
| 55 | second | 2.19M→1.94M | 110k→109k | %94→%93 | 20.82M→18.29M | 398.48→349.35 | 57k→57k |
| 55 | third | 2.12M→1.77M | 110k→109k | %93→%92 | 20.13M→16.64M | 385.12→317.36 | 57k→57k |
| 55 | mid | 1.65M→1.40M | 110k→110k | %92→%90 | 15.46M→12.94M | 294.44→245.67 | 57k→57k |
| 55 | last | 341k→310k | 119k→118k | %62→%58 | 2.54M→2.24M | 41.14→35.19 | 61k→61k |
| 65 | first | 2.34M→2.34M | 327k→326k | %85→%85 | 21.04M→21.04M | 77.46→77.47 | 169k→169k |
| 65 | second | 2.15M→1.89M | 327k→326k | %83→%81 | 19.22M→16.69M | 69.98→60.08 | 169k→169k |
| 65 | third | 2.13M→1.78M | 327k→326k | %83→%80 | 19.05M→15.55M | 69.29→55.63 | 169k→169k |
| 65 | mid | 1.64M→1.39M | 327k→327k | %78→%75 | 14.17M→11.66M | 50.22→40.39 | 169k→169k |
| 65 | last | 315k→284k | 353k→353k | %-15→%-27 | 1.08M→772k | 0.00→0.00 | 183k→183k |
| 75 | first | 2.18M→2.32M | 948k→937k | %55→%58 | 16.30M→17.72M | 9.46→10.62 | 490k→484k |
| 75 | second | 2.16M→2.04M | 948k→937k | %55→%53 | 16.16M→15.02M | 9.27→8.42 | 490k→484k |
| 75 | third | 2.11M→1.90M | 948k→937k | %54→%49 | 15.70M→13.60M | 8.92→7.31 | 490k→484k |
| 75 | mid | 1.63M→1.51M | 949k→938k | %40→%36 | 10.90M→9.75M | 5.15→4.29 | 491k→485k |
| 75 | last | 286k→280k | 550k→537k | %-95→%-95 | 11k→7k | 0.00→0.00 | 722k→704k |
| 85 | first | 2.16M→3.05M | 3.40M→1.70M | %-59→%43 | 3.48M→21.07M | 0.00→0.46 | 1.75M→878k |
| 85 | second | 2.09M→2.72M | 3.40M→1.70M | %-64→%36 | 2.92M→17.88M | 0.00→0.34 | 1.75M→878k |
| 85 | third | 2.15M→2.68M | 3.40M→1.70M | %-59→%35 | 3.50M→17.49M | 0.00→0.33 | 1.75M→878k |
| 85 | mid | 1.67M→2.19M | 2.97M→1.70M | %-80→%21 | 684k→12.55M | 0.00→0.16 | 1.80M→878k |
| 85 | last | 267k→388k | 508k→732k | %-93→%-91 | 65k→17k | 0.00→0.00 | 2.05M→1.33M |
| 90 | first | 2.13M→3.89M | 3.77M→2.03M | %-78→%47 | 388k→27.71M | 0.00→0.13 | 5.39M→1.05M |
| 90 | second | 2.09M→3.53M | 3.84M→2.03M | %-86→%42 | 369k→24.25M | 0.00→0.10 | 6.13M→1.05M |
| 90 | third | 2.05M→3.36M | 3.71M→2.03M | %-82→%39 | 300k→22.54M | 0.00→0.09 | 6.28M→1.05M |
| 90 | mid | 1.63M→2.43M | 3.01M→2.03M | %-87→%16 | 24k→13.37M | 0.00→0.03 | 6.48M→1.05M |
| 90 | last | 258k→492k | 485k→943k | %-91→%-93 | 69k→24k | 0.00→0.00 | 4.95M→1.55M |
| 95 | first | 2.14M→4.77M | 3.54M→2.39M | %-67→%49 | 1.88M→34.63M | 0.00→0.02 | 20.15M→1.24M |
| 95 | second | 2.08M→4.41M | 3.25M→2.39M | %-58→%45 | 2.83M→31.18M | 0.00→0.02 | 19.38M→1.24M |
| 95 | third | 2.08M→4.31M | 3.84M→2.39M | %-86→%44 | 50k→30.17M | 0.00→0.01 | 20.87M→1.24M |
| 95 | mid | 1.59M→2.86M | 2.80M→2.39M | %-78→%16 | 219k→15.81M | 0.00→0.00 | 18.52M→1.24M |
| 95 | last | 251k→627k | 441k→1.21M | %-79→%-94 | 98k→39k | 0.00→0.00 | 18.95M→1.78M |
| 99 | first | 2.16M→5.50M | 3.13M→2.80M | %-47→%48 | 3.88M→39.82M | 0.00→0.04 | 73.43M→1.45M |
| 99 | second | 2.07M→5.13M | 3.14M→2.80M | %-53→%45 | 3.11M→36.19M | 0.00→0.03 | 73.43M→1.45M |
| 99 | third | 2.13M→5.10M | 3.14M→2.80M | %-49→%44 | 3.67M→35.92M | 0.00→0.03 | 73.43M→1.45M |
| 99 | mid | 1.62M→3.35M | 2.97M→2.80M | %-84→%16 | 161k→18.54M | 0.00→0.01 | 73.43M→1.45M |
| 99 | last | 254k→753k | 442k→1.43M | %-77→%-91 | 107k→61k | 0.00→0.00 | 74.58M→2.11M |

### Senaryo v2: 1. lig, 34 kişilik KADRO (aşırı büyük), eski maaşlar

| GEN | Sıra | Gelir (önce→sonra) | Sözleşme gideri (önce→sonra) | Net kâr % (önce→sonra) | 10. yıl bakiye (önce→sonra) | Yükseltme/sezon (önce→sonra) | Yaklaşan yenileme tahmini (önce→sonra) |
|---|---|---|---|---|---|---|---|
| 45 | first | 2.18M→2.18M | 72k→71k | %95→%95 | 20.81M→20.81M | 2310.00→2310.15 | 37k→37k |
| 45 | second | 2.17M→1.92M | 72k→71k | %95→%95 | 20.78M→18.24M | 2295.41→2014.32 | 37k→37k |
| 45 | third | 2.14M→1.79M | 72k→71k | %95→%94 | 20.47M→16.98M | 2261.57→1873.82 | 37k→37k |
| 45 | mid | 1.64M→1.39M | 72k→71k | %94→%93 | 15.55M→13.03M | 1714.69→1435.60 | 37k→37k |
| 45 | last | 352k→321k | 75k→75k | %76→%73 | 2.88M→2.57M | 296.18→261.89 | 39k→39k |
| 55 | first | 2.21M→2.21M | 170k→169k | %91→%91 | 20.57M→20.58M | 389.80→390.07 | 88k→87k |
| 55 | second | 2.19M→1.94M | 170k→169k | %91→%90 | 20.50M→17.98M | 386.56→337.67 | 88k→87k |
| 55 | third | 2.14M→1.79M | 170k→169k | %91→%89 | 19.97M→16.48M | 376.17→308.64 | 88k→87k |
| 55 | mid | 1.65M→1.40M | 170k→169k | %88→%86 | 15.11M→12.60M | 282.00→233.46 | 88k→87k |
| 55 | last | 339k→308k | 179k→177k | %44→%39 | 2.21M→1.91M | 29.05→23.30 | 92k→91k |
| 65 | first | 2.35M→2.35M | 504k→501k | %77→%77 | 20.22M→20.23M | 70.87→70.99 | 260k→258k |
| 65 | second | 2.15M→1.90M | 504k→501k | %75→%72 | 18.40M→15.88M | 63.38→53.59 | 260k→258k |
| 65 | third | 2.16M→1.81M | 504k→501k | %75→%71 | 18.45M→14.98M | 63.60→50.05 | 260k→258k |
| 65 | mid | 1.68M→1.43M | 504k→501k | %68→%63 | 13.68M→11.18M | 44.94→35.22 | 260k→258k |
| 65 | last | 317k→286k | 528k→516k | %-70→%-84 | 200k→6k | 0.00→0.00 | 272k→271k |
| 75 | first | 2.21M→2.38M | 1.47M→1.44M | %32→%38 | 13.89M→15.73M | 5.60→7.12 | 756k→745k |
| 75 | second | 2.17M→2.08M | 1.47M→1.44M | %31→%29 | 13.56M→12.84M | 5.26→4.78 | 756k→745k |
| 75 | third | 2.15M→1.97M | 1.47M→1.44M | %30→%25 | 13.41M→11.72M | 5.14→3.90 | 756k→745k |
| 75 | mid | 1.66M→1.57M | 1.47M→1.44M | %10→%6 | 8.49M→7.74M | 1.29→0.78 | 756k→745k |
| 75 | last | 286k→287k | 540k→547k | %-92→%-94 | 7k→5k | 0.00→0.00 | 1.23M→1.18M |
| 85 | first | 2.18M→3.20M | 3.95M→2.62M | %-82→%17 | 458k→17.75M | 0.00→0.19 | 2.60M→1.35M |
| 85 | second | 2.13M→2.87M | 3.88M→2.62M | %-83→%8 | 275k→14.62M | 0.00→0.08 | 2.52M→1.35M |
| 85 | third | 2.16M→2.80M | 3.90M→2.62M | %-82→%5 | 432k→13.89M | 0.00→0.05 | 2.58M→1.35M |
| 85 | mid | 1.66M→2.30M | 3.06M→2.62M | %-86→%-15 | 95k→8.98M | 0.00→0.00 | 2.78M→1.35M |
| 85 | last | 263k→400k | 503k→761k | %-94→%-92 | 65k→11k | 0.00→0.00 | 3.20M→2.14M |
| 90 | first | 2.21M→4.02M | 4.09M→3.12M | %-86→%22 | 13k→23.42M | 0.00→0.06 | 9.90M→1.61M |
| 90 | second | 2.10M→3.68M | 3.89M→3.12M | %-87→%14 | 54k→20.15M | 0.00→0.04 | 11.25M→1.61M |
| 90 | third | 2.08M→3.52M | 3.86M→3.12M | %-87→%10 | 2k→18.50M | 0.00→0.03 | 10.44M→1.61M |
| 90 | mid | 1.63M→2.56M | 3.02M→3.12M | %-87→%-23 | 63k→9.00M | 0.00→0.00 | 9.89M→1.61M |
| 90 | last | 258k→515k | 488k→970k | %-92→%-90 | 69k→63k | 0.00→0.00 | 8.42M→2.49M |
| 95 | first | 2.16M→4.87M | 3.76M→3.67M | %-76→%24 | 26k→29.04M | 0.00→0.01 | 35.60M→1.89M |
| 95 | second | 2.08M→4.53M | 3.63M→3.67M | %-76→%18 | 103k→25.76M | 0.00→0.01 | 35.57M→1.89M |
| 95 | third | 2.07M→4.41M | 3.63M→3.67M | %-77→%16 | 4k→24.53M | 0.00→0.01 | 35.60M→1.89M |
| 95 | mid | 1.59M→2.97M | 2.95M→3.67M | %-87→%-24 | 10k→10.24M | 0.00→0.00 | 35.85M→1.89M |
| 95 | last | 251k→645k | 448k→1.23M | %-82→%-91 | 92k→44k | 0.00→0.00 | 34.75M→2.88M |
| 99 | first | 2.17M→5.59M | 3.76M→4.31M | %-75→%22 | 105k→32.95M | 0.00→0.02 | 137.61M→2.23M |
| 99 | second | 2.08M→5.18M | 3.64M→4.31M | %-76→%16 | 156k→28.91M | 0.00→0.01 | 137.61M→2.23M |
| 99 | third | 2.14M→5.14M | 3.74M→4.31M | %-76→%15 | 21k→28.49M | 0.00→0.01 | 137.62M→2.23M |
| 99 | mid | 1.60M→3.42M | 2.95M→4.31M | %-86→%-27 | 108k→11.45M | 0.00→0.00 | 137.51M→2.23M |
| 99 | last | 255k→754k | 454k→1.44M | %-81→%-92 | 62k→60k | 0.00→0.00 | 139.21M→3.37M |

### Senaryo v3: 3. lig, 22 kişi, yeni formül maaşları, stadyum yatırımı açık, yönetici sv25

| GEN | Sıra | Gelir (önce→sonra) | Sözleşme gideri (önce→sonra) | Net kâr % (önce→sonra) | 10. yıl bakiye (önce→sonra) | Yükseltme/sezon (önce→sonra) | Yaklaşan yenileme tahmini (önce→sonra) |
|---|---|---|---|---|---|---|---|
| 45 | first | 105.76M→40.16M | 26k→26k | %12→%4 | 97.53M→46.04M | 13882.69→1963.48 | 24k→24k |
| 45 | second | 101.39M→38.24M | 26k→28k | %20→%11 | 133.96M→42.83M | 22581.56→4634.66 | 24k→24k |
| 45 | third | 108.29M→37.26M | 26k→26k | %9→%10 | 111.96M→44.55M | 10851.20→4037.39 | 24k→24k |
| 45 | mid | 30.43M→13.58M | 40k→40k | %20→%14 | 41.27M→19.06M | 6611.27→2069.68 | 24k→24k |
| 45 | last | 893k→862k | 47k→50k | %24→%44 | 2.34M→4.05M | 234.33→423.09 | 24k→26k |
| 55 | first | 111.09M→43.11M | 59k→59k | %15→%10 | 111.05M→51.50M | 3281.66→845.54 | 55k→55k |
| 55 | second | 105.47M→42.09M | 62k→73k | %-0→%15 | 95.04M→37.03M | 0.00→1258.04 | 55k→55k |
| 55 | third | 101.91M→40.60M | 59k→70k | %12→%14 | 87.15M→46.92M | 2316.27→1088.15 | 55k→55k |
| 55 | mid | 14.51M→10.06M | 91k→98k | %15→%12 | 18.95M→12.59M | 430.45→231.59 | 55k→55k |
| 55 | last | 607k→583k | 106k→115k | %17→%16 | 1.54M→1.46M | 20.02→17.56 | 55k→60k |
| 65 | first | 108.53M→37.95M | 176k→174k | %2→%11 | 99.11M→36.03M | 94.90→167.79 | 164k→161k |
| 65 | second | 102.43M→36.59M | 188k→186k | %9→%14 | 113.76M→43.11M | 375.49→198.28 | 164k→161k |
| 65 | third | 85.46M→34.40M | 212k→211k | %13→%12 | 115.65M→28.63M | 432.08→161.39 | 164k→161k |
| 65 | mid | 3.64M→3.51M | 316k→312k | %21→%18 | 8.62M→7.44M | 29.50→24.98 | 164k→162k |
| 65 | last | 172k→164k | 205k→190k | %-63→%-62 | 3k→5k | 0.00→0.00 | 217k→228k |
| 75 | first | 94.54M→38.65M | 546k→567k | %8→%14 | 104.13M→51.93M | 56.13→41.26 | 474k→464k |
| 75 | second | 60.97M→29.65M | 682k→635k | %11→%10 | 58.57M→36.35M | 53.46→24.29 | 474k→464k |
| 75 | third | 55.73M→22.59M | 682k→736k | %10→%8 | 54.35M→22.84M | 42.31→14.22 | 474k→464k |
| 75 | mid | 1.45M→1.52M | 933k→894k | %-11→%-5 | 2.39M→3.02M | 0.00→0.00 | 494k→502k |
| 75 | last | 142k→143k | 153k→153k | %-60→%-59 | 0k→27k | 0.00→0.00 | 800k→821k |
| 85 | first | 79.97M→42.97M | 1.06M→941k | %13→%9 | 81.38M→57.10M | 3.67→1.28 | 922k→820k |
| 85 | second | 23.58M→23.73M | 1.52M→1.40M | %10→%8 | 20.11M→27.48M | 0.78→0.62 | 932k→820k |
| 85 | third | 13.29M→18.20M | 1.56M→1.58M | %5→%6 | 14.95M→18.41M | 0.24→0.38 | 936k→820k |
| 85 | mid | 1.82M→2.13M | 1.46M→1.58M | %-18→%-9 | 3.28M→5.39M | 0.00→0.00 | 994k→832k |
| 85 | last | 138k→240k | 138k→177k | %-53→%-38 | 0k→50k | 0.00→0.00 | 1.65M→1.45M |
| 90 | first | 80.48M→52.04M | 1.45M→1.18M | %5→%7 | 85.00M→57.09M | 0.29→0.26 | 1.18M→971k |
| 90 | second | 18.70M→26.16M | 1.70M→1.49M | %0→%5 | 16.22M→24.47M | 0.01→0.10 | 1.19M→971k |
| 90 | third | 8.92M→16.67M | 2.20M→1.80M | %-2→%8 | 8.81M→22.25M | 0.00→0.10 | 1.20M→971k |
| 90 | mid | 1.15M→1.50M | 1.43M→1.90M | %-51→%-55 | 154k→295k | 0.00→0.00 | 1.41M→1.01M |
| 90 | last | 139k→303k | 128k→262k | %-46→%-42 | 32k→53k | 0.00→0.00 | 2.11M→1.69M |
| 95 | first | 75.60M→58.97M | 1.90M→1.39M | %10→%9 | 100.87M→50.11M | 0.06→0.04 | 1.59M→1.14M |
| 95 | second | 14.67M→29.31M | 2.42M→1.94M | %2→%9 | 13.49M→35.37M | 0.00→0.02 | 1.58M→1.14M |
| 95 | third | 7.00M→17.32M | 2.92M→2.21M | %-10→%5 | 6.55M→18.30M | 0.00→0.01 | 1.62M→1.14M |
| 95 | mid | 1.26M→3.76M | 1.64M→2.21M | %-56→%10 | 92k→14.14M | 0.00→0.00 | 2.06M→1.15M |
| 95 | last | 140k→406k | 125k→452k | %-42→%-53 | 33k→67k | 0.00→0.00 | 2.84M→1.91M |
| 99 | first | 71.47M→76.22M | 2.48M→1.54M | %10→%13 | 94.64M→93.61M | 0.11→0.15 | 2.15M→1.34M |
| 99 | second | 18.16M→32.92M | 3.25M→2.50M | %1→%7 | 18.71M→34.73M | 0.00→0.04 | 2.15M→1.34M |
| 99 | third | 8.39M→22.92M | 3.83M→2.50M | %-9→%7 | 10.68M→26.47M | 0.00→0.02 | 2.15M→1.34M |
| 99 | mid | 1.06M→3.69M | 1.33M→2.60M | %-53→%-2 | 77k→11.28M | 0.00→0.00 | 2.80M→1.35M |
| 99 | last | 137k→515k | 87k→413k | %-18→%-38 | 188k→42k | 0.00→0.00 | 3.91M→2.31M |

### Senaryo v4: 2. lig, 22 kişi, eski maaşlar, yönetici sv40

| GEN | Sıra | Gelir (önce→sonra) | Sözleşme gideri (önce→sonra) | Net kâr % (önce→sonra) | 10. yıl bakiye (önce→sonra) | Yükseltme/sezon (önce→sonra) | Yaklaşan yenileme tahmini (önce→sonra) |
|---|---|---|---|---|---|---|---|
| 45 | first | 2.09M→2.10M | 47k→45k | %96→%96 | 20.38M→20.52M | 2236.37→2253.90 | 24k→23k |
| 45 | second | 2.10M→1.82M | 47k→45k | %96→%96 | 20.44M→17.70M | 2243.13→1940.74 | 24k→23k |
| 45 | third | 2.02M→1.83M | 47k→45k | %96→%96 | 19.71M→17.73M | 2162.12→1943.96 | 24k→23k |
| 45 | mid | 1.10M→1.01M | 47k→45k | %93→%93 | 10.33M→9.46M | 1138.54→1042.69 | 24k→23k |
| 45 | last | 237k→229k | 47k→49k | %76→%75 | 1.73M→1.65M | 200.63→190.12 | 24k→25k |
| 55 | first | 2.11M→2.09M | 108k→101k | %94→%94 | 20.25M→20.11M | 382.66→380.73 | 56k→52k |
| 55 | second | 2.05M→1.83M | 108k→102k | %93→%93 | 19.61M→17.44M | 370.35→328.80 | 56k→53k |
| 55 | third | 2.08M→1.69M | 108k→102k | %93→%92 | 19.95M→16.04M | 376.83→301.70 | 56k→53k |
| 55 | mid | 1.10M→995k | 108k→102k | %88→%87 | 10.02M→9.02M | 187.17→168.35 | 56k→53k |
| 55 | last | 230k→215k | 108k→111k | %49→%44 | 1.35M→1.18M | 21.89→18.36 | 56k→57k |
| 65 | first | 2.09M→2.14M | 324k→302k | %83→%85 | 18.98M→19.57M | 68.10→70.82 | 167k→156k |
| 65 | second | 2.04M→1.80M | 324k→304k | %83→%81 | 18.45M→16.10M | 66.03→57.20 | 167k→157k |
| 65 | third | 2.00M→1.67M | 324k→305k | %82→%80 | 18.05M→14.81M | 64.47→52.14 | 167k→158k |
| 65 | mid | 1.12M→1.00M | 324k→305k | %69→%67 | 9.16M→8.04M | 30.27→26.26 | 167k→158k |
| 65 | last | 198k→180k | 311k→278k | %-62→%-59 | 3k→2k | 0.00→0.00 | 171k→194k |
| 75 | first | 2.08M→2.25M | 946k→878k | %53→%60 | 15.62M→17.69M | 8.67→10.54 | 489k→454k |
| 75 | second | 2.05M→1.94M | 946k→884k | %52→%53 | 15.35M→14.53M | 8.45→8.04 | 489k→457k |
| 75 | third | 1.97M→1.78M | 946k→886k | %51→%49 | 14.56M→12.94M | 7.83→6.79 | 489k→458k |
| 75 | mid | 1.06M→1.01M | 946k→886k | %8→%10 | 5.29M→5.09M | 0.68→0.76 | 489k→458k |
| 75 | last | 173k→168k | 290k→275k | %-72→%-68 | 6k→3k | 0.00→0.00 | 770k→770k |
| 85 | first | 2.16M→2.96M | 3.38M→1.60M | %-58→%45 | 3.89M→21.01M | 0.00→0.46 | 1.76M→827k |
| 85 | second | 2.00M→2.71M | 3.14M→1.61M | %-59→%40 | 3.44M→18.45M | 0.00→0.37 | 1.69M→831k |
| 85 | third | 1.97M→2.56M | 3.19M→1.61M | %-63→%36 | 2.93M→16.97M | 0.00→0.32 | 1.72M→834k |
| 85 | mid | 1.01M→927k | 1.84M→1.61M | %-84→%-75 | 29k→635k | 0.00→0.00 | 1.95M→834k |
| 85 | last | 161k→235k | 261k→383k | %-66→%-66 | 62k→22k | 0.00→0.00 | 2.11M→1.42M |
| 90 | first | 2.08M→3.78M | 3.86M→1.90M | %-87→%49 | 136k→27.59M | 0.00→0.13 | 7.45M→983k |
| 90 | second | 2.05M→3.37M | 3.81M→1.91M | %-87→%42 | 62k→23.50M | 0.00→0.10 | 7.41M→988k |
| 90 | third | 2.01M→3.32M | 3.74M→1.92M | %-88→%41 | 106k→22.95M | 0.00→0.09 | 7.39M→991k |
| 90 | mid | 997k→1.18M | 1.78M→1.92M | %-81→%-63 | 125k→1.62M | 0.00→0.00 | 4.62M→991k |
| 90 | last | 162k→312k | 246k→538k | %-57→%-75 | 5k→42k | 0.00→0.00 | 4.92M→1.64M |
| 95 | first | 2.10M→4.66M | 3.90M→2.24M | %-87→%51 | 100k→34.65M | 0.00→0.02 | 20.01M→1.16M |
| 95 | second | 2.04M→4.29M | 2.84M→2.25M | %-41→%47 | 4.75M→30.91M | 0.00→0.02 | 18.63M→1.16M |
| 95 | third | 2.00M→4.15M | 2.84M→2.26M | %-43→%45 | 4.42M→29.47M | 0.00→0.01 | 18.63M→1.17M |
| 95 | mid | 1.00M→1.51M | 1.80M→2.26M | %-82→%-51 | 129k→3.10M | 0.00→0.00 | 18.71M→1.17M |
| 95 | last | 160k→402k | 231k→706k | %-49→%-78 | 3k→1k | 0.00→0.00 | 18.81M→1.91M |
| 99 | first | 2.07M→5.33M | 3.14M→2.63M | %-53→%50 | 3.35M→39.23M | 0.00→0.04 | 72.78M→1.36M |
| 99 | second | 2.01M→5.06M | 3.15M→2.65M | %-58→%47 | 2.72M→36.55M | 0.00→0.04 | 72.78M→1.37M |
| 99 | third | 1.97M→4.95M | 3.14M→2.65M | %-61→%46 | 2.27M→35.37M | 0.00→0.03 | 72.78M→1.37M |
| 99 | mid | 946k→1.78M | 1.73M→2.66M | %-85→%-50 | 42k→3.74M | 0.00→0.00 | 73.10M→1.37M |
| 99 | last | 162k→479k | 239k→843k | %-52→%-78 | 141k→124k | 0.00→0.00 | 74.14M→2.19M |

### Senaryo v5: 4. lig, 22 kişi, yeni formül maaşları

| GEN | Sıra | Gelir (önce→sonra) | Sözleşme gideri (önce→sonra) | Net kâr % (önce→sonra) | 10. yıl bakiye (önce→sonra) | Yükseltme/sezon (önce→sonra) | Yaklaşan yenileme tahmini (önce→sonra) |
|---|---|---|---|---|---|---|---|
| 45 | first | 1.90M→1.82M | 47k→46k | %96→%96 | 18.18M→17.33M | 2025.93→1932.03 | 24k→24k |
| 45 | second | 1.79M→1.59M | 47k→46k | %96→%95 | 17.10M→15.05M | 1906.52→1679.23 | 24k→24k |
| 45 | third | 1.76M→1.46M | 47k→46k | %96→%95 | 16.78M→13.78M | 1864.72→1532.21 | 24k→24k |
| 45 | mid | 604k→583k | 47k→46k | %89→%88 | 5.18M→4.97M | 594.03→571.30 | 24k→24k |
| 45 | last | 120k→108k | 47k→50k | %55→%48 | 537k→405k | 73.41→57.23 | 24k→26k |
| 55 | first | 1.81M→1.82M | 101k→100k | %93→%93 | 17.03M→17.05M | 326.66→327.22 | 52k→52k |
| 55 | second | 1.74M→1.55M | 101k→100k | %93→%92 | 16.33M→14.35M | 313.09→274.83 | 52k→52k |
| 55 | third | 1.73M→1.48M | 101k→100k | %92→%91 | 16.20M→13.71M | 309.63→261.37 | 52k→52k |
| 55 | mid | 523k→504k | 101k→100k | %77→%76 | 4.11M→3.93M | 78.01→74.53 | 52k→52k |
| 55 | last | 110k→102k | 101k→107k | %2→%-12 | 164k→36k | 0.47→0.00 | 52k→59k |
| 65 | first | 1.87M→1.78M | 303k→299k | %82→%82 | 16.50M→15.69M | 59.97→56.87 | 156k→154k |
| 65 | second | 1.74M→1.58M | 303k→299k | %81→%79 | 15.21M→13.66M | 54.92→48.92 | 156k→154k |
| 65 | third | 1.71M→1.38M | 303k→299k | %81→%76 | 15.02M→11.75M | 53.96→41.25 | 156k→154k |
| 65 | mid | 220k→206k | 306k→290k | %-43→%-45 | 128k→34k | 0.00→0.00 | 159k→163k |
| 65 | last | 86k→80k | 127k→119k | %-55→%-57 | 4k→1k | 0.00→0.00 | 242k→244k |
| 75 | first | 1.76M→1.93M | 884k→862k | %48→%54 | 12.49M→14.26M | 6.67→8.14 | 456k→445k |
| 75 | second | 1.70M→1.66M | 884k→862k | %47→%46 | 11.91M→11.52M | 6.22→6.00 | 456k→445k |
| 75 | third | 1.65M→1.53M | 884k→862k | %45→%42 | 11.37M→10.33M | 5.76→5.03 | 456k→445k |
| 75 | mid | 173k→165k | 276k→249k | %-64→%-56 | 9k→4k | 0.00→0.00 | 733k→754k |
| 75 | last | 80k→73k | 132k→117k | %-71→%-67 | 5k→4k | 0.00→0.00 | 816k→826k |
| 85 | first | 1.76M→2.57M | 1.73M→1.53M | %0→%39 | 8.05M→17.13M | 0.00→0.35 | 903k→792k |
| 85 | second | 1.68M→2.23M | 1.73M→1.53M | %-4→%30 | 7.23M→13.75M | 0.00→0.23 | 924k→792k |
| 85 | third | 1.62M→2.05M | 1.65M→1.53M | %-4→%24 | 6.94M→12.02M | 0.00→0.17 | 934k→792k |
| 85 | mid | 153k→216k | 236k→323k | %-59→%-53 | 4k→53k | 0.00→0.00 | 1.57M→1.33M |
| 85 | last | 81k→110k | 109k→149k | %-41→%-40 | 19k→3k | 0.00→0.00 | 1.67M→1.47M |
| 90 | first | 1.78M→3.24M | 2.12M→1.81M | %-21→%43 | 6.06M→22.35M | 0.00→0.10 | 1.17M→938k |
| 90 | second | 1.69M→2.86M | 2.09M→1.81M | %-26→%35 | 5.16M→18.59M | 0.00→0.07 | 1.22M→938k |
| 90 | third | 1.62M→2.63M | 1.96M→1.81M | %-23→%30 | 5.28M→16.40M | 0.00→0.05 | 1.21M→938k |
| 90 | mid | 151k→288k | 212k→472k | %-46→%-66 | 8k→7k | 0.00→0.00 | 2.06M→1.51M |
| 90 | last | 78k→146k | 101k→210k | %-37→%-48 | 75k→1k | 0.00→0.00 | 2.12M→1.71M |
| 95 | first | 1.82M→4.05M | 2.67M→2.14M | %-49→%46 | 3.42M→28.77M | 0.00→0.01 | 1.61M→1.10M |
| 95 | second | 1.73M→3.58M | 2.57M→2.14M | %-50→%39 | 3.19M→24.11M | 0.00→0.01 | 1.60M→1.10M |
| 95 | third | 1.63M→3.29M | 2.44M→2.14M | %-52→%34 | 2.62M→21.26M | 0.00→0.01 | 1.66M→1.10M |
| 95 | mid | 155k→374k | 223k→630k | %-48→%-70 | 44k→2k | 0.00→0.00 | 2.79M→1.74M |
| 95 | last | 78k→191k | 92k→294k | %-24→%-57 | 117k→12k | 0.00→0.00 | 2.85M→1.97M |
| 99 | first | 1.75M→4.67M | 3.11M→2.51M | %-79→%45 | 549k→33.02M | 0.00→0.03 | 2.17M→1.30M |
| 99 | second | 1.66M→4.24M | 2.94M→2.51M | %-79→%40 | 443k→28.71M | 0.00→0.03 | 2.20M→1.30M |
| 99 | third | 1.61M→3.85M | 2.87M→2.51M | %-80→%34 | 400k→24.95M | 0.00→0.02 | 2.25M→1.30M |
| 99 | mid | 168k→460k | 221k→785k | %-36→%-73 | 31k→2k | 0.00→0.00 | 3.77M→1.86M |
| 99 | last | 79k→227k | 83k→357k | %-12→%-60 | 55k→60k | 0.00→0.00 | 3.89M→2.34M |

## 4. Yorum

- **Orta/yüksek GEN şampiyon (85–99, 1. lig):** sözleşme gideri gelirin ~%40–56'sı, net (işletme öncesi) %43–49: hedefe (~%50 sözleşme, ~%25 işletme+gelişim, ~%25 tasarruf) uyuyor. Önce: net −%47…−%86 (sürdürülemez).
- **Şampiyon vs 2./3.:** gelir farkı %3'ten %8–15'e çıktı.
- **Düşük GEN (45–65):** önce de sonra da çok kârlı (%80–97). Çünkü sözleşme maliyetleri minik, ve işletme giderleri yatırım yapılmazsa çok düşük. Bu "aşırı kârlılık" bilinçli olarak maaş/ödül eğrisini bozmamak için bırakıldı; birikim 10 yılda ~20M Gold. 3. lig + stadyum yatırımı senaryosunda (v3) gelir artık 100M+'dan 40–76M bandına indi ancak **hâlâ yüksek**; stadyum geliri uzun vadede Gold'u şişiriyor → kalan risk.
- **Yükseltme hedefleri (bölüm 7):** 40–59 GEN için hedeflenen 3–5 yükseltme fazlasıyla karşılanır (yüzlerce); 60–69 ve 70–79 hedeflerine ulaşılır; **80–89: 0,3–0,5/sezon, 90+: ~0,02–0,13/sezon** → hedeflerin (1–2, 1, ~elit) **altında**. Sebep gelir değil, piyasa değer eğrisinin üssel olması (yükseltme fiyatı: 85 GEN ≈ 2,9M, 90 ≈ 14,6M, 95 ≈ 130M). Piyasa değeri bu görevde değiştirilmedi; yüksek GEN yükseltme hedefi **karşılanmadı**.

## 5. Kalan sürdürülemez senaryolar

1. **Son sırada kalıp her yıl düşme** (GEN ≥ 65): gelir 0,25–0,75M, sözleşme gideri 0,35–1,4M → net hâlâ negatif (örn. 99 GEN son: −%38…−%91). Simülasyon her yıl lig düşmesini zorluyor; gerçek oyunda kadro satılabilir/yenileme yapılmayabilir (isteğe bağlı).
2. **34 kişilik kadro, 95–99 GEN:** şampiyonda bile net +%22 (hedefin altında), orta sırada −%27. Aşırı büyük kadro için kâr garantisi verilmiyor (şartname gereği).
3. **90+ GEN yükseltme**: yukarıda — piyasa değeri eğrisi nedeniyle gelir yetmiyor.
4. **Stadyum yatırımı + yüksek sponsor** bileşimi hâlâ yüksek Gold üretebilir (v3).
5. Sunucu doğrulamalı finans defteri yok; gerçek cihaz/PostgreSQL testi yapılmadı.
