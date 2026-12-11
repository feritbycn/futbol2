# V3.4 Test Raporu

Tam test seti: 1051/1051 geçti (0 başarısız suite). `tests/v34-stages.test.ts`: 18 test.

## Yapılanlar (kod + test)
- A1 Ana sayfa: "Kulübünde Bugün" öncelikli 4–6 satır, üst çubukta işlem saati ikonu (sayaç) + zil.
- A2 Maç hazırlık merkezi: gerçek veriden liste, % şeffaf, zorunlu madde engeli, maç kimliğine bağlı.
- A3 Gözlemci: 15 dk, 1.000 TL, 3–5 aday / boş sonuç notu, iptalde iade yok, otomatik satın alma yok.
- A4 Antrenman kampı: Hafif/Pro/Elit, maç başına bir kamp, bitmeyen kamp etkisiz.
- A5 Merkezi işlem listesi (mevcut servis durumlarından okur, yeni sayaç yok).
- A6 Kart görünümü seçici (GEN/Yaş/Kondisyon/Gol/Değer).
- A7 Takım uzmanları (öncelik yedekleri motora bağlı).
- A8 Dostluk maçı (yapay zekâ rakip, resmi veriden yalıtılmış, 30 dk/rakip, 5/gün).
- A9 Görev merkezi (3 sekme, süre dolunca otomatik tahsil).
- A12 Yerel bildirimler: planlayıcı, kategoriler, sessiz saatler, kanallar, ayarlar ekranı.

## Eksik / harici yapılandırma
- A10 Menajer/kulüp karşılaştırma: yapılmadı.
- A11 Sunucu defteri/yönetim paneli/denetim kaydı: yapılmadı (gerçek sunucu gerekir).
- A8 Çevrimiçi dostluk daveti: yapılmadı.
- A12 FCM (google-services.json, sunucu iş kuyruğu), bildirim eylem düğmeleri/ertele, gerçek cihazda teslim: test EDİLMEDİ.
- Kamp'ın kupa maçı hedefi ve tesis/stadyum işlemleri işlem listesinde: kısmi/yok.
- Gerçek Android cihaz testi yapılmadı.
