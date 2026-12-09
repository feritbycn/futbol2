# Durum Raporu — Tamamlanan / Eksik (dürüst liste)
Sürüm 0.1.0. ✅ = çalışıyor ve test edildi · 🟡 = kısmen · ❌ = yok. "Test edildi" = bu ortamda otomatik test veya tarayıcı denemesi; **gerçek Android cihaz ve gerçek VPS testi yapılmadı.**

## Faz 1 — Çekirdek
- ✅ Monorepo, TypeScript, testler (35), web derlemesi
- ✅ **Maç motoru**: tick tabanlı gerçek simülasyon (top sahipliği, hat/şerit, atak→şut→xG→gol/kurtarış/direk/blok, korner, faul, kart, penaltı, ofsayt, sakatlık, kontra, yorgunluk), olaylardan istatistik, ısı haritası, pas bağlantıları, şut haritası, oyuncu puanı/maçın oyuncusu, uzatma+penaltı atışları, canlı komut (taktik/diziliş/değişiklik/rol/set-piece/sakinleştir/teşvik), otomatik asistan, deterministik yeniden oynatma
- ✅ Oyuncu üretimi (24+7 özellik, mevkiye göre ağırlıklı genel güç, 1–7 yıldız bağımsız, özel yetenekler 4 kademe), kart kademeleri (erkek/kadın paletleri, renk körlüğü simgesi)
- ✅ 12 diziliş + menajer seviyesine göre kilit; 🟡 özel diziliş (doğrulama var, arayüzü yok)
- 🟡 **10.000 oyuncu**: üretici 5.000 erkek + 5.000 kadın deterministik üretebilir (`generateWorldPlayers`) ancak oyun şu an kalıcı bir 10k veritabanı yerine her pazar yenilemesinde ~48 oyuncu üretir; bot kulüp kadroları kulübe özel üretilir ve transfer edilemez. Kullanıcının sağladığı 100 erkek + 100 kadın portre kullanılıyor (erkek futbolcular erkek, kadın futbolcular kadın portresi; her portre birden çok oyuncuda tekrar eder, aynı oyuncuda sabit). Yaklaşık 50 erkek portresi düşük çözünürlüklü (kaynak ~160x96) ve bulanık görünür.
- ✅ 20 ülke × 2 kademe lig (TR 4), erkek + ayrı kadın ligleri, 12 takım/lig, fikstür, puan durumu eşitlik kuralları, yükselme/düşme

## Faz 2 — Arayüz (web/mobil, 390px için tasarlandı)
- ✅ Açılış ekranı (sağladığın splash) + logo, 16 dil seçimi/sistem dili algılama, Arapça RTL, hesap (yerel), kulüp kurma (arma/renk/forma editörü)
- ✅ Ana sayfa, kadro (dokunarak yer değiştirme), taktikler + roller, oyuncu detayı, canlı **2D saha** (numaralı noktalar, topa sahip oyuncu vurgusu), canlı istatistik, olay akışı/anlatım, canlı müdahale + değişiklik, hız seçenekleri, maç raporu, ısı haritası, puan durumu (yükselme/düşme renkleri), transfer pazarı, antrenman, stadyum, finans, teknik ekip, tesisler, başarılar, görevler, basın toplantısı, asistan (kural tabanlı), mağaza (test yer tutucu), ayarlar, profil
- 🟡 **16 dil**: TR ve EN tam (~600 anahtar); diğer 14 dil yalnızca çekirdek arayüz (~52 anahtar), kalanı İngilizceye düşer. Çeviriler makine kalitesinde yazıldı — ana dili konuşan kişi gözden geçirmeli.
- 🟡 Sürükle-bırak yok (dokun-dokun yer değiştirme); kupa/turnuva modları yok; özel diziliş editörü yok
- 🟡 Görseller: portreler kullanıcının sağladığı illüstrasyonlar; ChatGPT önizlemesindeki kadar cilalı değil

## Faz 3 — Kariyer ve ekonomi
- ✅ Tam sezon döngüsü, XP/menajer seviyesi (100 + 25·seviye^1.4), sakatlık/ceza, kondisyon, moral, kimya, maaş/gelir, stadyum, transfer (satış üst sınırı +%50, %5 vergi), kiralama, antrenman (potansiyel sınırı), yıldız artırma koşulları, geçici güçlendirmeler
- 🟡 Akademi/gözlemci ekranı, personel etkileri, sponsor seçimi: **etkileri basit veya yok**; ekonomi simülasyonu antrenman/akademinin zayıf kaldığını gösteriyor (docs/TEST_SONUCLARI.md)
- ❌ Ceza muafiyet kartı mantığı (metinler hazır, uygulama yok), takas, serbest oyuncu sözleşmeleri, sözleşme yenileme, kupa/Avrupa turnuvaları

## Faz 4–8 — Çevrimiçi
- ✅ Sunucu: kayıt/giriş (bcrypt+JWT), **büyük/küçük harf duyarsız benzersiz kullanıcı adı** (bellek deposu + PostgreSQL UNIQUE LOWER indeksi), aynı kulüp adına izin, admin API, Socket.IO canlı maç (**sunucu otoriter**: kadroyu sunucu üretir, komutları motor doğrular, hız sınırı), eşleşme (8 sn rakip yoksa açıkça "AI" etiketli bot), bağlantı kopunca `match:resume`
- 🟡 PostgreSQL deposu yalnızca kullanıcı/kulüp için bağlı (test edilmedi — veritabanı yok); diğer tablolar şemada ama kodda kullanılmıyor
- ❌ Klanlar (turnuva, lig, jeton), arkadaşlar, davet kodu, sohbet kalıcılığı/moderasyon, haftalık çevrimiçi lig, sıralamalar (arayüzde dürüst "sunucu gerekir" ekranları var), şikâyet sistemi
- ❌ AdMob, FCM, Google Play Billing, sezon bileti: yalnızca yer tutucu arayüz; **gerçek reklam/ödeme yok**
- ❌ İstemci ↔ sunucu canlı maç ekranı (sunucu tarafı hazır, web arayüzü bağlanmadı)
- 🟡 Admin paneli: tek sayfa iskelet (kullanıcı listele/yasakla)
- 🟡 Docker Compose, nginx, GitHub Actions (Pages, APK, AAB) yazıldı — **çalıştırılmadı**
- ❌ Kural tabanlı asistan dışında yapay zekâ yok (istendiği gibi ücretli API kullanılmadı)

## Bilinen sorunlar
- Denge: sakatlık ve şut sayısı biraz yüksek; antrenman/akademi zayıf; üst ligde para dar (bkz. test sonuçları)
- Yerel demoda kullanıcı adı benzersizliği yalnızca bu cihazda kontrol edilir; gerçek benzersizlik sunucudadır
- Yerel kayıt `localStorage`'dadır (cihaz/tarayıcı verisi silinirse gider; "Kaydı dışa aktar" var)
- Hile: yerel demo istemcide çalıştığı için hileye açıktır; **dereceli çevrimiçi maçlar yalnızca sunucuda** simüle edilir ve yerel veriler sıralamaya gönderilmez
