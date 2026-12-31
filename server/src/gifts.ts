// V4.3.244 — Hediye Dağıtımı (yönetim → oyuncu). Ödül türleri ve oyuncuya uygulanışı mevcut hediye hakkı (promo) altyapısıyla aynıdır; bakiyeler burada DEĞİŞMEZ, ödül oyuncu alınca işlenir.
// Kampanya gönderilince içerik kilitlenir. Her kullanıcı × kampanya için tek hak (kimlik: kampanya-kullanıcı); alma işlemi atomiktir, ikinci cihaz/ikinci istek ödül alamaz.
import express from 'express';
import rateLimit from 'express-rate-limit';
import { createHash, randomBytes } from 'node:crypto';
import { PACK_TYPES, DISC_PRODUCTS, NATIONALITIES } from '@fi/shared';
import type { Store } from './store';

export type GType = 'money' | 'diamonds' | 'xp' | 'pack' | 'product' | 'player';
export interface GCard { name: string; position: string; gen: number; age: number; gender: 'M' | 'F'; nat?: string }
export interface GReward { type: GType; amount: number; pack?: string; product?: string; card?: GCard }
export interface GTarget { kind: 'all' | 'users' | 'level' | 'active' | 'clan'; uids?: number[]; min?: number; max?: number; days?: number; clanId?: number }
export interface GCamp { id: string; title: string; desc: string; rewards: GReward[]; target: GTarget; startAt: number; endAt: number; includeNew: boolean; status: 'scheduled' | 'active' | 'cancelled'; by: string; reason: string; createdAt: number; sentAt?: number; cancelledAt?: number; cancelledBy?: string; /** V4.3.261: Online Arena haftalık ödülü */ arena?: { rank: number; wk: number } }
export interface GEnt { id: string; cid: string; at: number; seed: string; st: 'wait' | 'claimed'; op?: string; claimedAt?: number; opened?: number[]; /** V4.3.261: kampanyasız sistem ödülü — içerik verildiği anda kilitlenir, sonraki ayar değişikliği etkilemez */ c?: GCamp }
/** Hakkın içeriği: sistem ödülünde kaydın kendisinde, yönetim hediyesinde kampanyada. */
export const campOf = async (store: Store, e: GEnt | undefined): Promise<GCamp | undefined> => (e ? e.c || ((await store.kvGet(`gift:c:${e.cid}`)) as GCamp | undefined) : undefined);
interface Cnt { sent: number; claimed: number; opened: number }
type Err = { error: string };
export const G_MAX: Record<GType, number> = { money: 100_000_000, diamonds: 10_000, xp: 100_000, pack: 10, product: 50, player: 1 };
const POS = ['GK', 'CB', 'LB', 'RB', 'CDM', 'CM', 'CAM', 'LM', 'RM', 'LW', 'RW', 'ST']; const YEAR = 366 * 86_400_000;
const OLD_OK = new Set<GType>(['money', 'diamonds', 'xp', 'pack']);
export interface GiftDeps { levelOf: (uid: number) => Promise<number>; linked: () => Promise<Set<number>>; clanMembers: (id: number) => Promise<number[] | null>; push?: (uid: number, key: string, name: string) => void; audit?: (e: any) => void }

export class Gifts {
  private chain: Promise<unknown> = Promise.resolve(); private tgt = new Map<string, Set<number>>();
  constructor(private store: Store, private now: () => number, private d: GiftDeps) {}
  private lock<T>(f: () => Promise<T>): Promise<T> { if (this.store.withLock) return this.store.withLock('gifts', f); const r = this.chain.then(f, f); this.chain = r.catch(() => undefined); return r; }
  private async ids() { return ((await this.store.kvGet('gift:ids')) as string[]) || []; }
  private async camps() { const o: GCamp[] = []; for (const id of await this.ids()) { const c = (await this.store.kvGet(`gift:c:${id}`)) as GCamp | undefined; if (c) o.push(c); } return o; }
  state(c: GCamp, t = this.now()): 'scheduled' | 'active' | 'expired' | 'cancelled' { return c.status === 'cancelled' ? 'cancelled' : c.endAt && t >= c.endAt ? 'expired' : c.status === 'scheduled' ? 'scheduled' : 'active'; }
  /** Yalnız bilinen alanlar alınır; istemciden gelen tutar/tür sınırları sunucuda denetlenir. */
  private norm(b: any): { ok: true; v: Omit<GCamp, 'id' | 'status' | 'by' | 'createdAt'> } | Err {
    const t = this.now(); const title = String(b?.title ?? '').trim().slice(0, 60), desc = String(b?.desc ?? '').trim().slice(0, 200), reason = String(b?.reason ?? '').trim().slice(0, 200); if (title.length < 3) return { error: 'title' }; if (reason.length < 3) return { error: 'reason_required' };
    const int = (v: any, a: number, z: number) => Number.isInteger(v) && v >= a && v <= z; const rs: GReward[] = []; if (!Array.isArray(b.rewards) || !b.rewards.length || b.rewards.length > 8) return { error: 'rewards' };
    for (const r of b.rewards) { if (!r || !(r.type in G_MAX) || !int(r.amount ?? 1, 1, G_MAX[r.type as GType])) return { error: 'reward_amount' }; const x: GReward = { type: r.type, amount: r.amount ?? 1 };
      if (r.type === 'pack') { if (!(PACK_TYPES as readonly string[]).includes(r.pack)) return { error: 'reward_pack' }; x.pack = r.pack; } if (r.type === 'product') { if (!Object.prototype.hasOwnProperty.call(DISC_PRODUCTS, r.product)) return { error: 'reward_product' }; x.product = r.product; }
      if (r.type === 'player') { const c = r.card || {}; const name = String(c.name ?? '').replace(/[<>]/g, '').trim().slice(0, 28); if (name.length < 3 || !POS.includes(c.position) || !int(c.gen, 40, 99) || !int(c.age, 16, 40) || !['M', 'F'].includes(c.gender) || (c.nat && !NATIONALITIES.includes(c.nat))) return { error: 'reward_card' }; x.card = { name, position: c.position, gen: c.gen, age: c.age, gender: c.gender, ...(c.nat ? { nat: c.nat } : {}) }; } rs.push(x); }
    const g = b.target || {}; let target: GTarget; if (g.kind === 'all') target = { kind: 'all' }; else if (g.kind === 'users') { const u = [...new Set(((Array.isArray(g.uids) ? g.uids : []) as unknown[]).map(Number))].filter((x) => Number.isInteger(x) && x > 0); if (!u.length || u.length > 5000) return { error: 'target_users' }; target = { kind: 'users', uids: u.sort((a, z) => a - z) }; }
    else if (g.kind === 'level') { if (!int(g.min, 1, 999) || !int(g.max, 1, 999) || g.min > g.max) return { error: 'target_level' }; target = { kind: 'level', min: g.min, max: g.max }; } else if (g.kind === 'active') { if (!int(g.days, 1, 90)) return { error: 'target_days' }; target = { kind: 'active', days: g.days }; } else if (g.kind === 'clan') { if (!int(g.clanId, 1, 1e9)) return { error: 'target_clan' }; target = { kind: 'clan', clanId: g.clanId }; } else return { error: 'target' };
    const s = Number(b.startAt) || 0, e = Number(b.endAt) || 0; if (s && s > t + YEAR) return { error: 'dates' }; const startAt = s > t ? s : t; if (e && (e <= startAt + 60_000 || e > t + 2 * YEAR)) return { error: 'dates' };
    return { ok: true, v: { title, desc, rewards: rs, target, startAt: s > t ? s : 0, endAt: e, includeNew: !!b.includeNew && target.kind !== 'users' && target.kind !== 'clan', reason } };
  }
  private hash(v: unknown) { return createHash('sha256').update(JSON.stringify(v)).digest('hex').slice(0, 24); }
  private async match(g: GTarget): Promise<number[] | Err> {
    const lk = await this.d.linked(); const us = (await this.store.listUsers()).filter((u) => !u.banned && (!u.guest || lk.has(u.id))); if (g.kind === 'all') return us.map((u) => u.id); if (g.kind === 'users') { const s = new Set(g.uids); return us.filter((u) => s.has(u.id)).map((u) => u.id); }
    if (g.kind === 'clan') { const m = await this.d.clanMembers(g.clanId!); if (!m) return { error: 'clan_not_found' }; const s = new Set(m); return us.filter((u) => s.has(u.id)).map((u) => u.id); }
    if (g.kind === 'active') { const from = this.now() - g.days! * 86_400_000; const sn = new Map((await this.store.kvList('seen:')).map((x) => [Number(String(x.key).split(':')[1]), Number(x.value)])); return us.filter((u) => (sn.get(u.id) || 0) >= from).map((u) => u.id); }
    const o: number[] = []; for (const u of us) { const l = await this.d.levelOf(u.id); if (l >= g.min! && l <= g.max!) o.push(u.id); } return o;
  }
  totals(rs: GReward[], n: number) { const o: Record<string, number> = {}; for (const r of rs) { const k = r.type === 'pack' ? `pack:${r.pack}` : r.type === 'product' ? `product:${r.product}` : r.type; o[k] = (o[k] || 0) + r.amount * n; } return o; }
  /** Dağıtım yapmaz: uygun kullanıcı sayısı, toplam ödül ve onay anahtarı. */
  async preview(b: any) { const x = this.norm(b); if ('error' in x) return x; const u = await this.match(x.v.target); if ('error' in (u as any)) return u as Err; const n = (u as number[]).length; const us = await this.store.listUsers(); const nm = new Map(us.map((q) => [q.id, q.username])); return { ok: true as const, count: n, totals: this.totals(x.v.rewards, n), sample: (u as number[]).slice(0, 8).map((i) => ({ id: i, name: nm.get(i) || '' })), rewards: x.v.rewards, startAt: x.v.startAt, endAt: x.v.endAt, includeNew: x.v.includeNew, hash: this.hash(x.v) }; }
  /** Yalnız önizlemesi görülmüş ve onaylanmış AYNI içerik gönderilir. */
  async create(b: any, by: string): Promise<{ ok: true; id: string; count: number } | Err> {
    const x = this.norm(b); if ('error' in x) return x; if (b.confirm !== true) return { error: 'confirm_required' }; if (b.hash !== this.hash(x.v)) return { error: 'preview_changed' }; const u = await this.match(x.v.target); if ('error' in (u as any)) return u as Err; if (!(u as number[]).length && !x.v.includeNew) return { error: 'no_users' }; if (b.opId && !(await this.store.kvPutIfAbsent(`gift:op:${String(b.opId).slice(0, 60)}`, 1))) return { error: 'duplicate' };
    const n = Number(await this.store.kvUpdate<number>('gift:seq', (c) => (c || 0) + 1)); const id = `HK${n}`; const t = this.now(); const c: GCamp = { id, ...x.v, startAt: x.v.startAt || t, status: 'scheduled', by, createdAt: t }; await this.store.kvPut(`gift:c:${id}`, c); await this.store.kvUpdate<string[]>('gift:ids', (l) => [...(l || []), id]);
    this.d.audit?.({ method: 'GAME', path: 'gift.campaign.create', admin: by, target: id, after: { title: c.title, rewards: c.rewards, target: c.target.kind === 'users' ? { kind: 'users', n: c.target.uids!.length } : c.target, startAt: c.startAt, endAt: c.endAt, includeNew: c.includeNew }, reason: c.reason, status: 200 }); await this.tick(); return { ok: true, id, count: (u as number[]).length };
  }
  /** Zamanı gelen kampanyaların alıcı listesi bir kez belirlenir (sunucu yeniden başlasa da ikinci kez gönderilmez). Çevrimdışı kullanıcı listede kalır, girişte görür. */
  async tick() { return this.lock(async () => { const t = this.now(); for (const c of await this.camps()) { if (this.state(c, t) !== 'scheduled' || t < c.startAt) continue; const u = await this.match(c.target); const l = Array.isArray(u) ? u : []; await this.store.kvPut(`gift:t:${c.id}`, l); this.tgt.delete(c.id); await this.store.kvPut(`gift:n:${c.id}`, { sent: l.length, claimed: 0, opened: 0 } as Cnt); c.status = 'active'; c.sentAt = t; await this.store.kvPut(`gift:c:${c.id}`, c);
    this.d.audit?.({ method: 'GAME', path: 'gift.campaign.sent', admin: c.by, target: c.id, after: { n: l.length }, reason: c.reason, status: 200 }); for (const x of l.slice(0, 20_000)) this.d.push?.(x, `giftc:${c.id}`, `${c.title}`); } }); }
  private async targets(id: string) { let s = this.tgt.get(id); if (!s) { s = new Set(((await this.store.kvGet(`gift:t:${id}`)) as number[]) || []); this.tgt.set(id, s); } return s; }
  private async load(uid: number) { return ((await this.store.kvGet(`gift:u:${uid}`)) as GEnt[]) || []; }
  /** Kullanıcının hakları: listede olduğu etkin kampanyalar için hak ilk girişte yazılır; "yeni kayıt dahil" kampanyalarda sonradan kaydolanlar eklenir. */
  private async ensure(uid: number): Promise<{ l: GEnt[]; cs: Map<string, GCamp> }> {
    let l = await this.load(uid); const cs = new Map((await this.camps()).map((c) => [c.id, c])); const add: GEnt[] = [];
    for (const c of cs.values()) { if (this.state(c) !== 'active' || l.some((e) => e.cid === c.id)) continue; const s = await this.targets(c.id);
      if (!s.has(uid)) { if (!c.includeNew) continue; const u = await this.store.byId(uid); if (!u || u.banned || (u.createdAt || 0) < (c.sentAt || c.startAt)) continue; if (u.guest && !(await this.d.linked()).has(uid)) continue; if (c.target.kind === 'level') { const v = await this.d.levelOf(uid); if (v < c.target.min! || v > c.target.max!) continue; } let isNew = false; await this.store.kvUpdate<number[]>(`gift:t:${c.id}`, (a) => { if (a?.includes(uid)) return undefined; isNew = true; return [...(a || []), uid]; }); s.add(uid); if (isNew) await this.count(c.id, 'sent'); }
      add.push({ id: `${c.id}-${uid}`, cid: c.id, at: this.now(), seed: randomBytes(9).toString('hex'), st: 'wait' }); }
    if (add.length) l = (await this.store.kvUpdate<GEnt[]>(`gift:u:${uid}`, (cur) => { const x = cur || []; return [...add.filter((a) => !x.some((e) => e.id === a.id)), ...x]; })) || l; return { l, cs };
  }
  private count(id: string, k: keyof Cnt, n = 1) { return this.store.kvUpdate<Cnt>(`gift:n:${id}`, (c) => { const x = c || { sent: 0, claimed: 0, opened: 0 }; return { ...x, [k]: x[k] + n }; }); }
  /** V4.3.261: sistem ödülü (Arena haftası). Aynı kimlik ikinci kez yazılmaz; süresi dolmaz, oyuncu alana kadar bekler. */
  onArena?: (uid: number, e: GEnt) => void;
  async award(uid: number, id: string, x: { title: string; desc: string; rewards: GReward[]; arena: { rank: number; wk: number } }): Promise<boolean> {
    let added = false; const t = this.now(); const c: GCamp = { id, title: x.title, desc: x.desc, rewards: x.rewards, target: { kind: 'users', uids: [uid] }, startAt: t, endAt: 0, includeNew: false, status: 'active', by: 'sistem', reason: x.title, createdAt: t, sentAt: t, arena: x.arena };
    await this.store.kvUpdate<GEnt[]>(`gift:u:${uid}`, (l) => { if (l?.some((e) => e.id === id)) { added = false; return undefined; } added = true; return [{ id, cid: id, at: t, seed: randomBytes(9).toString('hex'), st: 'wait' as const, c }, ...(l || [])]; }); return added;
  }
  /** Arena ödülünün durumu (yönetim listesi). */
  async awardState(uid: number, id: string): Promise<{ st: 'wait' | 'claimed'; claimedAt?: number; opened: number } | null> { const e = (await this.load(uid)).find((x) => x.id === id); return e ? { st: e.st, claimedAt: e.claimedAt, opened: e.opened?.length || 0 } : null; }
  private view(e: GEnt, c: GCamp) { return { id: e.id, title: c.title, desc: c.desc, rewards: c.rewards, at: c.sentAt || c.startAt, exp: c.endAt || 0, seed: e.seed, st: e.st, claimedAt: e.claimedAt, ...(c.arena ? { arena: c.arena } : {}) }; }
  async list(uid: number) { const { l, cs } = await this.ensure(uid); const w: any[] = [], h: any[] = []; for (const e of l) { const c = e.c || cs.get(e.cid); if (!c) continue; if (e.st === 'wait') { if (this.state(c) === 'active') w.push(this.view(e, c)); } else h.push(this.view(e, c)); } return { waiting: w.sort((a, b) => a.at - b.at), claimed: h.slice(0, 30) }; }
  /** op: istemcinin istekten ÖNCE kaydettiği işlem kimliği. Yanıt yolda kaybolursa aynı op ile tekrar sorulur ve aynı ödül döner; farklı op (başka cihaz) reddedilir. */
  async claim(uid: number, id: string, op: string): Promise<{ ok: true; gift: any; replay?: boolean } | Err> {
    const { cs } = await this.ensure(uid); let out: { ok: true; gift: any; replay?: boolean } | Err = { error: 'unknown' }; let cid = ''; let sys: GEnt | undefined;
    await this.store.kvUpdate<GEnt[]>(`gift:u:${uid}`, (l) => { const e = l?.find((x) => x.id === id); const c = e && (e.c || cs.get(e.cid)); if (!l || !e || !c) { out = { error: 'unknown' }; return undefined; } if (e.st === 'claimed') { out = e.op === op ? { ok: true, gift: this.view(e, c), replay: true } : { error: 'already_claimed' }; return undefined; } const s = this.state(c); if (s !== 'active') { out = { error: s }; return undefined; } e.st = 'claimed'; e.op = op; e.claimedAt = this.now(); cid = e.c ? '' : c.id; if (e.c) sys = { ...e }; out = { ok: true, gift: this.view(e, c) }; return l; });
    if (sys) this.onArena?.(uid, sys);
    if (cid) await this.count(cid, 'claimed'); return out;
  }
  /** Hediye paketinin açıldığı bildirimi (rapor için; paket başına bir kez sayılır). */
  async opened(uid: number, id: string, n: number) { let cid = ''; await this.store.kvUpdate<GEnt[]>(`gift:u:${uid}`, (l) => { const e = l?.find((x) => x.id === id && x.st === 'claimed'); if (!l || !e || !Number.isInteger(n) || n < 0 || n >= 80 || e.opened?.includes(n)) return undefined; e.opened = [...(e.opened || []), n]; cid = e.c ? '' : e.cid; return l; }); if (cid) { const c = (await this.store.kvGet(`gift:c:${cid}`)) as GCamp; const mx = c.rewards.filter((r) => r.type === 'pack').reduce((a, r) => a + r.amount, 0); if (n < mx) await this.count(cid, 'opened'); } return { ok: true }; }
  async cancel(id: string, by: string, reason: unknown): Promise<{ ok: true } | Err> { const rs = String(reason ?? '').trim(); if (rs.length < 3) return { error: 'reason_required' }; let r: { ok: true } | Err = { error: 'not_found' }; await this.lock(() => this.store.kvUpdate<GCamp>(`gift:c:${id}`, (c) => { if (!c) return undefined; if (c.status === 'cancelled') { r = { error: 'already_cancelled' }; return undefined; } c.status = 'cancelled'; c.cancelledAt = this.now(); c.cancelledBy = by; r = { ok: true }; return c; })); if ('ok' in r) this.d.audit?.({ method: 'GAME', path: 'gift.campaign.cancel', admin: by, target: id, reason: rs.slice(0, 200), status: 200 }); return r; }
  async report() { const o: any[] = []; for (const c of (await this.camps()).reverse().slice(0, 200)) { const n = ((await this.store.kvGet(`gift:n:${c.id}`)) as Cnt) || { sent: 0, claimed: 0, opened: 0 }; const sum = (k: GType) => c.rewards.filter((r) => r.type === k).reduce((a, r) => a + r.amount, 0) * n.claimed; o.push({ ...c, target: c.target.kind === 'users' ? { kind: 'users', n: c.target.uids!.length } : c.target, state: this.state(c), sent: n.sent, claimed: n.claimed, waiting: Math.max(0, n.sent - n.claimed), opened: n.opened, packs: sum('pack'), gold: sum('money'), diamonds: sum('diamonds') }); } return o; }
  /** Eski uygulama sürümleri hediyeyi yalnız promosyon uçlarından bilir: tanıdıkları türler orada da görünür. */
  async legacy(uid: number) { return (await this.list(uid)).waiting.filter((g) => g.rewards.every((r: GReward) => OLD_OK.has(r.type))).map((g) => ({ id: g.id, cid: 'gift', ver: 1, code: 'YÖNETİM', title: g.title, at: g.at, rewards: g.rewards, claimed: false })); }
}
export function registerGifts(app: express.Express, g: Gifts, auth: express.RequestHandler, admin: express.RequestHandler) {
  const lim = rateLimit({ windowMs: 60_000, limit: 60, standardHeaders: true, legacyHeaders: false }); const uid = (q: express.Request) => (q as any).user.id as number; const out = (r: express.Response, x: any, s = 400) => r.status(x && 'error' in x ? s : 200).json(x);
  app.get('/api/gifts', auth, lim, async (q, r) => r.json(await g.list(uid(q))));
  app.post('/api/gifts/claim', auth, lim, async (q, r) => { const { id, op } = q.body || {}; if (typeof id !== 'string' || id.length > 40 || typeof op !== 'string' || /* nokta: eski istemcilerin kimliği */ !/^[\w.-]{8,60}$/.test(op)) return r.status(400).json({ error: 'invalid' }); out(r, await g.claim(uid(q), id, op), 409); });
  app.post('/api/gifts/opened', auth, lim, async (q, r) => r.json(await g.opened(uid(q), String(q.body?.id || '').slice(0, 40), Number(q.body?.n))));
  /* eski istemciler: aynı haklar promosyon uçlarından da görünür/alınır */
  app.get('/api/promo/history', auth, lim, async (q, _r, next) => { if (q.query.v !== '2') (q as any).giftEnts = await g.legacy(uid(q)).catch(() => []); next(); });
  app.post('/api/promo/claim', auth, lim, async (q, r, next) => { const id = String(q.body?.id || ''); if (!/^HK\d+-\d+$/.test(id)) return next(); const x: any = await g.claim(uid(q), id, 'legacy-client'); if (x.error) return r.status(409).json(x); r.json({ ok: true, rewards: x.gift.rewards, ...(x.replay ? { replay: true } : {}) }); });
  const who = (q: express.Request) => String((q as any).admin?.name || 'admin');
  app.get('/admin/gift-camps', admin, async (_q, r) => r.json({ items: await g.report() }));
  app.post('/admin/gift-camps/preview', admin, async (q, r) => out(r, await g.preview(q.body)));
  app.post('/admin/gift-camps', admin, async (q, r) => out(r, await g.create(q.body, who(q))));
  app.post('/admin/gift-camps/:id/cancel', admin, async (q, r) => out(r, await g.cancel(String(q.params.id), who(q), q.body?.reason)));
}
