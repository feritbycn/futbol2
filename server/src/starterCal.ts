import { creditVerified } from './trust';
// V4.0.7 Aşama 30: yeni menajer takvimi — sunucu: İstanbul günü, hesap başına tek ödül kimliği, kaçırılan gün sonrası devam, onay (ack) ile tekrar teslim koruması.
import { STARTER_DEFAULTS, validateStarter, TZ_OFFSET_MS, type StarterCfg, type StarterDay } from '@fi/shared';
import type { Store } from './store';
type Err = { ok: false; err: string };
interface Acct { claimed: number; lastDay: number; acked: string[]; pending: Record<string, { day: number; reward: StarterDay | { kind: 'money'; amount: number }; verifiedGold?: boolean }>; giftDay: number; startedDay: number }
const dayOf = (t: number) => Math.floor((t + TZ_OFFSET_MS) / 86_400_000);
export class StarterCal {
  private q: Promise<unknown> = Promise.resolve(); constructor(private store: Store, private now: () => number, private audit: (e: any) => void, private exempt: (uid: number) => Promise<boolean> = async () => false) {}
  private lock<T>(f: () => Promise<T>): Promise<T> { if (this.store.withLock) return this.store.withLock('starter', f); const r = this.q.then(f, f); this.q = r.catch(() => undefined); return r; }
  async cfg(): Promise<StarterCfg> { const c = ((await this.store.kvGet('starter:cfg')) as Partial<StarterCfg> | undefined) || {}; return { ...STARTER_DEFAULTS, ...c, gift: { ...STARTER_DEFAULTS.gift, ...(c.gift || {}) } } as StarterCfg; }
  async setCfg(p: Partial<StarterCfg> & { reason?: string }, by: string): Promise<{ ok: true; cfg: StarterCfg } | Err> {
    if (!p.reason || String(p.reason).trim().length < 3) return { ok: false, err: 'reason_required' }; const { reason, ...rest } = p; const b = await this.cfg(); const n: StarterCfg = { ...b, ...(rest as any) }; const bad = validateStarter(n); if (bad.length) return { ok: false, err: 'invalid:' + bad.join(',') };
    n.version = b.version + 1; n.updatedAt = this.now(); n.by = by; await this.store.kvPut('starter:cfg', n); this.audit({ method: 'GAME', path: 'starter.cfg', admin: by, before: b, after: n, reason: String(reason).trim().slice(0, 300) }); return { ok: true, cfg: n };
  }
  private async load(uid: number): Promise<Acct> { return ((await this.store.kvGet(`starter:acct:${uid}`)) as Acct | undefined) || { claimed: 0, lastDay: -1, acked: [], pending: {}, giftDay: -1, startedDay: dayOf(this.now()) }; }
  async state(uid: number) {
    const c = await this.cfg(); return this.lock(async () => { const a = await this.load(uid); await this.store.kvPut(`starter:acct:${uid}`, a); const d = dayOf(this.now()); const done = a.claimed >= 7;
      return { enabled: c.enabled, days: c.days, claimed: a.claimed, done, canClaim: c.enabled && !done && a.lastDay < d, nextDay: done ? null : a.claimed + 1, missedDays: a.claimed < 7 && a.lastDay >= 0 ? Math.max(0, d - a.lastDay - 1) : 0, pending: Object.entries(a.pending).map(([rid, v]) => ({ rid, day: v.day, reward: v.reward })), gift: { enabled: c.gift.enabled, money: c.gift.money, canClaim: c.gift.enabled && a.giftDay < d }, resetAt: (d + 1) * 86_400_000 - TZ_OFFSET_MS }; });
  }
  /** Sıradaki günün ödülü. Aynı gün ikinci kez verilmez; teslim onaylanmadıysa (ack yok) aynı ödül kimliğiyle tekrar sunulur. */
  async claim(uid: number): Promise<{ ok: true; rid: string; day: number; reward: StarterDay; again: boolean } | Err> {
    const c = await this.cfg(); if (!c.enabled) return { ok: false, err: 'disabled' };
    return this.lock(async () => { const a = await this.load(uid); const d = dayOf(this.now()); const pend = Object.entries(a.pending).find(([rid]) => rid.startsWith(`sc-${uid}-`)); if (pend) return { ok: true as const, rid: pend[0], day: pend[1].day, reward: pend[1].reward as StarterDay, again: true };
      if (a.claimed >= 7) return { ok: false as const, err: 'completed' }; if (a.lastDay >= d) return { ok: false as const, err: 'already_today' }; const day = a.claimed + 1; const rid = `sc-${uid}-d${day}`; if (!(await this.store.kvPutIfAbsent(`starter:rid:${rid}`, 1))) return { ok: false as const, err: 'duplicate' };
      a.claimed = day; a.lastDay = d; a.pending[rid] = { day, reward: c.days[day - 1], verifiedGold: true }; await this.store.kvPut(`starter:acct:${uid}`, a); return { ok: true as const, rid, day, reward: c.days[day - 1], again: false }; });
  }
  async gift(uid: number): Promise<{ ok: true; rid: string; money: number; again: boolean } | Err> {
    const c = await this.cfg(); if (!c.gift.enabled) return { ok: false, err: 'disabled' };
    return this.lock(async () => { const a = await this.load(uid); const d = dayOf(this.now()); const pend = Object.entries(a.pending).find(([rid]) => rid.startsWith(`sg-${uid}-`)); if (pend) return { ok: true as const, rid: pend[0], money: (pend[1].reward as any).amount, again: true };
      if (a.giftDay >= d) return { ok: false as const, err: 'already_today' }; const rid = `sg-${uid}-${d}`; if (!(await this.store.kvPutIfAbsent(`starter:rid:${rid}`, 1))) return { ok: false as const, err: 'duplicate' }; a.giftDay = d; a.pending[rid] = { day: d, reward: { kind: 'money', amount: c.gift.money }, verifiedGold: true }; await this.store.kvPut(`starter:acct:${uid}`, a); return { ok: true as const, rid, money: c.gift.money, again: false }; });
  }
  async ack(uid: number, rid: string): Promise<{ ok: true; had: boolean }> { return this.lock(async () => { const a = await this.load(uid); const had = !!a.pending[rid]; if (had) { const p = a.pending[rid]; if (p.verifiedGold && p.reward.kind === 'money') await creditVerified(this.store, uid, Number(p.reward.amount), rid); delete a.pending[rid]; a.acked = [...a.acked, rid].slice(-30); await this.store.kvPut(`starter:acct:${uid}`, a); } return { ok: true as const, had }; }); }
  async stats() { const all = await this.store.kvList('starter:acct:'); const by: number[] = Array(8).fill(0); for (const { value } of all) by[Math.min(7, (value as Acct).claimed)]++; return { accounts: all.length, byDays: by.map((n, i) => ({ day: i, accounts: n })) }; }
}
