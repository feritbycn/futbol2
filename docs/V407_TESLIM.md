# V4.0.7 Teslim Raporu (16 aşama)

Bu belge, `GUNCEL_TAM_ASAMALI_PROMPT` içindeki 16 aşamanın durumunu dürüstçe özetler. "Test edildi" yalnızca otomatik testte doğrulananlar içindir; gerçek Android/FCM/AdMob/Billing/Google/Facebook/Postgres ortamı bu çalışmada YOKTU, ilgili maddeler "dış yapılandırma" olarak işaretlidir.

## Kurulum ve derleme

- Sunucu (VPS): `cd /root/futbol2 && git pull && docker compose up -d --build`
- Web önizleme: depo kökünde `VITE_SERVER_URL=https://futbol.turkuazads.com npm run build:web` (dev bayrağı YOK).
- Android APK: GitHub Actions `android.yml` (APK: https://github.com/feritbycn/futbol2/releases/tag/latest-android). Yerelde: `npm run build:web && cd web-app && npx cap sync android && cd android && ./gradlew assembleDebug`.
- Testler: `npx vitest run` (kök). Tip denetimi: `cd server && npx tsc --noEmit -p .`, `cd web-app && npx tsc --noEmit -p .`, `cd shared && npx tsc --noEmit -p .`.
- Paket görsellerini yeniden üretmek: `python3 tools/gen_pack_art.py` (çıktı `web-app/public/assets/packs/*.webp`).

## Aşama durumu

| # | Konu | Durum | Not |
|---|------|-------|-----|
| 1 | Kullanıcı adı yerine takım adı | Tamam, test edildi | Giriş adı gizli (`fi########`); görünen ad = takım adı (`DisplayNames`). |
| 2 | Otomatik oyuncu ID (FI-########) | Tamam, test edildi | Benzersizlik KV birincil anahtarı + `kvPutIfAbsent`; ayrı SQL kısıtı/gerçek Postgres testi yok. Eski hesaplar ilk girişte ID alır. |
| 3 | Üst menü/profil | Tamam | Takım arması+adı+seviye, klan arması+adı. 18 temsili Süper Lig arması (ek talimat) ENTEGRE EDİLMEDİ. |
| 4 | Test kullanıcısı + maç bekleme atlama | Tamam, test edildi | Yönetimden yetki; yalnız yetkili hesap; test kariyeri global sıralamadan hariç. Klan ekonomisi/pazar izolasyonu yapılmadı. |
| 5 | Antrenmanda çevrilebilir oyuncu kartı | Tamam, test edildi | |
| 6 | Antrenman bilgileri | Tamam, test edildi | Gerçek neden/ilerleme gösterilir. |
| 7 | Taşma düzeltmeleri | Kısmen | Transfer kartı ve antrenman ekranı doğrulandı (844×390, 1024×768). TD arama boşluğu, paket/gözlemci ekranı boşluk düzeni ayrıca taranmadı. |
| 8 | Global sıralama + ilk 3 efekt | Tamam, test edildi | Podyum iptal (kullanıcı revizyonu); altın/gümüş/bronz isim efektleri. Kulüp değeri/para varlığı/kazanma oranı kategorileri, lig süzgeci, formül düzenleme, klan savaş puanı YAPILMADI. |
| 9 | TD satışı | Tamam, test edildi | %50–70 sabit teklif, kesinti, sezonluk limit, atomik, idempotent; sunucuda satış kaydı. |
| 10 | TD fiyat/denge | Tamam, test edildi | 1★…5★ aralıkları şartnameye göre; yalnız yeni değerlemelere uygulanır, eski sözleşmeler yeniden fiyatlanmadı. |
| 11 | Modern futbolcu paketleri | Tamam, test edildi | 11 paket görseli, içerik/olasılık penceresi, atlanabilir açılış animasyonu, hareket azaltma. |
| 12 | Paket bakiye hatası | Tamam, test edildi | Fiyat ve düşülen bakiye aynı birimde; yönetimden paket başına birim; eksik/sonrası gösterimi; çift ücret yok. |
| 13 | Gözlemci reklamla −%50 | Tamam (mantık+sunucu test edildi); gerçek reklam DIŞ YAPILANDIRMA | Kalan sürenin %'si, araştırma başına hak, günlük limit, sunucuda bitiş hesabı. AdMob eklentisi yoksa buton kapalı, sahte ödül yok. Kademe süresi/ücret/kapasite ayarları eklenmedi. |
| 14 | $ ekonomisi | Tamam, test edildi | Etiket TL→$, 1:1; yedekli, tekrarlanabilir geçiş + geri alma + denetim; eski kayıtlar TL kalır. Etiketsiz bazı sayılar ayrıca taranmadı. |
| 15 | Açıklayıcı yönetim logları | Tamam, test edildi | Yeni sütunlar, süzgeçler, ayrıntı penceresi, formül korumalı CSV, maskeleme. Cihazda yerel olaylar sunucuda olmadığı için kaydı yok; correlation ID üretilmiyor. |
| 16 | Genel test + teslim | Bu belge | Bkz. aşağıdaki test raporu. |

## Veri geçişi ve geri alma

- **Para birimi ($):** Yönetim → Ekonomi Yönetimi → "Para birimi geçişi". Geçiş önce tüm oyuncu bakiyelerini `eco:currency:backup:<id>` altına yedekler, toplamı doğrular ve `eco:currency` kaydını yazar (denetim: `eco.currency.migrate`). Bakiyeler DEĞİŞMEZ (1:1). Aynı geçiş ikinci kez çalıştırılırsa hiçbir şey yapmaz. Geri alma: aynı ekrandan "Etiket geçişini geri al" (yalnız etiket kaydını siler). Defterdeki iç para kimliği `TL` olarak kalır (kullanıcıya görünmez).
- **İstemci:** İlk açılışta kayda `curMig` işareti düşer; işaretten önceki defter satırları "TL" etiketli kalır.
- **Oyuncu ID:** Eski hesaplar ilk `/api/me` veya girişte ID alır; geri alma gerekmez (yeni alan).
- **TD fiyatları:** Mevcut TD'lerin maaş/sözleşmesi korunur; yeni fiyat yalnız yeni işe alım/satışta.
- **Paket para birimi:** Yönetimden değiştirilebilir; varsayılan bronz/gümüş/altın = $, premium ve özel = altın. Eski envanterdeki paketler satın alındıkları birimle kayıtlıdır.

## Bilinen sınırlar ve dış yapılandırma

- Gerçek AdMob ödüllü reklam, FCM bildirim, Play Billing, Google/Facebook girişi, gerçek PostgreSQL ve fiziksel Android cihaz bu çalışmada test EDİLEMEDİ.
- Genel sohbet oyunda yoktur.
- İsim efektlerinin animasyonu gözle doğrulanmadı (yalnız kod/test).
- Ekonomi simülasyonu tek bir bot politikasıyla yapıldı (1/7/30 tur); gerçek oyuncu davranışı farklı olabilir.
- 18 temsili Süper Lig arması (ek talimat, ayrı ZIP) entegre edilmedi; varlıklar depoya eklenmedi.

---
## V4.0.7 – 2. tur (17 aşamalı yeni şartname + sinematik paket açılışı)

**Önceki turda yapıldı (yeniden işlenmedi):** 1–15'in büyük bölümü (takım adı, oyuncu ID, üst menü, test kullanıcısı, antrenman kartları/bilgileri, taşma düzeltmeleri, sıralama + isim efekti, TD satışı/fiyatı, paketler, bakiye, gözlemci reklam, $ ekonomisi, açıklayıcı loglar).

**Bu turda eklenenler**
- **16 Canlı maç donması:** `liveRender.ts` (hata olsa da devam eden tek döngü, otomatik toparlanma, "yeniden bağlanıyor" bildirimi, NaN/boş kare koruması, ölü kare önbelleği), `matchservice.ts` abone/bildirim hataları motoru durdurmaz, tanılama sayaçları (`DIAG`, `RDIAG`), duraklama nedeni geri sayımı. Test: `live-render-v407` (7).
- **9.2 TD detay:** Genel / Kariyer / Taktik / Sözleşme bölümleri, veri yoksa "Veri bulunmuyor", 0 maçta kazanma oranı "—". Test: `td-detail-v407`.
- **13.2/13.3 Gözlemci adayı:** detay (kart ön/arka, gerçek istatistik), aynı ekranda onaylı Satın Al/Teklif Ver, fiyat yeniden doğrulama, çift basma korumalı, kayıt kaynağı "Gözlemci". Test: `scout-detail-v407`.
- **15 Log eksikleri:** işlem/korelasyon ID, kaynak, para birimi, aktör rolü, İstanbul tarihi, filtreler, CSV kolonları, ham veri izni (`audit.read`, `/admin/ops/logs/raw`). Test: `log-ids-v407`.
- **Sinematik paket açılışı (7 aşama):** tam ekran açılış (`screens/packOpen.tsx`, `game/packFx.ts`, `game/packSfx.ts`), GEN'e göre 6 kademe (efekt kartın gerçek kalite rengiyle uyumlu), kart çevresinde kalıcı aura + dokununca arka yüz (gerçek değerler), yeni sonuç ekranı (Kadroya Git / Futbolcu Detayları / Tekrar Paket Aç = yeni onay ister / Mağazaya Dön), yönetim paneli "Paketler ve Açılış Efektleri" (ücretsiz önizleme, kayıt oluşturmaz; sunucu doğrulamalı, gerekçeli, denetim kayıtlı), özgün WebAudio sesleri (ses ayarına uyar), azaltılmış efekt modu (hareket azaltma / düşük kalite: ≤2 sn, 30 FPS hedefi, az parçacık), Atla. Test: `pack-cinematic-v407` (10).

**Dürüst eksikler / dış yapılandırma**
- Gerçek Android WebView/APK'da cihaz üstü FPS ölçümü ve donma yeniden üretimi yapılmadı (yalnız masaüstü Chrome'da 60 FPS ölçüldü).
- Paket açılışında ses sentezlenmiştir; profesyonel stüdyo kalitesinde ses paketi yoktur (özgün/lisanslı ses dosyası eklenirse `packSfx.ts` değiştirilebilir).
- Korelasyon ID'si türetilmiştir (aynı oyuncu + aynı saniye); cihazda kalan yerel olaylar sunucuya ayrıca gönderilmez.
- 18 Süper Lig arması (Aşama 3), test kullanıcısı klan/pazar izolasyonu ve Aşama 8'in bazı kategorileri hâlâ eksik.

## Tur 3 – 24 Aşamalı Paket (yeni olanlar)
Önceki turlarda yapılanlar (Aşama 1–16) tekrarlanmadı. Bu turda:

- **Aşama 21 – Risk sistemi:** `server/src/verbalDeals.ts`. Başlangıç riski 5–15 (bir kez çekilir, yeniden çekilmez); geçerli rakip teklif +5, reklam −5 (alt sınır 5, üst sınır 50); kapanış değerlendirme penceresinde tek rastgele karar, değişmez. Ayarlar admin "Sözlü Anlaşma ve Risk" ekranında, sürümlü ve gerekçeli.
- **Aşama 20 – Kapalı pencere sözlü ön anlaşma:** `/api/vd/*`, `vdScreens.tsx`; pencere açılınca kesinleştirme. Rakip teklif tutarları gizli (yalnız kulüp adı/durum).
- **Aşama 22 – Takip listesi/bildirim:** filtreler, okunmamış olaylar, bildirimde doğrudan `vdDeal` ekranı.
- **Aşama 19 – Rol rozetleri:** `RoleTag` görsel rozet (KURUCU/YÖNETİCİ/ADMİN/MOD/DESTEK); OYUNCU rozeti kullanılmaz.
- **Aşama 17/18 – Admin klan yönetimi + yetkilendirme:** oyuncu detayında "Klan Yönetimi" ve "Yetkilendirme" sekmeleri; `/admin/ops/players/:id/clan|role`, `/admin/ops/clans/:id/{leader,role,kick,balance,info}`. Hepsi gerekçeli, denetim kayıtlı; kasa negatife düşmez, aynı anahtar iki kez işlenmez, tek lider kuralı.

**Dürüst notlar / yapılmayanlar:** AdMob SSV, Android push ve gerçek cihaz görsel kontrolü gerçek ortamda test EDİLMEDİ. Sözlü anlaşma kesinleştirmede para/kadro istemci yerelidir (sunucu yalnız kaydeder). Haftalık klan/üye puanı kayıtlı olmadığından admin ekranında gösterilmez. Rol rozeti renk/boyut yönetim ekranı ve Aşama 8 yeniden doğrulaması bu turda yapılmadı. Süper Lig armaları (Aşama 3) ayrı turda.

## Tur 4 – kalan aşamaların kapatılması
- **Aşama 3 – 18 temsili Süper Lig arması:** `web-app/public/assets/super-lig-crests/` (18 × 512×512 RGBA PNG), katalog `shared/src/slCrests.ts` (sabit `sl_*` kimlik; dış URL yok), ortak çözücü `teamLogoPath`. Kulüp kurulumunda ve Profil > Takım simgesinde "Takım renklerinden ilham alan armalar" kategorisi; eski 01–20 simgeler korunur. Sunucu allowlist'i (`bad_logo`), aynı arma tekrar seçilince değişiklik/ücret yok, ilk seçim ücretsiz. Favori takım/canlı maç: onaylı takım paket armasına `asset:<id>` ile eşlenir (yayın izni kapısından bağımsız). Armalar RESMÎ DEĞİLDİR; `LICENSES.md`'e not düşüldü.
- **Aşama 8 – sade haftalık sıralama:** iki sekme (Bireysel/Klan), yalnız haftalık sportif puan, sunucu saatine bağlı kalan süre; pazartesi 00:00 İstanbul kapanışında ilk 100 arşivlenir (tek sefer); isim efekti son tamamlanan haftanın ilk 3'üne bir hafta; admin "Sıralama Ayarları"nda geçmiş haftalar.
- **Aşama 19 – rozet yönetimi:** boyut, parlama, rol bazlı gizleme (KURUCU gizlenemez), önizleme; sürümlü/gerekçeli.
- **Aşama 17 – oyuncu listesi:** Takım adı önde, ID, Klan, Rol, Test, son aktif.
- **Düzeltme:** sözlü anlaşma bildirimleri sunucu izinli ekran listesinde olmadığı için gelen kutusuna düşmüyordu; eklendi ve testle doğrulandı. Bildirim merkezi kaydı da anlaşma ekranını açar.

**Hâlâ yapılmayan/doğrulanamayan:** derece ödülleri (varsayılan kapalı olması gereken ödül dağıtımı) UYGULANMADI; haftalık kapanış gün/saati admin'den değiştirilemez (sabit pzt 00:00 İstanbul); bakiye rezervasyonu ayarı var ama para istemci yerel olduğu için etkisizdir; 18 px'te arma motifleri ayırt edilmek yerine renk/biçimle tanınır; AdMob/FCM/gerçek cihaz testi yok.

## Aşama 25–40 (devam turu)

Tamamlanan: 25 (yeni oyuncu koruması, ilk 10 maç; koruma yalnız rakibi zayıflatır), 26 (koç/hazırlık önerileri, bağlamsal ipuçları), 27 (reklam kapsamları rental/daily/lowpack), 28 (3/2/1 maçlık kiralama), 29 (arkadaş daveti 30 dk, kod paylaşımı), 30 (yeni menajer takvimi), 31 (akademi admin ayarı, 5 seviye potansiyel aralığı), 35 (günlük kariyer olayları), 36–37 (serbest fiyat merdiveni, ilişki engeli, değer analizi), 38 (pazar denetimi), 39 (Market ekranı + görseller).

Yapılmadı (dürüst durum): 32 (hafta sonu turnuvaları), 33 (klan savaşları ek alanı), 34 (canlı maç çeşitliliği). Mevcut klan düzeyi `tourney.ts`/`war.ts` değişmedi.

Dış yapılandırma/cihaz gerektiren, test EDİLMEMİŞ: Play Faturalandırma (market IAP düğmeleri "yakında"), AdMob, FCM, Android paylaşım, gerçek cihaz.

Yeni testler: new-player-v407, new-player-s26-v407, ad-scopes-v407, rental-v407, starter-v407, gm-free-price-v407, market-ops-v407, market-v407, academy-cfg-v407, career-events-v407.

## V4.0.8 — Aşama 41–54 (kısmi teslim)

Yapıldı: 41 (profil sadeleştirme), 42 (dolar ücret onayı), 43.1 (kompakt teknik direktör), 44 (yedek büyük kart + çevirme), 45.1 (stadyum bakım bildirimi), 46 (koyu tema seçim renkleri), 47 (gerçek sponsorluk sunucu + admin sayfası + RBAC: sponsor.manage / sponsor.finance, gizli veri ayrımı, parçalı ödeme, çoklu para birimi, CSV), 47.4 (lig görünen adı şablonu), 47.5 (ana sayfa, Market/Paketler, sıralama, maç öncesi, maç sonucu şeritleri), 49 (paket açılışı öncesi sunum: atlanabilir, günlük sınır sunucuda, ilk 10 maçta gösterilmez), 50 (fiyat listesi, hazır paketler, hesaplayıcı, teklifler, PDF), 51 (Market paket kartları), 53 (haftalık sıralama ekranı + ana sayfa kartı).

Yapılmadı / kısmi: 43.2 (saha ve saha kartı büyütme/yüzde oranlı yerleşim), 45.2–45.3 (tüm olayların bildirime bağlanması, gruplama, cihaz bildirimi), 47.4 sezon adı (yalnız yardımcı işlev; ekranlara bağlı değil), 47.5 stadyum panoları / canlı skor tabelası / diğer alanlar (şerit eklenmedi), 49 diğer animasyonlar (yalnız paket açılışı), 49.1 ayrı sunum yönetim menüsü (sunum alanları sponsorluk formundadır), 52 saha logoları (HİÇ yapılmadı), 53.5 haftalık derece ödülleri (önceki dönemden kalan boşluk), 54 cihaz/APK testi.

## V4.0.9 — Aşama 55–64

**Yapıldı (testli):**
- **55–56 Şikayet:** sunucuda benzersiz `SK-000001` numarası, 14 yönetilebilir kategori (`rep:cats`), açıklama "Diğer"de zorunlu, `reqId` ile çift kayıt koruması, hata nedenleri `soc:reperr` halkasında (admin ekranında görünür), kural tabanlı ön inceleme (`rules-v1`, LLM DEĞİL; enjeksiyon işaretlenir, yalnız öneri), ciddi yaptırımlar yalnız öneri → kurucu onayı (`finalize`), gizli not ≠ kullanıcı mesajı, yeniden açma, arşiv, admin "Şikayet Merkezi" (sekmeler/filtreler). İstemci: ortalanmış şikayet penceresi, "Şikayetin Alındı" penceresi (SK no kopyala, Şikayetlerime Git, Tamam), Ayarlar > Şikayetlerim, sonuç bildirimi (kalıcı uyarı).
- **57:** Ayarlar sol menü/sağ içerik bağımsız kaydırma (CSS), klan detayı taşma düzeltmesi (CSS).
- **58:** Market'te yinelenen bakiye kutuları kaldırıldı; kategori görselleri büyük; üst bar ikonları pakete GÖMÜLÜ (data URI) + yedek simge.
- **59:** "Beklemeyi Atla (N Hak)" sunucu kaydından; 0 hakta pasif + gerçek yenilenme süresi; yetkili test hesabı → "(TEST)" (sunucu doğrulamalı, canlı maçta kapalı).
- **60:** Ortak `game/nextMatch.ts` (lig + tüm kupalar); widget artık kupa maçını gösterir.
- **61:** Kiralık Futbolcu: kompakt alan + seçim penceresi (3 kart yan yana, tek ortak buton, mevki önerisi, onay), gerçek futbolcu kimliği, tavan 95, aynı GEN tekrar etmez, süre bitince kalıcı bildirim.
- **63:** AI (simülasyon) rakipler: ayrı veri (`airv:*`, `isSimulation`), 20 özel arma, haftalık rotasyon (%60), belirli (deterministik) haftalık puan, otomatik azaltma eşikleri, gerçek sıra ile genel görünüm sırası ayrı, admin "AI Rakipleri Yönetimi".

**Yapılmadı / doğrulanmadı (dürüst liste):** gerçek cihaz/APK testi yok; Android widget'ta sponsor organizasyon adı/ikonu ve "son güncelleme" yok; widget'ta yenile düğmesi eskiden vardı (değiştirilmedi); kiralık için sahada "KİRALIK" etiketi yok (kiralık oyuncu yalnız maç kurulumunda yerine geçer; kompakt kartta etiket var); push (FCM) ile şikayet sonucu bildirimi yok (yalnız oyun içi); ayarlar kaydırma/klan taşma düzeltmeleri tarayıcıda görsel doğrulanmadı; AI puan ölçeği başlangıç varsayımıdır (admin'den ayarlanır); AI rakip logoları "ilk 20'de benzersiz" için hedef puana göre dağıtılır (tam garanti değil); Aşama 32–34, 43.2, 45.2–45.3, 52, 53.5 hâlâ eksik.

## V4.0.10 (Aşama 65–72)
**Tamamlanan**
- 70/71 Ekonomi: ALTIN (normal, eski $ 1:1) + ELMAS (premium). `shared/src/economy2.ts` (dönüşüm, dry-run), `server/src/eco2.ts` (+ `/admin/eco2`, `/api/eco2/config|report`), istemci `game/eco2.ts` + AlertHost. Varsayılan KAPALI; canlıya alma yalnız sahip hesabı (kurucu) + sebep + dry-run onayı ile. Eski değerler `save.eco2.before` arşivinde. Üst bar: yalnız ALTIN/ELMAS; Market: ALTIN | ELMAS | PAKETLER | TAKVİYELER. Premium fiyatlı ürünler (paket, stadyum, mağaza, TD paketi, sezon bileti) elmasa çevrildi (oran 4:1, aşağı yuvarlama, ≥1).
- 67/68 Futbolcu detayı: sol sabit kart, sağ sekmeler (Genel/Yetenekler/Kariyer/İşlemler), tek dokunuş + "Kartı Çevir", Altın adıyla onaylı satış/uzatma. Aynı bileşen (PlayerDetail) kullanılan her yerde yeni düzen geçerli.
- 65 Klan yönetimi: konsol Klanlar → "Klanı Yönet" (6 sekme), arama/filtre/sayfalama, kasa önizleme, sebep zorunlu.
- 66: rozet PNG'leri `yetkili_logolari` ile değiştirildi (mevcut rol sistemi korundu).
**Dürüst eksikler**: gerçek mağaza SKU/ödeme kaydı denetimi; eski sürüm zorlaması; ELMAS ürünleri Play Billing'e bağlı değil ("yakında"); klan Gelişim/Başvuru sekmeleri salt okunur, kurucu onaylı seviye/XP düzeltmesi yok; üye bildirimleri yok; 66'daki tekil yetki seçimi ve "Yetkilendirme" sekmesi yapılmadı (mevcut rol sistemi kullanılıyor); cihaz/APK testi yok; bazı JSX "$" metinleri kalmış olabilir.
**Geri alma**: `PUT /admin/eco2 {live:false}` yeni geçişleri durdurur; geçmiş cihazlarda `save.eco2.before` ile elle geri yüklenir.

## Aşama 77 – Giriş ekranı canlı sıralama
Giriş sıralaması (`GlobalRank.splash`) oyundaki haftalık sıralamayla AYNI `board` çağrısını kullanır (ayrı puan yok). İlk 10, tekrarsız, sıfır puanlılar elenir (önizleme doldurma kaldırıldı). Bot satırları etiketli ("SİM") ve `ai-crests/arma_NN` logolu; yalnız admin ayarı açıksa. Admin → AI Rakipleri: "Bot takımları/klanları sıralamaya dahil et", "Giriş ekranında simülasyon katılımcılarını göster", "Gösterilecek sıra sayısı (1-10)", "Gerçek oyuncu arttıkça azalt" (mevcut). Kalan süre sunucudan (`weekEndsAt`). Botlar gerçek ödüllere dahil değildir (Aşama 63).
