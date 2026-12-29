// V4.0.6 Aşama 4 — Hediye kodu / promosyon kampanyaları. Sunucu otoritesi; mevcut community/purchases redeem akışlarına dokunmaz.
// Ekonomi istemcide tutulduğundan ödül "hak" (entitlement) olarak sunucuda atomik yazılır; istemci uygular ve claim eder (idempotent).
import { randomInt, randomBytes } from 'node:crypto';
import { PACK_TYPES } from '@fi/shared';
import type { Store } from './store';
type Err = { error: string };
export type RType = 'gold' | 'diamonds' | 'money' | 'xp' | 'pack';
export interface Reward { type: RType; amount?: number; pack?: string }
export interface PoolEntry { reward: Reward; weight: number }
export interface Campaign {
  id: string; version: number; name: string; note: string; title: string; code: string; status: 'draft' | 'active' | 'paused';
  startAt: number; endAt: number; totalLimit: number; perAccount: number;
  target: { uids?: number[]; minLevel?: number; maxLevel?: number; minAgeDays?: number; maxAgeDays?: number; clanOnly?: boolean; logic: 'and' | 'or' };
  mode: 'fixed' | 'random' | 'mixed'; fixed: Reward[]; pool: { picks: number; entries: PoolEntry[] };
  used: number; createdBy: number; createdAt: number; updatedAt: number; hist: { v: number; at: number; by: number; note: string }[];
}
export interface Ent { id: string; cid: string; ver: number; code: string; title: string; at: number; rewards: Reward[]; claimed: boolean; claimedAt?: number }
const MAXAMT: Record<RType, number> = { gold: 100000, diamonds: 10000, money: 1_000_000_000, xp: 100000, pack: 10 };
const norm = (c: string) => c.trim().toUpperCase().replace(/\s+/g, '');
export const CODE_RE = /^[A-Z0-9-]{4,24}$/;
export class Promo {
  private chain: Promise<unknown> = Promise.resolve();
  constructor(private store: Store, private now: () => number = Date.now, private rng: (n: number) => number = (n) => randomInt(n)) {}
  private lock<T>(f: () => Promise<T>): Promise<T> { const r = this.chain.then(f, f); this.chain = r.catch(() => undefined); return r; }
  statusOf(c: Campaign, t = this.now()): string { if (c.status === 'draft') return 'draft'; if (c.status === 'paused') return 'paused'; if (t < c.startAt) return 'not_started'; if (t >= c.endAt) return 'expired'; if (c.totalLimit > 0 && c.used >= c.totalLimit) return 'limit_full'; return 'active'; }
  genCode(len = 10): string { const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; const b = randomBytes(len); let s = ''; for (let i = 0; i < len; i++) s += A[b[i] % A.length]; return s; }
  private rewardOk(r: any): r is Reward { if (!r || !['gold', 'diamonds', 'money', 'xp', 'pack'].includes(r.type)) return false; if (r.type === 'pack') return PACK_TYPES.includes(r.pack) && Number.isInteger(r.amount ?? 1) && (r.amount ?? 1) >= 1 && (r.amount ?? 1) <= MAXAMT.pack; return Number.isInteger(r.amount) && r.amount >= 1 && r.amount <= MAXAMT[r.type as RType]; }
  private validate(b: any, now: number): Err | null {
    if (!b.name || String(b.name).length < 3 || String(b.name).length > 80) return { error: 'name' }; if (!b.title || String(b.title).length > 80) return { error: 'title' };
    if (!Number.isFinite(b.startAt) || !Number.isFinite(b.endAt) || b.endAt <= b.startAt) return { error: 'dates' };
    if (!Number.isInteger(b.totalLimit) || b.totalLimit < 0 || b.totalLimit > 10_000_000) return { error: 'total_limit' }; if (!Number.isInteger(b.perAccount) || b.perAccount < 1 || b.perAccount > 100) return { error: 'per_account' };
    if (!['fixed', 'random', 'mixed'].includes(b.mode)) return { error: 'mode' };
    const fx: any[] = b.fixed || [], pe: any[] = b.pool?.entries || [];
    if (b.mode !== 'random' && (!fx.length || !fx.every((r) => this.rewardOk(r)))) return { error: 'fixed_rewards' };
    if (b.mode !== 'fixed') { if (!pe.length || !pe.every((e) => this.rewardOk(e.reward) && Number.isFinite(e.weight) && e.weight > 0)) return { error: 'pool' }; const k = b.pool.picks; if (!Number.isInteger(k) || k < 1 || k > 5) return { error: 'picks' }; }
    if (b.mode === 'fixed' && pe.length) return { error: 'pool' };
    const t = b.target || {}; if (t.logic && !['and', 'or'].includes(t.logic)) return { error: 'logic' };
    if (t.minLevel != null && t.maxLevel != null && t.minLevel > t.maxLevel) return { error: 'level_range' };
    if (t.uids && (!Array.isArray(t.uids) || t.uids.length > 5000 || !t.uids.every(Number.isInteger))) return { error: 'uids' };
    void now; return null;
  }
  async create(by: number, b: any): Promise<{ ok: true; campaign: Campaign } | Err> {
    return this.lock(async () => {
      const e = this.validate(b, this.now()); if (e) return e; let code = norm(b.code || ''); if (!code) code = this.genCode(); if (!CODE_RE.test(code)) return { error: 'code_format' };
      const id = 'PC' + ((((await this.store.kvGet('promo:seq')) as number) || 0) + 1); if (!(await this.store.kvPutIfAbsent(`promo:code:${code}`, id))) return { error: 'code_taken' };
      await this.store.kvPut('promo:seq', Number(id.slice(2))); const t = this.now();
      const c: Campaign = { id, version: 1, name: String(b.name).trim(), note: String(b.note || '').slice(0, 300), title: String(b.title).trim(), code, status: b.status === 'draft' ? 'draft' : 'active', startAt: b.startAt, endAt: b.endAt, totalLimit: b.totalLimit, perAccount: b.perAccount, target: { logic: 'and', ...(b.target || {}) }, mode: b.mode, fixed: b.mode === 'random' ? [] : b.fixed, pool: b.mode === 'fixed' ? { picks: 0, entries: [] } : { picks: b.pool.picks, entries: b.pool.entries }, used: 0, createdBy: by, createdAt: t, updatedAt: t, hist: [{ v: 1, at: t, by, note: 'oluşturuldu' }] };
      await this.store.kvPut(`promo:c:${id}`, c); const ix = ((await this.store.kvGet('promo:ids')) as string[]) || []; ix.push(id); await this.store.kvPut('promo:ids', ix); return { ok: true, campaign: c };
    });
  }
  /** Yayınlanmış kampanyada ödül/hedef değişikliği yeni sürüm üretir; mevcut haklar etkilenmez (haklar kendi ödül kopyasını taşır). */
  async update(by: number, id: string, b: any, expect: number): Promise<{ ok: true; campaign: Campaign } | Err> {
    return this.lock(async () => {
      const c = (await this.store.kvGet(`promo:c:${id}`)) as Campaign | undefined; if (!c) return { error: 'not_found' }; if (c.version !== expect) return { error: 'stale_version' };
      const m = { ...c, ...b, code: c.code, id: c.id, used: c.used }; const e = this.validate(m, this.now()); if (e) return e;
      const t = this.now(); const n: Campaign = { ...m, target: { logic: 'and', ...(m.target || {}) }, version: c.version + 1, updatedAt: t, hist: [...c.hist, { v: c.version + 1, at: t, by, note: String(b._note || 'güncellendi').slice(0, 120) }].slice(-50) }; delete (n as any)._note;
      await this.store.kvPut(`promo:c:${id}`, n); return { ok: true, campaign: n };
    });
  }
  async setStatus(by: number, id: string, status: 'active' | 'paused' | 'draft'): Promise<{ ok: true } | Err> { return this.lock(async () => { const c = (await this.store.kvGet(`promo:c:${id}`)) as Campaign | undefined; if (!c) return { error: 'not_found' }; c.status = status; c.updatedAt = this.now(); c.hist.push({ v: c.version, at: c.updatedAt, by, note: 'durum:' + status }); await this.store.kvPut(`promo:c:${id}`, c); return { ok: true as const }; }); }
  async list() { const ids = ((await this.store.kvGet('promo:ids')) as string[]) || []; const out: any[] = []; for (const id of ids) { const c = (await this.store.kvGet(`promo:c:${id}`)) as Campaign; if (c) out.push({ ...c, state: this.statusOf(c) }); } return out.reverse(); }
  async get(id: string) { const c = (await this.store.kvGet(`promo:c:${id}`)) as Campaign | undefined; return c ? { ...c, state: this.statusOf(c) } : undefined; }
  private pick(entries: PoolEntry[], k: number, rng: (n: number) => number): Reward[] { const out: Reward[] = []; const tot = entries.reduce((a, e) => a + e.weight, 0); const SC = 1_000_000; for (let i = 0; i < k; i++) { let x = rng(Math.max(1, Math.round(tot * SC))) / SC; let hit = entries[entries.length - 1]; for (const e of entries) { if (x < e.weight) { hit = e; break; } x -= e.weight; } out.push({ ...hit.reward }); } return out; }
  roll(c: Campaign, rng = this.rng): Reward[] { const r: Reward[] = []; if (c.mode !== 'random') r.push(...c.fixed.map((x) => ({ ...x }))); if (c.mode !== 'fixed') r.push(...this.pick(c.pool.entries, c.pool.picks, rng)); return r; }
  /** Yalnız önizleme: 1000 deneme; hiçbir hak/sayaç yazmaz. */
  simulate(c: Campaign, n = 1000) { const cnt: Record<string, number> = {}; for (let i = 0; i < n; i++) for (const r of this.pick(c.pool.entries.length ? c.pool.entries : [], c.pool.picks || 1, this.rng)) { const k = r.type + ':' + (r.pack || '') + ':' + (r.amount ?? 1); cnt[k] = (cnt[k] || 0) + 1; } const tot = c.pool.entries.reduce((a, e) => a + e.weight, 0) || 1; const theory = c.pool.entries.map((e) => ({ key: e.reward.type + ':' + (e.reward.pack || '') + ':' + (e.reward.amount ?? 1), pct: Math.round((e.weight / tot) * 1000) / 10 })); return { trials: n, observed: cnt, theory, preview: true }; }
  private async eligible(c: Campaign, u: { id: number; guest?: boolean; createdAt?: number; level?: number; clanId?: number | null }): Promise<boolean> {
    const t = c.target || ({} as any); const checks: boolean[] = []; if (t.uids?.length) checks.push(t.uids.includes(u.id));
    if (t.minLevel != null || t.maxLevel != null) checks.push((u.level ?? 1) >= (t.minLevel ?? 0) && (u.level ?? 1) <= (t.maxLevel ?? 9999));
    if (t.minAgeDays != null || t.maxAgeDays != null) { const age = (this.now() - (u.createdAt || this.now())) / 86400000; checks.push(age >= (t.minAgeDays ?? 0) && age <= (t.maxAgeDays ?? 1e9)); }
    if (t.clanOnly) checks.push(!!u.clanId); if (!checks.length) return true; return t.logic === 'or' ? checks.some(Boolean) : checks.every(Boolean);
  }
  async redeem(user: { id: number; guest?: boolean; demo?: boolean; createdAt?: number; level?: number; clanId?: number | null }, rawCode: string, opId: string): Promise<{ ok: true; ent: Ent; replay?: boolean } | Err> {
    if (user.guest || user.demo) return { error: 'guest_blocked' }; const code = norm(rawCode || ''); if (!CODE_RE.test(code)) return { error: 'invalid_code' };
    return this.lock(async () => {
      const prev = (await this.store.kvGet(`promo:op:${user.id}:${opId}`)) as string | undefined; if (prev) { const e = (((await this.store.kvGet(`promo:ent:${user.id}`)) as Ent[]) || []).find((x) => x.id === prev); if (e) return { ok: true as const, ent: e, replay: true }; }
      const cid = (await this.store.kvGet(`promo:code:${code}`)) as string | undefined; if (!cid) return { error: 'invalid_code' }; const c = (await this.store.kvGet(`promo:c:${cid}`)) as Campaign | undefined; if (!c) return { error: 'invalid_code' };
      const st = this.statusOf(c); if (st === 'draft' || st === 'paused') return { error: 'invalid_code' }; if (st === 'not_started') return { error: 'not_started' }; if (st === 'expired') return { error: 'expired' }; if (st === 'limit_full') return { error: 'limit_full' };
      if (!(await this.eligible(c, user))) return { error: 'not_eligible' };
      const mine = (((await this.store.kvGet(`promo:ent:${user.id}`)) as Ent[]) || []); if (mine.filter((e) => e.cid === c.id).length >= c.perAccount) return { error: 'already_used' };
      const ent: Ent = { id: `${c.id}-${user.id}-${mine.filter((e) => e.cid === c.id).length + 1}`, cid: c.id, ver: c.version, code: c.code, title: c.title, at: this.now(), rewards: this.roll(c), claimed: false };
      if (!(await this.store.kvPutIfAbsent(`promo:red:${ent.id}`, { uid: user.id, at: ent.at }))) return { error: 'already_used' };
      c.used += 1; await this.store.kvPut(`promo:c:${c.id}`, c); mine.unshift(ent); await this.store.kvPut(`promo:ent:${user.id}`, mine.slice(0, 300)); await this.store.kvPut(`promo:op:${user.id}:${opId}`, ent.id);
      return { ok: true as const, ent };
    });
  }
  /** V4.3.13: Yönetimden tek/toplu altın-elmas hediyesi. Her kullanıcıya "hak" yazılır; oyuncu Hediye ekranından/bildirimden alır (sunucuda tek sefer). */
  async grantDirect(uids: number[], gold: number, dia: number, title: string, by: string): Promise<{ ok: true; n: number; batch: string } | Err> {
    const g = Math.floor(Number(gold) || 0), d = Math.floor(Number(dia) || 0); if (g < 0 || d < 0 || (g === 0 && d === 0) || g > 1_000_000_000 || d > 1_000_000) return { error: 'invalid' } as any; if (!uids.length || uids.length > 100_000) return { error: 'invalid' } as any;
    const t = this.now(); const batch = `G${t.toString(36)}${Math.random().toString(36).slice(2, 5)}`; const rewards: Reward[] = []; if (g) rewards.push({ type: 'money', amount: g }); /* V4.3.244: 'gold' eski premium birimdi; istemci onu elmasa çeviriyordu → Altın hediyesi artık gerçekten Altın */ if (d) rewards.push({ type: 'diamonds', amount: d }); let n = 0;
    for (const uid of uids) { const ent: Ent = { id: `${batch}-${uid}`, cid: `direct:${batch}`, ver: 1, code: 'YÖNETİM', title: String(title || 'Yönetim hediyesi').slice(0, 80), at: t, rewards, claimed: false }; await this.store.kvUpdate<Ent[]>(`promo:ent:${uid}`, (c) => [ent, ...(c || [])].slice(0, 300)); n++; }
    await this.store.kvPut(`promo:direct:${batch}`, { batch, at: t, by, gold: g, dia: d, n, title }); return { ok: true, n, batch };
  }
  async directLog() { return (await this.store.kvList('promo:direct:')).map((x) => x.value).sort((a: any, b: any) => b.at - a.at).slice(0, 100); }
  async history(uid: number) { return (((await this.store.kvGet(`promo:ent:${uid}`)) as Ent[]) || []).slice(0, 100); }
  async claim(uid: number, id: string): Promise<{ ok: true; rewards: Reward[]; replay?: boolean } | Err> { return this.lock(async () => { const l = (((await this.store.kvGet(`promo:ent:${uid}`)) as Ent[]) || []); const e = l.find((x) => x.id === id); if (!e) return { error: 'unknown' }; if (e.claimed) return { ok: true as const, rewards: e.rewards, replay: true }; e.claimed = true; e.claimedAt = this.now(); await this.store.kvPut(`promo:ent:${uid}`, l); return { ok: true as const, rewards: e.rewards }; }); }
  /** Önizleme: kodu tüketmeden hak durumu. */
  async preview(user: any, rawCode: string): Promise<{ ok: true; title: string; state: string; eligible: boolean; used: boolean } | Err> { const code = norm(rawCode || ''); if (!CODE_RE.test(code)) return { error: 'invalid_code' }; const cid = (await this.store.kvGet(`promo:code:${code}`)) as string | undefined; const c = cid ? ((await this.store.kvGet(`promo:c:${cid}`)) as Campaign | undefined) : undefined; if (!c || c.status !== 'active') return { error: 'invalid_code' }; const mine = (((await this.store.kvGet(`promo:ent:${user.id}`)) as Ent[]) || []).filter((e) => e.cid === c.id).length; return { ok: true, title: c.title, state: this.statusOf(c), eligible: await this.eligible(c, user), used: mine >= c.perAccount }; }
  async report(id: string) {
    const c = await this.get(id); if (!c) return undefined; const ents: Ent[] = []; for (const u of await this.store.kvList('promo:ent:')) for (const e of (u.value as Ent[]) || []) if (e.cid === id) ents.push({ ...e, uid: Number(u.key.split(':')[2]) } as any);
    const obs: Record<string, number> = {}; for (const e of ents) for (const r of e.rewards) { const k = r.type + ':' + (r.pack || '') + ':' + (r.amount ?? 1); obs[k] = (obs[k] || 0) + 1; }
    const tot = c.pool.entries.reduce((a, e) => a + e.weight, 0) || 1; return { campaign: c, uses: c.used, remaining: c.totalLimit > 0 ? Math.max(0, c.totalLimit - c.used) : null, claimed: ents.filter((e) => e.claimed).length, unclaimed: ents.filter((e) => !e.claimed).length, usage: ents.slice(0, 500).map((e: any) => ({ uid: e.uid, at: e.at, ver: e.ver, rewards: e.rewards, claimed: e.claimed })), observed: obs, theory: c.pool.entries.map((e) => ({ key: e.reward.type + ':' + (e.reward.pack || '') + ':' + (e.reward.amount ?? 1), pct: Math.round((e.weight / tot) * 1000) / 10 })) };
  }
}
