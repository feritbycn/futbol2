# Online Pazar — Açık Artırma / Teklif Tasarımı (V3/10)

**Durum: TASARIM. Sunucuda etkin DEĞİL; arayüzde "Tekliflerim" sekmesi bunu açıkça söyler. Sahte teklif/rakip yoktur.**

Mevcut güvenli temel (`server/src/gmarket.ts`): fiyat bantları, kilitli atomik `buy`, `gm:sold` tek sefer, `kvPutIfAbsent` ile tekil kazanç, defter (`gm:led:*`).

## Kurallar
1. Alıcı **teklif üst sınırı** (max bid) girer ve onaylar; gösterilen teklif yalnız rakibi minimum artışla geçecek kadardır.
2. Minimum artış: `max(1% , 500 TL)` (yönetim ayarı). Bant dışı veya kendi ilanına teklif reddedilir.
3. **Escrow:** bakiyeden yalnızca *aktif en yüksek teklif tutarı* rezerve edilir. Daha yüksek teklif gelince önceki rezervasyon **aynı kilit içinde** iade edilir (`refund` defter kaydı). Yeniden teklif yalnız farkı rezerve eder.
4. Bitiş **sunucu saatine** göre; istemci saati etkisizdir. Anti-snipe (son N sn teklif = süre uzar) yönetim ayarıyla isteğe bağlı, varsayılan kapalı.
5. Bitişte kazanan için tek atomik adım: rezervi serbest bırak → satıcıya net (komisyon düşülmüş) → oyuncu sahipliği tek seferde (`once` anahtarı `gm:auc:<id>:settle`). Kaybedenlerin rezervi iade. Teklif yoksa ilan kapanır, oyuncu satıcıda kalır.
6. Rakip yoksa **sahte teklif üretilmez**. Demo/test modu (Aşama 03) bu uçları çağıramaz.
7. Bildirimler: "geride kaldın", "kazandın", "iade edildi" — kullanıcı başına tekil.
8. Defter: her rezervasyon/iade/kazanç Aşama 19 merkezi defterine yazılır; mutabakat toplamı sıfır olmalıdır.

## Uçlar (planlanan)
`POST /api/gm/bid {id, max}`, `GET /api/gm/bids`, `POST /api/gm/bid/cancel` (yalnız en yüksek değilse). Bayrak: `globalMarketAuction` (varsayılan kapalı).

## Testler (uygulanırken)
çift teklif, paralel teklif, yetersiz bakiye, geride kalınca iade, bitişte tek transfer, zaman bitişi, anti-snipe kapalı/açık, demo izolasyonu.
