# V3.2 Test Raporu

Doğrulama: `npx tsc --noEmit -p web-app`, `npx vitest run` (tests/v32-stages.test.ts dahil), Playwright ekran görüntüleri (800×360, 1100×500), QA kancası geçici olup commit'e girmedi.

## Aşama durumu
| Aşama | Durum | Not |
|---|---|---|
| 1 Viewport/shell | Kısmen | Mevcut V3.1 sahne altyapısı korundu; yeni ölçü taraması yalnız 800×360 ve 1100×500'de yapıldı |
| 2 Kaydırma çubukları | Tamam (kod+ekran) | Koyu ince, global |
| 3 Ana menü | Önceki yapı korundu | Tek aktif vurgu |
| 4 Transfer | Tamam (kod+ekran+test) | |
| 5 Ayarlar | Tamam | Test araçları yalnız dev derlemesinde |
| 6-7 Kulüp Merkezi / SkorX | Tamam | Alfa PNG/WebP doğrulandı |
| 8-9 Ana Sayfa | Tamam (ekran) | Canlı maç varyantı ve penaltı modalı ayrıca doğrulanmadı |
| 10 Takımım | Tamam | Sözleşmeler, Sağlık ve Disiplin, Teknik Ekip eklendi |
| 11 Taktikler | Mevcut yapı korundu | Alt Uygula çubuğu sabit; yalnız ekran incelemesi |
| 12 Maçı Başlat | Kısmen | XI önizleme (çip) + sabit CTA; gerçek saha önizleme yok |
| 13 Oyuncu değişikliği | Tamam (tarayıcıda sürükle-bırak denendi) | Motor `sub` komutu tek doğrulama kaynağı |
| 14 Canlı maç regresyonu | Elle kontrol | İkinci zamanlayıcı eklenmedi |
| 15 Ortak bileşen/performans | Kısmen | Varlık yolları göreli (`./assets/`), alt dizin güvenli |
| 16 Test matrisi | Kısmen | 1280×720, 1366×768, 1920×1080, zoom %125/150, 640×360/844×390/960×432 ve bildirim sayacı 1/9/10/99/99+ taraması YAPILMADI |

## Dış/yapılamayan
Gerçek Android cihaz/emülatör, FCM, AdMob, Billing, VPS testi yok. GitHub Pages için repo ayarı (Source: GitHub Actions) kullanıcı tarafında.
