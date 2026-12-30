import { creditVerified } from './trust';
// V4.3.250 — 7 günlük hediye takvimi (sunucu). Kayıt V4.0.7'den beri aynı anahtardadır (`starter:acct:{uid}`): eski ilerleme ve "bugün alındı" bilgisi korunur.
// Gün, SUNUCU saatine göre Türkiye takvim günüdür. Kaçırılan gün ilerlemeyi sıfırlamaz, birikmez; 7. ödülden sonra ertesi gün yeni döngü başlar.
// Tek seferlik: ilerleme, işlem kimliği (`starter:rid:{rid}`), günlük kaydı ve takviye envanteri aynı kilit altında (PostgreSQL'de tek veritabanı işleminde) yazılır.
// Altın/Elmas/futbolcu paketi oyun kaydına aynı işlem kimliğiyle bir kez işlenir (istemci onayı = ack); yanıt yolda kaybolursa AYNI ödül aynı kimlikle yeniden sunulur, yeni ödül oluşmaz.
import { randomBytes } from 'node:crypto';
import { DAILY_DEFAULTS, DAILY_SOURCE, bundleItems, dailyName, normDaily, TZ_OFFSET_MS, type DailyCfg, type DailyReward } from '@fi/shared';
import type { Store } from './store';
type Err = { ok: false; err: string };
export interface DTx { rid: string; uid: number; day: number; cycle: number; at: number; reward: DailyReward; source: string; st: 'wait' | 'done'; doneAt?: number }
interface Pend { day: number; reward: any; verifiedGold?: boolean; seed?: string; at?: number }
interface Acct { claimed: number; lastDay: number; acked: string[]; pending: Record<string, Pend>; giftDay: number; startedDay: number; /** V4.3.250 */ seq?: number; cycle?: number; /** eski takvimde alınan gün sayısı (elmas mutabakatı için dondurulur) */ legacyN?: number; log?: DTx[] }
export type GrantItems = (uid: number, rid: string, items: Record<string, number>, note: string) => Promise<unknown>;
const DAY = 86_400_000; const dayOf = (t: number) => Math.floor((t + TZ_OFFSET_MS) / DAY);
export const dayKey = (t: number) => new Date(t + TZ_OFFSET_MS).toISOString().slice(0, 10);
export class StarterCal {
  private q: Promise<unknown> = Promise.resolve(); constructor(private store: Store, private now: () => number, private audit: (e: any) => void, private grantItems?: GrantItems) {}
  private lock<T>(f: () => Promise<T>): Promise<T> { if (this.store.withLock) return this.store.withLock('starter', f); const r = this.q.then(f, f); this.q = r.catch(() => undefined); return r; }
  async cfg(): Promise<DailyCfg> { const c = ((await this.store.kvGet('starter:daily')) as Partial<DailyCfg> | undefined) || {}; return { ...DAILY_DEFAULTS, ...c } as DailyCfg; }
  async setCfg(p: { enabled?: unknown; days?: unknown; reason?: unknown }, by: string): Promise<{ ok: true; cfg: DailyCfg } | Err> {
    const reason = String(p.reason ?? '').trim(); if (reason.length < 3) return { ok: false, err: 'reason_required' }; const b = await this.cfg(); const n: DailyCfg = { ...b };
    if (p.enabled !== undefined) { if (typeof p.enabled !== 'boolean') return { ok: false, err: 'invalid:enabled' }; n.enabled = p.enabled; }
    if (p.days !== undefined) { if (!Array.isArray(p.days) || p.days.length !== 7) return { ok: false, err: 'invalid:days' }; const d = p.days.map(normDaily); const i = d.findIndex((x) => !x); if (i >= 0) return { ok: false, err: `invalid:day${i + 1}` }; n.days = d as DailyReward[]; }
    n.version = b.version + 1; n.updatedAt = this.now(); n.by = by; await this.store.kvPut('starter:daily', n); this.audit({ method: 'GAME', path: 'daily-gift.cfg', admin: by, before: b, after: n, reason: reason.slice(0, 300), status: 200 }); return { ok: true, cfg: n };
  }
  private async load(uid: number): Promise<Acct> { return ((await this.store.kvGet(`starter:acct:${uid}`)) as Acct | undefined) || { claimed: 0, lastDay: -1, acked: [], pending: {}, giftDay: -1, startedDay: dayOf(this.now()) }; }
  /** Döngüde tamamlanan gün: 7 tamamlandıysa ertesi gün 0'dan başlar. */
  private pos(a: Acct, d: number) { return a.claimed >= 7 ? (a.lastDay >= d ? 7 : 0) : a.claimed; }
  private taken(a: Acct, d: number) { return a.lastDay >= d || a.giftDay >= d; }
  private pend(a: Acct) { return Object.entries(a.pending).map(([rid, v]) => ({ rid, day: v.day, reward: v.reward, ...(v.seed ? { seed: v.seed } : {}) })); }
  async state(uid: number) {
    const c = await this.cfg(), a = await this.load(uid), t = this.now(), d = dayOf(t), claimed = this.pos(a, d), can = c.enabled && !this.taken(a, d);
    return { enabled: c.enabled, days: c.days, claimed, canClaim: can, nextDay: claimed >= 7 ? 1 : claimed + 1, pending: this.pend(a), now: t, resetAt: (d + 1) * DAY - TZ_OFFSET_MS, cycle: a.cycle || 0 };
  }
  async claim(uid: number): Promise<{ ok: true; rid: string; day: number; reward: DailyReward; seed?: string; again: boolean } | Err> {
    return this.lock(async () => {
      const c = await this.cfg(), a = await this.load(uid), t = this.now(), d = dayOf(t);
      /* bugünkü ödül verilmiş ama oyun kaydına işlendiği onaylanmamışsa: aynı kimlik, aynı ödül */ const p = Object.entries(a.pending).find(([rid, v]) => rid.startsWith(`sc-${uid}-g`) && v.at !== undefined && dayOf(v.at) === d); if (p) return { ok: true as const, rid: p[0], day: p[1].day, reward: p[1].reward, ...(p[1].seed ? { seed: p[1].seed } : {}), again: true };
      if (!c.enabled) return { ok: false as const, err: 'disabled' }; if (this.taken(a, d)) return { ok: false as const, err: 'already_today' };
      const pos = this.pos(a, d), day = pos + 1, reward = c.days[pos]; if (a.seq === undefined) { a.legacyN = a.claimed; a.seq = 0; a.cycle = 0; } if (day === 1 || !a.cycle) a.cycle = (a.cycle || 0) + 1; const rid = `sc-${uid}-g${++a.seq}`;
      const tx: DTx = { rid, uid, day, cycle: a.cycle, at: t, reward, source: DAILY_SOURCE, st: 'wait' }; if (!(await this.store.kvPutIfAbsent(`starter:rid:${rid}`, tx))) return { ok: false as const, err: 'duplicate' };
      a.claimed = day; a.lastDay = d; let seed: string | undefined;
      if (reward.kind === 'bundle') { await this.grantItems?.(uid, rid, bundleItems(reward.bundle, reward.qty) as Record<string, number>, DAILY_SOURCE); tx.st = 'done'; tx.doneAt = t; }
      else { if (reward.kind === 'pack') seed = randomBytes(9).toString('hex'); a.pending[rid] = { day, reward, at: t, verifiedGold: true, ...(seed ? { seed } : {}) }; }
      a.log = [...(a.log || []), tx].slice(-120); await this.store.kvPut(`starter:acct:${uid}`, a); await this.store.kvPut(`dgift:log:${dayKey(t)}:${uid}`, tx); return { ok: true as const, rid, day, reward, ...(seed ? { seed } : {}), again: false };
    });
  }
  async ack(uid: number, rid: string): Promise<{ ok: true; had: boolean }> {
    return this.lock(async () => {
      const a = await this.load(uid); const p = a.pending[rid]; if (!p) return { ok: true as const, had: false }; if (p.verifiedGold && p.reward.kind === 'money') await creditVerified(this.store, uid, Number(p.reward.amount), rid);
      delete a.pending[rid]; a.acked = [...a.acked, rid].slice(-30); const tx = a.log?.find((x) => x.rid === rid); if (tx) { tx.st = 'done'; tx.doneAt = this.now(); await this.store.kvPut(`dgift:log:${dayKey(tx.at)}:${uid}`, tx); } await this.store.kvPut(`starter:acct:${uid}`, a); return { ok: true as const, had: true };
    });
  }
  // ---- V4.3.249 ve öncesi uygulamalar: aynı takvim, aynı günlük tek hak; yalnız gösterim eski biçime çevrilir.
  async legacyState(uid: number) { const s = await this.state(uid); const days = s.days.map((r, i) => (r.kind === 'bundle' ? { kind: 'diamonds', amount: dailyName(r, i + 1) } : r)); return { enabled: s.enabled, days, claimed: s.claimed, done: false, canClaim: s.canClaim, nextDay: s.nextDay, missedDays: 0, pending: s.pending, gift: { enabled: false, money: 0, canClaim: false }, resetAt: s.resetAt }; }
  async legacyClaim(uid: number) { const o = await this.claim(uid); return o.ok && o.reward.kind === 'bundle' ? { ...o, reward: { kind: 'diamonds' as const, amount: 0 } } : o; } /* takviyeler sunucuda zaten envantere eklendi */
  async legacyGift(uid: number): Promise<{ ok: true; rid: string; money: number; again: boolean } | Err> { const a = await this.load(uid); const p = Object.entries(a.pending).find(([rid]) => rid.startsWith(`sg-${uid}-`)); return p ? { ok: true, rid: p[0], money: Number(p[1].reward.amount), again: true } : { ok: false, err: 'already_today' }; }
  // ---- yönetim
  async log(q: { day?: string; uid?: number }): Promise<DTx[]> { if (q.uid) return ((await this.load(q.uid)).log || []).slice().reverse(); const k = /^\d{4}-\d\d-\d\d$/.test(q.day || '') ? q.day! : dayKey(this.now()); return (await this.store.kvList(`dgift:log:${k}:`)).map((x) => x.value as DTx).sort((a, b) => b.at - a.at); }
  async stats() { const l = await this.log({}); const by = Array(7).fill(0) as number[]; let gold = 0, dia = 0; for (const x of l) { by[x.day - 1]++; if (x.reward.kind === 'money') gold += x.reward.amount; if (x.reward.kind === 'diamonds') dia += x.reward.amount; } return { today: l.length, waiting: l.filter((x) => x.st === 'wait').length, byDay: by, gold, diamonds: dia }; }
}
