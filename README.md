# FUTBOL İMPARATORLUĞU – TEKNİK DİREKTÖR

> **V2 durumu:** şartnamenin (docs/v2) tüm 65 maddesi uygulanmadı. Ne yapıldığı ve eksikler `docs/V2_DURUM.md` dosyasında. APK: GitHub → Actions → *Android (APK + AAB)* veya Releases → `latest-android`.
**TAKIMINI KUR. TAKTİĞİNİ BELİRLE. EFSANE OL.**

Futbolcuyu değil **takımı** yönettiğin bir teknik direktör oyunu. Bu sürüm **v0.1 (Faz 1–3 çalışıyor, çevrimiçi kısım iskelet)**. Neyin çalıştığı ve neyin eksik olduğu **dürüstçe** `docs/DURUM.md` dosyasında.

## Hızlı başlangıç
```bash
npm install
npm run dev:web          # http://localhost:5173  (yerel demo modu)
npm test                 # 35 test (motor, ortak kütüphane, oyun döngüsü, sunucu)
npm run build:web        # web-app/dist  (GitHub Pages'e yüklenebilir)
npm run balance          # maç motoru denge simülasyonu
npm run economy          # ekonomi simülasyonu (8 sezon × 4 strateji)
npm run dev:server       # sunucu (DATABASE_URL yoksa bellek içi depo)
```

## Yapı
| Klasör | İçerik |
|---|---|
| `shared/` | Ortak kütüphane: oyuncu üretimi, genel güç (mevkiye göre ağırlıklı), diziliş/rol/yetenek, ekonomi, antrenman, lig/fikstür, 20 ülke × 2 lig × erkek+kadın |
| `match-engine/` | **Gerçek maç simülasyonu** (tick tabanlı, olaylardan istatistik, canlı komut, yeniden oynatma, ısı haritası). Hem tarayıcıda hem sunucuda aynı kod çalışır |
| `web-app/` | React + TypeScript arayüzü (+ Capacitor Android projesi `web-app/android`) |
| `server/` | Node/TS: kayıt/giriş, benzersiz kullanıcı adı, Socket.IO canlı maç (sunucu otoriter), PostgreSQL şeması |
| `admin-panel/` | Yönetim paneli **iskeleti** (kullanıcı listesi/yasaklama) |
| `localization/` | 16 dil JSON dosyası (kod dışında). TR ve EN tam; diğer 14 dil çekirdek arayüz (eksikler İngilizceye düşer) |
| `assets/` | 480 prosedürel portre, stadyum, arma, forma, kart görselleri; `assets/LICENSES.md` |
| `docs/` | `DURUM.md`, `VPS_KURULUM.md`, `APK_DERLEME.md`, `TEST_SONUCLARI.md` |
| `.github/workflows/` | GitHub Pages ve Android (APK/AAB) iş akışları |

## Yerel demo ve çevrimiçi mod
Yerel demo cihazda çalışır; **gerçek oyuncu, klan veya sıralama iddia etmez**. Rakipler "Yapay Zekâ" olarak etiketlidir. Klan/sosyal/sıralama ekranları sunucu gerektirdiğini açıkça söyler. Sunucu adresi **Diğer → Çevrimiçi** ekranından girilir; VPS taşınınca yalnızca bu adres değişir.

## Lisans / güvenlik
Gerçek kulüp, oyuncu, arma veya yüz kullanılmamıştır (`assets/LICENSES.md`). İmza anahtarı, JWT ve veritabanı şifreleri **kaynak kodda yoktur** (`.env`, GitHub Secrets).
