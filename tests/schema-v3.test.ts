import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { newDb } from 'pg-mem';

const dir = new URL('../server/sql/migrations/', import.meta.url);
describe('49 veri modeli (migration)', () => {
  it('001–003 sırayla uygulanır; şartnamedeki tablolar var; FK/UNIQUE/CHECK gerçekten zorlanır (tekrar ödeme, eksi bakiye, yetim kayıt)', async () => {
    const db = newDb(); db.public.none(readFileSync(new URL('../server/sql/schema.sql', import.meta.url), 'utf8'));
    for (const f of readdirSync(dir).sort()) { if (f.startsWith('001')) continue; db.public.none(readFileSync(new URL(f, dir), 'utf8')); }
    const want = ['wallet_ledger', 'purchase_receipts', 'automatic_seasons', 'career_calendar', 'career_events', 'scheduled_matches', 'match_events', 'assistant_permissions', 'coach_profiles', 'coach_contracts', 'coach_careers', 'injuries', 'treatments', 'disciplinary_cases', 'disciplinary_decisions', 'disciplinary_appeals', 'bonuses', 'fan_events', 'sponsor_slots', 'sponsor_contracts', 'pack_definitions', 'pack_inventory', 'pack_openings', 'player_ownership', 'development_cards', 'collection_unlocks', 'market_listings', 'market_pools', 'market_transactions', 'market_price_history', 'market_risk_flags', 'prediction_coupons', 'prediction_matches', 'news', 'news_read_states', 'notification_outbox', 'device_tokens', 'clan_tags', 'season_passes', 'season_pass_progress', 'season_pass_rewards', 'community_channels', 'community_claims', 'favorite_real_teams', 'real_team_catalog', 'feature_flags', 'sports_provider_cache'];
    const have = new Set((db.public.many("select table_name from information_schema.tables where table_schema='public'") as any[]).map((r) => r.table_name)); expect(want.filter((t) => !have.has(t))).toEqual([]);
    const w2 = ['loan_offers', 'loan_contracts', 'loan_match_usage', 'loan_wallet_escrow', 'loan_returns', 'loan_risk_flags', 'loan_price_versions', 'referee_profiles', 'competition_rule_versions', 'match_incidents', 'var_reviews', 'penalty_kicks', 'shootout_state', 'match_finalizations']; expect(w2.filter((x) => !have.has(x))).toEqual([]);
    db.public.none("insert into match_finalizations(fixture_id,final_home,final_away,event_id) values('F1',1,0,'e1')"); expect(() => db.public.none("insert into match_finalizations(fixture_id,final_home,final_away,event_id) values('F1',2,0,'e2')")).toThrow(); // fikstür bir kez sonuçlanır
    db.public.none("insert into penalty_kicks(kick_id,attempt_no,fixture_id,taker_ref,outcome) values('k1',1,'F1','p','goal')"); expect(() => db.public.none("insert into penalty_kicks(kick_id,attempt_no,fixture_id,taker_ref,outcome) values('k1',1,'F1','p','saved')")).toThrow(); // kickId+attemptNo benzersiz
    db.public.none("insert into users(username,pass_hash) values('a','x')"); const uid = (db.public.one("select id from users where username='a'") as any).id;
    db.public.none(`insert into wallet_ledger(user_id,currency,amount,balance_after,reason,idem_key) values(${uid},'TL',100,100,'t','k1')`);
    expect(() => db.public.none(`insert into wallet_ledger(user_id,currency,amount,balance_after,reason,idem_key) values(${uid},'TL',100,200,'t','k1')`)).toThrow(); // aynı idempotency anahtarı iki kez işlenemez
    expect(() => db.public.none(`insert into wallet_ledger(user_id,currency,amount,balance_after,reason,idem_key) values(${uid},'TL',-500,-400,'t','k2')`)).toThrow(); // eksi bakiye
    expect(() => db.public.none(`insert into wallet_ledger(user_id,currency,amount,balance_after,reason,idem_key) values(9999,'TL',1,1,'t','k3')`)).toThrow(); // yetim kayıt (FK)
    expect(() => db.public.none(`insert into community_claims(user_id,kind,amount) values(${uid},'gold',5)`)).not.toThrow(); expect(() => db.public.none(`insert into community_claims(user_id,kind,amount) values(${uid},'gold',5)`)).toThrow(); // hediye hesap başına bir kez
  });
});
