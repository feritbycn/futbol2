# Performans ölçümü — V4.3.125 (Aşama 10)

Betik: `npx tsx scripts/loadtest.ts 100 500 1000 2000` (yalıtılmış, bellek deposu, sahte kullanıcılar; gerçek hesaba/PostgreSQL'e dokunmaz).

## Ölçülen (2 çekirdekli geliştirme ortamı, tek süreç, eşzamanlılık 50)
| Kullanıcı | /health p95 | /api/gm/browse p95 | /api/me/identities p95 | 5xx |
|---|---|---|---|---|
| 100 | 125 ms | 83 ms | 95 ms | 0 |
| 500 | 165 ms | 128 ms | 74 ms | 0 |
| 1000 | 61 ms | 57 ms | 109 ms | 0 |
| 2000 | 19 ms | 40 ms | 25 ms | 0 |
Heap 2000 kullanıcıda ≈ 217 MB. `/api/me/level` hız sınırlayıcı 429 döndürdü (beklenen koruma).

## ÖlçülMEDİ / sınırlamalar (kapasite iddiası YOK)
- Gerçek PostgreSQL (disk, bağlantı havuzu, advisory kilit rekabeti), ağ gecikmesi, TLS, nginx, çok süreçli çalışma.
- Socket.IO canlı maç yükü, push, yüzlerce eşzamanlı bulut kaydı yüklemesi.
- Yönetici uçları (ölçümde 403 aldı; kimlik doğrulama kurulmadı).
- Bilinen sıcak noktalar: `listUsers()` ile tüm kullanıcıyı belleğe alan yollar (global sıralama, duyuru alıcıları, `counts`). Veritabanı düzeyinde sayfalama/indeks çalışması yapılmadı; kullanıcı sayısı arttıkça bu yollar yavaşlar.
- Sonuç: "N eşzamanlı kullanıcıyı kaldırır" denemez; yalnız tek süreçte mantık/CPU maliyeti ölçüldü.
