# V4.3.154 – Geçiş reklamı ve Reklam Kaldırma paketleri

## Kurallar (varsayılanlar yönetim panelinden değişir: Ekonomi ve Kampanyalar › Reklam Kaldırma / Geçiş Reklamı)
- Geçiş reklamı yalnız **maç sonucu (rapor) ekranından çıkarken** gösterilir; maç sırasında, uygulama açılışında ve menü geçişlerinde gösterilmez.
- Seviye < başlangıç seviyesi (varsayılan **6**) iken sayaç işlemez; seviyeye ulaşılınca sıfırdan başlar. Her **7** tamamlanan maçta bir reklam sırası gelir.
- Sayaç oyuncu kaydındadır (`save.adx.n`): uygulama kapanınca sıfırlanmaz, bulut kaydıyla taşınır.
- Reklam sonuç ekranındayken arka planda yüklenir; çıkışta hazırsa gösterilir, değilse atlanır. Yüklenemezse/ağ yoksa ilerleme engellenmez, sayaç korunur ve sonraki maçta yeniden denenir.
- Ödüllü reklam sistemi (ads.ts, SSV, limitler, ödüller) değişmedi.

## Paketler (Play Console › Uygulama içi ürünler › Tek seferlik ürünler)
| Ürün kimliği | Süre | Önerilen fiyat |
|---|---|---|
| `adfree_30d` | 30 gün | 29,99 TL |
| `adfree_90d` | 90 gün | 69,99 TL |
| `adfree_permanent` | Kalıcı | 149,99 TL |
Fiyatı uygulama sabitlemez; Play'den okunur. **Abonelik değil**, tek seferlik ürün olarak oluştur. 30/90 günlük ürünler sunucuda alım sonrası "tüketilir" (yeniden alınabilsin); kalıcı ürün yalnız onaylanır.

## Sunucu
- Gerekli `.env`: `GOOGLE_PLAY_SERVICE_ACCOUNT_B64` (veya `_JSON`), `PLAY_PACKAGE_NAME=com.futbolimparatorlugu.app`. Servis hesabı Play Console › API erişimi'nden bağlanmalı ve "finansal verileri görüntüle + siparişleri yönet" izni almalı. Yoksa satın alma kapalıdır (`billing_not_configured`).
- Uçlar: `GET /api/adfree/cfg` (herkese açık), `GET /api/adfree/me`, `POST /api/adfree/verify`, `POST /api/adfree/restore`; yönetim: `/admin/adfree*` (yetki: payments.read/write; denetim kaydı).
- Hak kayıtlardan türetilir; süre **sunucu saatiyle** hesaplanır. Aynı jeton tek hesapta tek kez uygulanır. Yeni süre mevcut bitişe eklenir. Kalıcı sahibine yeni paket uygulanmaz/onaylanmaz. İade/iptal: yönetimden veya "Play'den yeniden doğrula" ile hak kaldırılır.

## Geçiş reklam birimi
AdMob'da **Geçiş** türünde yeni bir reklam birimi oluştur; kimliğini (`ca-app-pub-…/…`) yönetim panelindeki "Geçiş reklam birimi kimliği" alanına yaz (yeni APK gerekmez). Boşsa üretimde geçiş reklamı gösterilmez. Test/geliştirme derlemesi Google test birimini kullanır.

## Doğrulanmadı (gerçek ortam gerekir)
Android derlemesi (PlayBillingPlugin.java yalnız CI'da derlenir), gerçek Google Play satın alma/iade, gerçek geçiş reklamı gösterimi, Play'den otomatik iade bildirimi (RTDN) — yalnız yönetimden elle / "yeniden doğrula" ile.
