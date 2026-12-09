-- PostgreSQL şeması (Futbol İmparatorluğu). Kullanıcı adları büyük/küçük harf duyarsız benzersizdir.
CREATE TABLE IF NOT EXISTS users (
  id BIGSERIAL PRIMARY KEY,
  username TEXT NOT NULL,
  email TEXT,
  pass_hash TEXT NOT NULL,
  country TEXT,
  manager_level INT NOT NULL DEFAULT 1,
  xp BIGINT NOT NULL DEFAULT 0,
  is_guest BOOLEAN NOT NULL DEFAULT FALSE,
  banned BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_active TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS users_username_ci ON users (LOWER(username));
CREATE UNIQUE INDEX IF NOT EXISTS users_email_ci ON users (LOWER(email)) WHERE email IS NOT NULL AND email <> '';
-- Kulüp adları benzersiz DEĞİLDİR; kulüpler id ile ayrılır.
CREATE TABLE IF NOT EXISTS clubs (
  id BIGSERIAL PRIMARY KEY, user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL, short TEXT NOT NULL, country TEXT NOT NULL, gender CHAR(1) NOT NULL,
  colors JSONB NOT NULL, emblem JSONB NOT NULL, seed TEXT NOT NULL, money BIGINT NOT NULL DEFAULT 150000,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS clubs_user ON clubs(user_id);
CREATE TABLE IF NOT EXISTS players (
  id TEXT PRIMARY KEY, club_id BIGINT REFERENCES clubs(id) ON DELETE SET NULL, data JSONB NOT NULL, listed_price BIGINT, purchase_cost BIGINT
);
CREATE TABLE IF NOT EXISTS matches (
  id TEXT PRIMARY KEY, home_club BIGINT, away_club BIGINT, seed TEXT NOT NULL, ranked BOOLEAN NOT NULL DEFAULT FALSE,
  score_home INT, score_away INT, command_log JSONB NOT NULL DEFAULT '[]', played_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS clans (
  id BIGSERIAL PRIMARY KEY, name TEXT NOT NULL, tag TEXT NOT NULL, leader_id BIGINT NOT NULL REFERENCES users(id), tokens BIGINT NOT NULL DEFAULT 0, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS clans_name_ci ON clans (LOWER(name));
CREATE TABLE IF NOT EXISTS clan_members (clan_id BIGINT REFERENCES clans(id) ON DELETE CASCADE, user_id BIGINT REFERENCES users(id) ON DELETE CASCADE, role TEXT NOT NULL DEFAULT 'member', PRIMARY KEY (clan_id, user_id));
CREATE TABLE IF NOT EXISTS friends (user_id BIGINT REFERENCES users(id) ON DELETE CASCADE, friend_id BIGINT REFERENCES users(id) ON DELETE CASCADE, status TEXT NOT NULL DEFAULT 'pending', PRIMARY KEY (user_id, friend_id));
CREATE TABLE IF NOT EXISTS chat_messages (id BIGSERIAL PRIMARY KEY, room TEXT NOT NULL, user_id BIGINT NOT NULL, username TEXT NOT NULL, body TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS chat_room_time ON chat_messages(room, created_at DESC);
CREATE TABLE IF NOT EXISTS invite_codes (code TEXT PRIMARY KEY, owner_id BIGINT NOT NULL REFERENCES users(id), uses INT NOT NULL DEFAULT 0, created_at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS reports (id BIGSERIAL PRIMARY KEY, reporter_id BIGINT, target_id BIGINT, reason TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT now(), resolved BOOLEAN NOT NULL DEFAULT FALSE);
CREATE TABLE IF NOT EXISTS audit_log (id BIGSERIAL PRIMARY KEY, actor TEXT, action TEXT NOT NULL, detail JSONB, created_at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS balance_config (key TEXT PRIMARY KEY, value JSONB NOT NULL, updated_at TIMESTAMPTZ NOT NULL DEFAULT now());

-- Genel anahtar/değer deposu: SkorX durumu, yönetim paneli ayarları ve değişiklik kayıtları
CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value JSONB NOT NULL, updated_at TIMESTAMPTZ NOT NULL DEFAULT now());
