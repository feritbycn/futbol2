// V4.3.11: klan başarı oranı, son 7 gün (168 saat) üye aktifliği ve yapay zekâ klan üye dağılımı.
// Tüm değerler sunucu kayıtlarından hesaplanır: savaş özetleri (warsum:*), üye etkinlik defteri (act:u:*) ve simülasyon üyelik kayıtları (simmem:*).
// Gerçek insan etkinliği ile simülasyon etkinliği AYRI tutulur; simülasyon klanın aktifliği "simülasyon" olarak işaretlenir.
import { hashString, weekKey } from '@fi/shared';
import type { Store } from './store';
import type { WarLog } from './warLog';

export type ActKind = 'match' | 'train' | 'war' | 'task' | 'donate';
export const ACT_KINDS: ActKind[] = ['match', 'train', 'war', 'task', 'donate'];
export interface Bucket { pct: number; min: number; max: number }
export interface StatCfg { version: number; hours: number; kinds: ActKind[]; limits: { veryActive: number; active: number; mid: number }; dist: Bucket[]; cap: number }
export const STAT_DEFAULTS: StatCfg = { version: 1, hours: 168, kinds: [...ACT_KINDS], limits: { veryActive: 80, active: 50, mid: 20 }, cap: 20, dist: [{ pct: 20, min: 20, max: 20 }, { pct: 35, min: 15, max: 19 }, { pct: 25, min: 10, max: 14 }, { pct: 15, min: 5, max: 9 }, { pct: 5, min: 1, max: 4 }] };
export type Level = { key: 'veryActive' | 'active' | 'mid' | 'low'; label: string; color: string };
export const levelOf = (pct: number, l: StatCfg['limits']): Level => (pct >= l.veryActive ? { key: 'veryActive', label: 'Çok Aktif', color: '#34d27b' } : pct >= l.active ? { key: 'active', label: 'Aktif', color: '#4da3ff' } : pct >= l.mid ? { key: 'mid', label: 'Orta', color: '#ff9d3c' } : { key: 'low', label: 'Düşük', color: '#8b97a8' });
const HOUR = 3_600_000, DAY = 86_400_000;
const pctOf = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : 0);
export interface WinStat { played: number; wins: number; draws?: number; losses?: number; pct: number | null }
export interface ClanStat { clanKey: string; sim: boolean; success: { all: WinStat; week: WinStat }; activity: { pct: number; active: number; total: number; hours: number; level: Level; simulated: boolean; real: { active: number; total: number }; sim: { active: number; total: number }; at: number }; wars: number; wins: number }

export class ClanStats {
  audit?: (e: any) => void; private chain: Promise<unknown> = Promise.resolve();
  constructor(private store: Store, private log: WarLog, private getClan: (id: number) => Promise<{ members: Record<string, any> } | undefined>, private now: () => number = Date.now) {}
  private lock<T>(fn: () => Promise<T>): Promise<T> { const r = this.chain.then(fn, fn); this.chain = r.catch(() => undefined); return r; }
  async cfg(): Promise<StatCfg> { const c = ((await this.store.kvGet('cstat:cfg')) as Partial<StatCfg>) || {}; return { ...STAT_DEFAULTS, ...c, limits: { ...STAT_DEFAULTS.limits, ...(c.limits || {}) }, dist: c.dist?.length ? c.dist : STAT_DEFAULTS.dist }; }
  async setCfg(p: any, by: string): Promise<{ ok: true; cfg: StatCfg } | { ok: false; err: string }> {
    if (String(p?.reason || '').trim().length < 3) return { ok: false, err: 'reason_required' }; const b = await this.cfg(); const n: StatCfg = { ...b, limits: { ...b.limits }, dist: b.dist.map((x) => ({ ...x })) }; const integer = (v: any, lo: number, hi: number) => Number.isInteger(v) && v >= lo && v <= hi;
    if (p.hours !== undefined) { if (!integer(p.hours, 1, 720)) return { ok: false, err: 'invalid:hours' }; n.hours = p.hours; }
    if (p.cap !== undefined) { if (!integer(p.cap, 5, 50)) return { ok: false, err: 'invalid:cap' }; n.cap = p.cap; }
    if (p.kinds !== undefined) { if (!Array.isArray(p.kinds) || !p.kinds.length || p.kinds.some((k: any) => !ACT_KINDS.includes(k))) return { ok: false, err: 'invalid:kinds' }; n.kinds = [...new Set<ActKind>(p.kinds)]; }
    if (p.limits !== undefined) { const l = { ...n.limits, ...p.limits }; if (![l.veryActive, l.active, l.mid].every((v) => integer(v, 1, 100)) || !(l.mid < l.active && l.active < l.veryActive)) return { ok: false, err: 'invalid:limits' }; n.limits = l; }
    if (p.dist !== undefined) { const d = p.dist; if (!Array.isArray(d) || d.length < 1 || d.length > 8) return { ok: false, err: 'invalid:dist' }; for (const x of d) if (!integer(x?.pct, 0, 100) || !integer(x?.min, 0, n.cap) || !integer(x?.max, 0, n.cap) || x.min > x.max) return { ok: false, err: 'invalid:dist' }; if (d.reduce((a: number, x: any) => a + x.pct, 0) !== 100) return { ok: false, err: 'dist_sum' }; n.dist = d.map((x: any) => ({ pct: x.pct, min: x.min, max: x.max })); }
    if (p.dist === undefined && n.dist.some((x) => x.max > n.cap)) return { ok: false, err: 'invalid:cap' };
    n.version = b.version + 1; await this.store.kvPut('cstat:cfg', n); this.audit?.({ method: 'GAME', path: 'clanstats.cfg', admin: by, before: b, after: n, reason: String(p.reason).slice(0, 200), status: 200 }); return { ok: true, cfg: n };
  }
  // ---- üye etkinlik defteri (yalnız sunucu olaylarından yazılır)
  async mark(uid: number, kind: ActKind, at = this.now()) { if (!(uid > 0) || !ACT_KINDS.includes(kind)) return; await this.store.kvUpdate<Record<string, number>>(`act:u:${uid}`, (c) => ({ ...(c || {}), [kind]: Math.max(at, c?.[kind] || 0) })); }
  /** Bulut kaydı sunucuya geldiğinde: maç/antrenman sayaçları ARTMIŞSA etkinlik sayılır (yalnızca oyuna giriş etkinlik değildir). */
  async fromSave(uid: number, data: string) {
    let st: any; try { const j = JSON.parse(data); st = j?.stats ?? j?.save?.stats; } catch { return; } if (!st) return;
    const played = Number(st.played) || 0, trained = Number(st.trained) || 0; const key = `act:ctr:${uid}`; const prev = (await this.store.kvGet(key)) as { p: number; t: number } | undefined; await this.store.kvPut(key, { p: played, t: trained });
    if (!prev) return; if (played > prev.p) await this.mark(uid, 'match'); if (trained > prev.t) await this.mark(uid, 'train');
  }
  // ---- başarı oranı (tamamlanan savaşlar: galibiyet / toplam x 100)
  async success(clanId: number): Promise<{ all: WinStat; week: WinStat }> {
    const sums = await this.log.sums(clanId); const wk = weekKey(this.now()); const ws = (l: typeof sums): WinStat => { const wins = l.filter((s) => s.r === 'W').length; const draws = l.filter((s) => s.r === 'D').length; return { played: l.length, wins, draws, losses: l.length - wins - draws, pct: l.length ? Math.round((wins / l.length) * 100) : null }; };
    return { all: ws(sums), week: ws(sums.filter((s) => s.wk === wk)) };
  }
  // ---- yapay zekâ klan üyelik kayıtları (dağılım)
  async ensureSim(sids: string[]): Promise<void> {
    return this.lock(async () => {
      const c = await this.cfg(); const list = [...new Set(sids)].sort((a, b) => Number(a.replace(/\D/g, '')) - Number(b.replace(/\D/g, ''))); const N = list.length; if (!N) return; const recs = new Map<string, { b: number; n: number }>(); for (const s of list) { const r = (await this.store.kvGet(`simmem:${s}`)) as { b: number; n: number } | undefined; if (r) recs.set(s, r); }
      const counts = c.dist.map(() => 0); for (const r of recs.values()) if (counts[r.b] !== undefined) counts[r.b]++;
      for (const s of list) { if (recs.has(s)) continue; let best = 0, bd = -1e9; c.dist.forEach((d, i) => { const def = Math.round((d.pct / 100) * N) - counts[i]; const tie = (hashString(`sm:${s}:${i}`) % 1000) / 1000; if (def + tie * 0.5 > bd) { bd = def + tie * 0.5; best = i; } });
        const d = c.dist[best]; const n = d.min + (d.max > d.min ? hashString(`sn:${s}`) % (d.max - d.min + 1) : 0); const rec = { b: best, n, at: this.now() }; await this.store.kvPutIfAbsent(`simmem:${s}`, rec); recs.set(s, rec); counts[best]++; }
    });
  }
  async simMem(sid: string): Promise<{ n: number; cap: number }> { const c = await this.cfg(); const r = (await this.store.kvGet(`simmem:${sid}`)) as { n: number } | undefined; return { n: Math.min(c.cap, r?.n ?? 10), cap: c.cap }; }
  /** Dağılımı yeniden uygular (yönetici): yalnız simülasyon üyelik kayıtları silinip yeniden atanır; gerçek üyelikler dokunulmaz. */
  async redistribute(sids: string[], by: string, reason: string) { if (String(reason || '').trim().length < 3) return { ok: false as const, err: 'reason_required' }; for (const s of sids) await this.store.kvDel(`simmem:${s}`); await this.ensureSim(sids); this.audit?.({ method: 'GAME', path: 'clanstats.redistribute', admin: by, after: { clans: sids.length }, reason: String(reason).slice(0, 200), status: 200 }); return { ok: true as const, count: sids.length }; }
  // ---- aktiflik (saatlik önbellek)
  async activityReal(clanId: number, c: StatCfg) {
    const clan = await this.getClan(clanId); const ids = Object.keys(clan?.members || {}).map(Number).filter((x) => x > 0); const since = this.now() - c.hours * HOUR; let active = 0;
    for (const id of ids) { const a = ((await this.store.kvGet(`act:u:${id}`)) as Record<string, number>) || {}; if (c.kinds.some((k) => (a[k] || 0) >= since)) active++; } return { active, total: ids.length };
  }
  async activitySim(sid: string, c: StatCfg) { const m = await this.simMem(sid); const day = Math.floor(this.now() / DAY); const base = 0.12 + (hashString(`sa:${sid}`) % 86) / 100; const jit = ((hashString(`sj:${sid}:${day}`) % 13) - 6) / 100; return { active: Math.max(0, Math.min(m.n, Math.round(m.n * Math.max(0, Math.min(1, base + jit))))), total: m.n }; }
  async forClan(key: { id?: number; sid?: string }): Promise<ClanStat> {
    const c = await this.cfg(); const sim = !!key.sid; const ck = sim ? key.sid! : String(key.id); const h = Math.floor(this.now() / HOUR); const cacheKey = `cstat:act:${ck}:${c.version}`; const hit = (await this.store.kvGet(cacheKey)) as { h: number; v: ClanStat['activity'] } | undefined; let act = hit && hit.h === h ? hit.v : undefined;
    if (!act) { const real = sim ? { active: 0, total: 0 } : await this.activityReal(key.id!, c); const sm = sim ? await this.activitySim(key.sid!, c) : { active: 0, total: 0 }; const active = real.active + sm.active, total = real.total + sm.total; const pct = pctOf(active, total); act = { pct, active, total, hours: c.hours, level: levelOf(pct, c.limits), simulated: sim, real, sim: sm, at: this.now() }; await this.store.kvPut(cacheKey, { h, v: act }); }
    const sid = sim ? Number(key.sid!.replace(/\D/g, '')) : 0; const success = await this.success(sim ? -sid : key.id!); return { clanKey: ck, sim, success, activity: act, wars: success.all.played, wins: success.all.wins };
  }
}
