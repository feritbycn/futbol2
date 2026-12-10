> **GÜNCEL DURUM:** Bu dosyadaki tablo eski bir turdan kalmadır. Güncel eşleme için `docs/KABUL_MATRISI.md` (62 kabul maddesi × commit × test), `docs/DAGITIM.md` ve `docs/TEST_SONUCLARI.md` dosyalarına bakın.

# V2 Durum Raporu — şartname maddelerine göre (dürüst liste)

Bu rapor `docs/v2/futbol_guncelleme_promptu_v2.txt` (65 madde) karşısında **ne yapıldığını ve ne yapılmadığını** gösterir.
**Tamamlandı ≠ 65 maddenin tamamı.** Bu sürümde şartnamenin büyük bölümü (özellikle klan/kasa/reklam çekirdeği) gerçek sunucu kodu + testle yapıldı; geri kalanı yapılmadı veya yalnızca kütüphane düzeyinde hazır.

Gösterim: ✅ yapıldı ve otomatik testle doğrulandı · 🟡 kısmen / yalnız kütüphane veya sunucu (arayüz ya da oyun entegrasyonu yok) · ❌ yapılmadı.
"Test edildi" = otomatik test (`npm test`, 139 test) ve bir headless tarayıcı dumanı (klan, görevler ekranı gerçek sunucuya karşı). **Gerçek Android cihazda, gerçek VPS/PostgreSQL'de ve gerçek AdMob ile test YAPILMADI.**

## Doğrulanan başlangıç durumu
Orijinal kaynakta `npm ci`, `npm test` (65 test), `npm run typecheck`, `npm run build:web` temiz çalıştı. Eski derlenmiş Android varlıkları (`web-app/android/app/src/main/assets/public`) kaldırıldı ve `.gitignore`'a eklendi; `cap sync` her derlemede yeniden üretir.

## Birleştirme notu (futbol + futbol2)
Bu sürüm, futbol deposundaki istemci çalışmasını (kulüp yönetimi/SkorX/yeniden tasarım/avatar-logo-arma seçimi, canlı maç düzeltmeleri) bu depodaki sunucu klan çekirdeğiyle birleştirir. Klan kurma artık gerçek sunucu klanıdır: menajer seviyesi ≥ 5 (istemci bildirimi, sunucuda şart), 20 arma seçeneği (sunucu doğrular), 100.000 altın (sunucu klanı kurduktan sonra düşer), 20 üye sınırı; arma yalnız klandaysa kullanıcı adı yanında görünür. Yerel (çevrimdışı) sahte klan ekranı kaldırıldı. Menajer seviyesi şimdilik istemci bildirimi; sunucu otoriter değildir.

## Son tur ilerleme özeti (Aralık 2026)
Bu tur **gerçekten bağlanan** işler: (1) klan ligleri+savaşları, (2) turnuvaların tam otomatik yürümesi (kura→grup→eleme→final→ödül), (3) kalıcı zamanlayıcıya `war-matchmake`, `war-advance`, `clan-league-week`, `tourney-advance` işleri, (4) hesap güvenliği: oturum yenileme/iptal, parola değiştirme, kurtarma kodu, hesap silme (parola doğrulamalı, finans kaydı korunur), (5) şampiyonluk efekti üye adı çerçevesi (test, üye listesi, sohbet, kendi adın), (6) ham çeviri anahtarı hatası düzeltildi. Test sayısı 139 → 171.
**Hâlâ yapılmayanlar (dürüst liste):** otomatik teknik direktörün klan maçlarına bağlanması (§6), takım kupaları ve kupa müzesi (§30–31), kalıcı 10.000 futbolcu (§37), sözleşme düzeltmesi (§38), akademi/gözlemci (§39), soyunma odası (§40), klan stadyumu/tesis/personel/sponsor (§18, 26–29), taraftar merkezi ekonomiye bağlama (§25), çoklu takım ve ilk giriş yeniden yapılandırması (§3–4), SkorX sadeleştirme tamamlama (§35–36), FCM (§46), Play Billing (§47), ilişkisel PostgreSQL/migration (§48), rol bazlı yönetici hesapları (§51), 14 dilin çevirisi (§52), global sıralamalar (§44), sosyal (DM/arkadaş, §41), katkı sıralamaları (§42), klan mağazası (§43), Sen yokken ekranı (§34). Gerçek Android cihaz, gerçek PostgreSQL ve harici servislerle test edilmedi.
Not: depoya başka bir oturum da yazıyor (ör. sınırsız stadyum geliştirme commit'i); stadyum maddeleri o çalışmanın durumuna göre ayrıca doğrulanmalıdır.

## Madde durumu
| # | Konu | Durum | Not |
|---|---|---|---|
| 1 | Genel arayüz | 🟡 | Mevcut tasarım dili korundu, yeni ekranlar aynı stilde. 44 dp / kontrast denetimi yapılmadı. Düşük grafik/animasyon azaltma ayarı zaten vardı. |
| 2 | Ana menü | 🟡 | 5'li alt menü ve 6 kategorili Kulüp Merkezi mevcut. Klan 6 sekmeye bölündü (Genel, Üyeler, Turnuvalar, Haberler, Sohbet, Yönetim); Yönetim içinde Görevler ve Finans / Kasa Hareketleri. Kategori içeriklerinin tamamı şartnameyle eşleşmiyor (kombine, kararlar, tarih, arkadaş, mesaj vb. eksik). |
| 3 | İlk giriş | 🟡 | Mevcut dil/hesap akışı korundu. Gerçek sunucu hesabı Klan ekranından açılıyor (kayıt/giriş, benzersiz ad sunucuda). Menajer unvanı/rozet/kayıt tarihi kalıcılığı eklenmedi. |
| 4 | Takım oluşturma (5 aşama) | ❌ | Dokunulmadı. 150.000 TL/50 elmas başlangıcı ve "silip yeniden hibe alamama" doğrulanmadı. |
| 5 | Görsel varlıklar | ❌ | Yeni PNG arma/portre verilmedi, değiştirilmedi. |
| 6 | Sezon / otomatik maç (10:00-16:00-22:00) | ❌ | Sunucu otoriter günlük lig takvimi yok. |
| 7 | Otomatik teknik direktör | ❌ | Yalnız önceki kural tabanlı asistan. |
| 8 | FCM bildirim | ❌ | Yok. |
| 9 | Sen yokken neler oldu | ❌ | Yok. |
| 10–13 | Dinamik basın, takım haberleri, aksiyonlar, kriz | 🟡 | Önceki yerel haber/basın sistemi korundu; 10–20 şablon, rakip haberleri, süreli transfer sözü eklenmedi. Klan için sunucuda temel olay haberleri var (katılım, ayrılma, rol, görev, bağış, turnuva). |
| 14–15 | Taraftar merkezi / büyüme | 🟡 | `fanDelta` (şartname oranları, prestij çarpanı 1–2,25 tek yerde, azalan getiri, minimum gelişim, sadakat, güvenli sayı, tekil olay) ✅ testli. **Mevcut yerel ekonomi motoruna bağlanmadı**; Taraftar ekranında camia unvanı gösteriliyor. Grafikler/davranış grupları yok. |
| 16 | Prestij | ✅ | 0–100 kademeleri (Yerel…Dünya Markası) kütüphane + testli; İtibar ekranı bu adı kullanıyor. |
| 17 | Camia unvanları | ✅ | Tüm eşikler testli; Taraftar ekranında ve klan özetinde gösterilir. |
| 18–19 | Takım kupaları, kura/gruplar | 🟡 | Katılım bölgeleri (1–3/4–5/6–7, ölçekli), format (32→8×4), sportif torbalı tohumlu kura, çift devre fikstürü kütüphanesi testli. Oyuna/fikstüre bağlanmadı, animasyonlu kura, tablo renkleri, haberler yok. |
| 20 | Kupa müzesi | ❌ | Yok. |
| 21 | Gerçek online klan | 🟡 | ✅ Sunucuda: kurma, benzersiz ad, açıklama/arma kimliği, açık/onaylı/davetli giriş, başvuru, 4 rol + izin matrisi, kick hiyerarşisi, liderlik devri, tek aktif üyelik, 24 sa geçiş beklemesi, kapasite 20→25/30/40/50, haber, sohbet. ❌ Seviye/XP, stadyum/tesis/sponsor, minimum güç/seviye filtresi (alan saklanıyor, kontrol yok), çevrimiçi durum. |
| 22 | Klan klasmanı ve savaşlar | ✅ sunucu+ekran · 🟡 cihaz | 7 klan ligi (Bronz→Efsane, her birinde III/II/I), 5v5/10v10/20v20 savaş, güç/lig bazlı eşleşme, başkan/yardımcı kadro seçimi, kadro kilidi, gerçek maç motoru ile otomatik oynanma (çevrimdışı üyeler dahil), 3/1/0 puan, haftalık ilk %25 yükselir/son %25 düşer. `server/src/war.ts`, `warRoutes.ts`, `clanv2.tsx` (Turnuvalar sekmesi → Klan Savaşı), `tests/war.test.ts` (13 test, HTTP dahil). **Kısıt:** temsilci kadroları sunucuda üyenin sunucu-XP'sinden üretilir (kişisel oyun kadroları kullanılmaz; çevrimdışı kariyer verisi çevrimiçine taşınmaz). Canlı izleme/FCM yok. |
| 23 | Klan kupaları | ✅ sunucu+ekran · 🟡 cihaz | Kayıt → kura (torbalı, tohumlu) → grup (çift devre) → son 16/çeyrek/yarı → final + 3.lük + 5–8 klasman → ilk 10 ödül; 2/4/8 grup, <8 klanda doğrudan eleme (bay), 1 klanda iptal+iade; sonuçlar gerçek motordan, yönetici manuel sonuç yalnız gerekçeli+denetimli istisna ve otomatik tur sürerken engelli. `server/src/tourney.ts`, `tests/tourney.test.ts`. Ekran: kura animasyonu, grup tabloları, tur sonuçları, nihai sıra. **Yok:** takım (kişisel) kupaları, final ev sahipliği, sportif katılım hakkı şartı. |
| 24 | Klan puanlama | ✅ | Savaşlarda temsilci puanları toplanır, klan ligine 3/1/0 işlenir; normal galibiyet ödülü 250 yalnız resmi savaşlardan (tek sefer, defter doğrulandı). |
| 25 | Rakip analizi | 🟡 | `/api/war/:id/analysis` + ekran: arma, seviye, lig, prestij, motivasyon, taraftar, ortalama güç, son 10 form, galibiyet oranı, yenilmezlik, hücum/savunma ortalaması, kamuya açık kadro; taktik gizli. Kupa geçmişi/önceki karşılaşmalar kısmen. Otomatik haber (rakip belli oldu) klan haberine yazılır. |
| 26 | Turnuva ücretleri | ✅ | 5k/10k/15k/30k/50k/75k, ortak kasadan, yetkili onayı, ilanda dondurulan ücret, tam iade (tek sefer), çift kesinti yok, yetersiz kasa engeli. "Sportif hak" şartı yok. |
| 27 | İlk 10 ödülleri | 🟡 | Dağıtım ✅ testli: tablo, %90 hak kazanana eşit/%10 kasa, 10 kişide ölçekleme, ≥%80 şartı, hak kazanamayanın payı dağıtılmaz, tek sefer, elmas. Sıralamayı üreten klasman maçları yok (sonuç yönetici girer). |
| 28 | Özel ödüller | 🟡 | Elmas tablosu ✅. Rozet/çerçeve/forma/tema paketleri, kişisel turnuva ödülleri yok. |
| 29 | Şampiyonluk efektleri | 🟡 | Sıra→tür, öncelik, sona erme, ayrılınca gitme, düşük cihaz kuralı sunucuda testli. **Animasyonlu çerçeve/ışık süpürmesi görsel olarak çizilmedi** (yalnız etiket). |
| 30 | Klan prestij/motivasyon | 🟡 | Olay tablosu, sınır, tekil olay ✅; galibiyet ve şampiyonluk akışa bağlı; günlük motivasyon yaklaşması işi çalışıyor. Diğer olaylar (yükselme/düşme, seriler) bağlı değil. |
| 31 | Klan kasası | ✅ | Hash zincirli değiştirilemez defter, önceki/sonraki bakiye, işlem ID, aktör (yetkisizde gizli), doğrulama, ters kayıtla düzeltme, idempotency, rezerv tabanı, büyük harcama oylaması. Silme API'si yok. |
| 32 | Günlük klan desteği / reklam | ✅ sunucu · 🟡 istemci | Bayrak varsayılan **KAPALI**. Günde 1 hak/hesap, 150 TL, aylık 100.000, kalan limiti aşmaz, rezervasyonlu yarış koruması, tamamlanmazsa hak tüketilmez, klan/bayrak değişiminde ödeme yok, 20 üyede 30 gün 90.000 / 31 gün 93.000. **AdMob istemci eklentisi bağlı değil: cihazda gerçek reklam oynatılamıyor; "Reklam izle" düğmesi pasif.** |
| 33 | Klan taraftarı | 🟡 | Alan (1.000) ve gösterim var; büyüme olaylara bağlı değil. |
| 34–38 | Stadyum | 🟡 | **Sınırsız geliştirme çalışıyor (testli):** en üst aşamadan sonra seviye 100/500/1.000/100.000'e kadar; kapasite 250.000 fiziksel tavana azalan getiriyle yaklaşır, maliyet sonlu ve artan, her seviye giderleri düşürür (en fazla %40), kalite puanı/yıldız stadyum ekranında; XP yalnız ilk 9 aşamada. **Yok:** 10 model kataloğu ekranı, modele bağlı ayrı kapasite/verimlilik, 22 teknik sistem kartı, takas ekranı, klan stadyumu, 10 özgün stadyum görseli (eski 9 görsel kullanılıyor), geliştirme süresi. |
| 39–41 | İşletmeler, bilet/kombine, kişiselleştirme | ❌ | Önceki yerel sistem aynen duruyor; şartnameye göre değiştirilmedi. |
| 42 | Klan tesisleri | ❌ | Yok. |
| 43 | Personel | ❌ | Önceki yerel sistem. |
| 44 | Sponsor ve yayın | ❌ | Önceki yerel sistem. |
| 45 | Final ev sahipliği | ❌ | Yok. |
| 46 | Klan haberleri | 🟡 | Temel olaylar var; sohbete sistem mesajı/bildirim yok. |
| 47 | Klan sosyal | 🟡 | Klan sohbeti (yalnız üyeler), şikayet, engelleme, süreli tek oy oylama ✅. DM, arkadaş, rakip/rövanş, haftalık rapor yok. |
| 48 | Katkı sıralamaları | ❌ | Yok. |
| 49 | Global sıralama | ❌ | Yok (önceki "doğrulanmamış" yerel ekran duruyor). |
| 50–51 | SkorX | 🟡 | Bahis jetonu, cüzdan ve oran **kaldırıldı**; ücretsiz tahmin kuponu (1–6 maç, günlük hak tüketir, sabit TP, olasılık % ve zorluk etiketi) var. Eski jetonlu kayıtlar şeffaf biçimde taşınır (testli). Kupon ekranları: Kupon Oluştur / Kuponlarım / İstatistiklerim. Şartnamedeki tüm SkorX ekranları ve sunucuya taşınma yok; cihazda denenmedi. |
| 52 | Kalıcı transfer (5k+5k) | ❌ | Yok. |
| 53 | Akademi/gözlemci | ❌ | Önceki yerel sistem. |
| 54 | Soyunma odası | ❌ | Yok. |
| 55 | Menajer gelişimi | ❌ | Yok. |
| 56 | Günlük/haftalık görevler (klan) | ✅ | Ortak giriş 20→15 ⇒ toplam +200 tek sefer (başka değer yok), %75 yukarı yuvarla ve gün başı uygun üye snapshot'ı, 10 galibiyet 500 (maç başına bir kez), ortak antrenman 300, bağış 20.000→500 (yalnız kazanılmış bakiye, döngüsel transfer yok), resmi turnuva 750, haftalık 50 galibiyet 2.500, günlük 1.500 / haftalık 8.000 sınırı, klan değişiminde yeniden kasma engeli. Normal klan galibiyeti 250 ödülü: **klan maçı olmadığı için bağlı değil**. Kişisel görevler önceki sistemdeki gibi. |
| 57 | Reklam ve satın alma | 🟡 | Ödüllü reklam sunucu akışı ✅ (başlat → SSV imza doğrulama (ECDSA, Google anahtarlarıyla çalışacak biçimde) → nonce/işlem kimliği/kullanıcı/klan/reklam birimi doğrulama → tek ödeme). İstemci callback'iyle ödeme yolu yok. Google anahtar getirme canlı ağda denenmedi (testler yerel EC anahtarıyla). **Google Play Billing, elmas/kozmetik/sezon bileti/reklam kaldırma yok.** |
| 58 | Sunucu ve veritabanı | 🟡 | Mevcut mimari korundu. Klan/kasa/turnuva/cüzdan verisi PostgreSQL'de **kv (JSONB) tablosunda** saklanıyor (bellek deposunda aynı arayüz); ilişkisel tablolar, FK, migration aracı, yedek **yapılmadı**. Tek süreç içi kilit (çok örnekli dağıtımda atomiklik garanti değil). PostgreSQL ile test edilmedi. |
| 59 | Otomatik işler | 🟡 | Kalıcı iş zamanlayıcı (lease, periyot anahtarı, yeniden başlatmada tekrar çalıştırmama, hata kuyruğu, deneme sınırı) ✅ testli; işler: motivasyon yaklaşması, turnuva otomatik kilit, oylama süre sonu. Maç/sezon/sponsor/maaş/bilet işleri yok. |
| 60 | Güvenlik | 🟡 | zod doğrulama, rate limit, bcrypt + JWT, rol/yetki, sunucu otoriter finans, SSV, tekrar önleme ✅. Refresh/iptal token, hesap silme rotası (servis fonksiyonu var, rota yok), TLS/proxy dokümanı güncellemesi yok. |
| 61 | Yönetim paneli | 🟡 | Klan ayarları (reklam bayrağı, 1/150/100.000, ortak giriş 200, ücretler), defter doğrulama/ters kayıt, cüzdan düzeltmesi (ek kayıt), turnuva açma, şikâyetler, zincirli denetim kaydı. Tek ADMIN_TOKEN (rol bazlı yönetici yok). Stadyum/transfer/haber şablonu/mağaza/bildirim/bakım yok. |
| 62 | Dil, performans, derleme | 🟡 | GitHub Actions güncel kaynaktan web+cap sync+APK/AAB üretiyor (ilk çalıştırma başarılı). Yeni anahtarlar yalnız TR+EN yazıldı; diğer 14 dil İngilizceye düşer. Arapça RTL, 16 dil altyapısı bozulmadı. Gömülü font/WebP optimizasyonu yapılmadı. |
| 63 | Test ve kabul | 🟡 | Aşağıdaki liste. Yapılmayanlar: auth/migration, iki takım, sezon, canlı yeniden bağlanma, katılım dışı özellikler, APK cihaz testi. |
| 64 | Uygulama sırası ve teslim | 🟡 | Bu sürüm (1) denetim, (7) klan/turnuva/ödül, (9) görev/reklam/finans logu, (12) test/build aşamalarının bir kısmını kapsar. (2–6, 8, 10–11) büyük oranda yapılmadı. |
| 65 | Klan finans merkezi / kasa hareketleri | ✅ | Görevler ekranı (günlük destek, ilerleme çubukları, kalan limit, aylık/haftalık/ömür boyu, ortak giriş, sportif görevler, geri sayım, reklam kapalıysa reklamsız görev metni) ve Kasa Hareketleri (gün/hafta/ay net, filtreler, arama, sayfalama, detay: ID/önceki-sonraki bakiye/doğrulama/aktör). Hepsi sunucu defterinden. Tarayıcı dumanı geçti; telefonda denenmedi. |

## Otomatik testler (`npm test`)
Orijinal 65 test + yeni testler: `v2rules` (29: prestij, camia, taraftar, stadyum, klan kuralları, turnuva, kupa), `clan` (36: giriş 15/20→+200, ödül sınırları, bağış, reklam KAPALI/AÇIK, 90.000/93.000, 100.000 sınırı, yarış, yarıda kapanma, çift callback, klan değişimi, defter zinciri/ters kayıt, roller, turnuva ücret/iade/ödül, SSV uçtan uca HTTP, zamanlayıcı), `clan-economy` (9: 30/90/365 gün × küçük/orta/büyük klan). Toplam 139 test (hepsi geçiyor).

## Ekonomi simülasyonu notu
Simülasyonda (30 gün, %60 izleme) reklam AÇIK modunda 20 üyeli klan ~43.800 TL reklam katkısı, ~9.300 TL görev geliri; 50 üyeli klan 100.000 TL (sınır) reklam, ~32.100 TL görev geliri aldı: reklam katkısı görev gelirinin 3–5 katı, bu yüzden `ad.enabled` KAPALI bırakıldı ve yönetici onayına bağlandı. Varsayılan değerler şartnamedeki gibi bırakıldı (değiştirilmedi).

## Harici anahtar/hesap bekleyenler
AdMob uygulama/reklam birimi ve SSV; Firebase/FCM; Google Play Billing; imza anahtarı (GitHub Secrets: `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD` — yoksa geçici test anahtarıyla imzalanır); GitHub Pages'in repo ayarlarından etkinleştirilmesi.


## Güncelleme: kurulum/oyun akışı düzeltmeleri (son oturum)

| Madde | Durum |
|---|---|
| Dil seçimi açılır menü | Tamamlandı, 360px ekran görüntüsüyle doğrulandı |
| Takım kur: isimler kaldırıldı, profil logosu seçimi kaldırıldı, modern aranabilir ülke seçici, şekil/simge/desen/forma önizlemeli seçim | Tamamlandı (ekran görüntüsü alındı); cihazda dokunma testi yapılmadı |
| 3 harfli kulüp kısa adı (GS gibi) | Kulüp için tamamlandı. Klan etiketi sunucuda zaten 2–4 harf kabul ediyor, ek değişiklik yok |
| Klansız misafirde klan logosu | Düzeltildi (Profil ekranı eski alanı okuyordu) |
| Toplu antrenman (toplam ücret = oyuncu × birim) | Tamamlandı + test (tests/flow-v3.test.ts) |
| Sezonu Başlat + fikstür/maç günleri | Tamamlandı: yeni kulüpte sezon başlamaz, fikstür listelenir; eski kayıtlar etkilenmez |
| Otomatik maç | Kısmen: sezon başlayınca 3 saatte bir maç otomatik oynanır; uygulama kapalıyken geçen süre açılışta en çok 8 maç telafi edilir. Gerçek arka plan servisi (WorkManager/FCM) YAPILMADI, cihaz testi gerekir |
| Haftalık klan + bireysel sıralama, 1 hafta süren altın/gümüş/bronz efekt, haftanın 1./2.si etiketi | Sunucuda tamamlandı + test (tests/weekly-rank.test.ts): haftalık kapanış işi, efekt yeni birinciye geçer, 8 günde süresi dolar. Bireysel puan = klanda sayılan galibiyet. Arayüz klan "Genel" sekmesinde |
| Diğer 15 dilde yeni metinler | İngilizce yedek metin; çeviri yapılmadı |

| Bilet satışı kademeli (maça kadar süreye yayılır, ör. 21/666) | Tamamlandı + test: gerçek zamanlı sezonda ilk maç 12 saat sonra, satış pencereyle birlikte artar; sezon başlamadan satış yok. Eski kayıtlar eski (hafta bazlı) mantıkla devam eder |
| Kombine bilet kampanyası kademeli (6 saat) | Tamamlandı + test; gelir bitince bir kez işlenir |
| Lig ekranında Fikstür sekmesi (hafta hafta, skor ve tahmini saat) | Tamamlandı; cihazda denenmedi |
| Olay akışında sarı/kırmızı kart ve ikinci sarıda üst üste sarı+kırmızı simge | Tamamlandı (CSS), ekran görüntüsüyle henüz doğrulanmadı |
| Maç özeti geçmişten tekrar okunur (Maçlar → sonuca dokun: skor, gol/kart olayları, istatistik, maçın adamı); gol olaylarında top simgesi | Tamamlandı + test (yeni maçlar için; eski kayıtlarda olay verisi yok) |
| Son 5 maç yuvarlak G/B/M rozetleri (Takımım ekranı ve lig tablosu) | Tamamlandı; cihazda denenmedi |
| Sarı kart birikimi: 3 sarıda 1 maç ceza | Diğer oturumun uygulaması (tests/game.test.ts testi var); benim kopya kodum çakıştığı için kaldırıldı |
| Maç raporunda maç anlatımı | Diğer oturumun uygulaması |
| Canlı maçtan çıkış ve devam | Diğer oturumun uygulaması (web-app/src/game/live.ts); cihazda denenmedi |

## Disiplin Merkezi, reklam ödülleri ve mağaza güncellemesi (Aralık 2026)

**Tamamlanan (testli):** ceza kayıtları (tür, maç, rakip, dakika, faul gerekçesi) ve resmi lig maçıyla azalma; Disiplin Merkezi (özet, oyuncu kartı, takvim/dönüş maçı, ilerleme çubuğu); cezalı oyuncunun ilk 11'e eklenememesi ve uyarı; reklamla ceza azaltma (1/2/3 reklam, ağır ceza hariç), günlük limitler; ücretsiz itiraz (etkenli, deterministik) + haber/bildirim; sağlık merkezi ve sağlık/enerji/moral ürünleri; süreli antrenman/stadyum/gözlemci + reklam ve saat ürünleriyle hızlandırma; kategorili mağaza, envanter, 18 ürün illüstrasyonu; işlem numaralı geçmiş; sunucu `DiscService` (gerçek sunucu günü, nonce, tek ödül, resmi klan reddi, istatistik, şüpheli işlemler); admin ayar/istatistik uçları ve panel bölümü.

**Kısmen:** elmas bakiyesi, ürün envanteri ve satın alma yerel kayıttadır (sunucu transaction'ı yok); sunucu doğrulaması reklam hakları ve ilerleme için vardır; reklam ödülü yalnız test modunda (`DISC_ADS_TEST=1`) istemciden commit edilebilir; kupa/klan cezası ayrı takip edilmez; takım antrenmanı süreli değildir; yalnız TR/EN metin.

**Harici yapılandırma gerekir:** gerçek AdMob ödüllü reklam birimi ve SSV bağlantısı (disc akışına henüz bağlanmadı), Google Play Billing, reklam sağlayıcısı politika onayı (`adsEnabled` varsayılan kapalı).

**Yapılmadı:** Gözlemci Paketi ürünü, sunucuda ürün/elmas transaction'ı, cihaz değişince envanterin korunması (yerel kayıt), admin panelinde ürün bazlı görsel arayüz (ham JSON düzenleme), kupa/turnuva içi resmi ayrım denetimi (yalnız klan savaşı kadrosu doğrulanır).

## Disiplin — ek aşamalar 5–6 (son durum)
- **Resmi klan cezaları (sunucu):** klan savaşı ve turnuvasında kırmızı/ikinci sarı `clanban:{uid}:{savaş|turnuva}` ve geçmişe yazılır; cezalı temsilci sonraki resmi maçta kadrodan çıkar, yerine cezasız yedek girer ve ceza çekilmiş sayılır. Savaş ve turnuva cezaları ayrıdır. İtiraz ücretsiz, tek hak, sunucuda deterministik değerlendirilir. Reklam/elmas/ürünle azaltılamaz. İstemcide Disiplin Merkezi'nde "Resmi klan cezaları" bölümü. (tests/war.test.ts)
- **Ek testler (tests/disc-extra.test.ts):** cezalı oyuncu otomatik kadroya girmez; maç/takvim ilerlemesi reklam hakkını yenilemez, yalnız İstanbul günü değişince yenilenir; başarısız işlemde elmas/envanter/sayaç değişmez; cihaz değişiminde sunucu yedeği geri yüklenir, eski yedek yereli ezmez.
- **Test durumu:** tam paket 18 dosya / 221 test geçti.
- **Hâlâ dış yapılandırma/eksik:** gerçek AdMob SSV bu akışa bağlı değil (reklam 5 sn TEST sayacı, `adsEnabled` varsayılan kapalı); Google Play Billing yok; elmas/envanter yerel, sunucu yedeği istemci beyanlı; yalnız TR/EN; cihaz/tarayıcıda görsel kontrol ve APK cihaz testi yapılmadı; ürün görselleri referanslarla karşılaştırılmadı.
