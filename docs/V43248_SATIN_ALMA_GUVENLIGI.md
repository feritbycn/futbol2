# V4.3.248 — Satın alma güvenliği ve hile tespiti: sunucu ayarları

Hiçbir gizli anahtar sohbete, depoya veya uygulamaya yazılmaz; yalnız VPS'teki `.env` dosyasında durur.

## 1. Google Play satın alma doğrulaması (zorunlu)
1. Google Cloud'da bir proje seç; **Google Play Android Developer API**'yi etkinleştir.
2. Bir servis hesabı oluştur, JSON anahtarını indir.
3. Play Console › Kullanıcılar ve izinler: servis hesabını davet et; finansal verileri görüntüleme ile sipariş ve abonelikleri yönetme izinlerini ver.
4. VPS'te: `base64 -w0 anahtar.json` çıktısını `.env` içine `GOOGLE_PLAY_SERVICE_ACCOUNT_B64=` olarak yaz; JSON dosyasını sil.
5. `PLAY_PACKAGE_NAME=com.futbolimparatorlugu.app`

Boşsa gerçek para ile satın alma kapalıdır (ödül verilmez).

## 2. Play Integrity (isteğe bağlı, önerilir)
1. Aynı projede **Google Play Integrity API**'yi etkinleştir; Play Console'da uygulama bütünlüğü bölümünden bu projeyi bağla.
2. `.env`: `PLAY_INTEGRITY=1` ve `PLAY_INTEGRITY_PROJECT=<proje numarası>`
3. `ANDROID_SHA256`: Play uygulama imzalama sertifikasının SHA-256 değeri (gizli değildir).

Sonuç yalnız risk bilgisidir; tek başına kimseyi engellemez.

## 3. Test ödemeleri
Google Play lisans test kullanıcısının ödemesi, oyunda yalnız **test yetkisi** olan hesaba işlenir (Oyuncu › Test Yetkisi). `PLAY_TEST_MODE` üretimde yok sayılır.

## 4. Sınırlar
- Elmas, futbolcu ve paketler cihazda tutulur. Sunucu cihazdaki değeri silmez; açıklanamayan elması sunucu harcamalarında kullandırmaz, doğrulanamayan futbolcu gücünü klan maçında saymaz.
- Sunucuda kaydı olmayan elmas için günlük kabul sınırı 1.000'dir (Güvenlik ve eşikler sayfasından değişir).
