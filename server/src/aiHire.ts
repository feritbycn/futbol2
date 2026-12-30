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
export const TIER_TR: Record<Tier, string> = { start: 'Başlangıç', mid: 'Orta', strong: 'Pro' };
export interface HireTeam { n: number; uid: number; name: string; logo: string; level: number; power: number; tier: Tier; style: Style; active: boolean; w: number; d: number; l: number; manual?: boolean }
export type PayMethod = 'treasury' | 'personal' | 'treasury_first';
export interface HireCfg {
  enabled: boolean; suggest: boolean; maxRatioPct: number; maxCount: number; minClanLevel: Record<Tier, number>; power: Record<Tier, [number, number]>; price: Record<Tier, number>; tierMax: Record<Tier, number>;
  periodDays: number; graceHours: number; war: boolean; chat: boolean; minReal: number; weeklyPointCap: number; refundPct: number; suggestGapHours: number; winRate: Record<Tier, [number, number]>;
  personalPay: boolean; cooldownMin: number; noticeHours: number;
}
/** V4.3.239: kiralama hakları KLAN MERKEZ SEVİYESİNE göre. Tek kaynak bu tablodur; yönetim paneli ayarları bunu değiştiremez/gevşetemez. */
export const HIRE_LEVELS: { from: number; start: number; mid: number; strong: number }[] = [{ from: 1, start: 5, mid: 0, strong: 0 }, { from: 5, start: 5, mid: 1, strong: 0 }, { from: 10, start: 5, mid: 2, strong: 1 }, { from: 15, start: 5, mid: 3, strong: 2 }];
export const HIRE_MIN_LEVEL: Record<Tier, number> = { start: 1, mid: 5, strong: 10 };
export type Quota = Record<Tier, number> & { total: number };
export function hireQuota(level: number): Quota { const r = HIRE_LEVELS.filter((x) => (Number(level) || 1) >= x.from).pop() || HIRE_LEVELS[0]; return { start: r.start, mid: r.mid, strong: r.strong, total: r.start + r.mid + r.strong }; }
/** Başlangıç 45–60 (ücretsiz), Orta 61–75 (1.000 Altın/hafta), Pro 76–90 (2.500 Altın/hafta). */
export const HIRE_DEFAULTS: HireCfg = {
  enabled: true, suggest: true, maxRatioPct: 100, maxCount: 10, minClanLevel: HIRE_MIN_LEVEL, power: { start: [45, 60], mid: [61, 75], strong: [76, 90] }, price: { start: 0, mid: 1000, strong: 2500 }, tierMax: { start: 5, mid: 3, strong: 2 },
  periodDays: 7, graceHours: 24, war: true, chat: true, minReal: 0, weeklyPointCap: 30, refundPct: 0, suggestGapHours: 48, winRate: { start: [35, 45], mid: [45, 60], strong: [60, 75] },
  personalPay: true, cooldownMin: 60, noticeHours: 24,
};
export interface Hire { n: number; uid: number; name: string; logo: string; tier: Tier; power: number; style: Style; cost: number; hiredAt: number; hiredBy: number; lastPaid: number; nextDue: number; status: 'active' | 'passive' | 'grace' | 'ending'; graceUntil?: number; endReason?: string; slot?: number; src?: 'free' | 'treasury' | 'personal'; key?: string; /** seviye kuralı değişimi beklerken önceki durum */ was?: 'active' | 'passive' }
export interface Pay { at: number; n: number; name: string; amount: number; kind: 'first' | 'weekly' | 'failed' | 'swap'; ok: boolean; src?: 'free' | 'treasury' | 'personal'; key?: string }
export interface Hist { at: number; kind: 'hire' | 'swap' | 'dismiss'; n: number; name: string; from?: string; by: number; reason?: string }
export interface PaySet { method: PayMethod; consent: boolean; by: number; at: number }
interface ClanDoc { hires: Hire[]; pay: Pay[]; spent: number; ended: { n: number; name: string; at: number; reason: string }[]; notified?: Record<string, number>; slotUntil?: Record<number, number>; hist?: Hist[]; /** 1 = V4.3.239 seviye kurallarına bir kez uyumlandı */ rulesV?: number; rules?: RuleLog }
/** Uyumlaştırma kaydı (detay ekranı). `to` yoksa kontenjan boş kaldı. */
export interface RuleLog { at: number; level: number; told?: boolean; changes: { from: string; fromTier: Tier; to?: string; toTier?: Tier; at: number }[] }
const DAY = 86_400_000;
const emptyDoc = (): ClanDoc => ({ hires: [], pay: [], spent: 0, ended: [], slotUntil: {}, hist: [], rulesV: 1 });
const HMIN = 60_000, HHOUR = 3_600_000;
type Err = { error: string };
const pick = <T,>(a: T[], h: number) => a[h % a.length];
export class AiHire {
  /** Savaş servisi: bir oyuncunun aktif savaş/kuyruk kullanımı (savaşı bozmadan ayrılma için). */
  busy?: (clanId: number) => Promise<number[]>;
  notify?: (uid: number, key: string, tpl: string, text: string) => Promise<unknown>;
  audit: (e: any) => void = () => undefined;
  clean?: (t: string) => Promise<boolean>;
  constructor(private store: Store, private clans: ClanService, private now: () => number = Date.now) {}
  async cfg(): Promise<HireCfg> { const c = ((await this.store.kvGet('aihire:cfg')) as Partial<HireCfg>) || {}; /* seviye sınırları kayıtlı ayardan OKUNMAZ (HIRE_LEVELS) */ return { ...HIRE_DEFAULTS, ...c, maxCount: HIRE_DEFAULTS.maxCount, maxRatioPct: HIRE_DEFAULTS.maxRatioPct, minClanLevel: { ...HIRE_DEFAULTS.minClanLevel }, power: { ...HIRE_DEFAULTS.power, ...(c.power || {}) }, tierMax: { ...HIRE_DEFAULTS.tierMax }, price: { ...HIRE_DEFAULTS.price, ...(c.price || {}) }, winRate: { ...HIRE_DEFAULTS.winRate, ...(c.winRate || {}) } }; }
  async setCfg(p: any, by: string): Promise<{ ok: true; cfg: HireCfg } | { ok: false; err: string }> {
    if (!p?.reason || String(p.reason).trim().length < 3) return { ok: false, err: 'reason_required' }; const b = await this.cfg(); const c = p.cfg || {}; const n: HireCfg = JSON.parse(JSON.stringify(b)); const int = (v: any, lo: number, hi: number) => Number.isInteger(v) && v >= lo && v <= hi;
    for (const k of ['enabled', 'suggest', 'war', 'chat'] as const) if (c[k] !== undefined) { if (typeof c[k] !== 'boolean') return { ok: false, err: 'invalid:' + k }; n[k] = c[k]; }
    const nums: [keyof HireCfg, number, number][] = [['maxRatioPct', 0, 100], ['maxCount', 0, 100], ['periodDays', 1, 60], ['graceHours', 1, 240], ['minReal', 0, 10], ['weeklyPointCap', 0, 1000], ['refundPct', 0, 100], ['suggestGapHours', 1, 720]];
    for (const [k, lo, hi] of nums) if (c[k] !== undefined) { if (!int(c[k], lo, hi)) return { ok: false, err: 'invalid:' + k }; (n as any)[k] = c[k]; }
    for (const k of ['minClanLevel', 'price'] as const) if (c[k] !== undefined) for (const t of ['start', 'mid', 'strong'] as const) if (c[k][t] !== undefined) { if (!int(c[k][t], k === 'price' ? 0 : 1, k === 'price' ? 10_000_000 : 100)) return { ok: false, err: `invalid:${k}.${t}` }; n[k][t] = c[k][t]; }
    for (const k of ['power', 'winRate'] as const) if (c[k] !== undefined) for (const t of ['start', 'mid', 'strong'] as const) if (c[k][t] !== undefined) { const v = c[k][t]; if (!Array.isArray(v) || v.length !== 2 || !int(v[0], 1, 99) || !int(v[1], 1, 99) || v[0] > v[1]) return { ok: false, err: `invalid:${k}.${t}` }; n[k][t] = [v[0], v[1]]; }
    for (const k of ['personalPay'] as const) if (c[k] !== undefined) { if (typeof c[k] !== 'boolean') return { ok: false, err: 'invalid:' + k }; n[k] = c[k]; }
    for (const [k, lo, hi] of [['cooldownMin', 0, 10080], ['noticeHours', 1, 168]] as [keyof HireCfg, number, number][]) if (c[k] !== undefined) { if (!int(c[k], lo, hi)) return { ok: false, err: 'invalid:' + k }; (n as any)[k] = c[k]; }
    if (c.tierMax !== undefined) for (const t of ['start', 'mid', 'strong'] as const) if (c.tierMax[t] !== undefined) { if (!int(c.tierMax[t], 0, 100)) return { ok: false, err: 'invalid:tierMax' }; n.tierMax[t] = c.tierMax[t]; }
    n.tierMax = { ...HIRE_DEFAULTS.tierMax }; n.minClanLevel = { ...HIRE_MIN_LEVEL }; n.maxCount = HIRE_DEFAULTS.maxCount; n.maxRatioPct = HIRE_DEFAULTS.maxRatioPct; // seviye kuralı panelden değişmez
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
  async warMembers(clanId: number): Promise<Record<number, any>> { const o: Record<number, any> = {}; for (const h of (await this.doc(clanId)).hires) o[h.uid] = { userId: h.uid, name: h.name, role: 'member', joinedAt: h.hiredAt, ai: true, ending: h.status !== 'active' }; return o; }
  async eligible(clanId: number, uid: number): Promise<boolean> { const h = (await this.doc(clanId)).hires.find((x) => x.uid === uid); return !!h && h.status === 'active'; }
  /** Savaş kadrosu kuralları: yapay zekâ oyuncusu katkısı, gerçek oyuncu şartı ve etkin üyelik. */
  async rosterCheck(clanId: number, roster: number[]): Promise<'ok' | 'ai_disabled' | 'ai_inactive' | 'ai_needs_real'> {
    const ai = roster.filter(isHireUid); if (!ai.length) return 'ok'; const cfg = await this.cfg(); if (!cfg.enabled || !cfg.war) return 'ai_disabled';
    const d = await this.doc(clanId); if (ai.some((u) => { const h = d.hires.find((x) => x.uid === u); return !h || h.status !== 'active'; })) return 'ai_inactive';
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
  private async ctx(c: Clan) { const cfg = await this.cfg(); const d = await this.doc(c.id); const cap = (await import('@fi/shared')).memberCap(c.centerLevel, await this.clans.cfg()); const real = Object.keys(c.members).length; const ai = d.hires.length; const quota = hireQuota(c.centerLevel); const maxAi = quota.total; return { cfg, d, quota, cap, real, ai, maxAi, free: cap - real - ai }; }
  private reason(t: HireTeam, x0: Awaited<ReturnType<AiHire['ctx']>>, c: Clan, owner?: number, excl?: number): string | null {
    const x = excl === undefined ? x0 : { ...x0, d: { ...x0.d, hires: x0.d.hires.filter((h) => h.n !== excl) }, ai: x0.ai - 1, free: x0.free + 1 };
    if (!x.cfg.enabled) return 'disabled'; if (!t.active) return 'passive'; if (owner && owner !== c.id) return 'taken'; if (x.d.hires.some((h) => h.n === t.n)) return 'mine'; if (c.centerLevel < HIRE_MIN_LEVEL[t.tier] || x.quota[t.tier] <= 0) return 'clan_level';
    if (x.free <= 0) return 'clan_full'; if (x.d.hires.filter((h) => h.tier === t.tier).length >= x.quota[t.tier]) return 'tier_limit'; if (x.ai >= x.maxAi) return 'ai_limit'; return null;
  }
  /** Kadro yeri: her zaman en küçük boş numara; o yer bekleme süresindeyse başka boş yer kullanılamaz (bekleme süresi aşılamaz). */
  private nextSlot(d: ClanDoc, max: number, now: number): { slot: number } | { error: string; retryAt?: number } {
    const used = new Set(d.hires.map((h) => h.slot)); for (let s = 1; s <= Math.max(1, max); s++) if (!used.has(s)) { const u = d.slotUntil?.[s] || 0; if (u > now) return { error: 'slot_cooldown', retryAt: u }; return { slot: s }; } return { error: 'ai_limit' };
  }
  // ── ödeme: yöntem, tahsilat (tekil anahtar: aynı maaş iki kez kesilmez) ──
  async paySet(clanId: number): Promise<PaySet> { return ((await this.store.kvGet(`aihire:pay:${clanId}`)) as PaySet | undefined) || { method: 'treasury', consent: false, by: 0, at: 0 }; }
  async setPayMethod(uid: number, method: string, consent: boolean): Promise<{ ok: true; method: PayMethod; consent: boolean } | Err> {
    return this.clans.run(async () => {
      const c = await this.clans.clanOf(uid); if (!c) return { error: 'no_clan' }; if (c.leaderId !== uid) return { error: 'forbidden' }; if (!['treasury', 'personal', 'treasury_first'].includes(method)) return { error: 'invalid' };
      const cfg = await this.cfg(); if (method !== 'treasury') { if (!cfg.personalPay) return { error: 'personal_disabled' }; if (consent !== true) return { error: 'consent_required' }; }
      const v: PaySet = { method: method as PayMethod, consent: method !== 'treasury' && consent === true, by: uid, at: this.now() }; await this.store.kvPut(`aihire:pay:${c.id}`, v); this.audit({ method: 'GAME', path: 'aihire.paymethod', actorUid: uid, target: c.id, after: { method, consent: v.consent }, status: 200 }); return { ok: true as const, method: v.method, consent: v.consent };
    });
  }
  /** Tahsilat. Kişisel bakiye YALNIZ klan liderinin cüzdanından ve yalnız liderin açık onayıyla; başka üyelerden asla. */
  private async charge(c: Clan, amount: number, key: string, ref: string, note: string, actor: number | null, payer?: number): Promise<{ r: 'ok' | 'dup' | 'insufficient'; src: 'free' | 'treasury' | 'personal'; fromBank?: number }> {
    if (!(amount > 0)) return { r: 'ok', src: 'free' }; const cfg = await this.cfg(); const ps = await this.paySet(c.id); const personal = cfg.personalPay && ps.consent && ps.by === c.leaderId && ps.method !== 'treasury';
    const per = async () => { const r = await this.clans.debitWalletUnlocked(c.leaderId, amount, `aihire:${key}`); return { r, src: 'personal' as const }; };
    if (ps.method === 'personal' && personal) return per();
    const t = await this.clans.debitPublic(c, amount, key, ref, note, { reserve: false, actor }); if (t === 'ok' || t === 'dup') return { r: t, src: 'treasury' };
    if (ps.method === 'treasury_first' && personal) return per();
    /* V4.3.33: kasa yetmiyorsa, YALNIZ işlemi başlatan oyuncunun o işlem için verdiği açık onayla kendi bakiyesinden (başkasından asla) */
    if (payer && payer > 0) { const r = await this.clans.debitPersonalUnlocked(payer, amount, `aihire:${key}:p${payer}`); return { r: r.r, src: 'personal', fromBank: r.fromBank }; }
    return { r: 'insufficient', src: 'treasury' };
  }
  private async mig(): Promise<void> {
    if (!(await this.store.kvPutIfAbsent('aihire:mig:v2', this.now()))) return; const D = HIRE_DEFAULTS;
    await this.store.kvUpdate<any>('aihire:cfg', (cur) => (cur ? { ...cur, power: D.power, price: D.price, tierMax: D.tierMax, maxCount: D.maxCount, maxRatioPct: D.maxRatioPct, minClanLevel: D.minClanLevel, minReal: D.minReal } : cur));
    await this.store.kvUpdate<HireTeam[]>('aihire:cat', (cur) => (cur ? cur.map((t) => { const [lo, hi] = D.power[t.tier]; return { ...t, power: Math.min(hi, Math.max(lo, t.power)) }; }) : cur));
    const cat = (await this.catalog()).reduce<Record<number, HireTeam>>((a, t) => { a[t.n] = t; return a; }, {});
    for (const e of await this.store.kvList('aihire:clan:')) { const clanId = Number(String(e.key).split(':').pop()); if (!(clanId > 0)) continue;
      { const d = await this.doc(clanId); let slot = 0; for (const h of d.hires) { h.slot = ++slot; h.cost = D.price[h.tier]; const t = cat[h.n]; if (t) h.power = t.power; if (h.status === 'grace') { h.status = 'passive'; delete h.graceUntil; } h.src = h.src || (h.cost > 0 ? 'treasury' : 'free'); } d.slotUntil = d.slotUntil || {}; d.hist = d.hist || []; await this.put(clanId, d); } }
  }
  async list(uid: number): Promise<any | Err> {
    await this.mig(); const c = await this.clans.clanOf(uid); if (!c) return { error: 'no_clan' }; if (!this.clans.seesAi(c, uid)) return { error: 'forbidden' }; await this.clans.run(async () => { const k = await this.clans.getPublic(c.id); if (k) await this.settleRules(k, await this.doc(c.id)); }); const x = await this.ctx(c); const can = this.clans.can(c, uid, 'finance'); const cat = (await this.catalog()).filter((t) => t.active); const owners = new Map<number, number>((await this.store.kvList('aihire:own:')).map((o) => [Number(String(o.key).split(':').pop()), Number(o.value)]));
    const ns = this.nextSlot(x.d, x.maxAi, this.now()); const ps = await this.paySet(c.id); const tierInfo: Record<string, any> = {}; for (const t of ['start', 'mid', 'strong'] as Tier[]) tierInfo[t] = { name: TIER_TR[t], power: x.cfg.power[t], price: x.cfg.price[t], ...this.tierUse(x.d, c.centerLevel, t) };
    return { enabled: x.cfg.enabled, canHire: can, isLeader: c.leaderId === uid, treasury: Math.round(c.balance || 0), cap: x.cap, real: x.real, ai: x.ai, maxAi: x.maxAi, periodDays: x.cfg.periodDays, noticeHours: x.cfg.noticeHours, cooldownMin: x.cfg.cooldownMin, retryAt: 'error' in ns && ns.error === 'slot_cooldown' ? ns.retryAt || 0 : 0, tierInfo, payMethod: ps.method, payConsent: ps.consent, personalPay: x.cfg.personalPay, refundPct: x.cfg.refundPct, clanLevel: c.centerLevel, minLevels: HIRE_MIN_LEVEL, nextLevel: HIRE_LEVELS.find((l) => l.from > c.centerLevel) || null,
      teams: cat.map((t) => ({ n: t.n, name: t.name, logo: t.logo, level: t.level, power: t.power, tier: t.tier, tierName: TIER_TR[t.tier], style: t.style, styleName: STYLE_TR[t.style], cost: x.cfg.price[t.tier], played: t.w + t.d + t.l, w: t.w, d: t.d, l: t.l, winPct: t.w + t.d + t.l ? Math.round((t.w / (t.w + t.d + t.l)) * 100) : null, reason: this.reason(t, x, c, owners.get(t.n)) })) };
  }
  async info(uid: number, n: number): Promise<any | Err> {
    const c = await this.clans.clanOf(uid); if (!c) return { error: 'no_clan' }; if (!this.clans.seesAi(c, uid)) return { error: 'forbidden' }; const t = await this.team(n); if (!t || !t.active) return { error: 'not_found' }; const cfg = await this.cfg();
    return { n: t.n, name: t.name, logo: t.logo, level: t.level, power: t.power, tier: t.tier, tierName: TIER_TR[t.tier], style: t.style, styleName: STYLE_TR[t.style], cost: cfg.price[t.tier], w: t.w, d: t.d, l: t.l, played: t.w + t.d + t.l, winPct: t.w + t.d + t.l ? Math.round((t.w / (t.w + t.d + t.l)) * 100) : null, recent: ((await this.store.kvGet(`aihire:log:${n}`)) as any[]) || [], note: 'Sonuçlar sistem simülasyon maçlarından derlenir; kazanma garantisi yoktur.' };
  }
  async hire(uid: number, n: number, confirm: boolean, payPersonal = false): Promise<{ ok: true; hire: Hire; fromBank?: number } | Err> {
    return this.clans.run(async () => {
      await this.mig(); const cfg = await this.cfg(); if (!cfg.enabled) return { error: 'disabled' }; const c = await this.clans.clanOf(uid); if (!c) return { error: 'no_clan' }; if (!this.clans.can(c, uid, 'finance')) return { error: 'forbidden' }; if (confirm !== true) return { error: 'confirm_required' };
      const t = await this.team(n); if (!t || !t.active) return { error: 'not_found' }; await this.settleRules(c, await this.doc(c.id)); const x = await this.ctx(c); const owner = (await this.store.kvGet(`aihire:own:${n}`)) as number | undefined; const why = this.reason(t, x, c, owner); if (why) return { error: why };
      const now = this.now(); const sl = this.nextSlot(x.d, x.maxAi, now); if ('error' in sl) return sl; const cost = cfg.price[t.tier]; { const lim = await this.clans.finLimitCheck(c, uid, cost); if (lim) return lim as any; }
      if (!(await this.store.kvPutIfAbsent(`aihire:own:${n}`, c.id))) return { error: 'taken' }; // aynı takım aynı anda tek klanda
      const d = x.d; const key = `aihire:first:${c.id}:${n}:${now}:${d.pay.length}:${d.ended.length}`; const r = await this.charge(c, cost, key, `aihire:${n}`, `Yapay zekâ oyuncusu alımı: ${t.name}`, uid, payPersonal ? uid : undefined);
      if (r.r === 'insufficient') { await this.store.kvDel(`aihire:own:${n}`); return { error: !payPersonal && (await this.paySet(c.id)).method === 'treasury' ? 'insufficient_treasury' : 'insufficient_funds' }; }
      const h: Hire = { n, uid: t.uid, name: t.name, logo: t.logo, tier: t.tier, power: t.power, style: t.style, cost, hiredAt: now, hiredBy: uid, lastPaid: now, nextDue: now + cfg.periodDays * DAY, status: 'active', slot: sl.slot, src: r.src };
      d.hires.push(h); if (cost > 0) { d.pay.push({ at: now, n, name: t.name, amount: cost, kind: 'first', ok: true, src: r.src, key }); d.spent += cost; } (d.hist = d.hist || []).push({ at: now, kind: 'hire', n, name: t.name, by: uid }); d.hist = d.hist.slice(-200); await this.put(c.id, d);
      this.audit({ method: 'GAME', path: 'aihire.hire', actorUid: uid, target: c.id, after: { n, name: t.name, cost, src: r.src }, status: 200 }); return { ok: true as const, hire: h, fromBank: r.fromBank || 0 };
    });
  }
  /** Takımı değiştir: eski takım çıkar (maaşı kesilir, iade yok), yeni takım aynı kadro yerine girer; o yer için bekleme süresi başlar. */
  async swap(uid: number, oldUid: number, newN: number, confirm: boolean, payPersonal = false): Promise<{ ok: true; hire: Hire; retryAt: number; fromBank?: number } | Err> {
    return this.clans.run(async () => {
      await this.mig(); const cfg = await this.cfg(); if (!cfg.enabled) return { error: 'disabled' }; const c = await this.clans.clanOf(uid); if (!c) return { error: 'no_clan' }; if (!this.clans.can(c, uid, 'finance')) return { error: 'forbidden' }; if (confirm !== true) return { error: 'confirm_required' };
      const d = await this.doc(c.id); await this.settleRules(c, d); const old = d.hires.find((h) => h.uid === oldUid); if (!old) return { error: 'not_found' }; const busy = (await this.busy?.(c.id).catch(() => [])) || []; if (old.status === 'ending' || busy.includes(old.uid)) return { error: 'in_war' };
      const now = this.now(); const until = d.slotUntil?.[old.slot || 0] || 0; if (until > now) return { error: 'slot_cooldown', retryAt: until } as any;
      const t = await this.team(newN); if (!t || !t.active) return { error: 'not_found' }; if (t.n === old.n) return { error: 'same_team' }; const x = await this.ctx(c); const owner = (await this.store.kvGet(`aihire:own:${newN}`)) as number | undefined; const why = this.reason(t, x, c, owner, old.n); if (why) return { error: why };
      if (!(await this.store.kvPutIfAbsent(`aihire:own:${newN}`, c.id))) return { error: 'taken' }; const cost = cfg.price[t.tier]; const key = `aihire:swap:${c.id}:${newN}:${now}:${d.pay.length}:${(d.hist || []).length}`; const r = await this.charge(c, cost, key, `aihire:${newN}`, `Yapay zekâ takımı değişimi: ${old.name} → ${t.name}`, uid, payPersonal ? uid : undefined);
      if (r.r === 'insufficient') { await this.store.kvDel(`aihire:own:${newN}`); return { error: !payPersonal && (await this.paySet(c.id)).method === 'treasury' ? 'insufficient_treasury' : 'insufficient_funds' }; }
      d.hires = d.hires.filter((h) => h.n !== old.n); d.ended.push({ n: old.n, name: old.name, at: now, reason: 'swapped' }); await this.store.kvDel(`aihire:own:${old.n}`);
      const h: Hire = { n: t.n, uid: t.uid, name: t.name, logo: t.logo, tier: t.tier, power: t.power, style: t.style, cost, hiredAt: now, hiredBy: uid, lastPaid: now, nextDue: now + cfg.periodDays * DAY, status: 'active', slot: old.slot, src: r.src }; d.hires.push(h);
      const retryAt = now + cfg.cooldownMin * HMIN; d.slotUntil = { ...(d.slotUntil || {}), [old.slot || 0]: retryAt }; if (cost > 0) { d.pay.push({ at: now, n: t.n, name: t.name, amount: cost, kind: 'swap', ok: true, src: r.src, key }); d.spent += cost; }
      (d.hist = d.hist || []).push({ at: now, kind: 'swap', n: t.n, name: t.name, from: old.name, by: uid }); d.hist = d.hist.slice(-200); await this.put(c.id, d); this.audit({ method: 'GAME', path: 'aihire.swap', actorUid: uid, target: c.id, after: { from: old.n, to: t.n, cost }, status: 200 }); return { ok: true as const, hire: h, retryAt, fromBank: r.fromBank || 0 };
    });
  }
  /** Gerçek oyuncu önceliği: klan doluyken lider onayıyla bir YZ takımı çıkarılıp başvuran kabul edilir. */
  async replaceForApplicant(uid: number, aiUid: number, applicant: number, confirm: boolean): Promise<{ ok: true } | Err> {
    if (confirm !== true) return { error: 'confirm_required' };
    const pre = await this.clans.run(async () => {
      const c = await this.clans.clanOf(uid); if (!c) return { error: 'no_clan' } as Err; if (!this.clans.can(c, uid, 'finance')) return { error: 'forbidden' } as Err; if (!c.applications.includes(applicant)) return { error: 'no_application' } as Err;
      const d = await this.doc(c.id); const h = d.hires.find((x) => x.uid === aiUid); if (!h) return { error: 'not_found' } as Err; const done = await this.finish(c.id, d, h, 'real_player', uid); await this.put(c.id, d); if (!done) return { error: 'in_war' } as Err; return null;
    });
    if (pre) return pre; const r = await this.clans.approve(uid, applicant, true); if ((r as any).error) return { error: (r as any).error, removed: true } as any; return { ok: true as const };
  }
  async dismiss(uid: number, teamUid: number): Promise<{ ok: true; ended: boolean } | Err> {
    return this.clans.run(async () => {
      const c = await this.clans.clanOf(uid); if (!c) return { error: 'no_clan' }; if (!this.clans.can(c, uid, 'finance')) return { error: 'forbidden' }; const d = await this.doc(c.id); const h = d.hires.find((x) => x.uid === teamUid); if (!h) return { error: 'not_found' };
      const done = await this.finish(c.id, d, h, 'dismissed', uid); await this.put(c.id, d); this.audit({ method: 'GAME', path: 'aihire.dismiss', actorUid: uid, target: c.id, after: { n: h.n }, status: 200 }); return { ok: true as const, ended: done };
    });
  }
  /** Üyeliği bitirir. Savaşta/kuyrukta kullanılıyorsa savaş bozulmadan "ending" durumuna alınır; yeni savaşlara katılamaz, savaş bitince kaldırılır. Kaldırılan yerde bekleme süresi başlar; gelecekteki maaş iptal, iade yok. */
  private async finish(clanId: number, d: ClanDoc, h: Hire, reason: string, by = 0): Promise<boolean> {
    const busy = (await this.busy?.(clanId).catch(() => [])) || []; if (busy.includes(h.uid)) { if (h.status !== 'ending') { h.status = 'ending'; h.endReason = reason; } return false; }
    const cfg = await this.cfg(); const now = this.now(); d.hires = d.hires.filter((x) => x.n !== h.n); d.ended.push({ n: h.n, name: h.name, at: now, reason }); await this.store.kvDel(`aihire:own:${h.n}`);
    d.slotUntil = { ...(d.slotUntil || {}), [h.slot || 0]: now + cfg.cooldownMin * HMIN }; (d.hist = d.hist || []).push({ at: now, kind: 'dismiss', n: h.n, name: h.name, by, reason }); d.hist = d.hist.slice(-200); return true;
  }
  /** V4.3.253: yetkisiz üyelere giden sade üye satırları (maaş, sınıf, yapay zekâ bilgisi yok). Son aktiflik = takımın son savaş maçı. */
  async memberRows(clanId: number) {
    const d = await this.doc(clanId); if (!d.hires.length) return []; const cat = await this.catalog();
    return Promise.all(d.hires.map(async (h) => { const log = (await this.wars(h.n)).filter((x) => x.at >= h.hiredAt); return { userId: h.uid, name: h.name, role: 'member' as const, perms: {}, lastActive: Math.max(h.hiredAt, Number(log[0]?.at) || 0), joinedAt: h.hiredAt, level: cat.find((x) => x.n === h.n)?.level || 1, online: false, stat: { pts: 0, win: log.filter((x) => x.res === 'w').length } }; }));
  }
  async members(uid: number): Promise<any | Err> {
    await this.mig(); const c = await this.clans.clanOf(uid); if (!c) return { error: 'no_clan' }; if (!this.clans.seesAi(c, uid)) return { canManage: false, hires: [], rules: null }; const d = await this.doc(c.id); const cat = await this.catalog(); const can = this.clans.can(c, uid, 'finance'); const cfg = await this.cfg(); const now = this.now();
    const quota: Record<string, any> = {}; for (const t of ['start', 'mid', 'strong'] as Tier[]) quota[t] = { name: TIER_TR[t], ...this.tierUse(d, c.centerLevel, t) }; const pend = d.hires.filter((h) => h.status === 'ending' && h.endReason === 'level_rules').map((h) => ({ from: h.name, fromTierName: TIER_TR[h.tier] }));
    const rules = d.rules && (pend.length || now - d.rules.at < 14 * DAY) ? { at: d.rules.at, changes: d.rules.changes.map((x) => ({ ...x, fromTierName: TIER_TR[x.fromTier], toTierName: x.toTier ? TIER_TR[x.toTier] : null })), pending: pend } : null;
    return { canManage: can, cooldownMin: cfg.cooldownMin, clanLevel: c.centerLevel, total: { used: d.hires.length, max: hireQuota(c.centerLevel).total }, quota, rules, hires: d.hires.map((h) => { const t = cat.find((x) => x.n === h.n); const until = d.slotUntil?.[h.slot || 0] || 0; return { uid: h.uid, n: h.n, slot: h.slot || 0, name: h.name, logo: h.logo, tier: h.tier, tierName: TIER_TR[h.tier], power: h.power, style: h.style, styleName: STYLE_TR[h.style], cost: h.cost, status: h.status, endReason: h.status === 'ending' ? h.endReason || '' : '', nextDue: h.nextDue, lastPaid: h.lastPaid, swapAt: until > now ? until : 0, w: t?.w || 0, d: t?.d || 0, l: t?.l || 0, level: t?.level || 0 }; }) };
  }
  async finance(uid: number): Promise<any | Err> {
    const c = await this.clans.clanOf(uid); if (!c) return { error: 'no_clan' }; if (!this.clans.seesAi(c, uid)) return { error: 'forbidden' }; const d = await this.doc(c.id); const cfg = await this.cfg(); const ps = await this.paySet(c.id); const paid = d.hires.filter((h) => h.cost > 0 && h.status !== 'ending'); const now = this.now();
    const treasury = Math.round(c.balance || 0); const nextDue = paid.length ? Math.min(...paid.map((h) => h.nextDue)) : 0;
    /* V4.3.164: sonraki ödeme tutarı = o tarihte tahsil edilecek takımların toplamı (yeni ödeme tarihleri aynıysa); yetersizse gerçek eksik tutar. Ek ceza/borç UYDURULMAZ. */
    const nextAmount = paid.filter((h) => h.nextDue === nextDue).reduce((a, h) => a + h.cost, 0); const pendingAmt = d.hires.filter((h) => h.status === 'passive' && h.cost > 0).reduce((a, h) => a + h.cost, 0); const need = Math.max(nextAmount, pendingAmt);
    const state = (h: Hire): 'free' | 'paid' | 'waiting' | 'insufficient' => (!(h.cost > 0) ? 'free' : h.status === 'passive' ? 'insufficient' : h.nextDue <= now || h.status === 'grace' ? 'waiting' : 'paid');
    const txs = new Map<string, string | null>(); const hist = [...d.pay].reverse().slice(0, 60); for (const h of hist) { const k = (h as any).key; if (k && h.ok && !txs.has(k)) txs.set(k, await this.clans.ledgerIdOfKey(c.id, k)); }
    return { treasury, total: d.spent, totalPeriod: 'all', weekly: paid.reduce((a, h) => a + h.cost, 0), periodDays: cfg.periodDays, noticeHours: cfg.noticeHours, refundPct: cfg.refundPct, payMethod: ps.method, payConsent: ps.consent, personalPay: cfg.personalPay, isLeader: c.leaderId === uid, nextDue, nextAmount, serverNow: now, autoPay: cfg.enabled,
      balance: { enough: need === 0 ? true : treasury >= need, need, shortfall: Math.max(0, need - treasury), afterNext: nextAmount > 0 ? treasury - nextAmount : null }, pending: d.hires.filter((h) => h.status === 'passive' && h.cost > 0).map((h) => ({ name: h.name, weekly: h.cost })),
      rows: d.hires.map((h) => ({ name: h.name, logo: h.logo, weekly: h.cost, lastPaid: h.cost > 0 ? h.lastPaid : 0, nextDue: h.cost > 0 ? h.nextDue : 0, status: h.status, free: h.cost === 0, state: state(h) })),
      history: hist.map((h) => ({ ...h, tx: (h as any).key ? txs.get((h as any).key) || null : null, key: undefined })), changes: [...(d.hist || [])].reverse().slice(0, 40) };
  }
  /** Lider ödeme bekleyen takımlar için ödemeyi hemen dener (bakiye eklendiyse). */
  async payNow(uid: number, payPersonal = false): Promise<{ ok: true; paid: number; pending: number; fromBank?: number } | Err> {
    const c0 = await this.clans.clanOf(uid); if (!c0) return { error: 'no_clan' }; if (!this.clans.can(c0, uid, 'viewFinance') || !this.clans.can(c0, uid, 'finance')) return { error: 'forbidden' };
    const o = await this.tickClan(c0.id, payPersonal ? uid : undefined); return { ok: true as const, paid: o.charged, pending: o.failed, fromBank: o.pocket };
  }
  private tierUse(d: ClanDoc, level: number, t: Tier) { const max = hireQuota(level)[t]; const used = d.hires.filter((h) => h.tier === t).length; return { max, used, left: Math.max(0, max - used), locked: max === 0, needLevel: HIRE_MIN_LEVEL[t] }; }
  // ── V4.3.239: seviye kurallarına uyumlaştırma ──
  /** Klan başına TEK SEFER (d.rulesV). Fazla/yasaklı takımlar işaretlenir; boşta olan hemen, savaşta/aramada olan işi bitince değiştirilir. Çağıran klan kilidindedir.
   *  Yeni ücret, ceza, bekleme süresi YOK; ücretliden ücretliye geçişte ödenmiş dönem aynen sürer. Uygun boş takım yoksa bot ÜRETİLMEZ, yer boş kalır. */
  private async settleRules(c: Clan, d: ClanDoc): Promise<void> {
    const now = this.now(); const PEND = (h: Hire) => h.status === 'ending' && h.endReason === 'level_rules'; let dirty = false;
    if (d.rulesV !== 1) {
      const q = hireQuota(c.centerLevel); d.rulesV = 1; dirty = true; const out: Hire[] = [];
      for (const h of d.hires) { if (h.status === 'ending') continue; const o = (await this.store.kvGet(`aihire:own:${h.n}`)) as number | undefined; if (o === undefined) await this.store.kvPutIfAbsent(`aihire:own:${h.n}`, c.id); else if (Number(o) !== c.id) { if ((await this.doc(Number(o))).hires.some((x) => x.n === h.n)) out.push(h); /* aynı takım iki klanda: sahiplik kaydı olmayan bırakır */ else await this.store.kvPut(`aihire:own:${h.n}`, c.id); } }
      for (const t of ['strong', 'mid', 'start'] as Tier[]) out.push(...d.hires.filter((h) => h.tier === t && h.status !== 'ending' && !out.includes(h)).sort((a, b) => Number(b.status === 'active') - Number(a.status === 'active') || b.power - a.power || a.hiredAt - b.hiredAt).slice(q[t]));
      for (const h of out) { h.was = h.status === 'active' ? 'active' : 'passive'; h.status = 'ending'; h.endReason = 'level_rules'; }
      if (out.length) d.rules = { at: now, level: c.centerLevel, changes: [] };
    }
    const wait = d.hires.filter(PEND); const freed: Hire[] = []; const done: RuleLog['changes'] = [];
    if (wait.length) {
      let busy: number[]; try { busy = (await this.busy?.(c.id)) || []; } catch { if (dirty) await this.put(c.id, d); return; } // savaş durumu okunamadıysa dokunma
      const q = hireQuota(c.centerLevel); const cfg = await this.cfg(); const cat = await this.catalog(); const room = (t: Tier) => q[t] - d.hires.filter((h) => h.tier === t && !PEND(h)).length;
      for (const h of wait) {
        if (busy.includes(h.uid)) continue; dirty = true; const own = Number(await this.store.kvGet(`aihire:own:${h.n}`)) === c.id;
        if (own && room(h.tier) > 0) { h.status = h.was || 'active'; delete h.endReason; delete h.was; continue; } // bekleme sırasında klan seviyesi yükseldi: artık kurallara uygun
        const order: Tier[] = h.was === 'passive' ? ['start'] : h.tier === 'strong' ? ['mid', 'start'] : h.tier === 'mid' ? ['start'] : []; if (!own) order.unshift(h.tier); let nw: HireTeam | undefined;
        for (const t of order) { if (nw || room(t) <= 0) continue; for (const x of cat.filter((k) => k.active && k.tier === t && !d.hires.some((y) => y.n === k.n)).sort((a, b) => b.power - a.power || a.n - b.n)) if ((await this.store.kvPutIfAbsent(`aihire:own:${x.n}`, c.id)) || Number(await this.store.kvGet(`aihire:own:${x.n}`)) === c.id) { nw = x; break; } }
        d.hires = d.hires.filter((x) => x !== h); d.ended.push({ n: h.n, name: h.name, at: now, reason: 'level_rules' }); if (own) freed.push(h);
        if (nw) { const cost = cfg.price[nw.tier]; const keep = cost > 0 && h.cost > 0 && h.nextDue > now; d.hires.push({ n: nw.n, uid: nw.uid, name: nw.name, logo: nw.logo, tier: nw.tier, power: nw.power, style: nw.style, cost, hiredAt: now, hiredBy: h.hiredBy, lastPaid: keep ? h.lastPaid : now, nextDue: keep ? h.nextDue : now + cfg.periodDays * DAY, status: 'active', slot: h.slot, src: cost > 0 ? h.src : 'free' }); }
        /* mevcut iade kuralı (panel: refundPct, varsayılan %0): yalnız kasadan ödenmiş ve devredilmeyen kullanılmamış süre */
        if (!(nw && cfg.price[nw.tier] > 0) && cfg.refundPct > 0 && h.cost > 0 && h.src === 'treasury' && h.nextDue > now) { const r = Math.floor((h.cost * Math.min(1, (h.nextDue - now) / (cfg.periodDays * DAY)) * cfg.refundPct) / 100); if (r > 0) await this.clans.creditPublic(c, r, `aihire:rulesrf:${c.id}:${h.n}:${h.nextDue}`, `aihire:${h.n}`, `Yapay zekâ takımı kullanılmayan süre iadesi: ${h.name}`, 'refund'); }
        (d.hist = d.hist || []).push(nw ? { at: now, kind: 'swap', n: nw.n, name: nw.name, from: h.name, by: 0, reason: 'level_rules' } : { at: now, kind: 'dismiss', n: h.n, name: h.name, by: 0, reason: 'level_rules' }); done.push({ from: h.name, fromTier: h.tier, ...(nw ? { to: nw.name, toTier: nw.tier } : {}), at: now });
      }
    }
    const tell = done.length > 0 && !d.rules?.told; if (done.length) { d.hist = (d.hist || []).slice(-200); d.rules = d.rules || { at: now, level: c.centerLevel, changes: [] }; d.rules.changes.push(...done); d.rules.at = now; d.rules.told = true; }
    if (dirty) await this.put(c.id, d); for (const h of freed) await this.store.kvDel(`aihire:own:${h.n}`); // önce yeni kadro kaydı, sonra eski takımın serbest kalması
    if (!done.length) return; this.audit({ method: 'GAME', path: 'aihire.rules', target: c.id, after: { level: c.centerLevel, changes: done }, reason: 'V4.3.239 klan seviyesine göre yapay zekâ takım hakları', status: 200 });
    await this.clans.news(c.id, 'ai_rules', { level: c.centerLevel, changes: done.map((x) => ({ from: x.from, fromTier: TIER_TR[x.fromTier], to: x.to || '', toTier: x.toTier ? TIER_TR[x.toTier] : '' })) }).catch(() => undefined);
    if (tell) await this.notify?.(c.leaderId, `aihire:rules:${c.id}`, 'clanAiRules', c.name);
  }
  // ── periyodik ücret / pasif durum / 24 saat önce bildirim ──
  async tick(): Promise<{ charged: number; failed: number; ended: number }> {
    await this.mig(); const out = { charged: 0, failed: 0, ended: 0 };
    for (const e of await this.store.kvList('aihire:clan:')) { const clanId = Number(String(e.key).split(':').pop()); if (!(clanId > 0)) continue; const o = await this.tickClan(clanId); out.charged += o.charged; out.failed += o.failed; out.ended += o.ended; }
    return out;
  }
  private async tickClan(clanId: number, payer?: number): Promise<{ charged: number; failed: number; ended: number; pocket: number }> {
    const out = { charged: 0, failed: 0, ended: 0, pocket: 0 }; const cfg = await this.cfg(); const now = this.now();
    await this.clans.run(async () => {
      const d = await this.doc(clanId); if (!d.hires.length) return; const c = await this.clans.getPublic(clanId); let dirty = false;
      if (!c) { for (const h of [...d.hires]) { d.hires = d.hires.filter((x) => x !== h); d.ended.push({ n: h.n, name: h.name, at: now, reason: 'clan_closed' }); await this.store.kvDel(`aihire:own:${h.n}`); out.ended++; } await this.put(clanId, d); return; }
      await this.settleRules(c, d);
      for (const h of [...d.hires]) {
        if (h.status === 'ending' && h.endReason === 'level_rules') continue; // savaşı bitince değiştirilecek; maaş kesilmez
        if (h.status === 'ending') { if (await this.finish(clanId, d, h, h.endReason || 'ended')) { out.ended++; dirty = true; } continue; }
        if (h.status === 'grace') { h.status = 'passive'; dirty = true; }
        if (!(h.cost > 0)) continue; // ücretsiz takım: hiçbir koşulda maaş yok
        if (!cfg.enabled) continue; // sistem kapalı: yeni otomatik tahsilat yapılmaz
        if (h.status === 'active' && h.nextDue > now && h.nextDue - now <= cfg.noticeHours * HHOUR) { const nk = `${h.n}:${h.nextDue}`; d.notified = d.notified || {}; if (!d.notified[nk]) { d.notified[nk] = now; dirty = true; await this.notify?.(c.leaderId, `aihire:soon:${clanId}:${nk}`, 'hireDue', `${h.name} takımının haftalık maaşı (${h.cost} Altın) ${cfg.noticeHours} saat içinde tahsil edilecek.`); } }
        if (h.nextDue > now) continue;
        const key = `aihire:wk:${clanId}:${h.n}:${h.nextDue}`; const r = await this.charge(c, h.cost, key, `aihire:${h.n}`, `Yapay zekâ oyuncusu haftalık ücreti: ${h.name}`, null, payer);
        if (r.r === 'ok' || r.r === 'dup') { const was = h.status; h.lastPaid = now; h.nextDue += cfg.periodDays * DAY; while (h.nextDue <= now) h.nextDue += cfg.periodDays * DAY; h.status = 'active'; h.src = r.src; if (r.r === 'ok') { d.pay.push({ at: now, n: h.n, name: h.name, amount: h.cost, kind: 'weekly', ok: true, src: r.src, key }); d.spent += h.cost; out.charged++; out.pocket += r.fromBank || 0; } dirty = true; if (was === 'passive') await this.notify?.(c.leaderId, `aihire:back:${clanId}:${key}`, 'hireBack', `${h.name} takımının maaşı ödendi, takım yeniden aktif.`); }
        else { out.failed++; if (h.status === 'active') { h.status = 'passive'; dirty = true; d.pay.push({ at: now, n: h.n, name: h.name, amount: h.cost, kind: 'failed', ok: false, key }); await this.notify?.(c.leaderId, `aihire:pend:${clanId}:${key}`, 'hirePending', `${h.name} takımının maaşı ödenemedi (bakiye yetersiz). Takım pasif; ödeme yapılınca yeniden aktif olur. Takım klandan çıkarılmadı.`); } }
      }
      if (dirty) await this.put(clanId, d);
    });
    return out;
  }
  /** Klan sohbeti: klanın yapay zekâ oyuncuları nadiren ve işaretli (sim) kısa mesaj yazar; mevcut sohbet kapısı/denetimi dışarıdan uygulanır. */
  async tickChat(clanId: number, allowed: boolean): Promise<boolean> {
    const cfg = await this.cfg(); if (!allowed || !cfg.enabled || !cfg.chat || !(clanId > 0)) return false; const d = await this.doc(clanId); const act = d.hires.filter((h) => h.status === 'active'); if (!act.length) return false;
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
    const owned = new Set((await this.store.kvList('aihire:own:')).map((o) => Number(String(o.key).split(':').pop())));
    const passive: any[] = [], hist: any[] = []; for (const e of await this.store.kvList('aihire:clan:')) { const clanId = Number(String(e.key).split(':').pop()); const d = e.value as ClanDoc; const c = await this.clans.getPublic(clanId).catch(() => null); const cn = c?.name || `#${clanId}`; for (const h of d.hires) if (h.status !== 'active') passive.push({ clanId, clan: cn, name: h.name, status: h.status, cost: h.cost, nextDue: h.nextDue }); for (const x of (d.hist || []).slice(-30)) hist.push({ ...x, clanId, clan: cn }); }
    return { levels: HIRE_LEVELS, passive, history: hist.sort((a, b) => b.at - a.at).slice(0, 100), cfg, teams: cat.map((t) => ({ ...t, owned: owned.has(t.n), tierName: TIER_TR[t.tier], styleName: STYLE_TR[t.style], played: t.w + t.d + t.l, winPct: t.w + t.d + t.l ? Math.round((t.w / (t.w + t.d + t.l)) * 100) : null, price: cfg.price[t.tier] })), totalHired: total, totalSpent: spent, distribution: dist.sort((a, b) => b.ai - a.ai).slice(0, 50), payments: pays.sort((a, b) => b.at - a.at).slice(0, 80) };
  }
  async wars(n: number) { return ((await this.store.kvGet(`aihire:log:${n}`)) as any[]) || []; }
}
function hash2(h: number, salt: number) { return hashString(`${h}:${salt}`); }
