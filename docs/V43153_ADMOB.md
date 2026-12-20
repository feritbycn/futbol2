# V4.3.153 – AdMob (ödüllü reklam) bağlantısı

## Kimlikler (gizli değil)
- Uygulama kimliği: `ca-app-pub-4446596500153010~1337591105` → `AndroidManifest.xml` (meta-data `com.google.android.gms.ads.APPLICATION_ID`)
- Ödüllü reklam birimi: `ca-app-pub-4446596500153010/1309670944` → `web-app/src/game/ads.ts` (`VITE_ADMOB_REWARDED_UNIT` ile değiştirilebilir)
- Test/geliştirme derlemesi (`DEV` veya `VITE_ADS_TEST=1`) Google'ın resmi test birimini kullanır; kendi reklamına tıklama riski yoktur.

## Sunucu (VPS `.env`)
```
ADMOB_REWARDED_UNIT_ID=ca-app-pub-4446596500153010/1309670944
```
Ardından `docker compose up -d --build`. `DISC_ADS_TEST` üretimde KAPALI kalmalı.
Admin konsolunda "reklamlar" bayrağı (adsEnabled) açık olmalı.

## AdMob panelinde SSV (sunucu tarafı doğrulama)
Reklam birimi → Düzenle → Ödül ayarları → "Sunucu tarafı doğrulamayı etkinleştir":
`https://futbol.turkuazads.com/api/ads/ssv`
(AdMob imza anahtarlarını Google yayımlar; sunucu bunları otomatik doğrular. Ödül yalnız doğrulanmış SSV ile verilir.)

## Notlar
- SSV `ad_unit` değeri yalnız sayısal kısım (`1309670944`) gelir; sunucu iki tarafı sondaki parçaya indirip karşılaştırır.
- Ödül gelmeden kapatma / yükleme hatası → hak tüketilmez (nonce iptal edilir).
- Test cihazı: AdMob → Ayarlar → Test cihazları. Kendi telefonunda üretim APK'sı ile reklama TIKLAMA (hesap kapanma riski).
- Yeni APK gerekir (native eklenti). Play Console: Reklam kimliği (AD_ID) beyanı ve "Reklam içerir" işaretlenmeli; Veri güvenliği formu güncellenmeli.
- Doğrulanmadı: gerçek cihazda reklam gösterimi, gerçek SSV geri çağrısı, AB için kullanıcı onayı (UMP/GDPR) mesajı.
