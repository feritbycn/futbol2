# V3.7.1 – Akıcı Animasyon, Top Rotaları, Ofsayt Analizi – Test Raporu

## Yapıldı
- **Kayıt şeması v2** (geriye uyumlu, eski v1 kayıtlar çalışır): `bt` (motorun kaydettiği top konumları, olay dışı attack/counter/throwIn dahil), `form` (başlangıç 11'inden türetilen diziliş). Ofsayt/gol iptali olayları motorun `line/margin/passer` verisini zaten taşır. Ortalama kayıt ≈14 KB, en büyük ≈19 KB.
- **Arşiv kayıt dosyasından ayrıldı** (ayrı anahtar + geciktirilmiş yazma): her işlemde kopyalanan/yazılan veri ≈%65 azaldı (donma/gecikme düzeltmesi). Eski kayıttaki arşiv otomatik taşınır.
- **Akıcı saha motoru** (`game/replayAnim.ts`, saf fonksiyon, tek rAF döngüsü): 22 numaralı daire, top; top yolu hız sınırlı kritik sönümlü yayla önceden hesaplanır (seek deterministik); oyuncular dizilişe + topa + oyun yönüne göre sürekli kayar, oyuncuya özgü iki frekanslı koşu fazları (kısa döngü yok), çakışma önleme, topa yakın oyuncu çekimi, kırmızı kart/oyuncu değişikliği kimlik güncellemesi.
- **Çizgiler**: şut çizgisi yalnız kayıtlı sonuçla biter (gol/kurtarış/direk/blok/aut), hızlı top hareketinde kesik top izi, topu taşıyanda koşu oku; en fazla 1–2 çizgi, söner; "İz" düğmesiyle kapatılır.
- **Ofsayt analizi** (`offsideSpec/offsideFrame`): pas öncesi koşu → "PAS ANI" donuk kare → pas → karar. Mavi referans çizgisi (2. son rakip), sarı alıcı çizgisi; karar sonrası kırmızı + taralı bölge; hücum yönüne göre (deplasman ters); 5 deterministik senaryo (ara pas, kanat, kontra, savunma çıkışı, orta). Karar metni kayıttan: "OFSAYT – oyun endirekt serbest vuruşla devam ediyor" / "GOL İPTAL – OFSAYT". Karar öncesi toast/olay listesi nötr ("inceleniyor"). Olay listesinde ▶ ile yeniden açılır; oynatma sırasında otomatik açılır, "Atla/Kapat". Skor yalnız gol onayında artar.
- Oynatma: ±5 sn, önceki/sonraki olay, 1x/2x/4x, olay ▶ klibi (öncesi 3 sn), sekme gizlenince/pagehide duraklat + konum kaydı, tek döngü, çıkışta temizlik.
- **V3.7'den hata düzeltmesi**: mod seçilince tekrar otomatik duraklıyordu (efekt temizliği `setPlaying(false)` çağırıyordu) → düzeltildi.

## Testler
- `tests/v371-anim.test.ts` 10/10: 24 maçta 1x tam tekrar kare adımı (top en çok 0.045, oyuncu 0.038 normalize/kare @30fps → ışınlanma yok); 5 sn'lik pencerelerde donma yok; deterministik + maçlar birbirinin kopyası değil; şut çizgisi sonuçları kayıtla eşleşir; kırmızı/değişiklik; 94 ofsayt pozisyonu (5 tür, ev/deplasman) çizgi konumu/karar/faz kontrolü; eski kayıt → sahte çizgi yok; özet/gol modu; kariyer verisi değişmez.
- `tests/v37-replay.test.ts` 8/8. Tam paket sonucu en altta.
- **Gerçek tarayıcı (headless Chromium, Playwright, masaüstü yazılım render)**: 640x360, 844x390, 900x400, 1280x720'de ekran görüntüleri alındı, taşma yok; kare süresi ort ≈16.6 ms, p95 ≈16.8 ms, maks 16.8 ms, >50 ms uzun kare 0; 20 kez giriş/çıkış: çıkışta rAF sayacı durur (35=35), JS heap ≈32–43 MB sabit; tekrar açmadan aynı gezinti kontrolüyle kariyer alanı farkları aynı (arka plan sayaçları) → tekrar kariyeri değiştirmez.

## YAPILMADI / SINIRLAR (dürüstçe)
- **Motor oyuncu konumu kaydetmiyor**: oyuncu yerleşimi *temsilidir* ("Olay temelli animasyon" etiketi); gerçek pas/koşu kaydı yok. Pas çizgisi çizilmez (kayıtsız pas uydurulmadı); yalnız şut çizgisi, top izi, koşu oku. Dripling/orta/ara pas çizgileri için motorun pas olayı kaydetmesi gerekir (motor değişikliği, bu aşamada yapılmadı).
- **Ofsayt çizgileri temsilidir**: motor `line/margin`'ı rastgele "representational" anlık görüntü olarak üretir; etiket "Temsili 2D çizgi". "Ofsayt yok" kararı ve VAR'da onay kareleri motor verisi olmadığından yapılmadı. Aktif oyuna müdahale/istisna vakaları motor desteklemiyor.
- Gerçek forma numarası veri modelinde yok: numaralar dizilişteki yuvaya göre 1–11.
- Canlı maç ekranında ortak saha bileşeni kullanılmadı (yalnız tekrar ekranı).
- Klan/dostluk/Şampiyonlar Arenası için ayrı kayıt kancası eklenmedi (lig + mevcut kupa akışı kayıtlı); sunucu/çevrimiçi arşiv, admin saklama ayarı, ses efektleri, ana sayfa/rapor/haber giriş noktaları, tarih/tur/takım filtre arayüzü yok.
- Gerçek Android/APK cihaz testi, düşük bellekli cihaz ölçümü, 1366/1920 çözünürlük taraması yapılmadı. Tarayıcı ölçümü masaüstü headless'tır; gerçek telefon FPS'i bilinmiyor.
- Sub kutusunda oyuncu fotoğrafı yok (ad + kırmızı/yeşil ok).

## Tam paket
1100/1100 test, 0 başarısız dosya (V3.7.1 sonrası).
