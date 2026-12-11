# V3.5 Test Raporu (kısmi uygulama)

Tam paket: 1070/1070 test geçti, 0 başarısız test dosyası. Yeni testler: `tests/v35-stages.test.ts` (15 test).

## Yapılanlar
- **A7 Antrenman süresi:** hafif 1 sa, normal 2 sa, yoğun 4 sa (gerçek saat, uygulama kapalıyken de ilerler; tek yönlü saat). Yorgunluk artışı 3/6/12.
- **A7 Reklam:** "Kalan süreyi %50 azalt" — antrenman başına bir kez, yalnız başarılı ödüllü reklamda; aynı ödül kimliği ikinci kez işlenmez.
- **A8 İptal:** GEN/özellik/XP yok, reklam avantajı silinir, yorgunluk gerçekten çalışılan orana göre (normal %75 → +4,5) bir kez eklenir; yeniden gönderim yeni kimlik, %0, tam süre. Onay paneli var.
- **A8 Uygunluk:** antrenmandaki oyuncu `isAvailable` dışında (autoPick, LineupFix, kadro seçimi) ve motor kurulumunda (`squadGuard`, `matchConfig`) kadroya alınmaz; yerine aynı mevki grubundan en iyi uygun oyuncu geçer.
- **A8 Arayüz:** kartta turuncu halter + HH:MM:SS geri sayım, maç hazırlığında "Antrenmanda: N oyuncu", antrenman maçtan sonra bitecekse uyarı (Yine de gönder / Daha kısa seç / Vazgeç).
- **A3 Sakatlık riski:** tablo (0:%0,25 … 100:%10 / 90 dk), dakikaya dağıtılmış tehlike `1-(1-P)^(d/90)` (adım sayısından bağımsız), sakat oyuncu tekrar sakatlanmaz. Ölçüm (gerçek motor, 1500 maç/seviye): yorgunluk 0 → 32 takım-maçta 1, 20 → 15, 40 → 7,8, 60 → 4, 80 → 2.
- **A5 Gerçek zamanlı tedavi:** 12 sakatlık türü, süre 15 dk–72 sa, dağılım ≈ hafif %75/orta %20/ciddi %3-4/çok ciddi %1; bitiş zamanı `endAt` tek otorite, eski kayıtlar göç eder, tedavi kalan süreyi orantılı kısaltır, bitişte tek bildirim. Sağlık merkezi tür, şiddet ve canlı geri sayımı gösterir.
- **A6 Kırmızı kart:** gerekçe + ceza aralığı (ikinci sarı 1, net gol şansı 1, tehlikeli 1–2, ağır faul 2–3, şiddet 3–5, sportmenlik dışı 2–4, hakem itirazı 2–4, kavga 3–5); bildirimde gösterilir.
- **A1 VAR gizleme:** canlı servis, inceleme başladığında karar + sonuç olaylarını (gol/iptal/penaltı/kart) inceleme süresi (3–6 sn) dolana kadar tutar; skor `visibleScore` ile değişmez. VAR sıklığı düşürüldü (gol hızlı kontrol 0,22→0,12; kırmızı kontrol 0,12→0,06).

## Yapılmayanlar / doğrulanmayanlar (dürüst liste)
- A4 yorgunluk/kondisyon ayrımı: mevcut sistem korundu (fatigue/fitness zaten ayrı); maç başı +8 / maç sonrası −5/−15 sabitleri V3.5 değerlerine çekilmedi.
- A2 VAR tür/metin yeniden yazımı, yeniden başlatma türleri: yapılmadı. Motor içi tam "pending→resolved" durum makinesi yok; gizleme servis katmanında (arka planda/telafide anlık açıklanır).
- A8.5 otomatik TD'nin "Kadro müdahalesi gerekli" durumu ve hazırlık açıklamaları: yalnız kadro koruyucusu yapıldı.
- A8.6 sunucu zaman otoritesi, admin paneli ayarları/denetim kaydı (A10): yapılmadı; süreler `TC.cfg` ile mevcut yönetim ayarından değişir.
- Bildirim: "maç hazırlığı: antrenman bitmedi" bildirimi yapılmadı.
- 10.000 maçlık kadro durumu simülasyonu çalıştırılmadı (1500 maç/seviye ölçüldü). Çözünürlük taramaları (640x360…1280x720) ve 20 ön/arka plan döngüsü gerçek cihazda/ekranda denenmedi. Reklam: yalnız mantık testi; gerçek AdMob/SSV test edilmedi.
