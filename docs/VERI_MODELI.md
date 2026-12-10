# Veri modeli (bölüm 49)

`server/sql/migrations/003_domain_tables.sql`: ilişkisel tablolar (FK, UNIQUE, CHECK, `version`, idempotency anahtarları).
Sunucu açılışında `schema_migrations` ile sırayla, advisory lock altında, tek transaction'da uygulanır; uygulanmış dosya değiştirilirse durur. Üretimde `DATABASE_URL` yoksa sunucu başlamaz (fail-closed).

**Durum (dürüst):** tablolar ve kısıtlar hazır ve test edildi (pg-mem). Uygulama kodu hâlâ `kv` tablosunu (JSONB, `kvUpdate` ile satır kilidi) kullanır. Aşamalı geçiş planı: cüzdan defteri → paket envanteri → pazar → sezon bileti → bildirim outbox → diğerleri; her adımda kv'den tek yönlü kopya + çift yazma + doğrulama, sonra okuma yolu geçirilir. Eski kv verisi silinmez.
Yerel misafir kayıtları doğrulanmadan authoritative ekonomiye aktarılmaz.
