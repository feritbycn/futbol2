// Merkezi özellik bayrakları (şartname 50/56/68): kiralama, VAR, canlı skor vb. Varsayılanlar güvenlidir; riskli bayraklar önkoşul sağlanmadan AÇILAMAZ.
import type { Store } from './store';
export interface FlagDef { key: string; def: boolean; desc: string; prereq?: (env: NodeJS.ProcessEnv) => string | null }
export const FLAGS: FlagDef[] = [
  { key: 'npcLoanMarket', def: true, desc: 'NPC kiralama pazarı (kişisel kariyer)' },
  { key: 'userLoanMarket', def: false, desc: 'Kullanıcılar arası anonim kiralama (USER_LOAN_MARKET_ENABLED)', prereq: (e) => (e.USER_LOAN_RISK_VERIFIED === '1' ? null : 'risk_checks_not_verified') },
  { key: 'globalMarket', def: true, desc: 'Anonim global transfer pazarı (7/24 açık)' },
  { key: 'varEnabled', def: true, desc: 'VAR incelemesi (yeni maçlar; geçmiş maçlar değişmez)' },
  { key: 'liveScore', def: false, desc: 'Gerçek canlı skor altyapısı', prereq: (e) => (!e.LIVE_SCORE_API_KEY ? 'api_key_missing' : e.LIVE_SCORE_LICENSE_OK !== '1' ? 'commercial_license_unverified' : e.LIVE_SCORE_NO_CRESTS_OK !== '1' ? 'crest_free_use_unverified' : null) },
  { key: 'favRealTeams', def: true, desc: 'Tuttuğum Takım kataloğu (kapatılırsa liste devre dışı)' },
  { key: 'playBilling', def: false, desc: 'Google Play ödemeleri', prereq: (e) => (e.PLAY_BILLING_VERIFIED === '1' ? null : 'billing_not_verified') },
];
export class FlagService {
  constructor(private store: Store, private env: NodeJS.ProcessEnv = process.env, private now: () => number = Date.now) {}
  async all(): Promise<Record<string, boolean>> { const out: Record<string, boolean> = {}; for (const f of FLAGS) { const v = await this.store.kvGet(`flag:${f.key}`); out[f.key] = f.key === 'globalMarket' ? true : v === undefined || v === null ? f.def : !!v.on && !(f.prereq && f.prereq(this.env)); } return out; }
  async get(key: string) { return (await this.all())[key] ?? false; }
  async set(key: string, on: boolean, by: string, reason = ''): Promise<{ ok: true; flags: Record<string, boolean> } | { error: string }> {
    const f = FLAGS.find((x) => x.key === key); if (!f) return { error: 'unknown_flag' };
    if (key === 'globalMarket' && !on) return { error: 'market_always_open' };
    if (on && f.prereq) { const miss = f.prereq(this.env); if (miss) return { error: `prereq:${miss}` }; }
    await this.store.kvPut(`flag:${key}`, { on, by, at: this.now(), reason: String(reason).slice(0, 200) });
    const logKey = `flaglog:${String(this.now()).padStart(15, '0')}:${key}`; await this.store.kvPut(logKey, { key, on, by, at: this.now(), reason: String(reason).slice(0, 200) });
    return { ok: true, flags: await this.all() };
  }
  async log() { return (await this.store.kvList('flaglog:')).map((x) => x.value).slice(-100).reverse(); }
}
