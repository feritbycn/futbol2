// V4.0.9 Aşama 63: simülasyon (AI) rakipler. GERÇEK hesap DEĞİLDİR: ayrı veri türü (isSimulation), ayrı anahtar uzayı (airv:*).
// Ödül/altın/elmas/ekonomi/transfer/klan savaşı/sponsor/aktif kullanıcı istatistiği/önceki hafta etkisi YOK. Gerçek sıra ve ödül sırası yalnız gerçek oyunculardan hesaplanır.
import { AI_DEFAULTS, AI_LOGOS, AI_PROFILES, aiScore, effectiveCount, validateAi, hashString, type AiCfg, type AiProfile } from '@fi/shared';
import type { Store } from './store';
export interface Rival { sid: string; n: number; name: string; club?: string; tag?: string; logo: string; level: number; profile: AiProfile; seed: string; desc?: string; off?: boolean; manual?: boolean; since: number }
export interface Group { wk: number; at: number; effective: number; realActive: number; rivals: Rival[] }
export type AiScope = 'user' | 'clan';
const DAY = 86_400_000, WEEK = 7 * DAY, IST = 3 * 3_600_000;
export const weekOf = (t: number) => Math.floor((Math.floor((t + IST) / DAY) + 3) / 7);
export const weekStartMs = (wk: number) => (wk * 7 - 3) * DAY - IST;
const pick = <T,>(a: T[], h: number) => a[h % a.length];
export interface AiCtx { realActive(scope: AiScope, wk: number): Promise<number>; realNames(): Promise<{ clubs: Set<string>; names: Set<string>; clans: Set<string> }>; counts(): Promise<{ registered: number; dau: number; wau: number; realRanked: number; realClans: number }> }
export class AiRivals {
  /** Aşama 96: klan puanı YALNIZ tamamlanan savaşlardan gelir (sahte/zamana bağlı artış yok). hasHistory: savaş geçmişi olan klan haftalık yenilemede silinmez. converted: gerçek klana dönüşenler listelenmez (çift satır olmaz). */
  clanSrc?: { score(n: number, wk: number): Promise<{ score: number; sub: number }>; hasHistory(n: number): Promise<boolean>; converted(): Promise<Set<number>> };
  ctx?: AiCtx; audit?: (e: any) => void; private q: Promise<unknown> = Promise.resolve();
  constructor(private store: Store, private now: () => number = Date.now) {}
  private lock<T>(f: () => Promise<T>): Promise<T> { const r = this.q.then(f, f); this.q = r.catch(() => undefined); return r; }
  async cfg(): Promise<AiCfg> { const c = ((await this.store.kvGet('airv:cfg')) as Partial<AiCfg> | undefined) || {}; return { ...AI_DEFAULTS, ...c, pools: { ...AI_DEFAULTS.pools, ...(c.pools || {}) }, scoreRanges: { ...AI_DEFAULTS.scoreRanges, ...(c.scoreRanges || {}) } } as AiCfg; }
  async setCfg(p: Partial<AiCfg> & { reason?: string }, by: string): Promise<{ ok: true; cfg: AiCfg } | { ok: false; err: string }> {
    if (!p.reason || String(p.reason).trim().length < 3) return { ok: false, err: 'reason_required' }; const { reason, ...rest } = p as any; const b = await this.cfg(); const n: AiCfg = { ...b, ...rest, pools: { ...b.pools, ...(rest.pools || {}) }, scoreRanges: { ...b.scoreRanges, ...(rest.scoreRanges || {}) } }; const bad = validateAi(n); if (bad.length) return { ok: false, err: 'invalid:' + bad.join(',') };
    n.version = b.version + 1; n.updatedAt = this.now(); n.by = by; await this.store.kvPut('airv:cfg', n); this.audit?.({ method: 'GAME', path: 'airivals.cfg', admin: by, before: { ...b, pools: undefined }, after: { ...n, pools: undefined }, reason: String(reason).trim().slice(0, 300) }); return { ok: true, cfg: n };
  }
  private gk = (scope: AiScope, wk: number) => `airv:g:${scope}:${wk}`;
  private async nextSeq(scope: AiScope, k: number): Promise<number> { let last = 0; await this.store.kvUpdate(`airv:seq:${scope}`, (c: number | undefined) => { last = (c || 0) + k; return last; }); return last - k + 1; }
  private mkInd(cfg: AiCfg, n: number, wk: number, used: { names: Set<string>; clubs: Set<string> }, logo: string): Rival {
    for (let tries = 0; tries < 60; tries++) { const h = hashString(`aind:${n}:${wk}:${tries}`); const style = h % 4; const f = pick(cfg.pools.first, h >>> 3), l = pick(cfg.pools.last, h >>> 7), t = pick(cfg.pools.tags, h >>> 5); const num = (h >>> 11) % 100;
      const name = style === 0 ? `${f}${l.slice(0, 1 + (h % 3))}${num > 9 ? num : ''}` : style === 1 ? `${t}${f}` : style === 2 ? `${f}${(1900 + (h >>> 9) % 124)}` : `${t}${num}${(h >>> 13) % 3 === 0 ? f.slice(0, 2) : ''}`;
      const pre = pick(cfg.pools.clubPre, h >>> 2), suf = pick(cfg.pools.clubSuf, h >>> 15); const club = `${pre} ${suf}`;
      if (used.names.has(name.toLowerCase()) || used.clubs.has(club.toLowerCase())) continue; used.names.add(name.toLowerCase()); used.clubs.add(club.toLowerCase());
      return { sid: `SIM-M-${String(n).padStart(4, '0')}`, n, name: name.slice(0, 20), club, logo, level: cfg.minLevel + (h >>> 4) % (cfg.maxLevel - cfg.minLevel + 1), profile: AI_PROFILES[(h >>> 6) % AI_PROFILES.length], seed: `${n}`, since: wk }; }
    const h = hashString(`aind:${n}:${wk}`); return { sid: `SIM-M-${String(n).padStart(4, '0')}`, n, name: `Menajer${n}`, club: `Spor ${n}`, logo, level: cfg.minLevel, profile: 'balanced', seed: `${n}`, since: wk + (h & 0) };
  }
  private mkClan(cfg: AiCfg, n: number, wk: number, used: { clans: Set<string> }, logo: string): Rival {
    for (let tries = 0; tries < 60; tries++) { const h = hashString(`aclan:${n}:${wk}:${tries}`); const name = `${pick(cfg.pools.clanA, h >>> 2)} ${pick(cfg.pools.clanB, h >>> 6)}`; if (used.clans.has(name.toLowerCase())) continue; used.clans.add(name.toLowerCase()); const letters = name.replace(/[^A-Za-zÇĞİÖŞÜçğıöşü]/g, '').toUpperCase(); const tag = (letters.slice(0, 1) + letters.charAt(1 + (h % 3)) + letters.charAt(3 + ((h >>> 3) % 4))).slice(0, 3);
      return { sid: `SIM-C-${String(n).padStart(3, '0')}`, n, name: name.slice(0, 24), tag, logo, level: 1 + (h >>> 4) % 12, profile: AI_PROFILES[(h >>> 6) % AI_PROFILES.length], seed: `c${n}`, desc: 'Simülasyon klanı', since: wk }; }
    return { sid: `SIM-C-${String(n).padStart(3, '0')}`, n, name: `Klan ${n}`, tag: 'SIM', logo, level: 1, profile: 'balanced', seed: `c${n}`, since: wk };
  }
  /** Mevcut haftanın grubu: yoksa ÖNCEKİ haftadan rotasyonla bir kez üretilir ve haftalık sabit kalır (açılışta rastgele değişmez). */
  async group(scope: AiScope, opts: { forceNew?: boolean } = {}): Promise<Group> {
    const wk = weekOf(this.now()); const key = this.gk(scope, wk);
    return this.lock(async () => {
      const ex = (await this.store.kvGet(key)) as Group | undefined; if (ex && !opts.forceNew) return ex;
      const cfg = await this.cfg(); const prev = (await this.store.kvGet(this.gk(scope, wk - 1))) as Group | undefined; const base = scope === 'user' ? cfg.individualCount : cfg.clanCount; const tiers = scope === 'user' ? cfg.indTiers : cfg.clanTiers;
      const realActive = this.ctx ? await this.ctx.realActive(scope, wk - 1).catch(() => 0) : 0; const eff = effectiveCount(base, tiers, realActive, cfg.autoReduce);
      let kept: Rival[] = []; const old = (ex?.rivals || prev?.rivals || []);
      if (!opts.forceNew && old.length) { const ok = old.filter((r) => !r.off); const manual = ok.filter((r) => r.manual); const auto = ok.filter((r) => !r.manual);
        const hist = new Set<string>(); if (scope === 'clan' && this.clanSrc) for (const r of auto) if (await this.clanSrc.hasHistory(r.n).catch(() => false)) hist.add(r.sid);
        if (!cfg.rotation) kept = [...manual, ...auto]; else if (hist.size) kept = [...manual, ...auto.filter((r) => hist.has(r.sid))]; else { const keepN = Math.round(auto.length * (100 - cfg.rotatePct) / 100); kept = [...manual, ...auto.slice().sort((a, b) => hashString(`rot:${a.sid}:${wk}`) - hashString(`rot:${b.sid}:${wk}`)).slice(0, keepN)]; } }
      else kept = (old.filter((r) => r.manual && !r.off));
      kept = kept.slice(0, Math.max(eff, kept.filter((r) => r.manual).length)).map((r) => ({ ...r }));
      const names = await this.ctx?.realNames().catch(() => undefined); const usedN = { names: new Set<string>([...(names?.names || [])].map((x) => x.toLowerCase())), clubs: new Set<string>([...(names?.clubs || [])].map((x) => x.toLowerCase())), clans: new Set<string>([...(names?.clans || [])].map((x) => x.toLowerCase())) };
      for (const r of kept) { usedN.names.add(r.name.toLowerCase()); if (r.club) usedN.clubs.add(r.club.toLowerCase()); usedN.clans.add(r.name.toLowerCase()); }
      const need = Math.max(0, eff - kept.length); const logos = AI_LOGOS.filter((l) => !cfg.disabledLogos.includes(l)); const pool = logos.length ? logos : AI_LOGOS;
      const start = need ? await this.nextSeq(scope, need) : 0; const fresh: Rival[] = []; const order = pool.slice().sort((a, b) => hashString(`lg:${a}:${wk}:${scope}`) - hashString(`lg:${b}:${wk}:${scope}`));
      for (let i = 0; i < need; i++) { const logo = order[(kept.length + i) % order.length]; fresh.push(scope === 'user' ? this.mkInd(cfg, start + i, wk, usedN, logo) : this.mkClan(cfg, start + i, wk, usedN, logo)); }
      const all = [...kept, ...fresh]; // aynı haftada tekrar eden logo: en çok sıralanan ilk 20'de benzersiz olsun diye logolar hedef puana göre sıralı dağıtılır
      const rr = cfg.scoreRanges; const tgt = (r: Rival) => aiScore(`${r.sid}:${wk}`, r.profile, rr[r.profile], 1); const byT = all.slice().sort((a, b) => tgt(b) - tgt(a)); byT.forEach((r, i) => { if (!r.manual) r.logo = order[i % order.length]; });
      const g: Group = { wk, at: this.now(), effective: eff, realActive, rivals: all }; await this.store.kvPut(key, g); this.audit?.({ method: 'GAME', path: 'airivals.week', admin: 'system', after: { scope, wk, count: all.length, kept: kept.length, effective: eff, realActive } }); return g;
    });
  }
  /** Sıralamada gösterilecek simülasyon satırları (kapalıysa boş). Puan: belirli işlev (tohum+hafta+ilerleme) — her açılışta aynı. */
  async rows(scope: AiScope): Promise<{ id: number; name: string; score: number; sub: number; tag?: string; lvl: number; logo: string; simId: string; club?: string; sim: true }[]> {
    const cfg = await this.cfg(); if (cfg.aiActive === false || (scope === 'user' ? !cfg.showIndividual : !cfg.showClan)) return []; const g = await this.group(scope); const t = this.now(); const frac = (t - weekStartMs(g.wk)) / WEEK;
    if (scope === 'clan' && this.clanSrc) return this.clanRows(g);
    return g.rivals.filter((r) => !r.off).map((r) => ({ id: -r.n - (scope === 'clan' ? 1_000_000 : 0), name: scope === 'clan' ? r.name : r.name, score: aiScore(`${r.sid}:${g.wk}`, r.profile, cfg.scoreRanges[r.profile], frac), sub: 0, tag: r.tag, lvl: r.level, logo: r.logo, simId: r.sid, club: r.club, sim: true as const }));
  }
  private async clanRows(g: Group) {
    const conv = await this.clanSrc!.converted(); const out = []; for (const r of g.rivals) { if (r.off || conv.has(r.n)) continue; const s = await this.clanSrc!.score(r.n, g.wk); out.push({ id: -r.n - 1_000_000, name: r.name, score: s.score, sub: s.sub, tag: r.tag, lvl: r.level, logo: r.logo, simId: r.sid, club: r.club, sim: true as const }); } return out;
  }
  /** Geçmiş haftanın yapay zekâ klan satırları (arşiv ve ödül kapanışı): o haftanın grubu + o haftanın savaş puanları. */
  async clanRowsAt(wk: number) { const c = await this.cfg(); if (c.aiActive === false || !c.showClan || !this.clanSrc) return []; const g = (await this.store.kvGet(this.gk('clan', wk))) as Group | undefined; return g ? this.clanRows(g) : []; }
  async list(scope: AiScope) { const g = await this.group(scope); if (scope === 'clan' && this.clanSrc) { const m = new Map((await this.clanRows(g)).map((r) => [r.simId, r.score])); return { wk: g.wk, effective: g.effective, realActive: g.realActive, rivals: g.rivals.map((r) => ({ ...r, score: m.get(r.sid) ?? 0 })) }; } const cfg = await this.cfg(); const frac = (this.now() - weekStartMs(g.wk)) / WEEK; return { wk: g.wk, effective: g.effective, realActive: g.realActive, rivals: g.rivals.map((r) => ({ ...r, score: aiScore(`${r.sid}:${g.wk}`, r.profile, cfg.scoreRanges[r.profile], frac) })) }; }
  async edit(scope: AiScope, sid: string, p: Partial<Pick<Rival, 'name' | 'club' | 'tag' | 'logo' | 'level' | 'profile' | 'desc' | 'off'>> & { reason?: string }, by: string): Promise<{ ok: true } | { ok: false; err: string }> {
    if (!p.reason || String(p.reason).trim().length < 3) return { ok: false, err: 'reason_required' }; const cfg = await this.cfg(); if (p.name !== undefined && (!String(p.name).trim() || String(p.name).length > 24)) return { ok: false, err: 'invalid:name' }; if (p.logo !== undefined && !AI_LOGOS.includes(p.logo)) return { ok: false, err: 'invalid:logo' }; if (p.profile !== undefined && !AI_PROFILES.includes(p.profile)) return { ok: false, err: 'invalid:profile' }; if (p.level !== undefined && !(Number.isInteger(p.level) && p.level >= 1 && p.level <= 100)) return { ok: false, err: 'invalid:level' }; void cfg;
    const g = await this.group(scope); return this.lock(async () => { const gg = ((await this.store.kvGet(this.gk(scope, g.wk))) as Group | undefined) || g; const r = gg.rivals.find((x) => x.sid === sid); if (!r) return { ok: false as const, err: 'not_found' }; const before = { ...r }; for (const k of ['name', 'club', 'tag', 'logo', 'level', 'profile', 'desc', 'off'] as const) if ((p as any)[k] !== undefined) (r as any)[k] = typeof (p as any)[k] === 'string' ? String((p as any)[k]).trim().slice(0, 40) : (p as any)[k]; r.manual = true; await this.store.kvPut(this.gk(scope, g.wk), gg); this.audit?.({ method: 'GAME', path: 'airivals.edit', admin: by, before, after: { ...r }, reason: String(p.reason).slice(0, 300) }); return { ok: true as const }; });
  }
  async create(scope: AiScope, p: { name: string; club?: string; tag?: string; logo?: string; level?: number; profile?: AiProfile; desc?: string; reason?: string }, by: string): Promise<{ ok: true; sid: string } | { ok: false; err: string }> {
    if (!p.reason || String(p.reason).trim().length < 3) return { ok: false, err: 'reason_required' }; if (!String(p.name || '').trim() || String(p.name).length > 24) return { ok: false, err: 'invalid:name' }; const g = await this.group(scope); const cfg = await this.cfg(); const n = await this.nextSeq(scope, 1);
    return this.lock(async () => { const gg = ((await this.store.kvGet(this.gk(scope, g.wk))) as Group | undefined) || g; if (gg.rivals.some((r) => r.name.toLowerCase() === p.name.trim().toLowerCase())) return { ok: false as const, err: 'duplicate_name' }; const r: Rival = { sid: scope === 'user' ? `SIM-M-${String(n).padStart(4, '0')}` : `SIM-C-${String(n).padStart(3, '0')}`, n, name: p.name.trim(), club: p.club?.trim().slice(0, 24), tag: p.tag?.trim().slice(0, 4), logo: p.logo && AI_LOGOS.includes(p.logo) ? p.logo : AI_LOGOS[n % 20], level: Math.max(1, Math.min(100, p.level || cfg.minLevel)), profile: p.profile && AI_PROFILES.includes(p.profile) ? p.profile : 'balanced', seed: `${n}`, desc: p.desc?.slice(0, 120), manual: true, since: gg.wk }; gg.rivals.push(r); await this.store.kvPut(this.gk(scope, g.wk), gg); this.audit?.({ method: 'GAME', path: 'airivals.create', admin: by, after: r, reason: String(p.reason).slice(0, 300) }); return { ok: true as const, sid: r.sid }; });
  }
  /** Yeni grup (yönetici): mevcut haftanın grubunu baştan üretir. Geçmiş haftalar DOKUNULMAZ. */
  async regenerate(scope: AiScope, by: string, reason: string): Promise<{ ok: true; count: number } | { ok: false; err: string }> { if (String(reason || '').trim().length < 3) return { ok: false, err: 'reason_required' }; const g = await this.group(scope, { forceNew: true }); this.audit?.({ method: 'GAME', path: 'airivals.regenerate', admin: by, after: { scope, count: g.rivals.length }, reason: String(reason).slice(0, 300) }); return { ok: true, count: g.rivals.length }; }
  async stats() { const c = (await this.ctx?.counts().catch(() => undefined)) || { registered: 0, dau: 0, wau: 0, realRanked: 0, realClans: 0 }; const ui = await this.group('user'), uc = await this.group('clan'); const cfg = await this.cfg(); return { ...c, aiIndividual: cfg.showIndividual ? ui.rivals.filter((r) => !r.off).length : 0, aiClans: cfg.showClan ? uc.rivals.filter((r) => !r.off).length : 0, effective: { user: ui.effective, clan: uc.effective } }; }
}
