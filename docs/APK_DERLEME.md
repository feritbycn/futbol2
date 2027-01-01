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

## V3 — sürüm ve dağıtım kuralları (madde 02)
- **Sürüm kodu:** `1000 + GitHub run numarası` (monoton artar). `build.gradle` `-PversionCode/-PversionName` okur; önceki yayının `versionCode` değeri ile karşılaştırılır, büyük değilse CI durur (`tools/release-check.mjs`).
- **Normal `main` push = TEST derleme.** Depodaki sabit *test* anahtarıyla (`web-app/android/test-signing.keystore`, parola `android`, **yayın anahtarı değildir**) imzalanır; dosyalar `-TEST` son ekli, sürüm adı `-test` son ekli, release `latest-android` (prerelease). Anahtar sabit olduğu için test APK'ları birbirinin üstüne güncellenir. Daha önce rastgele anahtarla kurulmuş eski APK'nın üstüne **bir kez** kaldırıp yeniden kurmak gerekir (imza değişti).
- **İmzalı RELEASE:** `v*` etiketi ya da Actions > Run workflow > `release=true`. Aşağıdaki 4 secret yoksa job **başarısız olur**; rastgele anahtarla release çıkarılmaz.
  - `ANDROID_KEYSTORE_BASE64` (keystore dosyasının base64'ü), `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`
- Her derleme: Actions sayfasında iki ayrı indirme (`FutbolImparatorlugu-aab`, `FutbolImparatorlugu-apk`); Releases sayfasında ayrıca `build-info.txt` (mod, versionCode, commit SHA, run bağlantısı) ve `SHA256SUMS.txt`.
- Uygulama kimliği `com.futbolimparatorlugu.app` korunur.
