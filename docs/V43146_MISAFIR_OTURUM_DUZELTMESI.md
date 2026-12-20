# V4.3.146 – Misafir oturumu ve Google giriş düzeltmesi

Taban: kullanıcı tarafından verilen futbol2-kaynak-V43145.zip.

## Düzeltilen akış
- Ayarlar > Genel ve Görünüm > Hesap ve Oturum ile Hesabım ekranı aynı çevrimiçi oturum hazırlama akışını kullanır. Google butonu, oturumun henüz oluşmamış olması nedeniyle kalıcı olarak pasif kalmaz. İstek esnasında geçici yükleniyor durumu gösterilir; hata halinde tekrar denenebilir.
- Arka plan kayıt işlemi kariyer değiştiğinde, uygulama ön plana geldiğinde, ağ geri geldiğinde, ayrıca belirli aralıklarla yeniden denenir. Ayarlardaki sunucu adresi veya derlemede tanımlanan adres kullanılır.
- Yeni misafir hesabının rastgele kimlik bilgileri, kayıt isteği gönderilmeden önce kariyere özel saklanır. Ağ cevabı kaybolduğunda aynı isim/parolayla giriş denenir; aynı kariyer için birden çok eşzamanlı kayıt isteği gönderilmez.
- Açık ekranlar oturum durumundaki değişikliği anında alır. Sunucunun erişilememesi ile Google sağlayıcısının gerçekten kapalı olması ayrı gösterilir.
- Bilinçli çıkıştan sonra önceki hesabın çevrimiçi oturumu otomatik geri açılmaz. Yeni misafir kariyer önceki kulübün oturumunu ve bulut sürüm numarasını devralmaz. Hesap silme ve tüm cihazlardan çıkış işlemleri de otomatik tekrar bağlantıyı durdurur.
- Google'da farklı bir kulüp bulunursa mevcut karşılaştırma akışı korunur; diğer kulübe geçişte mevcut yerel kayıt buluta zorla yazılmaz. Yedek doğrulanamazsa geçiş durdurulur. Oturum değişimi sırasında yönetim eşitlemesinin eski yerel kaydı yeni hesaba göndermesini önleyen kontroller eklendi.
- Android CI: SERVER_URL değişkeni boş ise kullanıcının mevcut futbol.turkuazads.com HTTPS adresi kullanılır. Doluysa mevcut değişken önceliklidir. Yerel geliştirme modu değiştirilmedi.
- Sunucu API sözleşmesi, ekonomi, oyuncu kartları ve diğer oyun kuralları değiştirilmedi. Misafir çevrimiçi hesabının sunucuda önceki sürümle aynı kayıt tipi korunur.

## Test
- TypeScript tip denetimi başarılı.
- 48 hedefli test başarılı: yeni misafir oturum testleri (8), önceki OAuth, çıkış, hesap silme, yasaklı hesap, kayıt güvenliği ve yönetim köprüsü testleri.
- Canlı Google hesabı, üretim sunucusu ve fiziksel Android cihazla doğrulama yapılmadı. Yeni Android APK sürümü GitHub Actions üzerinden derlenmelidir. Kullanıcıların kayıtlarını korumak için eskisini kaldırmadan güncelleme kurulmalıdır.
