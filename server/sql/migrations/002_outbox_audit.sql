-- 002: denetim tablosuna hedef ve benzersiz olay anahtarı eklenir (tekrar yazım olmaz); zaman indeksleri. Outbox kv üzerinden (benzersiz anahtar) çalışır.
ALTER TABLE audit_log ADD COLUMN IF NOT EXISTS target TEXT;
ALTER TABLE audit_log ADD COLUMN IF NOT EXISTS event_key TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS audit_event_key ON audit_log(event_key) WHERE event_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS audit_actor_time ON audit_log(actor, created_at DESC);
CREATE INDEX IF NOT EXISTS kv_updated ON kv(updated_at);
