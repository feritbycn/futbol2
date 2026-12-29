# Türkiye VPS Kurulum Rehberi (Ubuntu 22.04/24.04)
> Bu rehber hazırlanmıştır ancak **gerçek bir VPS'te denenmemiştir**; adımlar standart Docker/nginx kurulumudur. Sunucu kodu yerelde test edilmiştir (`npm test`).

1. **VPS al**: en az 2 vCPU / 2 GB RAM / 20 GB disk (Türk sağlayıcılarda "Ubuntu VPS" yeterli). Bir alan adı alıp `oyun.alanadiniz.com` A kaydını VPS IP'sine yönlendir.
2. **Güvenlik**: `adduser deploy && usermod -aG sudo deploy`; SSH anahtarı ile giriş, parola girişini kapat; `ufw allow OpenSSH && ufw allow 80,443/tcp && ufw enable`.
3. **Docker**: `curl -fsSL https://get.docker.com | sh && usermod -aG docker deploy`.
4. **Kodu çek**: `git clone <depo-adresi> futbol && cd futbol && cp .env.example .env` → `.env` içindeki üç değeri **güçlü, rastgele** değerlerle değiştir (`openssl rand -hex 32`).
5. **Başlat**: `docker compose up -d --build` → `curl http://127.0.0.1:3000/health` `{"ok":true,...}` döndürmeli.
6. **nginx + HTTPS**: `apt install nginx certbot python3-certbot-nginx`; `deploy/nginx.conf` dosyasını `/etc/nginx/sites-available/futbol` olarak kopyala, alan adını düzenle, `ln -s` ile etkinleştir, `nginx -t && systemctl reload nginx`, ardından `certbot --nginx -d oyun.alanadiniz.com`. WebSocket başlıkları dosyada hazır.
7. **Uygulamaya bağla**: oyunda **Diğer → Çevrimiçi → Sunucu adresi** = `https://oyun.alanadiniz.com` → "Bağlantıyı dene".
8. **Yedek**: `docker compose exec db pg_dump -U fi fi | gzip > yedek-$(date +%F).sql.gz` (cron ile günlük). Geri yükleme: `gunzip -c yedek.sql.gz | docker compose exec -T db psql -U fi fi`.
9. **Güncelleme**: `git pull && docker compose up -d --build`.
10. **Taşıma (VPS değişimi)**: eski sunucuda yedek al → yeni sunucuda 1–6 → yedeği geri yükle → DNS'i yeni IP'ye çevir. İstemci yalnızca alan adını kullandığı için **uygulamayı yeniden yayınlamak gerekmez**.
11. **İzleme**: `docker compose logs -f server`; yönetim paneli `https://<sunucu>/yonetim` adresindedir.
    - V4.3.245'ten itibaren giriş: parola (veya ADMIN_TOKEN) → doğrulama uygulamasındaki 6 haneli kod. Güncellemeden sonraki İLK girişte QR kurulumu istenir; güncellemenin hemen ardından yap ve 10 kurtarma kodunu sakla.
    - `x-admin-token` başlığıyla doğrudan yönetim API'si çağrısı artık kabul edilmez.
    - 2FA gizli anahtarı `JWT_SECRET`'tan türetilen anahtarla şifrelidir: `JWT_SECRET` değişirse aşağıdaki sıfırlama gerekir.
    - Telefon ve kurtarma kodları birlikte kaybolursa (yalnız SSH erişimiyle): `docker compose exec server npx tsx src/admin2faReset.ts EVET`. Girişi atlatmaz; sonraki girişte parola + yeni QR kurulumu ister.

**Bilinen eksikler**: Redis bağlantısı henüz kodda kullanılmıyor (ölçekleme için ayrıldı); canlı maç durumu sunucu belleğinde — sunucu yeniden başlarsa devam eden maçlar kaybolur; Google/Apple girişi, FCM, Play Billing sunucu doğrulaması yazılmadı.
