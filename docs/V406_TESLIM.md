# V4.0.6 Teslim Notu

Bu belge V4.0.6 aşamalarının (0–9) ne yaptığını, nasıl kurulacağını ve dürüst eksikleri özetler.

## 1. Kurulum ve güncelleme
- VPS: `cd /root/futbol2 && git pull && docker compose up -d --build`
- Veritabanı: yeni tablo yok. Tüm yeni veri mevcut `kv` deposunda (anahtarlar: `role:*`, `case:*`, `sanc:*`, `promo:*`, `chatarc:*`, `lf:crest:*`, `lf:tpref:*`). Geri alınabilir: yeni anahtarlar silinirse eski davranış korunur.
- Gizli bilgiler (ADMIN_TOKEN, FCM, vb.) yalnız VPS ortamında tutulur; ZIP/depoda yoktur.

## 2. Kurucu ilk kurulum (güvenlik)
1. VPS `.env` içine kurucunun **oyun hesabı ID'sini** `FOUNDER_USER_IDS=<id>` olarak yazın (virgülle birden fazla). Oyun arayüzünden kurucu atanamaz.
2. Konsolda (`/yonetim`) kişisel yönetici hesabı oluşturup **Yöneticiler** sayfasında kurucu oyun hesabına bağlayın (`uid`). Paylaşılan ADMIN_TOKEN ceza kararı veremez ve hediye kodu oluşturamaz.
3. ADMIN_TOKEN'ı yalnız siz girin; sohbete/depoya yazmayın. Yedek (acil) erişim olarak saklayın.
4. Doğrudan ban uçları (`/admin/ban`, `/admin/ops/ban`, sosyal rapor ban/mute) varsayılan **kapalıdır**; ceza yalnız kurucu onaylı vaka ile uygulanır.

## 3. Roller ve ceza akışı
Roller: Kurucu, Yönetici, Admin, Mod, Destek (oyun avantajı vermez). Yetkili sohbet mesajındaki ⚖ düğmesiyle talep açar (talep yalnız BEKLİYOR). Kurucu: onayla / reddet / değiştirip onayla / ek kanıt iste. Ceza sunucu saatiyle başlar/biter. İtiraz Destek ekranından yapılır. Tüm işlemler denetim kaydındadır (Konsol > Loglar ve Denetim).

## 4. Hediye kodu kılavuzu
Konsol > Ekonomi ve Kampanyalar > **Hediye Kodları** → "Yeni kampanya".
- Kod boş bırakılırsa güvenli rastgele üretilir; büyük/küçük harf ve baştaki/sondaki boşluk önemsizdir.
- Başlangıç dahil, bitiş hariçtir (Europe/Istanbul girilir, UTC saklanır).
- Ödül türleri: Altın, Elmas, TL, Menajer EXP, kart paketi. (Oyuncu kartı doğrudan ödülü eklenmedi; paket kullanın.)
- Mod: Sabit / Rastgele havuz (ağırlık %) / Karma. "1000 deneme" yalnız önizlemedir, hak üretmez.
- Hedefleme: seviye aralığı, oyuncu ID listesi, yalnız klan üyeleri, VE/VEYA mantığı. Misafir hesaplar kullanamaz.
- Yayındaki kampanyayı düzenlemek yeni sürüm üretir; kullanılmış haklar değişmez.
- Oyuncu: Ayarlar > Hediye Kodu Kullan. Çevrimdışı ödül verilmez. 10 dk'da 10 hatalı kod → geçici yavaşlatma (ban yok).

## 5. Takım logosu, renk ve seçim
Konsol > Ayarlar > **Canlı Skor ve Takımlar** > Takımlar.
- **Takım seçimi** (oyuncu listesinde görünme) ile **Canlı skor** (gerçek maç verisi yayını) birbirinden bağımsızdır. Tek tek veya toplu aç/kapat; toplu işlemde önizleme + gerekçe zorunlu.
- Eski sürümden gelen yayındaki takımlar seçilebilir kalır; taslak takımlar yönetim açana kadar listede görünmez.
- Takım kaydı: ana/ikinci renk (#RRGGBB). Arma: PNG/WebP (magic-byte kontrollü) veya güvenli SVG, en çok 256 KB. Resmi kulüp logosu kullanmayın.
- Canlı skor balonu: Ayarlar > Tuttuğum Takım > Canlı skor boyutu (Kompakt 108×44 varsayılan / Normal 132×54).

## 6. Dış yapılandırma gerektirenler (test EDİLMEDİ)
Gerçek Android/FCM bildirimi, AdMob, Billing, Google/Facebook girişi, gerçek canlı skor kaynağı (`LIVE_SCORE_API_KEY` + lisans). Bunlar bu ortamda yoktur; "test edildi" denmez.

## 7. Bilinen eksikler (dürüst)
- Kurucu için ikinci faktör/yeniden doğrulama yok (onay + gerekçe var).
- Oyuncu profilinden "Yönetim İşlemleri" menüsü yok; talep sohbet mesajından açılır.
- Oyunda genel sohbet yok; kanıt klan sohbeti arşivi, rapor ve risk dosyalarından alınır.
- Oyun içi "Performans" sekmesi yok; performans raporu konsoldadır.
- Hediye kodlarında "oyuncu kartı" ödülü yok.
- Test Merkezi'nin 5 adımlı yeni düzeni uygulanmadı; mevcut ekran ("TEST VERİSİ" bandı dahil) korundu.
- Ayar sayfalarında "kaydedilmemiş değişiklik" uyarısı konsol kategori geçişinde yok.
- Görsel/duyarlılık denetimi gerçek cihazda yapılmadı; Postgres gerçek veritabanı testi bu ortamda yok (MemoryStore ile test edildi).
