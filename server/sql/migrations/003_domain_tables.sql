-- 003: Alan tabloları (şartname 49). kv'den ayrı, ilişkisel; FK + UNIQUE + version (optimistic concurrency) + idempotency anahtarları.
-- Mevcut kv verisi silinmez; kod bu tablolara aşamalı geçer (kv → tablo geçiş planı docs/VERI_MODELI.md).
CREATE TABLE IF NOT EXISTS wallet_ledger (
  id BIGSERIAL PRIMARY KEY, user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE, currency TEXT NOT NULL CHECK (currency IN ('TL','DIAMOND','GOLD')),
  amount BIGINT NOT NULL, balance_after BIGINT NOT NULL CHECK (balance_after >= 0), reason TEXT NOT NULL, idem_key TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now(), UNIQUE (user_id, idem_key));
CREATE INDEX IF NOT EXISTS wallet_ledger_user_time ON wallet_ledger(user_id, created_at);
CREATE TABLE IF NOT EXISTS purchase_receipts (
  id BIGSERIAL PRIMARY KEY, user_id BIGINT NOT NULL REFERENCES users(id), sku TEXT NOT NULL, order_id TEXT NOT NULL UNIQUE, token_hash TEXT NOT NULL UNIQUE, status TEXT NOT NULL CHECK (status IN ('verified','refunded','rejected')), created_at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS automatic_seasons (
  id BIGSERIAL PRIMARY KEY, user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE, season INT NOT NULL, mode TEXT NOT NULL, started_at TIMESTAMPTZ NOT NULL DEFAULT now(), ended_at TIMESTAMPTZ, version INT NOT NULL DEFAULT 1, UNIQUE (user_id, season));
CREATE TABLE IF NOT EXISTS career_calendar (
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE, season INT NOT NULL, day INT NOT NULL CHECK (day >= 0), credit INT NOT NULL DEFAULT 0, version INT NOT NULL DEFAULT 1, updated_at TIMESTAMPTZ NOT NULL DEFAULT now(), PRIMARY KEY (user_id, season));
CREATE TABLE IF NOT EXISTS career_events (
  id BIGSERIAL PRIMARY KEY, user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE, season INT NOT NULL, day INT NOT NULL, kind TEXT NOT NULL, ref TEXT, payload JSONB NOT NULL DEFAULT '{}', event_key TEXT NOT NULL, UNIQUE (user_id, event_key));
CREATE TABLE IF NOT EXISTS scheduled_matches (
  id BIGSERIAL PRIMARY KEY, user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE, season INT NOT NULL, round INT NOT NULL, fixture_id TEXT NOT NULL, due_at TIMESTAMPTZ NOT NULL, status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','playing','played','cancelled')), claimed_by TEXT, version INT NOT NULL DEFAULT 1, UNIQUE (user_id, season, fixture_id));
CREATE INDEX IF NOT EXISTS scheduled_matches_due ON scheduled_matches(status, due_at);
CREATE TABLE IF NOT EXISTS match_events (
  id BIGSERIAL PRIMARY KEY, match_id BIGINT NOT NULL REFERENCES scheduled_matches(id) ON DELETE CASCADE, minute INT NOT NULL, kind TEXT NOT NULL, side TEXT NOT NULL, payload JSONB NOT NULL DEFAULT '{}', seq INT NOT NULL, UNIQUE (match_id, seq));
CREATE TABLE IF NOT EXISTS assistant_permissions (
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE, permission TEXT NOT NULL, allowed BOOLEAN NOT NULL DEFAULT false, updated_at TIMESTAMPTZ NOT NULL DEFAULT now(), PRIMARY KEY (user_id, permission));
CREATE TABLE IF NOT EXISTS coach_profiles (
  id BIGSERIAL PRIMARY KEY, user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE, coach_ref TEXT NOT NULL, ovr INT NOT NULL CHECK (ovr BETWEEN 40 AND 99), specialty TEXT, origin TEXT NOT NULL, version INT NOT NULL DEFAULT 1, UNIQUE (user_id, coach_ref));
CREATE TABLE IF NOT EXISTS coach_contracts (
  id BIGSERIAL PRIMARY KEY, coach_id BIGINT NOT NULL REFERENCES coach_profiles(id) ON DELETE CASCADE, wage BIGINT NOT NULL, seasons_left INT NOT NULL, assigned_to TEXT, signed_at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS coach_careers (
  id BIGSERIAL PRIMARY KEY, coach_id BIGINT NOT NULL REFERENCES coach_profiles(id) ON DELETE CASCADE, season INT NOT NULL, xp INT NOT NULL DEFAULT 0, result TEXT, UNIQUE (coach_id, season));
CREATE TABLE IF NOT EXISTS injuries (
  id BIGSERIAL PRIMARY KEY, user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE, player_ref TEXT NOT NULL, season INT NOT NULL, severity TEXT NOT NULL, matches_total INT NOT NULL, matches_left INT NOT NULL, closed BOOLEAN NOT NULL DEFAULT false, version INT NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS treatments (
  id BIGSERIAL PRIMARY KEY, injury_id BIGINT NOT NULL REFERENCES injuries(id) ON DELETE CASCADE, kind TEXT NOT NULL, cost BIGINT NOT NULL DEFAULT 0, reduction INT NOT NULL DEFAULT 0, idem_key TEXT NOT NULL, UNIQUE (injury_id, idem_key));
CREATE TABLE IF NOT EXISTS disciplinary_cases (
  id BIGSERIAL PRIMARY KEY, user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE, player_ref TEXT NOT NULL, kind TEXT NOT NULL, matches_total INT NOT NULL, matches_left INT NOT NULL, source_match TEXT, version INT NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS disciplinary_decisions (
  id BIGSERIAL PRIMARY KEY, case_id BIGINT NOT NULL REFERENCES disciplinary_cases(id) ON DELETE CASCADE, decision TEXT NOT NULL, decided_by TEXT NOT NULL, at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS disciplinary_appeals (
  id BIGSERIAL PRIMARY KEY, case_id BIGINT NOT NULL REFERENCES disciplinary_cases(id) ON DELETE CASCADE, result TEXT NOT NULL, defense TEXT, at TIMESTAMPTZ NOT NULL DEFAULT now(), UNIQUE (case_id));
CREATE TABLE IF NOT EXISTS bonuses (
  id BIGSERIAL PRIMARY KEY, user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE, kind TEXT NOT NULL, amount BIGINT NOT NULL CHECK (amount >= 0), status TEXT NOT NULL DEFAULT 'reserved' CHECK (status IN ('reserved','paid','refunded')), idem_key TEXT NOT NULL, UNIQUE (user_id, idem_key));
CREATE TABLE IF NOT EXISTS fan_events (
  id BIGSERIAL PRIMARY KEY, user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE, kind TEXT NOT NULL, season INT NOT NULL, cost BIGINT NOT NULL DEFAULT 0, result JSONB, event_key TEXT NOT NULL, UNIQUE (user_id, event_key));
CREATE TABLE IF NOT EXISTS sponsor_slots (
  id BIGSERIAL PRIMARY KEY, user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE, slot TEXT NOT NULL, UNIQUE (user_id, slot));
CREATE TABLE IF NOT EXISTS sponsor_contracts (
  id BIGSERIAL PRIMARY KEY, slot_id BIGINT NOT NULL REFERENCES sponsor_slots(id) ON DELETE CASCADE, brand TEXT NOT NULL, category TEXT NOT NULL, weekly_pay BIGINT NOT NULL, seasons_left INT NOT NULL, active BOOLEAN NOT NULL DEFAULT true);
CREATE TABLE IF NOT EXISTS pack_definitions (
  type TEXT NOT NULL, prob_version INT NOT NULL, cost_gold INT NOT NULL, odds JSONB NOT NULL, PRIMARY KEY (type, prob_version));
CREATE TABLE IF NOT EXISTS pack_inventory (
  id TEXT PRIMARY KEY, user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE, type TEXT NOT NULL, prob_version INT NOT NULL, source TEXT NOT NULL, opened BOOLEAN NOT NULL DEFAULT false, bought_at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS pack_openings (
  pack_id TEXT PRIMARY KEY REFERENCES pack_inventory(id), user_id BIGINT NOT NULL REFERENCES users(id), player_ref TEXT NOT NULL, ovr0 INT NOT NULL, rarity TEXT NOT NULL, opened_at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS player_ownership (
  player_ref TEXT PRIMARY KEY, owner_id BIGINT REFERENCES users(id), origin TEXT NOT NULL, version INT NOT NULL DEFAULT 1, acquired_at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS development_cards (
  id BIGSERIAL PRIMARY KEY, user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE, kind TEXT NOT NULL, used BOOLEAN NOT NULL DEFAULT false, source TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS collection_unlocks (
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE, item TEXT NOT NULL, source TEXT NOT NULL, unlocked_at TIMESTAMPTZ NOT NULL DEFAULT now(), PRIMARY KEY (user_id, item));
CREATE TABLE IF NOT EXISTS market_pools (
  id BIGSERIAL PRIMARY KEY, kind TEXT NOT NULL, position TEXT NOT NULL, ovr_band INT NOT NULL, supply INT NOT NULL DEFAULT 0 CHECK (supply >= 0), UNIQUE (kind, position, ovr_band));
CREATE TABLE IF NOT EXISTS market_listings (
  id BIGSERIAL PRIMARY KEY, pool_id BIGINT NOT NULL REFERENCES market_pools(id), seller_id BIGINT NOT NULL REFERENCES users(id), player_ref TEXT NOT NULL UNIQUE, price BIGINT NOT NULL CHECK (price > 0), status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','sold','cancelled')), version INT NOT NULL DEFAULT 1, created_at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS market_listings_open ON market_listings(status, pool_id, price);
CREATE TABLE IF NOT EXISTS market_transactions (
  id BIGSERIAL PRIMARY KEY, listing_id BIGINT NOT NULL REFERENCES market_listings(id), buyer_id BIGINT NOT NULL REFERENCES users(id), price BIGINT NOT NULL, fee BIGINT NOT NULL DEFAULT 0, idem_key TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now(), UNIQUE (listing_id), UNIQUE (buyer_id, idem_key));
CREATE TABLE IF NOT EXISTS market_price_history (
  id BIGSERIAL PRIMARY KEY, pool_id BIGINT NOT NULL REFERENCES market_pools(id), price BIGINT NOT NULL, at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS market_risk_flags (
  id BIGSERIAL PRIMARY KEY, user_id BIGINT NOT NULL REFERENCES users(id), reason TEXT NOT NULL, at TIMESTAMPTZ NOT NULL DEFAULT now(), resolved BOOLEAN NOT NULL DEFAULT false);
CREATE TABLE IF NOT EXISTS prediction_coupons (
  id BIGSERIAL PRIMARY KEY, user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE, week TEXT NOT NULL, stake BIGINT NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'open', idem_key TEXT NOT NULL, UNIQUE (user_id, idem_key));
CREATE TABLE IF NOT EXISTS prediction_matches (
  id BIGSERIAL PRIMARY KEY, coupon_id BIGINT NOT NULL REFERENCES prediction_coupons(id) ON DELETE CASCADE, match_ref TEXT NOT NULL, pick TEXT NOT NULL, result TEXT, UNIQUE (coupon_id, match_ref));
CREATE TABLE IF NOT EXISTS news (
  id BIGSERIAL PRIMARY KEY, user_id BIGINT REFERENCES users(id) ON DELETE CASCADE, key TEXT NOT NULL, tone TEXT, payload JSONB NOT NULL DEFAULT '{}', created_at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS news_read_states (
  news_id BIGINT NOT NULL REFERENCES news(id) ON DELETE CASCADE, user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE, read_at TIMESTAMPTZ NOT NULL DEFAULT now(), PRIMARY KEY (news_id, user_id));
CREATE TABLE IF NOT EXISTS device_tokens (
  id BIGSERIAL PRIMARY KEY, user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE, token_hash TEXT NOT NULL UNIQUE, platform TEXT NOT NULL, updated_at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS notification_outbox (
  id BIGSERIAL PRIMARY KEY, user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE, category TEXT NOT NULL, payload JSONB NOT NULL, event_key TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','sent','failed')), attempts INT NOT NULL DEFAULT 0, next_at TIMESTAMPTZ NOT NULL DEFAULT now(), UNIQUE (user_id, event_key));
CREATE INDEX IF NOT EXISTS notification_outbox_due ON notification_outbox(status, next_at);
-- clan_tags.tag: 2–5 karakter kuralı uygulama katmanında (tagCheck); skeleton benzersizliği veritabanında.
CREATE TABLE IF NOT EXISTS clan_tags (
  clan_id BIGINT PRIMARY KEY REFERENCES clans(id) ON DELETE CASCADE, tag TEXT NOT NULL, skeleton TEXT NOT NULL UNIQUE, pending BOOLEAN NOT NULL DEFAULT false, changed_at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS season_passes (
  id TEXT PRIMARY KEY, starts_at TIMESTAMPTZ NOT NULL, ends_at TIMESTAMPTZ NOT NULL, levels INT NOT NULL DEFAULT 50, premium_gold INT NOT NULL);
CREATE TABLE IF NOT EXISTS season_pass_progress (
  pass_id TEXT NOT NULL REFERENCES season_passes(id), user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE, xp INT NOT NULL DEFAULT 0, premium BOOLEAN NOT NULL DEFAULT false, version INT NOT NULL DEFAULT 1, PRIMARY KEY (pass_id, user_id));
CREATE TABLE IF NOT EXISTS season_pass_rewards (
  pass_id TEXT NOT NULL, user_id BIGINT NOT NULL, level INT NOT NULL, track TEXT NOT NULL CHECK (track IN ('free','premium')), claimed_at TIMESTAMPTZ NOT NULL DEFAULT now(), PRIMARY KEY (pass_id, user_id, level, track), FOREIGN KEY (pass_id, user_id) REFERENCES season_pass_progress(pass_id, user_id) ON DELETE CASCADE);
CREATE TABLE IF NOT EXISTS community_channels (
  platform TEXT PRIMARY KEY, url TEXT NOT NULL, enabled BOOLEAN NOT NULL DEFAULT true, updated_by TEXT, updated_at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS community_claims (
  user_id BIGINT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, kind TEXT NOT NULL, amount INT NOT NULL, claimed_at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS real_team_catalog (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, country TEXT NOT NULL, league TEXT NOT NULL, enabled BOOLEAN NOT NULL DEFAULT true);
CREATE TABLE IF NOT EXISTS favorite_real_teams (
  user_id BIGINT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, team_id TEXT NOT NULL REFERENCES real_team_catalog(id), visibility TEXT NOT NULL DEFAULT 'friends' CHECK (visibility IN ('everyone','friends','hidden')), updated_at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS feature_flags (
  key TEXT PRIMARY KEY, enabled BOOLEAN NOT NULL, changed_by TEXT NOT NULL, reason TEXT, changed_at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS sports_provider_cache (
  provider TEXT NOT NULL, cache_key TEXT NOT NULL, payload JSONB NOT NULL, fetched_at TIMESTAMPTZ NOT NULL DEFAULT now(), expires_at TIMESTAMPTZ NOT NULL, PRIMARY KEY (provider, cache_key));
CREATE TABLE IF NOT EXISTS user_activity_log (
  id BIGSERIAL PRIMARY KEY, user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE, event TEXT NOT NULL, method TEXT, path TEXT, status INT, ip_masked TEXT, at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS user_activity_user_time ON user_activity_log(user_id, at DESC);
