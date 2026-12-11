# V3.6 Test Raporu (kısmi uygulama: Aşama 1, 2, 4, 5)

Yeni modül: `web-app/src/game/v36.ts`. Testler: `tests/v36-stages.test.ts` (10 test).

## Yapılanlar
- **A1 Kadro açıklama:** `announce()` — kalan süre ≤ hedef (varsayılan 60 dk, ayarlanabilir) ya da hazırlık ekranı açılınca açıklanır; maç süreleri/otomatik başlatma değişmedi, yeni interval yok (mevcut tek saat/`nextMatchEta`). İlk 11, yedekler, diziliş, kaptan, TD, fixtureId ve `rev` kaydedilir. Rakip kadro mevcut deterministik `botSetup` ile üretilir (yenilemede yeniden rastgele üretilmez). Kullanıcı kadrosu değişirse rev+1 ve değişen oyuncular saklanır. Maç başlarken `lock()` atomik kilitler; kilitten sonra değişmez. V3.5 uygunluk (antrenmanda/sakat/cezalı) uygulanır.
- **A2 Haber ve bildirim:** "İlk 11’ler açıklandı!" haberi + uygulama içi bildirim, kadro/revizyon başına tek (idempotent anahtar). Revizyon: "Kadro güncellendi". TR/EN metinleri eklendi.
- **A4 Yayın hakları:** lig+sezon bazlı sözleşme (kurgusal yayıncılar), 1–3 sezon (ayarlı), lig seviyesi × kulüp sayısına göre havuz; Finans merkezine "Yayın Gelirleri" kartı (alınan / beklenen / toplam / geçmiş). Ayarlar sürümlü; ayar değişikliği yalnız yeni sözleşmeleri etkiler.
- **A5 Dağıtım ve ödeme:** %40 eşit katılım (sezon başı, bir kez), %40 performans (sezon sonu sıralamasına göre normalize ağırlık), %20 popülerlik (kendi kulübün taraftar sayısı; botlar için oyun gücünden TAHMİNİ ilgi). Küsurat deterministik, toplam havuza tam eşit. Ledger anahtarı `bc:<lig>:<sezon>:<tür>` — tekrar/yeniden yükleme/çift çağrı mükerrer ödeme yaratmaz. Ekonomi: tam sezon simülasyonunda yayın geliri üst ligde sezonluk ücretin %11'i, alt ligde %17'si (mevcut maç başı TV geliri ayrıca korunuyor).

## Yapılmayanlar / doğrulanmayanlar (dürüst liste)
- **A3 / A3 eki (iki takım tek yatay sayfada, 22 kart, TD kartları, kadro/ilk 11 değeri ve sürümlü değer anlık görüntüsü): YAPILMADI.** Haber/bildirim şimdilik mevcut `prematch` ekranına yönleniyor (ayrı "Kadrolar" ekranı yok).
- A2: FCM/web push gönderimi, sessiz saat doğrulaması, eski maç bildirimini güncelleme/temizleme yapılmadı; yalnız uygulama içi bildirim merkezi.
- A1: kupa maçları için açıklama yok (yalnız lig fikstürü); manuel başlatma durumunda sahte zaman uydurulmuyor ama bu yol ayrıca test edilmedi.
- A4: yönetim paneli ekranı ve `/api/v36/config` sunucu ucu yok (istemci yapılandırması hazır, yerelde varsayılan). Yayıncı adlarının marka uygunluğu kontrol edilmedi.
- A5: yeniden oynanan/tekrar açılan sezon ve çok sezonlu terfi/düşme akışı yalnız birim düzeyinde; çevrimiçi sunucu doğrulaması yok. Çok sezonlu (3+) gelir-gider karşılaştırması yapılmadı (1 sezon, 2 lig).
- A6–A10 (maç öncesi haberler/analiz, atmosfer/bilet, maç sonu haberi, basın toplantısı, ekran çözünürlük taramaları): bu turda yapılmadı.
