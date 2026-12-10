import type { Store } from './store';
/** 46: Gerçek canlı skor — altyapı VAR, üretimde KAPALI. Kapalıyken endpoint/job/veri yok. Mock adapter yalnız dev/test (NODE_ENV!=production). Scraping/belgesiz API yok. */
export interface RealMatch { id: string; home: string; away: string; score: [number, number]; minute: number; status: 'scheduled' | 'live' | 'ht' | 'ft' | 'postponed' | 'cancelled'; updatedAt: number }
export interface Provider { name: string; health(): Promise<boolean>; fixtures(teamId: string): Promise<RealMatch[]> }
export class MockProvider implements Provider { name = 'mock'; async health() { return true; } async fixtures(teamId: string): Promise<RealMatch[]> { return [{ id: `mock-${teamId}`, home: teamId, away: 'X', score: [0, 0], minute: 0, status: 'scheduled', updatedAt: 0 }]; } }
export interface LiveCfg { provider: string; ttlMs: number; quotaPerDay: number }
export const DEFAULT_LIVE: LiveCfg = { provider: 'none', ttlMs: 60_000, quotaPerDay: 1000 };
export class LiveScore {
  constructor(private store: Store, private flagOn: () => Promise<boolean>, private env: NodeJS.ProcessEnv = process.env, private now: () => number = Date.now) {}
  /** Açılış önkoşulları: anahtar, ticari lisans, armasız kullanım onayı, sağlık testi. Eksik varsa düğme kapalı kalır ve nedeni yazılır. */
  async readiness(): Promise<{ ready: boolean; missing: string[] }> {
    const m: string[] = []; if (!this.env.LIVE_SCORE_API_KEY) m.push('api_key_missing'); if (this.env.LIVE_SCORE_LICENSE_OK !== '1') m.push('commercial_license_unverified'); if (this.env.LIVE_SCORE_NO_CRESTS_OK !== '1') m.push('crest_free_use_unverified');
    const h: any = await this.store.kvGet('livescore:health'); if (!h || !h.ok) m.push('health_check_not_passed'); return { ready: m.length === 0, missing: m };
  }
  async recordHealth(ok: boolean, err = '') { await this.store.kvPut('livescore:health', { ok, at: this.now(), err: err.slice(0, 200) }); }
  async status() { const on = await this.flagOn(); const r = await this.readiness(); return { enabled: on, ready: r.ready, missing: r.missing, health: await this.store.kvGet('livescore:health'), label: on ? 'Gerçek Canlı Skor: Açık' : 'Gerçek Canlı Skor: Kapalı' }; }
  /** Kapalıyken HİÇBİR veri üretilmez; cache de gösterilmez. */
  async get(teamId: string, provider?: Provider): Promise<{ enabled: boolean; matches: RealMatch[] }> {
    if (!(await this.flagOn())) return { enabled: false, matches: [] }; const prov = provider || (this.env.NODE_ENV !== 'production' && this.env.LIVE_SCORE_MOCK === '1' ? new MockProvider() : undefined); if (!prov) return { enabled: true, matches: [] };
    const ck = `livescore:cache:${teamId}`; const c: any = await this.store.kvGet(ck); if (c && this.now() - c.at < DEFAULT_LIVE.ttlMs) return { enabled: true, matches: c.matches };
    const day = `livescore:q:${new Date(this.now()).toISOString().slice(0, 10)}`; const q: any = (await this.store.kvGet(day)) || { n: 0 }; if (q.n >= DEFAULT_LIVE.quotaPerDay) return { enabled: true, matches: c?.matches || [] }; await this.store.kvPut(day, { n: q.n + 1 });
    try { const matches = await prov.fixtures(teamId); await this.store.kvPut(ck, { at: this.now(), matches }); return { enabled: true, matches }; } catch (e: any) { await this.store.kvPut('livescore:lasterr', { at: this.now(), err: String(e?.message || e).slice(0, 200) }); return { enabled: true, matches: c?.matches || [] }; }
  }
}
