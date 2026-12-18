# Geçiş ve geri alma planı — V4.3.125

## Veritabanı şeması
- Bu sürümde YENİ SQL migrasyonu YOK (`server/sql/migrations` değişmedi; son: 004). Yeni veriler `kv` tablosunda **eklemeli** anahtarlardır: `trust:{uid}`, `cardreg:{assetId}`, `erased:{uid}`, `reauth:{uid}`. Eski sürüm bu anahtarları yok sayar → geri dönüş şema bozmaz.
- `PgStore.delUser` artık tek işlemde (BEGIN/COMMIT) `friends`, `clan_members`, `invite_codes` siler; `chat_messages.username` anonimleştirir; `reports.reporter_id` boşaltır. Bu, hesap silme isteklerinde GERİ ALINAMAZ.
- Mevcut hesaplar sıfırlanmaz: Altın güven kaydı (`trust`) ilk eşitlemede mevcut kabul edilmiş bakiyeden başlatılır; kart sicili ilk ilanda (günlük 25 eski kart talebi) kurulur.

## Güncelleme (VPS) — yedek ÖNCE
```
cd /root/futbol2
docker compose exec -T db pg_dump -U fi fi | gzip > /root/yedek-$(date +%F-%H%M).sql.gz   # 1) yedek
git pull && docker compose up -d --build                                                    # 2) güncelle
curl -s https://futbol.turkuazads.com/health                                                # 3) build: V4.3.125 görülmeli
```
Yeni zorunlu/isteğe bağlı ortam değişkenleri: `PRIVACY_EMAIL` (isteğe bağlı), `GOOGLE_PLAY_SERVICE_ACCOUNT_B64` + `PLAY_PACKAGE_NAME` (yalnız satın almayı açmak için; yoksa satın alma kapalı kalır). `JWT_SECRET`/`ADMIN_TOKEN` "changeme/test/secret" gibi bilinen zayıf değerlerse sunucu BAŞLAMAZ.

## Geri alma
```
cd /root/futbol2 && git log --oneline -5            # önceki sürümün commit'ini bul (ör. 667409c = V4.3.123)
git checkout <önceki-commit> && docker compose up -d --build
```
Veri geri yüklemesi yalnız şema/veri bozulduysa: `gunzip -c yedek.sql.gz | docker compose exec -T db psql -U fi fi` (önce uygulamayı durdurun; yedekten sonraki tüm değişiklikler kaybolur). Silinmiş hesaplar yedekten geri gelir, ancak silme talebini yapan kullanıcının isteğine aykırı olmaması için geri yükleme sonrası silme günlüğü (`erased:*`) yeniden uygulanmalıdır.

## Doğrulanmayanlar
Gerçek PostgreSQL üzerinde bu sürümün migrasyon/yedek/geri yükleme akışı bu oturumda DENENMEDİ (PostgreSQL sunucusu yok); yukarıdaki komutlar standart araçlardır ve ilk kez VPS'te bir yedek alınarak denenmelidir.
