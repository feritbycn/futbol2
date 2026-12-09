# Android APK / AAB Derleme Rehberi
> **Durum:** Capacitor Android projesi (`web-app/android`) oluşturuldu ve `cap sync` çalıştı. **APK bu ortamda derlenmedi ve gerçek cihazda denenmedi** (Android SDK yok). Aşağıdaki adımlar standarttır.

## Yerelde
1. JDK 17 + Android Studio (SDK 34) kur; `ANDROID_HOME` tanımla.
2. `npm install && npm run build:web && cd web-app && npx cap sync android`
3. Debug APK: `cd android && ./gradlew assembleDebug` → `app/build/outputs/apk/debug/app-debug.apk`
4. Cihaza: `adb install -r app-debug.apk`

## GitHub Actions ile (önerilen)
`.github/workflows/android.yml` — **Actions → Android → Run workflow**. Debug APK her çalıştırmada üretilir.
**İmzalı sürüm** için anahtarı bir kez üret:
```bash
keytool -genkeypair -v -keystore release.keystore -alias fi -keyalg RSA -keysize 2048 -validity 10000
base64 -w0 release.keystore   # çıktıyı kopyala
```
GitHub → Settings → Secrets and variables → Actions: `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`. **Anahtar ve şifreler depoya asla eklenmez**; keystore'u güvenli yedekle (kaybedersen Play Store güncellemesi yapamazsın).
Google Play için **AAB** (`bundleRelease`) yüklenir; workflow çıktısı `release-aab-apk` içindedir.

## Yayın öncesi yapılacaklar (kodda yer tutucu)
AdMob (`@capacitor-community/admob`), FCM (`@capacitor/push-notifications` + Firebase `google-services.json`), Google Play Billing ve sunucu tarafı makbuz doğrulaması **eklenmedi**; mağaza ekranı bunu açıkça belirtir. Gizlilik politikası, veri güvenliği formu ve içerik derecelendirmesi Play Console'da doldurulmalı.
