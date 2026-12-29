// V4.0.7 Aşama 28: maç hazırlığı kiralama — sunucu tarafı. Oyun ilerlemesi istemcide; sunucu teklif kimliği/süresi, ilk bedava, günlük reklam limiti,
// tek aktif kiralama ve idempotent maç sayımını doğrular. Kiralık oyuncu satılamaz/takas edilemez/antrenman almaz (istemcide kadroda değildir).
import { RENTAL_DEFAULTS, rentalOffers, validateRental, TZ_OFFSET_MS, type RentalCfg, type RentalOffer } from '@fi/shared';
import type { Store } from './store';
type Err = { ok: false; err: string };
export interface RentalRec { id: string; offerId: string; matches: number; boost: number; left: number; via: 'free' | 'ad'; startedAt: number; status: 'active' | 'done' | 'ended' | 'expired'; endedAt?: number }
interface Acct { n: number; freeUsed: boolean; day: number; adCount: number; active: RentalRec | null; hist: RentalRec[] }
/** Teklif reklam izlenirken yenilenirse izlenen reklam boşa gitmesin: doğrulanmış reklamla kısa süre daha geçerlidir. */
const AD_GRACE = 5 * 60_000;
const dayOf = (t: number) => Math.floor((t + TZ_OFFSET_MS) / 86_400_000);
export class Rental {
  onEnd?: (uid: number, rec: RentalRec) => void; private q: Promise<unknown> = Promise.resolve();
  constructor(private store: Store, private now: () => number, private audit: (e: any) => void, private consumeAd: (uid: number, pid: string) => Promise<boolean | 'ad' | 'free'>) {}
  /** V4.3.244: ücretsiz modda geçerli günlük hak (yoksa ayardaki reklam hakkı). */
  limitHook?: () => Promise<number | undefined>; private async adMax(c: RentalCfg) { const l = await this.limitHook?.(); return l === undefined ? c.dailyAdMax : Math.min(l, c.dailyAdMax); }
  private lock<T>(f: () => Promise<T>): Promise<T> { const r = this.q.then(f, f); this.q = r.catch(() => undefined); return r; }
  async cfg(): Promise<RentalCfg> { const c = ((await this.store.kvGet('rental:cfg')) as Partial<RentalCfg> | undefined) || {}; return { ...RENTAL_DEFAULTS, ...c } as RentalCfg; }
  async setCfg(p: Partial<RentalCfg> & { reason?: string }, by: string): Promise<{ ok: true; cfg: RentalCfg } | Err> {
    if (!p.reason || String(p.reason).trim().length < 3) return { ok: false, err: 'reason_required' }; const { reason, ...rest } = p; const b = await this.cfg(); const n: RentalCfg = { ...b, ...(rest as any) }; const bad = validateRental(n); if (bad.length) return { ok: false, err: 'invalid:' + bad.join(',') };
    n.version = b.version + 1; n.updatedAt = this.now(); n.by = by; await this.store.kvPut('rental:cfg', n); this.audit({ method: 'GAME', path: 'rental.cfg', admin: by, before: b, after: n, reason: String(reason).trim().slice(0, 300) }); return { ok: true, cfg: n };
  }
  private async load(uid: number): Promise<Acct> { const a = (await this.store.kvGet(`rental:acct:${uid}`)) as Acct | undefined; const d = dayOf(this.now()); const x: Acct = a || { n: 0, freeUsed: false, day: d, adCount: 0, active: null, hist: [] }; if (x.day !== d) { x.day = d; x.adCount = 0; } return x; }
  private save(uid: number, a: Acct) { a.hist = a.hist.slice(-20); return this.store.kvPut(`rental:acct:${uid}`, a); }
  private expire(a: Acct, c: RentalCfg) { if (a.active && this.now() - a.active.startedAt > c.maxActiveDays * 86_400_000) { a.active.status = 'expired'; a.active.endedAt = this.now(); a.hist.push(a.active); a.active = null; } }
  async state(uid: number): Promise<{ cfg: Pick<RentalCfg, 'enabled' | 'cap' | 'dailyAdMax' | 'firstFree'>; offers: RentalOffer[]; active: RentalRec | null; freeAvailable: boolean; adLeft: number; resetAt: number }> {
    const c = await this.cfg(); const mx = await this.adMax(c); return this.lock(async () => { const a = await this.load(uid); this.expire(a, c); await this.save(uid, a); const t = this.now();
      return { cfg: { enabled: c.enabled, cap: c.cap, dailyAdMax: c.dailyAdMax, firstFree: c.firstFree }, offers: c.enabled ? rentalOffers(uid, t, c) : [], active: a.active, freeAvailable: c.firstFree && !a.freeUsed, adLeft: Math.max(0, mx - a.adCount), resetAt: (dayOf(t) + 1) * 86_400_000 - TZ_OFFSET_MS }; });
  }
  async start(uid: number, offerId: string, via: 'free' | 'ad'): Promise<{ ok: true; rental: RentalRec } | Err> {
    const c = await this.cfg(); if (!c.enabled) return { ok: false, err: 'disabled' }; const mx = await this.adMax(c);
    return this.lock(async () => {
      const a = await this.load(uid); this.expire(a, c); if (a.active) return { ok: false as const, err: 'already_active' };
      const o = rentalOffers(uid, this.now(), c).find((x) => x.id === offerId) || (via === 'ad' ? rentalOffers(uid, this.now() - AD_GRACE, c).find((x) => x.id === offerId) : undefined); if (!o) return { ok: false as const, err: 'offer_expired' };
      let rv: 'free' | 'ad' = via; if (via === 'free') { if (!c.firstFree || a.freeUsed) return { ok: false as const, err: 'free_used' }; }
      else { if (a.adCount >= mx) return { ok: false as const, err: 'daily_limit' }; const tk = await this.consumeAd(uid, offerId); if (!tk) return { ok: false as const, err: 'ad_not_verified' }; a.adCount++; if (tk === 'free') rv = 'free'; }
      if (via === 'free') a.freeUsed = true; a.n++; const rec: RentalRec = { id: `rn${uid}-${a.n}`, offerId, matches: o.matches, boost: o.boost, left: o.matches, via: rv, startedAt: this.now(), status: 'active' }; a.active = rec; await this.save(uid, a); return { ok: true as const, rental: rec };
    });
  }
  /** Oynanan her maç için bir kez (maç kimliğiyle idempotent). Sıfıra inince biter, bildirim tetiklenir. */
  async played(uid: number, rentalId: string, matchId: string): Promise<{ ok: true; left: number; ended: boolean } | Err> {
    return this.lock(async () => {
      const a = await this.load(uid); const r = a.active; if (!r || r.id !== rentalId) { const h = a.hist.find((x) => x.id === rentalId); return h ? { ok: true as const, left: h.left, ended: true } : { ok: false as const, err: 'no_active' }; }
      if (!(await this.store.kvPutIfAbsent(`rental:m:${uid}:${rentalId}:${matchId}`, 1))) return { ok: true as const, left: r.left, ended: false };
      r.left = Math.max(0, r.left - 1); let ended = false; if (r.left === 0) { r.status = 'done'; r.endedAt = this.now(); a.hist.push(r); a.active = null; ended = true; }
      await this.save(uid, a); if (ended) { try { this.onEnd?.(uid, r); } catch { /* bildirim hatası kiralamayı bozmaz */ } } return { ok: true as const, left: r.left, ended };
    });
  }
  /** İstemci eski oyuncuyu geri yüklediğinde/iptal ettiğinde: idempotent. */
  async end(uid: number, rentalId: string): Promise<{ ok: true; had: boolean }> {
    return this.lock(async () => { const a = await this.load(uid); const r = a.active; if (!r || r.id !== rentalId) return { ok: true as const, had: false }; r.status = 'ended'; r.endedAt = this.now(); a.hist.push(r); a.active = null; await this.save(uid, a); return { ok: true as const, had: true }; });
  }
  async stats(): Promise<{ accounts: number; active: number; started: number; free: number; ad: number }> {
    const all = await this.store.kvList('rental:acct:'); let active = 0, started = 0, free = 0, ad = 0; for (const { value } of all) { const a = value as Acct; if (a.active) active++; started += a.n; for (const h of [...a.hist, ...(a.active ? [a.active] : [])]) { if (h.via === 'free') free++; else ad++; } } return { accounts: all.length, active, started, free, ad };
  }
}
