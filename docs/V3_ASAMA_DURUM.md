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
