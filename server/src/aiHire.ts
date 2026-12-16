// V4.3.15: KLANA YAPAY ZEKÂ OYUNCUSU ALMA. Sistem tarafından yönetilen "yapay zekâ oyuncuları" (takımlar) klan kadrosuna alınır.
// - Gerçek hesap DEĞİLDİR: negatif kimlik (HIRE_BASE aralığı), ayrı veri alanı (aihire:*). Klan üye kaydı (Clan.members) ASLA değiştirilmez;
//   savaş servisi bunları yalnızca "ek üye" olarak görür (clanOrSim). Hesap/oyuncu verisi, kart, altın, elmas etkilenmez.
// - Ücret yalnız klan kasasından (kişisel bakiye kullanılmaz); ilk hafta alımla birlikte, sonra periyodik. Yetersiz kasa → bildirim + bekleme süresi → üyelik biter.
// - Sunucu otoriter: yetki (war), kapasite (%oran + sayı), tekil sahiplik, onay (confirm) hepsi burada denetlenir.
import { AI_DEFAULTS, AI_LOGOS, hashString } from '@fi/shared';
import type { Store } from './store';
import type { ClanService, Clan } from './clan';
export const HIRE_BASE = 90_000_000;
export const hireUid = (n: number) => -(HIRE_BASE + n);
export const isHireUid = (u: number) => u <= -HIRE_BASE;
export const hireNo = (u: number) => -u - HIRE_BASE;
export type Tier = 'start' | 'mid' | 'strong';
export type Style = 'balanced' | 'attack' | 'defense' | 'counter' | 'press' | 'possession';
export const STYLES: Style[] = ['balanced', 'attack', 'defense', 'counter', 'press', 'possession'];
export const STYLE_TR: Record<Style, string> = { balanced: 'Dengeli', attack: 'Hücum ağırlıklı', defense: 'Savunma ağırlıklı', counter: 'Kontra atak', press: 'Baskılı oyun', possession: 'Topa sahip olma' };
export const TIER_TR: Record<Tier, string> = { start: 'Başlangıç', mid: 'Orta', strong: 'Güçlü' };
export interface HireTeam { n: number; uid: number; name: string; logo: string; level: number; power: number; tier: Tier; style: Style; active: boolean; w: number; d: number; l: number; manual?: boolean }
export interface HireCfg {
  enabled: boolean; suggest: boolean; maxRatioPct: number; maxCount: number; minClanLevel: Record<Tier, number>; power: Record<Tier, [number, number]>; price: Record<Tier, number>;
  periodDays: number; graceHours: number; war: boolean; chat: boolean; minReal: number; weeklyPointCap: number; refundPct: number; suggestGapHours: number; winRate: Record<Tier, [number, number]>;
}
export const HIRE_DEFAULTS: HireCfg = {
  enabled: true, suggest: true, maxRatioPct: 50, maxCount: 20, minClanLevel: { start: 1, mid: 3, strong: 6 }, power: { start: [40, 60], mid: [60, 80], strong: [80, 95] }, price: { start: 2500, mid: 5000, strong: 8000 },
  periodDays: 7, graceHours: 24, war: true, chat: true, minReal: 2, weeklyPointCap: 30, refundPct: 0, suggestGapHours: 48, winRate: { start: [35, 45], mid: [45, 60], strong: [60, 75] },
};
export interface Hire { n: number; uid: number; name: string; logo: string; tier: Tier; power: number; style: Style; cost: number; hiredAt: number; hiredBy: number; lastPaid: number; nextDue: number; status: 'active' | 'grace' | 'ending'; graceUntil?: number; endReason?: string }
export interface Pay { at: number; n: number; name: string; amount: number; kind: 'first' | 'weekly' | 'failed'; ok: boolean }
interface ClanDoc { hires: Hire[]; pay: Pay[]; spent: number; ended: { n: number; name: string; at: number; reason: string }[]; notified?: Record<string, number> }
const DAY = 86_400_000;
const emptyDoc = (): ClanDoc => ({ hires: [], pay: [], spent: 0, ended: [] });
type Err = { error: string };
const pick = <T,>(a: T[], h: number) => a[h % a.length];
export class AiHire {
  /** Savaş servisi: bir oyuncunun aktif savaş/kuyruk kullanımı (savaşı bozmadan ayrılma için). */
  busy?: (clanId: number) => Promise<number[]>;
  notify?: (uid: number, key: string, tpl: string, text: string) => Promise<unknown>;
  audit: (e: any) => void = () => undefined;
  clean?: (t: string) => Promise<boolean>;
  constructor(private store: Store, private clans: ClanService, private now: () => number = Date.now) {}
  async cfg(): Promise<HireCfg> { const c = ((await this.store.kvGet('aihire:cfg')) as Partial<HireCfg>) || {}; return { ...HIRE_DEFAULTS, ...c, minClanLevel: { ...HIRE_DEFAULTS.minClanLevel, ...(c.minClanLevel || {}) }, power: { ...HIRE_DEFAULTS.power, ...(c.power || {}) }, price: { ...HIRE_DEFAULTS.price, ...(c.price || {}) }, winRate: { ...HIRE_DEFAULTS.winRate, ...(c.winRate || {}) } }; }
  async setCfg(p: any, by: string): Promise<{ ok: true; cfg: HireCfg } | { ok: false; err: string }> {
    if (!p?.reason || String(p.reason).trim().length < 3) return { ok: false, err: 'reason_required' }; const b = await this.cfg(); const c = p.cfg || {}; const n: HireCfg = JSON.parse(JSON.stringify(b)); const int = (v: any, lo: number, hi: number) => Number.isInteger(v) && v >= lo && v <= hi;
    for (const k of ['enabled', 'suggest', 'war', 'chat'] as const) if (c[k] !== undefined) { if (typeof c[k] !== 'boolean') return { ok: false, err: 'invalid:' + k }; n[k] = c[k]; }
    const nums: [keyof HireCfg, number, number][] = [['maxRatioPct', 0, 100], ['maxCount', 0, 100], ['periodDays', 1, 60], ['graceHours', 1, 240], ['minReal', 0, 10], ['weeklyPointCap', 0, 1000], ['refundPct', 0, 100], ['suggestGapHours', 1, 720]];
    for (const [k, lo, hi] of nums) if (c[k] !== undefined) { if (!int(c[k], lo, hi)) return { ok: false, err: 'invalid:' + k }; (n as any)[k] = c[k]; }
    for (const k of ['minClanLevel', 'price'] as const) if (c[k] !== undefined) for (const t of ['start', 'mid', 'strong'] as const) if (c[k][t] !== undefined) { if (!int(c[k][t], k === 'price' ? 0 : 1, k === 'price' ? 10_000_000 : 100)) return { ok: false, err: `invalid:${k}.${t}` }; n[k][t] = c[k][t]; }
    for (const k of ['power', 'winRate'] as const) if (c[k] !== undefined) for (const t of ['start', 'mid', 'strong'] as const) if (c[k][t] !== undefined) { const v = c[k][t]; if (!Array.isArray(v) || v.length !== 2 || !int(v[0], 1, 99) || !int(v[1], 1, 99) || v[0] > v[1]) return { ok: false, err: `invalid:${k}.${t}` }; n[k][t] = [v[0], v[1]]; }
    await this.store.kvPut('aihire:cfg', n); this.audit({ method: 'GAME', path: 'aihire.cfg', admin: by, before: b, after: n, reason: String(p.reason).slice(0, 200), status: 200 }); return { ok: true, cfg: n };
  }
  // ── katalog ──
  private mk(cfg: HireCfg, n: number, tier: Tier): HireTeam {
    const pre = AI_DEFAULTS.pools.clubPre, suf = AI_DEFAULTS.pools.clubSuf; const h = hashString(`hire:${n}`); const [lo, hi] = cfg.power[tier]; const power = lo + (hash2(h, 3) % (hi - lo + 1)); const lv = tier === 'start' ? 3 + hash2(h, 5) % 10 : tier === 'mid' ? 10 + hash2(h, 7) % 16 : 24 + hash2(h, 9) % 22;
    const [wl, wh] = cfg.winRate[tier]; const target = wl + (hash2(h, 11) % (wh - wl + 1)); // örnek başlangıç kazanma oranı (gerçek oran savaşlardan güncellenir)
    const games = 24 + hash2(h, 13) % 17; let w = 0, d = 0, l = 0; for (let i = 0; i < games; i++) { const r = hash2(hashString(`hs:${n}:${i}`), 1) % 100; if (r < target) w++; else if (r < target + Math.round((100 - target) * 0.28)) d++; else l++; }
    return { n, uid: hireUid(n), name: `${pre[(h >>> 3) % pre.length]} ${suf[(h >>> 9) % suf.length]}`.slice(0, 24), logo: AI_LOGOS[(h >>> 5) % AI_LOGOS.length], level: lv, power, tier, style: pick(STYLES, h >>> 4), active: true, w, d, l };
  }
  async catalog(): Promise<HireTeam[]> {
    const ex = (await this.store.kvGet('aihire:cat')) as HireTeam[] | undefined; if (ex) return ex; const cfg = await this.cfg(); const out: HireTeam[] = []; const names = new Set<string>(); let n = 0;
    for (const tier of ['start', 'mid', 'strong'] as Tier[]) for (let i = 0; i < 12; i++) { n++; let t = this.mk(cfg, n, tier); for (let k = 1; names.has(t.name.toLowerCase()) && k < 40; k++) t = this.mk(cfg, n + k * 1000, tier), t.n = n, t.uid = hireUid(n); names.add(t.name.toLowerCase()); out.push(t); }
    await this.store.kvPutIfAbsent('aihire:cat', out); return ((await this.store.kvGet('aihire:cat')) as HireTeam[]) || out;
  }
  async team(n: number): Promise<HireTeam | undefined> { return (await this.catalog()).find((t) => t.n === n); }
  async adminSave(p: any, by: string): Promise<{ ok: true; n: number } | { ok: false; err: string }> {
    if (!p?.reason || String(p.reason).trim().length < 3) return { ok: false, err: 'reason_required' }; const cfg = await this.cfg(); const name = String(p.name ?? '').trim().slice(0, 24); const tier = p.tier as Tier; if (p.n === undefined && (!name || !['start', 'mid', 'strong'].includes(tier))) return { ok: false, err: 'invalid' };
    if (name && this.clean && !(await this.clean(name).catch(() => true))) return { ok: false, err: 'content_blocked' }; await this.catalog();
    let res: number | undefined; let bad = '';
    await this.store.kvUpdate<HireTeam[]>('aihire:cat', (cur) => { const l = [...(cur || [])]; if (p.n !== undefined) { const i = l.findIndex((t) => t.n === p.n); if (i < 0) { bad = 'not_found'; return cur; } const t = { ...l[i] }; if (name) t.name = name; if (p.logo !== undefined) { if (!AI_LOGOS.includes(p.logo)) { bad = 'invalid:logo'; return cur; } t.logo = p.logo; } if (p.style !== undefined) { if (!STYLES.includes(p.style)) { bad = 'invalid:style'; return cur; } t.style = p.style; } if (p.power !== undefined) { if (!Number.isInteger(p.power) || p.power < 1 || p.power > 99) { bad = 'invalid:power'; return cur; } t.power = p.power; } if (p.level !== undefined) { if (!Number.isInteger(p.level) || p.level < 1 || p.level > 99) { bad = 'invalid:level'; return cur; } t.level = p.level; } if (typeof p.active === 'boolean') t.active = p.active; l[i] = t; res = t.n; return l; }
      if (l.some((t) => t.name.toLowerCase() === name.toLowerCase())) { bad = 'duplicate_name'; return cur; } const n = Math.max(0, ...l.map((t) => t.n)) + 1; const [lo, hi] = cfg.power[tier]; const power = Number.isInteger(p.power) && p.power >= 1 && p.power <= 99 ? p.power : lo + (hashString(`mp:${n}`) % (hi - lo + 1)); l.push({ n, uid: hireUid(n), name, logo: AI_LOGOS.includes(p.logo) ? p.logo : AI_LOGOS[n % AI_LOGOS.length], level: Number.isInteger(p.level) ? p.level : 5, power, tier, style: STYLES.includes(p.style) ? p.style : 'balanced', active: true, w: 0, d: 0, l: 0, manual: true }); res = n; return l; });
    if (bad) return { ok: false, err: bad }; this.audit({ method: 'GAME', path: 'aihire.team', admin: by, reason: String(p.reason).slice(0, 200), after: { n: res, name, tier }, status: 200 }); return { ok: true, n: res! };
  }
  // ── klan belgesi ──
  private async doc(clanId: number): Promise<ClanDoc> { return ((await this.store.kvGet(`aihire:clan:${clanId}`)) as ClanDoc | undefined) || emptyDoc(); }
  private async put(clanId: number, d: ClanDoc) { d.pay = d.pay.slice(-200); d.ended = d.ended.slice(-100); await this.store.kvPut(`aihire:clan:${clanId}`, d); }
  async hiresOf(clanId: number): Promise<Hire[]> { return (await this.doc(clanId)).hires; }
  /** Klan kapasitesinden sayılan yapay zekâ oyuncusu sayısı (bitmekte olanlar dahil: savaşı bitene kadar yer tutar). */
  async seats(clanId: number): Promise<number> { return clanId > 0 ? (await this.doc(clanId)).hires.length : 0; }
  /** Savaş servisinin görmesi gereken ek üyeler (klan üye kaydı değişmez). */
  async warMembers(clanId: number): Promise<Record<number, any>> { const o: Record<number, any> = {}; for (const h of (await this.doc(clanId)).hires) o[h.uid] = { userId: h.uid, name: h.name, role: 'member', joinedAt: h.hiredAt, ai: true, ending: h.status === 'ending' }; return o; }
  async eligible(clanId: number, uid: number): Promise<boolean> { const h = (await this.doc(clanId)).hires.find((x) => x.uid === uid); return !!h && h.status !== 'ending'; }
  /** Savaş kadrosu kuralları: yapay zekâ oyuncusu katkısı, gerçek oyuncu şartı ve etkin üyelik. */
  async rosterCheck(clanId: number, roster: number[]): Promise<'ok' | 'ai_disabled' | 'ai_inactive' | 'ai_needs_real'> {
    const ai = roster.filter(isHireUid); if (!ai.length) return 'ok'; const cfg = await this.cfg(); if (!cfg.enabled || !cfg.war) return 'ai_disabled';
    const d = await this.doc(clanId); if (ai.some((u) => { const h = d.hires.find((x) => x.uid === u); return !h || h.status === 'ending'; })) return 'ai_inactive';
    const real = roster.length - ai.length; if (real < Math.min(cfg.minReal, roster.length)) return 'ai_needs_real'; return 'ok';
  }
  /** Savaş ödülü kuralı: gerçek katılımcı yarıdan azsa altın verilmez; yapay zekâ destekli savaşlardan haftalık puan üst sınırı. */
  async payRule(clanId: number, roster: number[], pts: number, wk: number): Promise<{ pts: number; gold: boolean }> {
    const ai = roster.filter(isHireUid).length; if (!ai) return { pts, gold: true }; const cfg = await this.cfg(); const real = roster.length - ai; const gold = real * 2 >= roster.length;
    let give = pts; if (pts > 0) await this.store.kvUpdate<number>(`aihire:wkpts:${clanId}:${wk}`, (cur) => { const used = cur || 0; give = Math.max(0, Math.min(pts, cfg.weeklyPointCap - used)); return used + give; }); return { pts: give, gold };
  }
  async record(uid: number, res: 'w' | 'd' | 'l', key: string, info?: { war: string; opp: string }): Promise<void> {
    if (!isHireUid(uid) || !(await this.store.kvPutIfAbsent(`aihire:rec:${key}:${uid}`, this.now()))) return; const n = hireNo(uid);
    await this.store.kvUpdate<HireTeam[]>('aihire:cat', (cur) => (cur || []).map((t) => (t.n === n ? { ...t, [res]: (t[res] || 0) + 1 } : t)));
    await this.store.kvUpdate<any[]>(`aihire:log:${n}`, (cur) => [{ at: this.now(), res, war: info?.war || key.split(':')[0], opp: info?.opp || '' }, ...(cur || [])].slice(0, 30));
  }
  // ── görünümler ──
  private async ctx(c: Clan) { const cfg = await this.cfg(); const d = await this.doc(c.id); const cap = (await import('@fi/shared')).memberCap(c.centerLevel, await this.clans.cfg()); const real = Object.keys(c.members).length; const ai = d.hires.length; const maxAi = Math.min(cfg.maxCount, Math.floor((cap * cfg.maxRatioPct) / 100)); return { cfg, d, cap, real, ai, maxAi, free: cap - real - ai }; }
  private reason(t: HireTeam, x: Awaited<ReturnType<AiHire['ctx']>>, c: Clan, owner?: number): string | null {
    if (!x.cfg.enabled) return 'disabled'; if (!t.active) return 'passive'; if (owner && owner !== c.id) return 'taken'; if (x.d.hires.some((h) => h.n === t.n)) return 'mine'; if (c.centerLevel < x.cfg.minClanLevel[t.tier]) return 'clan_level';
    if (x.free <= 0) return 'clan_full'; if (x.ai >= x.maxAi) return 'ai_limit'; return null;
  }
  async list(uid: number): Promise<any | Err> {
    const c = await this.clans.clanOf(uid); if (!c) return { error: 'no_clan' }; const x = await this.ctx(c); const can = this.clans.can(c, uid, 'war'); const cat = (await this.catalog()).filter((t) => t.active); const owners = new Map<number, number>((await this.store.kvList('aihire:own:')).map((o) => [Number(String(o.key).split(':').pop()), Number(o.value)]));
    return { enabled: x.cfg.enabled, canHire: can, treasury: Math.round(c.balance || 0), cap: x.cap, real: x.real, ai: x.ai, maxAi: x.maxAi, periodDays: x.cfg.periodDays, graceHours: x.cfg.graceHours, refundPct: x.cfg.refundPct, clanLevel: c.centerLevel, minLevels: x.cfg.minClanLevel,
      teams: cat.map((t) => ({ n: t.n, name: t.name, logo: t.logo, level: t.level, power: t.power, tier: t.tier, tierName: TIER_TR[t.tier], style: t.style, styleName: STYLE_TR[t.style], cost: x.cfg.price[t.tier], played: t.w + t.d + t.l, w: t.w, d: t.d, l: t.l, winPct: t.w + t.d + t.l ? Math.round((t.w / (t.w + t.d + t.l)) * 100) : null, reason: this.reason(t, x, c, owners.get(t.n)) })) };
  }
  async info(uid: number, n: number): Promise<any | Err> {
    const c = await this.clans.clanOf(uid); if (!c) return { error: 'no_clan' }; const t = await this.team(n); if (!t || !t.active) return { error: 'not_found' }; const cfg = await this.cfg();
    return { n: t.n, name: t.name, logo: t.logo, level: t.level, power: t.power, tier: t.tier, tierName: TIER_TR[t.tier], style: t.style, styleName: STYLE_TR[t.style], cost: cfg.price[t.tier], w: t.w, d: t.d, l: t.l, played: t.w + t.d + t.l, winPct: t.w + t.d + t.l ? Math.round((t.w / (t.w + t.d + t.l)) * 100) : null, recent: ((await this.store.kvGet(`aihire:log:${n}`)) as any[]) || [], note: 'Sonuçlar sistem simülasyon maçlarından derlenir; kazanma garantisi yoktur.' };
  }
  async hire(uid: number, n: number, confirm: boolean): Promise<{ ok: true; hire: Hire } | Err> {
    return this.clans.run(async () => {
      const cfg = await this.cfg(); if (!cfg.enabled) return { error: 'disabled' }; const c = await this.clans.clanOf(uid); if (!c) return { error: 'no_clan' }; if (!this.clans.can(c, uid, 'war')) return { error: 'forbidden' }; if (confirm !== true) return { error: 'confirm_required' };
      const t = await this.team(n); if (!t || !t.active) return { error: 'not_found' }; const x = await this.ctx(c); const owner = (await this.store.kvGet(`aihire:own:${n}`)) as number | undefined; const why = this.reason(t, x, c, owner); if (why) return { error: why };
      const cost = cfg.price[t.tier]; if (c.balance < cost) return { error: 'insufficient_treasury' };
      if (!(await this.store.kvPutIfAbsent(`aihire:own:${n}`, c.id))) return { error: 'taken' }; // aynı takım aynı anda tek klanda
      const now = this.now(); const d0 = await this.doc(c.id); const key = `aihire:first:${c.id}:${n}:${now}:${d0.pay.length}:${d0.ended.length}`; const r = await this.clans.debitPublic(c, cost, key, `aihire:${n}`, `Yapay zekâ oyuncusu alımı: ${t.name}`, { reserve: false, actor: uid });
      if (r !== 'ok') { await this.store.kvDel(`aihire:own:${n}`); return { error: r === 'insufficient' ? 'insufficient_treasury' : 'payment_failed' }; }
      const d = d0; const h: Hire = { n, uid: t.uid, name: t.name, logo: t.logo, tier: t.tier, power: t.power, style: t.style, cost, hiredAt: now, hiredBy: uid, lastPaid: now, nextDue: now + cfg.periodDays * DAY, status: 'active' };
      d.hires.push(h); d.pay.push({ at: now, n, name: t.name, amount: cost, kind: 'first', ok: true }); d.spent += cost; await this.put(c.id, d); this.audit({ method: 'GAME', path: 'aihire.hire', actorUid: uid, target: c.id, after: { n, name: t.name, cost }, status: 200 }); return { ok: true as const, hire: h };
    });
  }
  async dismiss(uid: number, teamUid: number): Promise<{ ok: true; ended: boolean } | Err> {
    return this.clans.run(async () => {
      const c = await this.clans.clanOf(uid); if (!c) return { error: 'no_clan' }; if (!this.clans.can(c, uid, 'war')) return { error: 'forbidden' }; const d = await this.doc(c.id); const h = d.hires.find((x) => x.uid === teamUid); if (!h) return { error: 'not_found' };
      const done = await this.finish(c.id, d, h, 'dismissed'); await this.put(c.id, d); this.audit({ method: 'GAME', path: 'aihire.dismiss', actorUid: uid, target: c.id, after: { n: h.n }, status: 200 }); return { ok: true as const, ended: done };
    });
  }
  /** Üyeliği bitirir. Savaşta/kuyrukta kullanılıyorsa savaş bozulmadan "ending" durumuna alınır; yeni savaşlara katılamaz, savaş bitince kaldırılır. */
  private async finish(clanId: number, d: ClanDoc, h: Hire, reason: string): Promise<boolean> {
    const busy = (await this.busy?.(clanId).catch(() => [])) || []; if (busy.includes(h.uid)) { if (h.status !== 'ending') { h.status = 'ending'; h.endReason = reason; } return false; }
    d.hires = d.hires.filter((x) => x.n !== h.n); d.ended.push({ n: h.n, name: h.name, at: this.now(), reason }); await this.store.kvDel(`aihire:own:${h.n}`); return true;
  }
  async members(uid: number): Promise<any | Err> {
    const c = await this.clans.clanOf(uid); if (!c) return { error: 'no_clan' }; const d = await this.doc(c.id); const cat = await this.catalog(); const can = this.clans.can(c, uid, 'war');
    return { canManage: can, hires: d.hires.map((h) => { const t = cat.find((x) => x.n === h.n); return { uid: h.uid, n: h.n, name: h.name, logo: h.logo, tier: h.tier, tierName: TIER_TR[h.tier], power: h.power, style: h.style, styleName: STYLE_TR[h.style], cost: h.cost, status: h.status, nextDue: h.nextDue, lastPaid: h.lastPaid, graceUntil: h.graceUntil, w: t?.w || 0, d: t?.d || 0, l: t?.l || 0, level: t?.level || 0 }; }) };
  }
  async finance(uid: number): Promise<any | Err> {
    const c = await this.clans.clanOf(uid); if (!c) return { error: 'no_clan' }; if (!this.clans.can(c, uid, 'viewFinance')) return { error: 'forbidden' }; const d = await this.doc(c.id); const cfg = await this.cfg();
    return { treasury: Math.round(c.balance || 0), total: d.spent, weekly: d.hires.reduce((a, h) => a + h.cost, 0), periodDays: cfg.periodDays, graceHours: cfg.graceHours, refundPct: cfg.refundPct, rows: d.hires.map((h) => ({ name: h.name, weekly: h.cost, lastPaid: h.lastPaid, nextDue: h.nextDue, status: h.status, graceUntil: h.graceUntil })), history: [...d.pay].reverse().slice(0, 60) };
  }
  // ── periyodik ücret / bekleme süresi ──
  async tick(): Promise<{ charged: number; failed: number; ended: number }> {
    const out = { charged: 0, failed: 0, ended: 0 }; const cfg = await this.cfg(); const now = this.now();
    for (const e of await this.store.kvList('aihire:clan:')) {
      const clanId = Number(String(e.key).split(':').pop()); if (!(clanId > 0)) continue;
      await this.clans.run(async () => {
        const d = await this.doc(clanId); if (!d.hires.length) return; const c = await this.clans.getPublic(clanId); let dirty = false;
        if (!c) { for (const h of [...d.hires]) { d.hires = d.hires.filter((x) => x !== h); d.ended.push({ n: h.n, name: h.name, at: now, reason: 'clan_closed' }); await this.store.kvDel(`aihire:own:${h.n}`); out.ended++; } await this.put(clanId, d); return; }
        for (const h of [...d.hires]) {
          if (h.status === 'ending') { if (await this.finish(clanId, d, h, h.endReason || 'ended')) { out.ended++; dirty = true; } continue; }
          if (!cfg.enabled) continue; // sistem kapalı: yeni otomatik tahsilat yapılmaz, üyelik sürer
          if (h.nextDue > now) continue;
          if (h.status === 'active' || h.status === 'grace') {
            const key = `aihire:wk:${clanId}:${h.n}:${h.nextDue}`; const r = await this.clans.debitPublic(c, h.cost, key, `aihire:${h.n}`, `Yapay zekâ oyuncusu haftalık ücreti: ${h.name}`, { reserve: false, actor: null });
            if (r === 'ok' || r === 'dup') { h.lastPaid = now; h.nextDue += cfg.periodDays * DAY; while (h.nextDue <= now) h.nextDue += cfg.periodDays * DAY; h.status = 'active'; delete h.graceUntil; if (r === 'ok') { d.pay.push({ at: now, n: h.n, name: h.name, amount: h.cost, kind: 'weekly', ok: true }); d.spent += h.cost; out.charged++; } dirty = true; }
            else { out.failed++; if (h.status === 'active') { h.status = 'grace'; h.graceUntil = now + cfg.graceHours * 3_600_000; d.pay.push({ at: now, n: h.n, name: h.name, amount: h.cost, kind: 'failed', ok: false }); await this.notify?.(c.leaderId, `aihire:short:${clanId}:${h.n}:${h.nextDue}`, 'hireFunds', `Klan kasasında ${h.name} takımının haftalık ücretini karşılayacak yeterli altın bulunmuyor.`); dirty = true; }
              else if ((h.graceUntil || 0) <= now) { const done = await this.finish(clanId, d, h, 'unpaid'); out.ended++; dirty = true; await this.notify?.(c.leaderId, `aihire:end:${clanId}:${h.n}:${h.nextDue}`, 'hireEnd', `${h.name} takımının üyeliği ücret ödenmediği için sona erdi.`); void done; } }
          }
        }
        if (dirty) await this.put(clanId, d);
      });
    }
    return out;
  }
  /** Klan sohbeti: klanın yapay zekâ oyuncuları nadiren ve işaretli (sim) kısa mesaj yazar; mevcut sohbet kapısı/denetimi dışarıdan uygulanır. */
  async tickChat(clanId: number, allowed: boolean): Promise<boolean> {
    const cfg = await this.cfg(); if (!allowed || !cfg.enabled || !cfg.chat || !(clanId > 0)) return false; const d = await this.doc(clanId); const act = d.hires.filter((h) => h.status !== 'ending'); if (!act.length) return false;
    const t = this.now(); const nk = `aihire:cnext:${clanId}`; const nx = ((await this.store.kvGet(nk)) as number | undefined) || 0; if (t < nx) return false; await this.store.kvPut(nk, t + Math.round((8 + Math.random() * 14) * 60_000));
    const lines = ['Savaş saatini kaçırmayalım.', 'Bugün kadro gücüm iyi görünüyor.', 'Klan görevlerine bakan var mı?', 'Maçı başlatmayı unutmayın, süre akıyor.', 'Taktik önerisi olan var mı?', 'Bu hafta klan sıralamasında yukarı çıkabiliriz.', 'Kasaya katkı yapan herkese teşekkürler.'];
    const h = act[Math.floor(Math.random() * act.length)]; const body = lines[Math.floor(Math.random() * lines.length)]; if (this.clean && !(await this.clean(body).catch(() => true))) return false;
    await this.store.kvUpdate<any[]>(`clanchat:${clanId}`, (cur) => { const l = cur || []; l.push({ id: (l[l.length - 1]?.id || 0) + 1, ts: t, uid: h.uid, name: h.name, body, sim: true, logo: h.logo, tag: 'YZ' }); if (l.length > 300) l.shift(); return l; }); return true;
  }
  // ── yeni klan önerisi ──
  async suggestState(uid: number): Promise<{ show: boolean; reason?: string }> {
    const cfg = await this.cfg(); if (!cfg.enabled || !cfg.suggest) return { show: false, reason: 'off' }; const c = await this.clans.clanOf(uid); if (!c) return { show: false, reason: 'no_clan' }; if (c.leaderId !== uid) return { show: false, reason: 'not_leader' };
    const s = ((await this.store.kvGet(`aihire:sug:${uid}`)) as { never?: boolean; lastAt?: number; n?: number } | undefined) || {}; if (s.never) return { show: false, reason: 'never' }; if (s.lastAt && this.now() - s.lastAt < cfg.suggestGapHours * 3_600_000) return { show: false, reason: 'gap' };
    const x = await this.ctx(c); if (x.real + x.ai >= 5 || x.free <= 0) return { show: false, reason: 'enough' }; return { show: true };
  }
  async suggestAct(uid: number, a: 'shown' | 'later' | 'never' | 'open'): Promise<{ ok: true }> {
    await this.store.kvUpdate<any>(`aihire:sug:${uid}`, (cur) => { const s = { ...(cur || {}) }; if (a === 'never') s.never = true; else s.lastAt = this.now(); s.n = (s.n || 0) + (a === 'shown' ? 1 : 0); return s; }); return { ok: true };
  }
  // ── yönetim ──
  async overview() {
    const cat = await this.catalog(); const cfg = await this.cfg(); const dist: { clanId: number; name: string; ai: number; spent: number; weekly: number }[] = []; let total = 0, spent = 0; const pays: any[] = [];
    for (const e of await this.store.kvList('aihire:clan:')) { const clanId = Number(String(e.key).split(':').pop()); const d = e.value as ClanDoc; const c = await this.clans.getPublic(clanId).catch(() => null); total += d.hires.length; spent += d.spent; if (d.hires.length || d.spent) dist.push({ clanId, name: c?.name || `#${clanId}`, ai: d.hires.length, spent: d.spent, weekly: d.hires.reduce((a, h) => a + h.cost, 0) }); for (const p of d.pay.slice(-20)) pays.push({ ...p, clanId, clan: c?.name || `#${clanId}` }); }
    return { cfg, teams: cat.map((t) => ({ ...t, tierName: TIER_TR[t.tier], styleName: STYLE_TR[t.style], played: t.w + t.d + t.l, winPct: t.w + t.d + t.l ? Math.round((t.w / (t.w + t.d + t.l)) * 100) : null, price: cfg.price[t.tier] })), totalHired: total, totalSpent: spent, distribution: dist.sort((a, b) => b.ai - a.ai).slice(0, 50), payments: pays.sort((a, b) => b.at - a.at).slice(0, 80) };
  }
  async wars(n: number) { return ((await this.store.kvGet(`aihire:log:${n}`)) as any[]) || []; }
}
function hash2(h: number, salt: number) { return hashString(`${h}:${salt}`); }
