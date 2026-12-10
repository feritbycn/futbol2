-- 004: Kiralama, hakem/VAR/penaltı tabloları (şartname 68). loanId+matchId, incidentId+decisionVersion, kickId+attemptNo, fixtureId finalizasyon benzersiz.
CREATE TABLE IF NOT EXISTS loan_price_versions (
  version INT PRIMARY KEY, matrix JSONB NOT NULL, commission_pct INT NOT NULL DEFAULT 10, max_ovr INT NOT NULL DEFAULT 90, active_slots INT NOT NULL DEFAULT 3, created_by TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS loan_offers (
  id BIGSERIAL PRIMARY KEY, source TEXT NOT NULL CHECK (source IN ('npc','user')), lender_id BIGINT REFERENCES users(id), player_ref TEXT NOT NULL, ovr INT NOT NULL CHECK (ovr <= 90), matches INT NOT NULL CHECK (matches IN (1,3,5,10)), price BIGINT NOT NULL CHECK (price >= 0), price_version INT NOT NULL REFERENCES loan_price_versions(version), status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','taken','cancelled','expired')), version INT NOT NULL DEFAULT 1, created_at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS loan_offers_open ON loan_offers(status, source, ovr);
CREATE TABLE IF NOT EXISTS loan_contracts (
  id BIGSERIAL PRIMARY KEY, offer_id BIGINT NOT NULL UNIQUE REFERENCES loan_offers(id), borrower_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE, player_ref TEXT NOT NULL, matches_total INT NOT NULL, matches_left INT NOT NULL CHECK (matches_left >= 0), trial BOOLEAN NOT NULL DEFAULT false, status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','returned','expired')), expires_season INT NOT NULL, version INT NOT NULL DEFAULT 1, idem_key TEXT NOT NULL, UNIQUE (borrower_id, idem_key));
CREATE UNIQUE INDEX IF NOT EXISTS loan_one_active_per_player ON loan_contracts(player_ref) WHERE status = 'active';
CREATE TABLE IF NOT EXISTS loan_match_usage (
  loan_id BIGINT NOT NULL REFERENCES loan_contracts(id) ON DELETE CASCADE, match_id TEXT NOT NULL, played BOOLEAN NOT NULL, counted BOOLEAN NOT NULL, at TIMESTAMPTZ NOT NULL DEFAULT now(), PRIMARY KEY (loan_id, match_id));
CREATE TABLE IF NOT EXISTS loan_wallet_escrow (
  id BIGSERIAL PRIMARY KEY, loan_id BIGINT NOT NULL UNIQUE REFERENCES loan_contracts(id), payer_id BIGINT NOT NULL REFERENCES users(id), amount BIGINT NOT NULL CHECK (amount >= 0), fee BIGINT NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'held' CHECK (status IN ('held','released','refunded')), version INT NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS loan_returns (
  loan_id BIGINT PRIMARY KEY REFERENCES loan_contracts(id), reason TEXT NOT NULL, returned_at TIMESTAMPTZ NOT NULL DEFAULT now(), event_id TEXT NOT NULL UNIQUE);
CREATE TABLE IF NOT EXISTS loan_risk_flags (
  id BIGSERIAL PRIMARY KEY, user_id BIGINT NOT NULL REFERENCES users(id), related_user_id BIGINT REFERENCES users(id), reason TEXT NOT NULL, reviewed BOOLEAN NOT NULL DEFAULT false, at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS referee_profiles (
  id BIGSERIAL PRIMARY KEY, name TEXT NOT NULL UNIQUE, strictness INT NOT NULL CHECK (strictness BETWEEN 0 AND 100), advantage INT NOT NULL DEFAULT 50, active BOOLEAN NOT NULL DEFAULT true);
CREATE TABLE IF NOT EXISTS competition_rule_versions (
  version INT PRIMARY KEY, rules JSONB NOT NULL, var_scope JSONB NOT NULL, review_ms INT NOT NULL DEFAULT 8000, extra_time BOOLEAN NOT NULL DEFAULT true, shootout BOOLEAN NOT NULL DEFAULT true, created_by TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS match_incidents (
  id TEXT PRIMARY KEY, fixture_id TEXT NOT NULL, minute INT NOT NULL, kind TEXT NOT NULL, side TEXT NOT NULL, payload JSONB NOT NULL DEFAULT '{}', referee_id BIGINT REFERENCES referee_profiles(id), rule_version INT NOT NULL REFERENCES competition_rule_versions(version), seq INT NOT NULL, UNIQUE (fixture_id, seq));
CREATE TABLE IF NOT EXISTS var_reviews (
  id BIGSERIAL PRIMARY KEY, incident_id TEXT NOT NULL REFERENCES match_incidents(id) ON DELETE CASCADE, decision_version INT NOT NULL, outcome TEXT NOT NULL, reason TEXT NOT NULL, decided_at TIMESTAMPTZ NOT NULL DEFAULT now(), UNIQUE (incident_id, decision_version));
CREATE TABLE IF NOT EXISTS shootout_state (
  fixture_id TEXT PRIMARY KEY, home_goals INT NOT NULL DEFAULT 0, away_goals INT NOT NULL DEFAULT 0, round INT NOT NULL DEFAULT 1, sudden_death BOOLEAN NOT NULL DEFAULT false, finished BOOLEAN NOT NULL DEFAULT false, version INT NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS penalty_kicks (
  id BIGSERIAL PRIMARY KEY, kick_id TEXT NOT NULL, attempt_no INT NOT NULL, fixture_id TEXT NOT NULL, taker_ref TEXT NOT NULL, keeper_ref TEXT, outcome TEXT NOT NULL CHECK (outcome IN ('goal','saved','post','off','rebound_goal','rebound_saved','retake')), in_shootout BOOLEAN NOT NULL DEFAULT false, UNIQUE (kick_id, attempt_no));
CREATE TABLE IF NOT EXISTS match_finalizations (
  fixture_id TEXT PRIMARY KEY, final_home INT NOT NULL, final_away INT NOT NULL, shootout_home INT, shootout_away INT, finalized_at TIMESTAMPTZ NOT NULL DEFAULT now(), event_id TEXT NOT NULL UNIQUE);
