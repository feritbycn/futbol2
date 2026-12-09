# Taraftar, Stadyum, Kulüp Ekonomisi ve SkorX Güncellemesi

## Çalışan özellikler (gerçek kod, DB/sunucu ve oyun motoruna bağlı)
- **Taraftarlar**: toplam/aktif/sadık/kombine/uluslararası, 0–100 memnuniyet (6 seviye, renk/ikon/animasyon), güven göstergeleri, 8 taraftar grubu, 10 kazanım etkinliği (maliyet, süre, bekleme, günlük sınır). Çiftçilik koruması (azalan getiri, tur başı kazanç tavanı, ortalamaya dönüş).
- **Bilet**: kategori bazlı (stadyum seviyesine göre açılır), kademeli satış, fiyat tahmini, sezonluk kombine, maç başında satış kapanır, gelir bir kez işlenir; canlı maçta gerçek doluluk/atmosfer, sınırlı ev sahibi avantajı.
- **İşletmeler (12)**, **kulüp mağazası** (11 ürün), **stadyum giderleri/bakım**, **sponsorluk (9 alan, kurgusal markalar)**, **itibar (0–100, 6 sınıf)**, **haber merkezi**, **finans merkezi** (günlük/haftalık/aylık/sezon net, grafik, yaklaşan ödemeler, geçmiş), **kademeli kriz sistemi** (kulüp silinmez; kurtarma seçenekleri).
- **SkorX**: sanal jetonla oranlı kupon (ayrı cüzdan, kulüp parasına dönüşmez) + 11 sekme, 10 tahmin türü (hepsi motor olaylarından doğrulanır), sabit TP ödülleri, günlük hak, ödül mağazası (yalnızca kozmetik). TP paraya/oyuncu gücüne dönüşmez.
- **Sunucu** (`/api/skorx/*`, `/api/club-config`, `/admin/club-config`, `/api/ads/claim`): tahmin sunucu saatiyle kabul/kapanır, günlük hak ve tekrar sunucuda denetlenir, değerlendirme sunucuda ve bir kez yapılır, şüpheli kayıtlar tutulur, ayar değişiklikleri kayıt altına alınır (yeni APK gerekmez).

## Dürüst notlar / eksikler
- İstemcide SkorX **yerel demo** modunda çalışır (kendi lig maçlarınız dışındaki bot maçları). Sunucu uçları hazır ve testli; istemcide giriş (auth) ile çevrimiçi SkorX ekranı henüz bağlanmadı.
- Yönetim paneli için HTML arayüz yok; ayarlar `/admin/club-config` (x-admin-token) HTTP uçlarıyla düzenlenir.
- Ödüllü reklam: gerçek reklam SDK'sı bağlı değildir; tamamlanma sinyali geldiğinde `claimAd` çağrılır.
- Bildirimler uygulama içidir; mobil push yalnızca mevcut FCM altyapısı kadardır.
- Yalnızca 16 dilden TR ve EN yeni metinleri içerir; diğer diller İngilizceye düşer.
