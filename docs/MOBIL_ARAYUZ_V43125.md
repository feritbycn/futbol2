# Mobil arayüz taraması — V4.3.125 (Aşama 12)

Araç: `scripts/ui-scan/*.py` (Playwright + Chrome; `web-app/dist` bir yerel sunucuda açılır). Uygulama 920×420 mantıksal sahnede (iframe `?nostage=1`) çalışıp görüntü alanına ölçeklendiği için taşma taraması iframe içinde yapılır.

## Doğrulanan (otomatik, başsız Chrome)
- Çözünürlükler: 640×360, 800×360, 854×390, 915×412, 960×540, 1280×720, 1366×768, 1920×1080.
- Taranan ekranlar: açılış/yükleme, dil seçimi, giriş/misafir, ana sayfa, Takımım, Ayarlar (görsel kontrol: 640×360, 854×390).
- Sonuç: yatay taşma (görünüm alanı dışına taşan, kırpılmamış öğe) = 0; `scrollWidth == innerWidth`.

## DOĞRULANMADI
- Diğer ekranlar (Market, Klan, Maçlar, Kulüp Merkezi, Arkadaşlar, canlı maç, paket açılışı) otomatik gezintide açılamadı; taranmadı.
- Gerçek cihaz (Infinix GT 30 Pro dahil), çentik/kamera deliği, gerçek WebView, dokunma hedef boyutları ve yönetici paneli (admin-panel) mobil görünümü ölçülmedi.
- Dikey yön, katlanabilir/tablet (hedef SDK 36'da yönlendirme kilidi yok sayılır) denenmedi.
