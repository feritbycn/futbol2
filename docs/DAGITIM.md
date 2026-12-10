# Dağıtım, Gizli Değerler, Yedekleme ve Geri Yükleme

> Bu belge bu depodaki gerçek yapıyı anlatır. Gerçek VPS, FCM, AdMob, Google Play Billing ve imzalı release anahtarı **bu geliştirme ortamında yoktu**: bunlar "dış yapılandırma" durumundadır, **test edildi denmez**.

## Gizli değer listesi (hiçbiri depoda yok; üretip güvenli sakla)
| Değer | Nerede | Zorunlu | Not |
|---|---|---|---|
| `DB_PASSWORD` | `.env` | evet | PostgreSQL parolası; compose bunsuz başlamaz |
| `JWT_SECRET` | `.env` | evet | ≥32 karakter; üretimde boşsa sunucu başlamaz |
| `ADMIN_TOKEN` | `.env` | evet | eski tek-token yönetici girişi; asıl yönetim RBAC hesaplarıyladır |
| `ADMOB_REWARDED_UNIT_ID` | `.env` | hayır | gerçek AdMob birimi; yoksa ödüllü reklam doğrulanamaz |
| Android release keystore (`ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, alias/şifre) | GitHub Actions secrets | yayın için | yoksa workflow **TEST** imzalı APK üretir ve yayın yapmaz |
| Firebase (FCM) servis hesabı | henüz ortam değişkenine bağlı değil | bildirim için | anahtar yokken bildirimler yalnız uygulama içi kutuya düşer (`fcm_not_configured`) |
| Google Play servis hesabı | henüz bağlı değil | satın alma için | sunucu tx doğrulaması testli; Play doğrulaması anahtarla bağlanmalı |

## Kurulum (Docker / VPS)
1. `cp .env.example .env`, üç zorunlu değeri doldur. 2. `docker compose up -d --build`. 3. `curl http://127.0.0.1:3000/health`. 4. nginx+HTTPS: `deploy/nginx.conf`, ayrıntı `docs/VPS_KURULUM.md`.
Migrationlar sunucu açılışında `server/sql/migrations/` altından sırayla uygulanır; uygulanmış bir migration değiştirilirse açılış reddedilir, bozuk migration geri alınır (gerçek PostgreSQL testi: `tests/pg-integration.test.ts`).

## Yedekleme
```
docker compose exec -T db pg_dump -U fi fi | gzip > yedek-$(date +%F).sql.gz   # günlük cron
```
Yedek dosyasını sunucu dışına kopyala (ör. `rclone`/`scp`) ve şifrele. `.env` dosyasını ayrıca, parola yöneticisinde sakla (yedekte yoktur).

## Geri yükleme
```
docker compose down
docker compose up -d db
gunzip -c yedek-YYYY-MM-DD.sql.gz | docker compose exec -T db psql -U fi fi
docker compose up -d --build   # migrationlar eksikse tamamlar, veriyi silmez
```
Geri yüklemeyi **önce boş bir kopya ortamda dene**. Bu belgede komutlar standarttır; gerçek VPS üzerinde bu depodan koşturulmadı.

## İstemci veri güvenliği
Oyuncu kaydı cihazda zarf+sağlama toplamı, atomik yazım ve 3 dönen yedekle tutulur; eski kayıtlar migration ile korunur (`tests/saveguard.test.ts`, `tests/career-v3.test.ts`). Çevrimiçi hesapta bulut kaydı sunucudadır.

## Derlemeler
- Web: `npm ci && npm run build:web` (`VITE_APP_VERSION` Actions'ta `run_number-sha` olarak verilir; yerelde `dev`).
- Android: `.github/workflows/android.yml` → APK+AAB. Anahtar yoksa dosya adında **-TEST** bulunur ve Play yayını değildir; imzalı artefakt uydurulmaz.
- Önizleme: `npx vite preview` (web-app).
