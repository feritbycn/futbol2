// V4.3.21 — Moderatör başvurusu + haftalık performans/ödül sistemi. Tek otorite sunucu.
// Başvuru koşulları (seviye, hesap yaşı, aktif gün, ceza geçmişi, yaş beyanı) sunucuda gerçek kayıttan doğrulanır; istemci yalnız gösterir.
// Kabul = mevcut MODERATÖR rolü (Roles.assign); yeni yetki türü yoktur. Haftalık ödül otomatik YATIRILMAZ: yönetici onaylar → oyuncuya "Ödülü Al" bildirimi → mevcut ödül alma sistemi.
import * as S from '@fi/shared';
import type { Store } from './store';
import { Roles } from './roles';

export type AppState = 'pending' | 'reviewing' | 'info' | 'accepted' | 'rejected' | 'cancelled';
export const STATE_TR: Record<AppState, string> = { pending: 'Başvurun Alındı', reviewing: 'İnceleniyor', info: 'Ek bilgi bekleniyor', accepted: 'Kabul Edildi', rejected: 'Reddedildi', cancelled: 'Geri Çekildi' };
/** Başvuru formundaki günlük süre seçenekleri (sunucu yalnız bunları kabul eder). */
export const DAILY_OPTS = ['30 dakika', '1 saat', '2 saat', '3 saat', '4 saat ve üzeri'] as const;
/** Moderatör kuralları (başvuru onayından önce okunur). */
export const MOD_RULES = ['Tarafsız ve adil davran; kişisel çıkar veya arkadaşlık yüzünden karar verme.', 'Oyuncu bilgilerini, şikâyet içeriklerini ve yönetim kararlarını üçüncü kişilerle paylaşma.', 'Yetkini kendin veya bir arkadaşın lehine kullanma; hesap, altın veya elmas konusunda ayrıcalık isteme.', 'Küfür, hakaret, taciz ve spam gibi ihlallerde kuralları herkese aynı şekilde uygula.', 'Emin olmadığın durumları yönetime ilet; ceza kararlarını kanıta dayandır.', 'Moderatör olduğunu kötüye kullanmak veya kuralları ihlal etmek yetkinin kaldırılmasına neden olur.'];
const ACTIVE: AppState[] = ['pending', 'reviewing', 'info'];
export interface ModReq { minLevel: number; minAgeDays: number; activeDays: number; noPenaltyDays: number; adult: boolean; registered: boolean }
export interface RewardTier { min: number; max: number; gold: number }
export interface ModCfg { version: number; open: boolean; quota: number; req: ModReq; noteMax: number; reapplyDays: number; rewardOn: boolean; rewards: RewardTier[]; /** Veri olmayan bileşen oranı (%). */ neutralPct: number; reviewTarget: number; activeTarget: number }
export const MOD_DEFAULTS: ModCfg = { version: 1, open: false, quota: 5, req: { minLevel: 20, minAgeDays: 30, activeDays: 5, noPenaltyDays: 30, adult: true, registered: true }, noteMax: 500, reapplyDays: 7, rewardOn: true,
  rewards: [{ min: 0, max: 49, gold: 0 }, { min: 50, max: 69, gold: 25_000 }, { min: 70, max: 84, gold: 50_000 }, { min: 85, max: 94, gold: 100_000 }, { min: 95, max: 100, gold: 150_000 }], neutralPct: 80, reviewTarget: 5, activeTarget: 4 };
export const COMPS = [['support', 'Yardımcı destek', 30], ['review', 'Adil şikâyet inceleme', 25], ['accuracy', 'Moderasyon doğruluğu', 25], ['duty', 'Düzenli görev / aktiflik', 10], ['rules', 'Kural uyumu', 10]] as const;
export type CompKey = (typeof COMPS)[number][0];
export interface AppRec { id: string; n: number; uid: number; username: string; team: string; playerId?: string; level: number; ageDays: number; state: AppState; at: number; updatedAt: number; ans: { daily: string; exp: string; why: string; handling: string; note: string; adult: boolean; rules?: boolean }; snap: { checks: Check[] }; infoReq?: { at: number; text: string; reply?: string; replyAt?: number }[]; notes: { at: number; by: string; text: string }[]; hist: { at: number; by: string; state: AppState; text?: string }[]; reason?: string; closedAt?: number }
export interface Check { key: string; label: string; ok: boolean; have: string; need: string; cur?: number; req?: number }
export interface Metrics { reviewed: number; reportsAvailable: number; mismatches: number; opened: number; casesApproved: number; casesRejected: number; appealsWon: number; activeDays: number; sanctions: number }
export interface PerfRec { wk: number; uid: number; username: string; auto: Record<CompKey, number>; metrics: Metrics; over: Partial<Record<CompKey, number>>; abuse: boolean; note: string; score: number; gold: number; state: 'draft' | 'approved' | 'closed'; at: number; by?: string; decidedAt?: number; reason?: string }
export interface ModSrc { level(uid: number): Promise<number>; activeDays(uid: number, from: number, to: number): Promise<number>; sanctionsSince(uid: number, from: number): Promise<number>; reportStats(uid: number, from: number, to: number): Promise<{ reviewed: number; available: number; mismatches: number }>; caseStats(uid: number, from: number, to: number): Promise<{ opened: number; approved: number; rejected: number; appealsWon: number }>; playerId?(uid: number): Promise<string | undefined>; team?(uid: number, fallback: string): Promise<string> }
type Err = { error: string };
const DAY = 86_400_000;
const num = (v: any, lo: number, hi: number) => Number.isInteger(v) && v >= lo && v <= hi;
const txt = (v: any, lo: number, hi: number) => { const s = String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim(); return s.length >= lo && s.length <= hi ? s : null; };

export class ModApply {
  private chain: Promise<unknown> = Promise.resolve();
  audit?: (e: Record<string, any>) => void | Promise<void>;
  notify?: (uid: number, key: string, tpl: 'modAccepted' | 'modRejected' | 'modReward', p: Record<string, string | number>) => Promise<void>;
  grantReward?: (uid: number, it: { wk: number; gold: number; score: number }) => Promise<boolean>;
  constructor(private store: Store, private roles: Roles, private src: ModSrc, private now: () => number = Date.now) {}
  private lock<T>(f: () => Promise<T>): Promise<T> { const r = this.chain.then(f, f); this.chain = r.catch(() => undefined); return r; }
  private au(path: string, by: string, target: string | number, reason: string, before: any, after: any) { try { void this.audit?.({ method: 'GAME', path, admin: by, target, reason: String(reason || '').slice(0, 300), before, after, status: 200 }); } catch { /* denetim hatası işlemi bozmaz */ } }

  // ---------------------------------------------------------------- ayarlar
  async cfg(): Promise<ModCfg> { const c = ((await this.store.kvGet('modapp:cfg')) as Partial<ModCfg> | undefined) || {}; return { ...MOD_DEFAULTS, ...c, req: { ...MOD_DEFAULTS.req, ...(c.req || {}) }, rewards: Array.isArray(c.rewards) && c.rewards.length ? c.rewards : MOD_DEFAULTS.rewards }; }
  async setCfg(p: any, by: string): Promise<{ ok: true; cfg: ModCfg } | Err> {
    if (!p || String(p.reason || '').trim().length < 3) return { error: 'reason_required' }; const b = await this.cfg(); const n: ModCfg = { ...b, req: { ...b.req }, rewards: b.rewards.map((x) => ({ ...x })) };
    if (p.open !== undefined) { if (typeof p.open !== 'boolean') return { error: 'invalid:open' }; n.open = p.open; }
    if (p.rewardOn !== undefined) { if (typeof p.rewardOn !== 'boolean') return { error: 'invalid:rewardOn' }; n.rewardOn = p.rewardOn; }
    for (const [k, lo, hi] of [['quota', 0, 500], ['noteMax', 50, 1000], ['reapplyDays', 0, 365], ['neutralPct', 0, 100], ['reviewTarget', 1, 100], ['activeTarget', 1, 7]] as const) if (p[k] !== undefined) { if (!num(p[k], lo, hi)) return { error: `invalid:${k}` }; (n as any)[k] = p[k]; }
    if (p.req !== undefined) { const r = p.req || {};
      for (const [k, lo, hi] of [['minLevel', 1, 100], ['minAgeDays', 0, 3650], ['activeDays', 0, 7], ['noPenaltyDays', 0, 3650]] as const) if (r[k] !== undefined) { if (!num(r[k], lo, hi)) return { error: `invalid:req.${k}` }; (n.req as any)[k] = r[k]; }
      for (const k of ['adult', 'registered'] as const) if (r[k] !== undefined) { if (typeof r[k] !== 'boolean') return { error: `invalid:req.${k}` }; n.req[k] = r[k]; } }
    if (p.rewards !== undefined) { const t = p.rewards; if (!Array.isArray(t) || t.length < 1 || t.length > 10) return { error: 'invalid:rewards' };
      let prev = -1; for (const x of t) { if (!num(x?.min, 0, 100) || !num(x?.max, 0, 100) || x.min > x.max || x.min !== prev + 1 || !num(x?.gold, 0, 10_000_000)) return { error: 'invalid:rewards' }; prev = x.max; } if (prev !== 100 || t[0].min !== 0) return { error: 'invalid:rewards' };
      n.rewards = t.map((x: any) => ({ min: x.min, max: x.max, gold: x.gold })); }
    n.version = b.version + 1; await this.store.kvPut('modapp:cfg', n); this.au('modapp.cfg', by, 'cfg', p.reason, b, n); return { ok: true, cfg: n };
  }
  maxReward(c: ModCfg) { return Math.max(0, ...c.rewards.map((x) => x.gold)); }
  goldFor(c: ModCfg, score: number) { return c.rewards.find((x) => score >= x.min && score <= x.max)?.gold ?? 0; }
  /** Oyuncuya açık bilgi: yalnız duyuru için gereken alanlar. */
  async pub() { const c = await this.cfg(); return { open: c.open && c.quota > 0, quota: c.quota, maxReward: c.rewardOn ? this.maxReward(c) : 0, req: c.req, noteMax: c.noteMax, rules: MOD_RULES, dailyOpts: DAILY_OPTS }; }

  // ---------------------------------------------------------------- uygunluk
  async eligibility(uid: number): Promise<Check[]> {
    const c = await this.cfg(), u = await this.store.byId(uid), t = this.now(); const out: Check[] = []; const r = c.req;
    out.push({ key: 'registered', label: 'Kayıtlı hesap', ok: !!u && !u.guest && !u.banned, have: !u ? '—' : u.banned ? 'Yasaklı' : u.guest ? 'Misafir' : 'Kayıtlı', need: 'Kayıtlı hesap' });
    const lv = await this.src.level(uid); out.push({ key: 'level', label: 'Menajer seviyesi', ok: lv >= r.minLevel, have: String(lv), need: `En az ${r.minLevel}`, cur: lv, req: r.minLevel });
    const age = u ? Math.floor((t - u.createdAt) / DAY) : 0; out.push({ key: 'age', label: 'Hesap yaşı', ok: age >= r.minAgeDays, have: `${age} gün`, need: `En az ${r.minAgeDays} gün`, cur: age, req: r.minAgeDays });
    const ad = await this.src.activeDays(uid, t - 7 * DAY, t); out.push({ key: 'active', label: 'Son 7 günde aktif gün', ok: ad >= r.activeDays, have: `${ad} gün`, need: `En az ${r.activeDays} gün`, cur: ad, req: r.activeDays });
    const pen = r.noPenaltyDays > 0 ? await this.src.sanctionsSince(uid, t - r.noPenaltyDays * DAY) : 0; out.push({ key: 'penalty', label: `Son ${r.noPenaltyDays} günde ceza`, ok: pen === 0, have: pen ? `${pen} ceza` : 'Yok', need: 'Ceza almamış olmak' });
    if (!r.registered) { const x = out.find((y) => y.key === 'registered')!; x.ok = !!u && !u.banned; }
    return out;
  }

  // ---------------------------------------------------------------- başvuru
  private async idx(uid: number): Promise<string[]> { return ((await this.store.kvGet(`modapp:idx:${uid}`)) as string[] | undefined) || []; }
  async get(id: string): Promise<AppRec | null> { return ((await this.store.kvGet(`modapp:a:${id}`)) as AppRec | undefined) || null; }
  private view(a: AppRec, forAdmin = false) { const o: any = { id: a.id, n: a.n, state: a.state, stateTr: STATE_TR[a.state], at: a.at, updatedAt: a.updatedAt, team: a.team, info: (a.infoReq || []).map((x) => ({ at: x.at, text: x.text, reply: x.reply, replyAt: x.replyAt })), closedAt: a.closedAt };
    if (a.state === 'rejected' && a.reason) o.reason = a.reason; if (forAdmin) Object.assign(o, { uid: a.uid, username: a.username, playerId: a.playerId, level: a.level, ageDays: a.ageDays, ans: a.ans, snap: a.snap, notes: a.notes, hist: a.hist, reason: a.reason }); else o.ans = { daily: a.ans.daily, exp: a.ans.exp, why: a.ans.why, handling: a.ans.handling, note: a.ans.note }; return o; }
  async me(uid: number) {
    const c = await this.cfg(), role = await this.roles.roleOf(uid); const list: AppRec[] = []; for (const id of (await this.idx(uid)).slice(-10)) { const a = await this.get(id); if (a) list.push(a); }
    const cur = list.find((a) => ACTIVE.includes(a.state)); const last = [...list].sort((a, b) => b.at - a.at)[0];
    const u = await this.store.byId(uid); const checks = await this.eligibility(uid); const lvC = checks.find((x) => x.key === 'level'); const agC = checks.find((x) => x.key === 'age');
    return { pub: await this.pub(), isMod: role === 'mod', role, checks, eligible: checks.every((x) => x.ok), acct: { team: this.src.team && u ? await this.src.team(uid, u.username) : u?.username || '', level: lvC?.cur ?? 0, ageDays: agC?.cur ?? 0 }, current: cur ? this.view(cur) : null, last: last && !cur ? this.view(last) : null, reapplyAt: last && last.state === 'rejected' ? last.updatedAt + c.reapplyDays * DAY : 0, history: list.slice().reverse().map((a) => this.view(a)) };
  }
  async apply(uid: number, b: any): Promise<{ ok: true; app: any } | Err> {
    const c = await this.cfg(); if (!c.open || c.quota <= 0) return { error: 'closed' }; const u = await this.store.byId(uid); if (!u || u.guest || u.banned) return { error: 'not_eligible' };
    const role = await this.roles.roleOf(uid); if (role) return { error: 'already_staff' };
    const daily = (DAILY_OPTS as readonly string[]).includes(String(b?.daily)) ? String(b.daily) : null, exp = txt(b?.exp || '', 0, 500), why = txt(b?.why, 10, 1000), handling = txt(b?.handling || '', 0, 700), note = txt(b?.note || '', 0, Math.min(500, c.noteMax));
    if (!daily) return { error: 'invalid:daily' }; if (exp === null) return { error: 'invalid:exp' }; if (!why) return { error: 'invalid:why' }; if (handling === null) return { error: 'invalid:handling' }; if (note === null) return { error: 'invalid:note' };
    if (c.req.adult && b?.adult !== true) return { error: 'adult_required' }; if (b?.rules !== true) return { error: 'rules_required' };
    const checks = await this.eligibility(uid); if (checks.some((x) => !x.ok)) return { error: 'not_eligible' };
    return this.lock(async () => {
      const ids = await this.idx(uid); for (const id of ids.slice(-10)) { const a = await this.get(id); if (!a) continue; if (ACTIVE.includes(a.state)) return { error: 'already_applied' } as Err; if (a.state === 'rejected' && this.now() < a.updatedAt + c.reapplyDays * DAY) return { error: 'reapply_wait' } as Err; }
      const n = (((await this.store.kvGet('modapp:seq')) as number | undefined) || 0) + 1; await this.store.kvPut('modapp:seq', n); const t = this.now();
      const lv = await this.src.level(uid); const a: AppRec = { id: `ma${n}`, n, uid, username: u.username, team: this.src.team ? await this.src.team(uid, u.username) : u.username, playerId: this.src.playerId ? await this.src.playerId(uid) : undefined, level: lv, ageDays: Math.floor((t - u.createdAt) / DAY), state: 'pending', at: t, updatedAt: t, ans: { daily, exp, why, handling, note, adult: !!b?.adult, rules: true }, snap: { checks }, notes: [], hist: [{ at: t, by: 'oyuncu', state: 'pending' }] };
      await this.store.kvPut(`modapp:a:${a.id}`, a); await this.store.kvPut(`modapp:idx:${uid}`, [...ids, a.id].slice(-30)); this.au('modapp.apply', u.username, a.id, 'başvuru', null, { state: 'pending' }); return { ok: true as const, app: this.view(a) };
    });
  }
  async cancel(uid: number, id: string): Promise<{ ok: true } | Err> {
    return this.lock(async () => { const a = await this.get(id); if (!a || a.uid !== uid) return { error: 'not_found' }; if (!ACTIVE.includes(a.state)) return { error: 'not_active' }; const t = this.now(); a.state = 'cancelled'; a.updatedAt = t; a.closedAt = t; a.hist.push({ at: t, by: 'oyuncu', state: 'cancelled' }); await this.store.kvPut(`modapp:a:${id}`, a); this.au('modapp.cancel', a.username, id, 'oyuncu iptali', null, { state: 'cancelled' }); return { ok: true as const }; });
  }
  async reply(uid: number, id: string, text: string): Promise<{ ok: true } | Err> {
    const s = txt(text, 2, 600); if (!s) return { error: 'invalid:text' };
    return this.lock(async () => { const a = await this.get(id); if (!a || a.uid !== uid) return { error: 'not_found' }; if (a.state !== 'info') return { error: 'not_waiting' }; const q = [...(a.infoReq || [])].reverse().find((x) => !x.reply); if (!q) return { error: 'not_waiting' }; const t = this.now(); q.reply = s; q.replyAt = t; a.state = 'reviewing'; a.updatedAt = t; a.hist.push({ at: t, by: 'oyuncu', state: 'reviewing', text: 'Ek bilgi yanıtlandı' }); await this.store.kvPut(`modapp:a:${id}`, a); return { ok: true as const }; });
  }

  // ---------------------------------------------------------------- yönetim
  async list(state?: string) { const out: any[] = []; for (const x of await this.store.kvList('modapp:a:')) { const a = x.value as AppRec; if (!a?.id || (state && a.state !== state)) continue; out.push({ id: a.id, n: a.n, uid: a.uid, username: a.username, team: a.team, playerId: a.playerId, level: a.level, ageDays: a.ageDays, state: a.state, stateTr: STATE_TR[a.state], at: a.at, updatedAt: a.updatedAt }); } return out.sort((a, b) => b.at - a.at); }
  async counts() { const o: Record<string, number> = { pending: 0, reviewing: 0, info: 0, accepted: 0, rejected: 0, cancelled: 0 }; for (const x of await this.store.kvList('modapp:a:')) { const a = x.value as AppRec; if (a?.state) o[a.state] = (o[a.state] || 0) + 1; } return o; }
  async detail(id: string) { const a = await this.get(id); if (!a) return null; const live = await this.eligibility(a.uid); const t = this.now(); const pen = await this.src.sanctionsSince(a.uid, 0); const pen30 = await this.src.sanctionsSince(a.uid, t - 30 * DAY); return { ...this.view(a, true), liveChecks: live, penalties: { total: pen, last30: pen30 }, role: await this.roles.roleOf(a.uid) }; }
  private async mutate(id: string, by: string, f: (a: AppRec, t: number) => Err | null, path: string, reason: string): Promise<{ ok: true; app: any } | Err> {
    return this.lock(async () => { const a = await this.get(id); if (!a) return { error: 'not_found' } as Err; const t = this.now(); const before = a.state; const e = f(a, t); if (e) return e; a.updatedAt = t; await this.store.kvPut(`modapp:a:${id}`, a); this.au(path, by, id, reason, { state: before }, { state: a.state }); return { ok: true as const, app: this.view(a, true) }; });
  }
  review(id: string, by: string) { return this.mutate(id, by, (a, t) => { if (!ACTIVE.includes(a.state)) return { error: 'not_active' }; a.state = 'reviewing'; a.hist.push({ at: t, by, state: 'reviewing' }); return null; }, 'modapp.review', 'incelemeye alındı'); }
  requestInfo(id: string, by: string, text: string) { const s = txt(text, 5, 600); if (!s) return Promise.resolve({ error: 'invalid:text' } as Err); return this.mutate(id, by, (a, t) => { if (!ACTIVE.includes(a.state)) return { error: 'not_active' }; (a.infoReq ||= []).push({ at: t, text: s }); a.state = 'info'; a.hist.push({ at: t, by, state: 'info', text: s }); return null; }, 'modapp.info', s); }
  addNote(id: string, by: string, text: string) { const s = txt(text, 2, 800); if (!s) return Promise.resolve({ error: 'invalid:text' } as Err); return this.mutate(id, by, (a, t) => { a.notes.push({ at: t, by, text: s }); return null; }, 'modapp.note', s); }
  reject(id: string, by: string, reason: string) { const s = txt(reason || '', 0, 400); if (s === null) return Promise.resolve({ error: 'invalid:reason' } as Err); return this.mutate(id, by, (a, t) => { if (!ACTIVE.includes(a.state)) return { error: 'not_active' }; a.state = 'rejected'; a.reason = s; a.closedAt = t; a.hist.push({ at: t, by, state: 'rejected', text: s }); return null; }, 'modapp.reject', s || 'gerekçesiz ret').then(async (o) => { if ('ok' in o) { try { await this.notify?.((o.app as any).uid, `modrej:${id}`, 'modRejected', { reason: s ? `Gerekçe: ${s}` : 'Başvurunu Moderatör Başvurusu ekranından görebilirsin.' }); } catch { /* bildirim hatası ret kararını bozmaz */ } } return o; }); }
  /** Kabul: mevcut MODERATÖR rolü atanır (deneme rolü yok); yalnız moderatör yetkisi. Rol bildirimi yerine tek özel bildirim gönderilir. */
  async accept(id: string, by: string, reason: string): Promise<{ ok: true; app: any } | Err> {
    const s = txt(reason, 3, 400); if (!s) return { error: 'reason_required' };
    return this.lock(async () => {
      const a = await this.get(id); if (!a) return { error: 'not_found' } as Err; if (!ACTIVE.includes(a.state)) return { error: 'not_active' } as Err;
      const cur = await this.roles.roleOf(a.uid); if (cur) return { error: 'already_staff' } as Err;
      const r = await this.roles.assign(Roles.CONSOLE_ACTOR, a.uid, 'mod', { reason: `Moderatör başvurusu kabul edildi (${a.id}): ${s}`, confirm: true, silent: true }); if ('error' in r) return r;
      const t = this.now(); a.state = 'accepted'; a.reason = s; a.closedAt = t; a.updatedAt = t; a.hist.push({ at: t, by, state: 'accepted', text: s }); await this.store.kvPut(`modapp:a:${id}`, a);
      const c = await this.cfg(); if (c.quota > 0) { await this.store.kvPut('modapp:cfg', { ...c, quota: c.quota - 1, open: c.quota - 1 > 0 ? c.open : false }); }
      this.au('modapp.accept', by, id, s, { state: 'active' }, { state: 'accepted', role: 'mod', uid: a.uid });
      try { await this.notify?.(a.uid, `modacc:${a.id}`, 'modAccepted', { name: a.team }); } catch { /* bildirim hatası kabulü bozmaz */ }
      return { ok: true as const, app: this.view(a, true) };
    });
  }
  async removeMod(uid: number, by: string, reason: string): Promise<{ ok: true } | Err> {
    const s = txt(reason, 3, 400); if (!s) return { error: 'reason_required' }; if ((await this.roles.roleOf(uid)) !== 'mod') return { error: 'not_mod' };
    const r = await this.roles.remove(Roles.CONSOLE_ACTOR, uid, { reason: `Moderatör yetkisi kaldırıldı: ${s}`, confirm: true }); if ('error' in r) return r; this.au('modapp.remove', by, uid, s, { role: 'mod' }, { role: null }); return { ok: true };
  }

  // ---------------------------------------------------------------- haftalık performans
  static weekRange(wk: number) { const end = S_weekEnd(wk); return { from: end - 7 * DAY, to: end }; }
  private async metricsFor(uid: number, wk: number): Promise<Metrics> {
    const { from, to } = ModApply.weekRange(wk); const rs = await this.src.reportStats(uid, from, to), cs = await this.src.caseStats(uid, from, to);
    return { reviewed: rs.reviewed, reportsAvailable: rs.available, mismatches: rs.mismatches, opened: cs.opened, casesApproved: cs.approved, casesRejected: cs.rejected, appealsWon: cs.appealsWon, activeDays: await this.src.activeDays(uid, from, to), sanctions: await this.src.sanctionsSince(uid, from) - await this.src.sanctionsSince(uid, to) };
  }
  /** Bileşen oranları 0–1. Şikâyeti az hafta cezalandırılmaz: iş yükü yoksa ilgili bileşen tam sayılır; iş yükü var ama veri yoksa nötr oran kullanılır. */
  async autoComps(m: Metrics, c: ModCfg): Promise<Record<CompKey, number>> {
    const nz = c.neutralPct / 100, quiet = m.reportsAvailable === 0, clamp = (x: number) => Math.max(0, Math.min(1, x));
    const work = m.reviewed + m.opened, target = Math.min(c.reviewTarget, Math.max(1, m.reportsAvailable));
    const support = quiet && work === 0 ? 1 : clamp(work / target);
    const review = m.reviewed === 0 ? (quiet ? 1 : nz) : clamp(1 - m.mismatches / m.reviewed);
    const decided = m.casesApproved + m.casesRejected; const accBase = decided === 0 ? (quiet ? 1 : nz) : m.casesApproved / decided; const accuracy = clamp(accBase - 0.25 * m.appealsWon);
    const duty = clamp(m.activeDays / c.activeTarget); const rules = clamp(1 - 0.5 * m.sanctions);
    const r = (x: number) => Math.round(x * 100) / 100; return { support: r(support), review: r(review), accuracy: r(accuracy), duty: r(duty), rules: r(rules) };
  }
  private calc(p: { auto: Record<CompKey, number>; over: Partial<Record<CompKey, number>>; abuse: boolean }) { let s = 0; for (const [k, , mx] of COMPS) { const o = p.over[k]; const v = o !== undefined ? o : p.auto[k] * mx; s += k === 'rules' && p.abuse ? 0 : Math.max(0, Math.min(mx, v)); } return Math.round(s); }
  async perf(wk: number, uid: number): Promise<PerfRec | null> { return ((await this.store.kvGet(`modapp:perf:${wk}:${uid}`)) as PerfRec | undefined) || null; }
  /** Haftalık taslakları oluşturur/yeniler (onaylanmış kayıtlara dokunmaz). */
  async evaluate(wk: number, by = 'sistem'): Promise<PerfRec[]> {
    if (!Number.isInteger(wk) || wk < 0) return []; const c = await this.cfg(); const out: PerfRec[] = [];
    for (const m of await this.roles.members()) { if (m.role !== 'mod' || m.status !== 'active') continue; const uid = m.id as number; const ex = await this.perf(wk, uid); if (ex && ex.state !== 'draft') { out.push(ex); continue; }
      const metrics = await this.metricsFor(uid, wk); const auto = await this.autoComps(metrics, c); const rec: PerfRec = { wk, uid, username: m.username, auto, metrics, over: ex?.over || {}, abuse: ex?.abuse || false, note: ex?.note || '', score: 0, gold: 0, state: 'draft', at: this.now() };
      rec.score = this.calc(rec); rec.gold = c.rewardOn ? this.goldFor(c, rec.score) : 0; await this.store.kvPut(`modapp:perf:${wk}:${uid}`, rec); out.push(rec); }
    return out.sort((a, b) => b.score - a.score);
  }
  async listPerf(wk: number) { const out: PerfRec[] = []; for (const x of await this.store.kvList(`modapp:perf:${wk}:`)) out.push(x.value as PerfRec); return out.sort((a, b) => b.score - a.score); }
  async setEval(wk: number, uid: number, p: any, by: string): Promise<{ ok: true; rec: PerfRec } | Err> {
    if (!txt(p?.reason, 3, 300)) return { error: 'reason_required' };
    return this.lock(async () => { const r = await this.perf(wk, uid); if (!r) return { error: 'not_found' } as Err; if (r.state !== 'draft') return { error: 'already_decided' } as Err; const c = await this.cfg(); const b = { ...r, over: { ...r.over } };
      if (p.over !== undefined) { if (typeof p.over !== 'object' || !p.over) return { error: 'invalid:over' } as Err; const o: Partial<Record<CompKey, number>> = {}; for (const [k, , mx] of COMPS) { const v = p.over[k]; if (v === undefined || v === null || v === '') continue; if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > mx) return { error: `invalid:over.${k}` } as Err; o[k] = Math.round(v * 10) / 10; } r.over = o; }
      if (p.abuse !== undefined) { if (typeof p.abuse !== 'boolean') return { error: 'invalid:abuse' } as Err; r.abuse = p.abuse; } if (p.note !== undefined) r.note = String(p.note).slice(0, 600);
      r.score = this.calc(r); r.gold = c.rewardOn ? this.goldFor(c, r.score) : 0; await this.store.kvPut(`modapp:perf:${wk}:${uid}`, r); this.au('modapp.perf.eval', by, `${wk}:${uid}`, p.reason, { over: b.over, abuse: b.abuse, score: b.score }, { over: r.over, abuse: r.abuse, score: r.score }); return { ok: true as const, rec: r }; });
  }
  /** Onay: hafta başına tek ödül. Ödül yatırılmaz; oyuncuya "Ödülü Al" bildirimi/penceresi gider. */
  async approve(wk: number, uid: number, by: string, o: { gold?: number; reason: string }): Promise<{ ok: true; rec: PerfRec; granted: boolean } | Err> {
    if (!txt(o?.reason, 3, 300)) return { error: 'reason_required' }; if (wk >= S.weekKey(this.now())) return { error: 'week_not_ended' };
    return this.lock(async () => { const r = await this.perf(wk, uid); if (!r) return { error: 'not_found' } as Err; if (r.state !== 'draft') return { error: 'already_decided' } as Err; const c = await this.cfg();
      let gold = c.rewardOn ? r.gold : 0; if (o.gold !== undefined) { if (!num(o.gold, 0, 10_000_000)) return { error: 'invalid:gold' } as Err; gold = o.gold; } if ((await this.roles.roleOf(uid)) !== 'mod' && gold > 0) return { error: 'not_mod' } as Err;
      const t = this.now(); let granted = false; if (gold > 0) { granted = (await this.grantReward?.(uid, { wk, gold, score: r.score })) ?? false; if (!granted) return { error: 'grant_failed' } as Err; }
      r.state = gold > 0 ? 'approved' : 'closed'; r.gold = gold; r.by = by; r.decidedAt = t; r.reason = String(o.reason).slice(0, 300); await this.store.kvPut(`modapp:perf:${wk}:${uid}`, r); this.au('modapp.perf.approve', by, `${wk}:${uid}`, o.reason, { state: 'draft' }, { state: r.state, gold, score: r.score });
      if (granted) { try { await this.notify?.(uid, `modrew:${wk}`, 'modReward', { text: `Haftalık moderatör performansın değerlendirildi. ${gold.toLocaleString('tr-TR')} Altın ödül kazandın!`, gold, score: r.score }); } catch { /* bildirim hatası ödülü bozmaz */ } }
      return { ok: true as const, rec: r, granted }; });
  }
  async rejectReward(wk: number, uid: number, by: string, reason: string): Promise<{ ok: true } | Err> {
    if (!txt(reason, 3, 300)) return { error: 'reason_required' };
    return this.lock(async () => { const r = await this.perf(wk, uid); if (!r) return { error: 'not_found' } as Err; if (r.state !== 'draft') return { error: 'already_decided' } as Err; r.state = 'closed'; r.gold = 0; r.by = by; r.decidedAt = this.now(); r.reason = String(reason).slice(0, 300); await this.store.kvPut(`modapp:perf:${wk}:${uid}`, r); this.au('modapp.perf.reject', by, `${wk}:${uid}`, reason, { state: 'draft' }, { state: 'closed' }); return { ok: true as const }; });
  }
  async rewardHistory(limit = 100) { const out: PerfRec[] = []; for (const x of await this.store.kvList('modapp:perf:')) { const p = x.value as PerfRec; if (p && p.state !== 'draft') out.push(p); } return out.sort((a, b) => (b.decidedAt || 0) - (a.decidedAt || 0)).slice(0, limit); }
  /** Moderatörün kendi görev ekranı: yalnız kendi verisi (başka moderatörlerin özel bilgisi yok). */
  async duty(uid: number) {
    if ((await this.roles.roleOf(uid)) !== 'mod') return { error: 'not_mod' } as Err; const c = await this.cfg(); const wk = S.weekKey(this.now()); const metrics = await this.metricsFor(uid, wk); const auto = await this.autoComps(metrics, c);
    const prov = this.calc({ auto, over: {}, abuse: false }); const past: any[] = []; for (const x of await this.store.kvList('modapp:perf:')) { const p = x.value as PerfRec; if (p && p.uid === uid && p.state !== 'draft') past.push({ wk: p.wk, score: p.score, gold: p.gold, state: p.state }); }
    return { wk, score: prov, gold: c.rewardOn ? this.goldFor(c, prov) : 0, comps: COMPS.map(([k, l, mx]) => ({ key: k, label: l, max: mx, value: Math.round(auto[k] * mx * 10) / 10 })), metrics: { activeDays: metrics.activeDays, reviewed: metrics.reviewed, successful: metrics.casesApproved, mistakes: metrics.mismatches + metrics.casesRejected + metrics.appealsWon }, rewardOn: c.rewardOn, tiers: c.rewards, past: past.sort((a, b) => b.wk - a.wk).slice(0, 12), note: 'Ödül garanti değildir; haftalık performansa göre yönetim onayıyla verilir.' };
  }
}
const S_weekEnd = (wk: number) => ((wk + 1) * 7 - 3) * 86_400_000 - S.TZ_OFFSET_MS;
