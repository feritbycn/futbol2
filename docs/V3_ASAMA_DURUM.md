# V3 Aşama Durumu
Durum değerleri: bekliyor / geliştirildi / test edildi / engelli. Test sayıları bu çalışma ağacında koşulan gerçek sonuçlardır.

## Başlangıç tabanı (Aşama 01)
- Kaynak: `main` @ aa2609f (V2 20 aşama dahil). `npm run typecheck` temiz, `npm test` 907/907 (+3 migration), `build:web` ve `build:pages` başarılı. Android yalnız GitHub Actions'ta derlenir (yerelde SDK yok).
- Geriye uyumluluk: `tests/v3-migration-v1.test.ts` — V2/V3 öncesi alanları olmayan kayıt çökmeden açılır, oyuncu/kulüp/para/kullanıcı korunur, sezon kapanış-başlangıç döngüsünden geçer. Kayıt zarfı/yedek: `saveguard.ts` (atomik yazım, checksum, 3 yedek, eski düz kayıt migration).
- Yedek/geri dönüş: kayıt göçü eski anahtarı yedek bırakır; her aşama ayrı commit → `git revert` ile geri alınabilir.

## Aşamalar
| # | Aşama | Durum |
|---|---|---|
| 01 | Envanter, uyumluluk, test temeli | test edildi |
| 02 | Tek maç zamanı / arka plan / otomatik TD | V2'de geliştirildi; denetim bekliyor |
| 03 | Üretim ekonomisini test modundan ayır | bekliyor |
| 04 | Android tam ekran / responsive kabuk | V2'de geliştirildi; denetim bekliyor |
| 05 | Tek ana navigasyon ve header | V2'de geliştirildi; denetim bekliyor |
| 06 | Ana sayfa ve tasarım sistemi | V2'de geliştirildi; denetim bekliyor |
| 07 | Kulüp Merkezi ve menü haritası | bekliyor |
| 08 | Takımım / TD kartı / ilk 11 | V2'de geliştirildi; denetim bekliyor |
| 09 | Kadro, antrenman, taktik, TD merkezleri | bekliyor |
| 10 | Resimli Transfer Pazarı, birleşik pazarlar | popup V2'de; geri kalanı bekliyor |
| 11–16 | Maçlar merkezi, kupalar, ödüller, kupa görselleri, profiller | bekliyor |
| 17 | Sezon finali, sözleşmeler, yeni sezon | V2'de geliştirildi; denetim bekliyor |
| 18–22 | SkorX, defter, hile tespiti, raporlama, regresyon | bekliyor |

## 19/22 — Merkezi ekonomi defteri (KISMEN)
Yapıldı: `server/src/ledger.ts` (append-only, opId idempotent, imzalı tutar, önce/sonra, 6 para birimi, çift taraflı transfer + geri alma, ters kayıt, mutabakat+vaka, açılış bakiyesi 'migrated', sayfalı/filtreli sorgu, güvenli CSV), `/admin/ledger*` uçları, global pazar bakiyesi deftere ayna.
Yapılmadı: diğer sunucu modülleri (klan, kabine/satın alma/ssv, career, ödüller, escrow) henüz deftere bağlı değil; PG'de ayrı tablo/indeks migrasyonu yok (kv tabanlı); admin-panel arayüzü/PDF yok; günlük zamanlanmış mutabakat işi yok; yerel kayıtlar online'a aktarılmaz.

## 20/22 — Risk/hile motoru (KISMEN)
Yapıldı: `server/src/risk.ts` kural motoru (kaynak tablosu, 5× kesin red, doğrulanmamış/bilinmeyen kaynak karantina, 100k kritik, tekrar olay anahtarı, burst, küçük işlem toplamı, döngüsel transfer, negatif/taşma, istemci bakiye/test verisi/saat), 0–100 seviye, zamanla azalma, tek vaka birleştirme, vaka durumları, yönetici işlemleri (gerekçe, önce/sonra, ikinci onay, kanıt şartı), pazar kısıtı, transfer zinciri, sürümlü ayar, `/admin/risk/*`.
Yapılmadı: motor henüz tüm ödül/ödeme yollarına zorunlu kapı olarak bağlı değil; maç/GEN artışı imkânsızlık, multi-account/clan görev anomalisi kuralları, itiraz arayüzü, Hile Denetim Merkezi arayüzü, bildirim/uyarı gönderimi yok.

## 21/22 — Raporlama (KISMEN)
Yapıldı: rapor kategorileri (hile, şüpheli para, transfer, hakaret, uygunsuz ad/görsel, diğer), maç/işlem/klan bağlamı, ekran görüntüsü doğrulaması (tür/boyut/sihirli bayt, yalnız yönetici ucundan, no-store), günlük hız sınırı (10), duplicate engeli, gerekçeli karar (not zorunlu), raporlayanın kendi rapor durumu (hedef göremez), hile/para/transfer raporları risk vakası anahtarına bağlı, admin panelde gerekçe istemi, istemcide ⚑ menüsüne kategori + yeni sebep.
Yapılmadı: istemcide ekran görüntüsü yükleme, riskCase'in gerçek vakaya otomatik açılması, kullanıcı/klan yönetim raporları (günlük/haftalık/aylık, PDF), klan lideri kendi mali kayıt görünümü, yönetim ayarları sürüm ekranları, diğer merkez menülerinin yeniden düzeni (çoğu 7/8/10 aşamalarında yapıldı), bildirim merkezi 99+/kategori sayaçları denetimi, gerçek FCM testi.

## 22/22 — Regresyon ve teslim
Yerel: `npm run typecheck` temiz, `npm test` 981/981 (0 başarısız paket), `build:web` ve `build:pages` başarılı. Ekran/taşma denetimi: 18 ekran × 3 yatay boyut, 0 işaret.
Test EDİLMEDİ (dış ortam): gerçek Android cihaz/APK, FCM, AdMob SSV, Play Billing, gerçek PG/çok cihaz/eşzamanlılık, GitHub Pages (repo ayarı).
