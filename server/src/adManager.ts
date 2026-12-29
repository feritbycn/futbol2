// V4.3.244 — Merkezi reklam yönetimi (V4.3.243 "reklam arası"nın genişletilmiş hâli; ikinci bir reklam sistemi değildir).
// Her özellik: ads (reklamlı) · free (reklamsız, günlük ücretsiz hak) · off (kapalı) · sched (plana bağlı). Haklar mevcut servislerin AYNI günlük sayaçlarından düşer → mod değiştirerek fazladan ödül alınamaz.
// Ücretsiz kullanım hiçbir yerde reklam tamamlaması (SSV/commit) olarak yazılmaz. Zamanlama sunucu saatindedir ve veritabanında durur; uygulama güncellemesi gerekmez.
import express from 'express';
import type { Store } from './store';

export type AdMode = 'ads' | 'free' | 'off'; export type AdSetMode = AdMode | 'sched';
export const AD_FEATURES = ['adpack', 'rental', 'gold', 'diamond', 'training', 'scout', 'clanDon', 'penalty', 'health', 'fitness', 'morale', 'stadium', 'analysis', 'time', 'vd', 'club', 'inter'] as const;
export type AdFeature = (typeof AD_FEATURES)[number];
export const AD_NAMES: Record<AdFeature, string> = { adpack: 'Reklamlı futbolcu paketi', rental: 'Reklamlı futbolcu kiralama', gold: 'Altın kazanma', diamond: 'Elmas kazanma', training: 'Antrenman hızlandırma', scout: 'Gözlemci hızlandırma', clanDon: 'Klan reklam bağışı', penalty: 'Ceza azaltma', health: 'Sakatlık tedavisi', fitness: 'Enerji (kondisyon)', morale: 'Moral', stadium: 'Stadyum inşaatı hızlandırma', analysis: 'Analiz ve takım desteği', time: 'Maç bekleme süresini azaltma', vd: 'Sözlü anlaşma riskini azaltma', club: 'Kulüp destekleri (etkinlik, inşaat, mağaza, sponsor)', inter: 'Zorunlu (geçiş) reklamı' };
export interface AdPlan { suspendedAt: number; endsAt: number; extraH: number; activateAt: number; auto: boolean; before: 'free' | 'off'; after: AdMode; doneAt?: number; verified?: { at: number; by: string; how: 'admin' | 'ssv' | 'probe' } | null; warnedAt?: number; cancelled?: boolean }
export interface AdMgrCfg { v: number; modes: Record<AdFeature, AdSetMode>; free: Partial<Record<AdFeature, number>>; plan: AdPlan; by?: string; at?: number }
/** Özelliğin mevcut servisteki günlük hakkı ve ödül miktarı (tek kaynak o servistir). */
export interface AdLimit { limit: number; max: number; reward?: number; rewardMax?: number; unit?: string }
export interface AdBinding { get(): Promise<AdLimit>; set?(p: { limit?: number; reward?: number }, by: string, reason: string): Promise<{ error?: string } | void> }
export interface AdDefault { endsAt: number; extraH: number; before: 'free' | 'off' }
const H = 3600_000, YEAR = 366 * 24 * H, PROBE_NEED = 3, PROBE_WIN = 48 * H;
const all = (m: AdSetMode) => Object.fromEntries(AD_FEATURES.map((k) => [k, m])) as Record<AdFeature, AdSetMode>;
const isF = (k: unknown): k is AdFeature => (AD_FEATURES as readonly unknown[]).includes(k);

export class AdManager {
  bind: Partial<Record<AdFeature, AdBinding>> = {}; audit?: (e: any) => void; alert?: (text: string) => Promise<unknown>;
  private chain: Promise<unknown> = Promise.resolve();
  constructor(private store: Store, private now: () => number = Date.now, private def?: AdDefault) {}
  private lock<T>(f: () => Promise<T>): Promise<T> { const r = this.chain.then(f, f); this.chain = r.catch(() => undefined); return r; }
  private base(): AdMgrCfg { const d = this.def; return { v: 0, modes: { ...all(d ? 'sched' : 'ads'), gold: 'off' /* yeni gelir kaynağı: yönetici açana kadar kapalı */ }, free: {}, plan: { suspendedAt: 0, endsAt: d?.endsAt || 0, extraH: d?.extraH ?? 24, activateAt: d ? d.endsAt + d.extraH * H : 0, auto: !!d, before: d?.before || 'off', after: 'ads', verified: null } }; }
  async cfg(): Promise<AdMgrCfg> {
    const b = this.base(); const c = (await this.store.kvGet('ads:mgr')) as AdMgrCfg | undefined; if (c) return { ...b, ...c, modes: { ...b.modes, ...c.modes }, free: c.free || {}, plan: { ...b.plan, ...c.plan } };
    const old = (await this.store.kvGet('ads:pause')) as { until: number } | undefined; /* V4.3.243'te yönetici tarih girdiyse o korunur */ if (old && Number.isFinite(old.until)) { if (!old.until) b.modes = { ...all('ads'), gold: 'off' }; else { b.plan = { ...b.plan, endsAt: old.until, extraH: 0, activateAt: old.until, auto: true }; } } return b;
  }
  private eff(c: AdMgrCfg, k: AdFeature): AdMode { const m = c.modes[k]; const r = m !== 'sched' ? m : c.plan.doneAt && !c.plan.cancelled ? c.plan.after : c.plan.before; return k === 'inter' && r === 'free' ? 'off' : r; }
  async mode(k: AdFeature): Promise<AdMode> { return this.eff(await this.cfg(), k); }
  async limitOf(k: AdFeature): Promise<number> { return (await this.bind[k]?.get())?.limit ?? 0; }
  /** Ücretsiz modda günlük hak: yönetici girmediyse reklam hakkı kadar; reklam hakkını aşamaz. */
  async freeLimit(k: AdFeature, c?: AdMgrCfg): Promise<number> { const x = c || (await this.cfg()); const l = await this.limitOf(k); return Math.min(l, x.free[k] ?? l); }
  waiting(c: AdMgrCfg) { return !c.plan.doneAt && !c.plan.cancelled && Object.values(c.modes).includes('sched'); }
  /** İstemci durumu. paused/until: V4.3.243 istemcileri için (hiç reklamlı özellik yoksa). */
  async state() {
    const c = await this.cfg(); const t = this.now(); const modes = {} as Record<AdFeature, AdMode>, free: Partial<Record<AdFeature, number>> = {}; for (const k of AD_FEATURES) { modes[k] = this.eff(c, k); if (modes[k] === 'free') free[k] = await this.freeLimit(k, c); }
    const w = this.waiting(c); const due = w && c.plan.auto && c.plan.after === 'ads' ? c.plan.activateAt : 0; const paused = !AD_FEATURES.some((k) => modes[k] === 'ads'); const earn: Record<string, { n: number; left: number }> = {};
    for (const k of ['gold', 'diamond'] as const) if (modes[k] !== 'off') { const b = await this.bind[k]?.get(); if (b) earn[k] = { n: b.reward || 0, left: modes[k] === 'free' ? free[k]! : b.limit }; }
    return { paused, until: paused ? (due > t ? due : t + 24 * H) : 0, modes, free, earn, sched: AD_FEATURES.filter((k) => c.modes[k] === 'sched' && w), back: due > t ? due : 0, probe: !!(w && c.plan.auto && c.plan.activateAt && t >= c.plan.activateAt && !c.plan.verified), serverNow: t };
  }
  /** Yönetici görünümü. */
  async view() { const c = await this.cfg(); const t = this.now(); const rows = []; for (const k of AD_FEATURES) { const b = await this.bind[k]?.get(); rows.push({ k, name: AD_NAMES[k], mode: c.modes[k], effective: this.eff(c, k), limit: b?.limit ?? null, limitMax: b?.max ?? null, reward: b?.reward ?? null, rewardMax: b?.rewardMax ?? null, unit: b?.unit || '', free: k === 'inter' || k === 'club' ? null : await this.freeLimit(k, c) }); }
    const pr = await this.probes(); return { rows, plan: { ...c.plan, waiting: this.waiting(c), leftMs: Math.max(0, c.plan.activateAt - t) }, probe: { ok: pr.ok, fail: pr.fail, need: PROBE_NEED }, by: c.by, at: c.at, serverNow: t }; }
  /** Yönetici kaydı. Yalnız gönderilen alanlar değişir; gerekçe zorunludur; hak/ödül değişikliği ilgili servisin kendi doğrulamasından geçer. */
  async save(b: any, by: string): Promise<{ ok: true } | { error: string; k?: string }> {
    const reason = String(b?.reason ?? '').trim().slice(0, 200); if (reason.length < 3) return { error: 'reason_required' };
    return this.lock(async () => {
      const c = await this.cfg(); const before = JSON.parse(JSON.stringify(c)); const t = this.now(); const n: AdMgrCfg = JSON.parse(JSON.stringify(c)); const okM = (m: unknown): m is AdSetMode => ['ads', 'free', 'off', 'sched'].includes(m as string);
      if (b.all !== undefined) { if (!okM(b.all)) return { error: 'invalid_mode' }; n.modes = all(b.all); if (b.all === 'free') n.modes.inter = 'off'; }
      const sets: [AdFeature, { limit?: number; reward?: number }][] = [];
      for (const [k, r] of Object.entries((b.rows || {}) as Record<string, any>)) { if (!isF(k)) return { error: 'invalid_feature', k }; if (r.mode !== undefined) { if (!okM(r.mode) || (k === 'inter' && r.mode === 'free')) return { error: 'invalid_mode', k }; n.modes[k] = r.mode; }
        const cur = await this.bind[k]?.get(); const p: { limit?: number; reward?: number } = {}; const int = (v: any, max: number) => Number.isInteger(v) && v >= 0 && v <= max;
        if (r.limit !== undefined && cur && r.limit !== cur.limit) { if (!int(r.limit, cur.max)) return { error: 'invalid_limit', k }; p.limit = r.limit; } if (r.reward !== undefined && cur?.reward !== undefined && r.reward !== cur.reward) { if (!int(r.reward, cur.rewardMax || 1e6)) return { error: 'invalid_reward', k }; p.reward = r.reward; }
        const lim = p.limit ?? cur?.limit ?? 0; if (r.free !== undefined && k !== 'inter') { if (!int(r.free, lim)) return { error: 'free_over_limit', k }; n.free[k] = r.free; } if (Object.keys(p).length) sets.push([k, p]); }
      if (b.plan) { const p = b.plan, q = n.plan; const ts = (v: any) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v < t + 5 * YEAR;
        for (const k of ['suspendedAt', 'endsAt'] as const) if (p[k] !== undefined) { if (!ts(p[k])) return { error: 'invalid_date' }; q[k] = p[k]; } if (p.extraH !== undefined) { if (!Number.isInteger(p.extraH) || p.extraH < 0 || p.extraH > 720) return { error: 'invalid_extra' }; q.extraH = p.extraH; }
        if (q.suspendedAt && q.endsAt && q.endsAt < q.suspendedAt) return { error: 'invalid_date' };
        const act = p.activateAt !== undefined ? p.activateAt : p.endsAt !== undefined || p.extraH !== undefined ? q.endsAt + q.extraH * H : q.activateAt; if (!ts(act) || act > t + YEAR) return { error: 'invalid_date' };
        if (p.auto !== undefined) q.auto = !!p.auto; if (p.before !== undefined) { if (!['free', 'off'].includes(p.before)) return { error: 'invalid_mode' }; q.before = p.before; } if (p.after !== undefined) { if (!['ads', 'free', 'off'].includes(p.after)) return { error: 'invalid_mode' }; q.after = p.after; }
        if (act !== before.plan.activateAt) { q.activateAt = act; delete q.doneAt; q.verified = null; delete q.warnedAt; q.cancelled = false; await this.store.kvDel('ads:probe'); } }
      for (const [k, p] of sets) { const r = await this.bind[k]!.set?.(p, by, reason); if (r && r.error) return { error: r.error, k }; }
      n.v = c.v + 1; n.by = by; n.at = t; await this.store.kvPut('ads:mgr', n); this.audit?.({ method: 'GAME', path: 'ads.mgr.save', admin: by, before: { modes: before.modes, free: before.free, plan: before.plan }, after: { modes: n.modes, free: n.free, plan: n.plan, limits: Object.fromEntries(sets) }, reason, status: 200 }); return { ok: true as const };
    });
  }
  /** verify: yönetici hesabın açıldığını AdMob'da gördü · activate: planı şimdi uygula · cancel: planı iptal et (mevcut mod korunur). */
  async act(a: unknown, by: string, reason: unknown): Promise<{ ok: true } | { error: string }> {
    const rs = String(reason ?? '').trim(); if (rs.length < 3) return { error: 'reason_required' }; if (!['verify', 'activate', 'cancel'].includes(a as string)) return { error: 'invalid' };
    await this.lock(async () => { const c = await this.cfg(); const t = this.now(); if (a === 'cancel') { c.plan.cancelled = true; c.plan.auto = false; } else { c.plan.verified = { at: t, by, how: 'admin' }; if (a === 'activate') { c.plan.doneAt = t; c.plan.cancelled = false; } } c.v++; c.by = by; c.at = t; await this.store.kvPut('ads:mgr', c); this.audit?.({ method: 'GAME', path: `ads.mgr.${a}`, admin: by, after: c.plan, reason: rs.slice(0, 200), status: 200 }); });
    await this.tick(); return { ok: true };
  }
  /** Dakikada bir ve açılışta. Tarih geldiyse: hesap doğrulanmışsa geçiş yapılır; doğrulanmamışsa mod KORUNUR ve yöneticiye (günde bir) bildirilir. */
  async tick(): Promise<'none' | 'activated' | 'warned'> {
    return this.lock(async () => { const c = await this.cfg(); const t = this.now(); const p = c.plan; if (!this.waiting(c) || !p.activateAt || t < p.activateAt) return 'none' as const;
      if (p.auto && (p.verified || p.after !== 'ads')) { p.doneAt = t; c.v++; await this.store.kvPut('ads:mgr', c); this.audit?.({ method: 'GAME', path: 'ads.mgr.auto', admin: 'sistem', after: p, reason: 'Zamanlanmış aktivasyon', status: 200 }); await this.alert?.(`Reklamlar otomatik olarak yeni moda geçti (${p.after === 'ads' ? 'reklamlı' : p.after === 'free' ? 'ücretsiz' : 'kapalı'}).`); return 'activated' as const; }
      if (p.warnedAt && t - p.warnedAt < 24 * H) return 'none' as const; p.warnedAt = t; await this.store.kvPut('ads:mgr', c); await this.alert?.(p.auto ? 'Planlanan reklam aktivasyon zamanı geldi ama reklam hesabının açık olduğu doğrulanamadı. Mevcut mod korunuyor; Reklam Yönetimi sayfasından doğrulayabilirsin.' : 'Planlanan reklam aktivasyon zamanı geldi. Otomatik aktivasyon kapalı; Reklam Yönetimi sayfasından elle geçebilirsin.'); return 'warned' as const; });
  }
  private async setVerified(how: 'ssv' | 'probe') { await this.lock(async () => { const c = await this.cfg(); if (!this.waiting(c) || c.plan.verified) return; c.plan.verified = { at: this.now(), by: 'sistem', how }; await this.store.kvPut('ads:mgr', c); this.audit?.({ method: 'GAME', path: 'ads.mgr.verified', admin: 'sistem', after: c.plan.verified, status: 200 }); }); await this.tick(); }
  /** Google imzalı gerçek reklam bildirimi askı bitişinden sonra geldiyse hesap kesin açıktır. */
  async sawSsv() { const c = await this.cfg(); if (this.waiting(c) && !c.plan.verified && c.plan.endsAt && this.now() >= c.plan.endsAt) await this.setVerified('ssv'); }
  private async probes() { const d = ((await this.store.kvGet('ads:probe')) as Record<string, { at: number; ok: boolean }> | undefined) || {}; const t = this.now(); const l = Object.values(d).filter((x) => t - x.at < PROBE_WIN); return { ok: l.filter((x) => x.ok).length, fail: l.filter((x) => !x.ok).length }; }
  /** Plan zamanı geldikten sonra uygulamalar arka planda reklam YÜKLEMEYİ dener (göstermez). Farklı 3 oyuncuda gerçek reklam yüklenirse hesap açık sayılır. */
  async probe(uid: number, ok: boolean) { if (!(await this.state()).probe) return { ok: false }; await this.store.kvUpdate<Record<string, any>>('ads:probe', (d) => { const x = { ...(d || {}) }; const ks = Object.keys(x); if (ks.length > 500) delete x[ks[0]]; x[uid] = { at: this.now(), ok }; return x; }); if ((await this.probes()).ok >= PROBE_NEED) await this.setVerified('probe'); return { ok: true }; }
}

type FreeFn = (uid: number, body: any, limit: number) => Promise<any>;
/** Reklam başlatan uçlar ve eski istemcilerin tanıdığı "kapalı" kodları. Reklam uçlarından ÖNCE kaydedilmelidir. */
export function registerAdManager(app: express.Express, svc: AdManager, auth: express.RequestHandler, admin: express.RequestHandler, freeOf: (k: AdFeature) => FreeFn | undefined) {
  const starts: [string, string, (q: express.Request) => AdFeature | undefined][] = [['/api/disc/ad/start', 'ads_disabled', (q) => { const c = q.body?.cat === 'clan' ? 'clanDon' : q.body?.cat; return isF(c) ? c : undefined; }], ['/api/adpack/start', 'disabled', () => 'adpack'], ['/api/clan/don/ad/start', 'ads_disabled', () => 'clanDon'], ['/api/ads/start', 'ads_disabled', () => 'clanDon'], ['/api/vd/deal/:id/ad/start', 'ads_off', () => 'vd']];
  for (const [p, code, f] of starts) app.post(p, async (q, r, next) => { const k = f(q); const m = k ? await svc.mode(k) : (await svc.state()).paused ? 'off' : 'ads'; if (m === 'ads') return next(); const s = await svc.state(); r.status(409).json({ ok: false, error: code, err: code, paused: true, mode: m, until: s.back }); });
  const st: express.RequestHandler = async (_q, r) => { r.setHeader('Cache-Control', 'no-store'); r.json(await svc.state()); }; app.get('/api/ads/pause', st); app.get('/api/ads/modes', st);
  app.post('/api/ads/probe', auth, async (q, r) => r.json(await svc.probe((q as any).user.id, q.body?.ok === true)));
  /** Ücretsiz mod: reklam gösterilmez, reklam kaydı oluşmaz; hak sunucuda düşer. */
  app.post('/api/ads/free', auth, async (q, r) => { const k = q.body?.f; if (!isF(k)) return r.status(400).json({ error: 'invalid' }); const m = await svc.mode(k); if (m !== 'free') return r.status(409).json({ error: m === 'ads' ? 'mode_changed' : 'ads_paused', mode: m }); const fn = freeOf(k); if (!fn) return r.status(400).json({ error: 'invalid' }); const o = await fn((q as any).user.id, q.body, await svc.freeLimit(k)); r.status(o?.error || o?.ok === false ? 409 : 200).json(o?.ok === false ? { error: o.err || o.error, ...o } : o); });
  app.get('/admin/ads-mgr', admin, async (_q, r) => r.json(await svc.view()));
  const who = (q: express.Request) => String((q as any).admin?.name || 'admin');
  app.put('/admin/ads-mgr', admin, async (q, r) => { const o = await svc.save(q.body || {}, who(q)); r.status('error' in o ? 400 : 200).json(o); });
  app.post('/admin/ads-mgr/act', admin, async (q, r) => { const o = await svc.act(q.body?.action, who(q), q.body?.reason); r.status('error' in o ? 400 : 200).json(o); });
}
