// V4.0.7 Aşama 25–27: yeni menajer koruması — ayarlar (sürümlü, gerekçeli) + hesap başına tek seferlik sayaç + anonim toplu özet.
import type { Store } from './store';
import { NP_DEFAULTS, validateNp, type NpCfg } from '@fi/shared';
type Err = { ok: false; err: string };
export interface NpAcct { done: number; ids: string[]; startedAt: number; lastAt: number }
export class NewPlayer {
  constructor(private store: Store, private now: () => number = Date.now, private audit: (e: any) => void = () => undefined, private isTest: (uid: number) => Promise<boolean> = async () => false) {}
  async cfg(): Promise<NpCfg> { const c = ((await this.store.kvGet('np:cfg')) as Partial<NpCfg> | undefined) || {}; return { ...NP_DEFAULTS, ...c, rewardPct: { ...NP_DEFAULTS.rewardPct, ...(c.rewardPct || {}) } } as NpCfg; }
  async setCfg(p: Partial<NpCfg> & { reason?: string }, by: string): Promise<{ ok: true; cfg: NpCfg } | Err> {
    if (!p.reason || String(p.reason).trim().length < 3) return { ok: false, err: 'reason_required' }; const { reason, ...rest } = p; const b = await this.cfg(); const n: NpCfg = { ...b, ...(rest as any) };
    const bad = validateNp(n); if (bad.length) return { ok: false, err: 'invalid:' + bad.join(',') }; n.version = b.version + 1; n.updatedAt = this.now(); n.by = by; await this.store.kvPut('np:cfg', n);
    this.audit({ method: 'GAME', path: 'np.cfg', admin: by, before: b, after: n, reason: String(reason).trim().slice(0, 300) }); return { ok: true, cfg: n };
  }
  private key = (uid: number) => `np:acct:${uid}`;
  async acct(uid: number): Promise<NpAcct> { return ((await this.store.kvGet(this.key(uid))) as NpAcct | undefined) || { done: 0, ids: [], startedAt: 0, lastAt: 0 }; }
  /** İstemciye durum: ayarlar + sunucudaki sayaç. Test/demo hesapları muaf (rekabete/koruma sayacına karışmaz). */
  async state(uid: number) {
    const [cfg, a, ex] = await Promise.all([this.cfg(), this.acct(uid), this.isTest(uid)]);
    if (!a.startedAt && !ex) { a.startedAt = this.now(); await this.store.kvPut(this.key(uid), a); await this.store.kvUpdate('np:funnel', (f: any) => { const x = f || { started: 0, done: {} }; x.started++; return x; }); }
    return { cfg, done: a.done, exempt: ex, remaining: Math.max(0, cfg.matches - a.done) };
  }
  /** Tamamlanmış uygun AI lig maçı: aynı matchId bir kez sayılır; sayaç yalnız +1 ilerler (idx ileri atlatılamaz); üst sınır cfg.matches. */
  async complete(uid: number, matchId: string, idx: number): Promise<{ ok: true; done: number; counted: boolean } | Err> {
    if (!/^[A-Za-z0-9_:.-]{3,60}$/.test(String(matchId || ''))) return { ok: false, err: 'bad_match' }; if (await this.isTest(uid)) return { ok: true, done: 0, counted: false };
    const cfg = await this.cfg(); const first = await this.store.kvPutIfAbsent(`np:m:${uid}:${matchId}`, this.now()); const a = await this.acct(uid); if (!first) return { ok: true, done: a.done, counted: false };
    if (a.done >= cfg.matches || !cfg.enabled) return { ok: true, done: a.done, counted: false };
    a.done += 1; a.ids = [...a.ids, matchId].slice(-12); a.lastAt = this.now(); if (!a.startedAt) a.startedAt = a.lastAt; await this.store.kvPut(this.key(uid), a);
    await this.store.kvUpdate('np:funnel', (f: any) => { const x = f || { started: 0, done: {} }; x.done[a.done] = (x.done[a.done] || 0) + 1; return x; }); void idx; return { ok: true, done: a.done, counted: true };
  }
  /** Anonim toplu özet: kaç hesap başladı, kaçı N. korumalı maçı tamamladı. Terk NEDENİ ölçülmez (yalnız adım sayıları). */
  async funnel() { const f = ((await this.store.kvGet('np:funnel')) as { started: number; done: Record<string, number> } | undefined) || { started: 0, done: {} }; const cfg = await this.cfg(); return { started: f.started, steps: Array.from({ length: cfg.matches }, (_, i) => ({ match: i + 1, completed: f.done[i + 1] || 0, rate: f.started ? Math.round(((f.done[i + 1] || 0) / f.started) * 1000) / 10 : null })), note: 'Terk nedenleri ölçülmez; yalnız anonim adım sayıları.' }; }
}
