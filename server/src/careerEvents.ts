// V4.0.7 Aşama 35: günlük kariyer olayları (sunucu): olay kimliği + süre + tekrar önleme + sınırlı rastgelelik (tohumlu) + tek seferlik ödül.
import { EV_DEFAULTS, validateEv, pickTypes, hashString, TZ_OFFSET_MS, type EvCfg, type EvCtx, type EvType } from '@fi/shared';
import type { Store } from './store';
type Err = { ok: false; err: string };
export interface Ev { id: string; type: EvType; day: number; expiresAt: number; state: 'open' | 'active' | 'declined' | 'chosen' | 'claimed' | 'expired'; params: Record<string, any>; choice?: string; outcome?: Record<string, any> }
const dayOf = (t: number) => Math.floor((t + TZ_OFFSET_MS) / 86_400_000);
export class CareerEvents {
  private q: Promise<unknown> = Promise.resolve(); constructor(private store: Store, private now: () => number, private audit: (e: any) => void) {}
  private lock<T>(f: () => Promise<T>): Promise<T> { const r = this.q.then(f, f); this.q = r.catch(() => undefined); return r; }
  async cfg(): Promise<EvCfg> { const c = ((await this.store.kvGet('ev:cfg')) as Partial<EvCfg> | undefined) || {}; return { ...EV_DEFAULTS, ...c, types: { ...EV_DEFAULTS.types, ...(c.types || {}) } } as EvCfg; }
  async setCfg(p: Partial<EvCfg> & { reason?: string }, by: string): Promise<{ ok: true; cfg: EvCfg } | Err> {
    if (!p.reason || String(p.reason).trim().length < 3) return { ok: false, err: 'reason_required' }; const { reason, ...rest } = p; const b = await this.cfg(); const n: EvCfg = { ...b, ...(rest as any), types: { ...b.types, ...((rest as any).types || {}) } }; const bad = validateEv(n); if (bad.length) return { ok: false, err: 'invalid:' + bad.join(',') };
    n.version = b.version + 1; n.updatedAt = this.now(); n.by = by; await this.store.kvPut('ev:cfg', n); this.audit({ method: 'GAME', path: 'ev.cfg', admin: by, before: b, after: n, reason: String(reason).trim().slice(0, 300) }); return { ok: true, cfg: n };
  }
  private params(t: EvType, c: EvCfg, ctx: EvCtx, seed: number): Record<string, any> {
    switch (t) { case 'press': return { topic: ['derby', 'form', 'transfer'][seed % 3] }; case 'playtime': return { playerId: ctx.bench?.id, playerName: ctx.bench?.name };
      case 'sponsor': return { wins: 2, window: 3, reward: c.sponsorReward, sponsor: ['Yıldız Enerji', 'Mavi Kıyı Bankası', 'Kuzey Telekom'][seed % 3] }; case 'fanGoal': return { wins: 1, window: 1, reward: c.fanReward };
      case 'youth': return { discountPct: c.youthDiscountPct, ovr: 52 + (seed % 9), age: 17 + (seed % 3), pot: 68 + (seed % 12) }; }
  }
  /** Bugünün olayları (ilk çağrıda üretilir, sonra sabit). ctx istemciden gelir (yalnız uygunluk; ödül sunucu sınırında). */
  async today(uid: number, ctx: EvCtx): Promise<{ enabled: boolean; events: Ev[]; note: string }> {
    const c = await this.cfg(); return this.lock(async () => { const t = this.now(), d = dayOf(t); const key = `ev:day:${uid}:${d}`; let evs = (await this.store.kvGet(key)) as Ev[] | undefined;
      if (!evs) { evs = pickTypes(uid, d, c, ctx).map((type, i) => ({ id: `ev${uid}-${d}-${i}`, type, day: d, expiresAt: t + c.ttlHours * 3600_000, state: 'open' as const, params: this.params(type, c, ctx, hashString(`${uid}:${d}:${type}`)) })); await this.store.kvPut(key, evs); }
      for (const e of evs) if ((e.state === 'open') && t >= e.expiresAt) e.state = 'expired'; return { enabled: c.enabled, events: evs, note: 'Oyun içi kurgusal olaylar: gerçek sponsor, teklif veya maç verisi değildir.' }; });
  }
  async choose(uid: number, id: string, option: string): Promise<{ ok: true; ev: Ev } | Err> {
    const c = await this.cfg(); return this.lock(async () => { const m = /^ev(\d+)-(\d+)-/.exec(id); if (!m || Number(m[1]) !== uid) return { ok: false as const, err: 'not_found' }; const key = `ev:day:${uid}:${m[2]}`; const evs = (await this.store.kvGet(key)) as Ev[] | undefined; const e = evs?.find((x) => x.id === id); if (!evs || !e) return { ok: false as const, err: 'not_found' };
      if (e.state !== 'open') return { ok: false as const, err: e.state === 'expired' || this.now() >= e.expiresAt ? 'expired' : 'already' }; if (this.now() >= e.expiresAt) { e.state = 'expired'; await this.store.kvPut(key, evs); return { ok: false as const, err: 'expired' }; }
      const r = hashString(`${id}:${option}`) % 100; const s = c.moraleStep; e.choice = option;
      if (option === 'decline') { e.state = 'declined'; e.outcome = {}; }
      else if (e.type === 'press') { if (!['confident', 'calm', 'defend'].includes(option)) return { ok: false as const, err: 'bad_option' }; const good = option === 'calm' ? r < 70 : option === 'confident' ? r < 55 : r < 62; e.state = 'chosen'; e.outcome = { morale: good ? s : -Math.max(1, s - 1), win: good }; }
      else if (e.type === 'playtime') { if (!['promise', 'refuse'].includes(option)) return { ok: false as const, err: 'bad_option' }; e.state = 'chosen'; e.outcome = option === 'promise' ? { playerMorale: 6, note: 'Oyuncuya süre sözü verdin; moral yükseldi.' } : { playerMorale: -4, note: 'Oyuncu memnun değil.' }; }
      else if (e.type === 'sponsor' || e.type === 'fanGoal') { if (option !== 'accept') return { ok: false as const, err: 'bad_option' }; e.state = 'active'; e.outcome = { goal: { wins: e.params.wins, window: e.params.window, reward: e.params.reward } }; }
      else if (e.type === 'youth') { if (option !== 'accept') return { ok: false as const, err: 'bad_option' }; e.state = 'chosen'; e.outcome = { offer: { ovr: e.params.ovr, age: e.params.age, pot: e.params.pot, discountPct: e.params.discountPct } }; }
      await this.store.kvPut(key, evs); return { ok: true as const, ev: e }; });
  }
  /** Hedef ödülü: tek sefer; istemci gerçek maç sonuçlarından hesaplanan ilerlemeyi bildirir; sunucu sınır/sürede doğrular. */
  async claim(uid: number, id: string, progress: { won: number; played: number }): Promise<{ ok: true; reward: number } | Err> {
    return this.lock(async () => { const m = /^ev(\d+)-(\d+)-/.exec(id); if (!m || Number(m[1]) !== uid) return { ok: false as const, err: 'not_found' }; const key = `ev:day:${uid}:${m[2]}`; const evs = (await this.store.kvGet(key)) as Ev[] | undefined; const e = evs?.find((x) => x.id === id); if (!evs || !e) return { ok: false as const, err: 'not_found' };
      if (e.state === 'claimed') return { ok: false as const, err: 'already' }; if (e.state !== 'active') return { ok: false as const, err: 'not_active' }; const g = e.outcome!.goal as { wins: number; window: number; reward: number };
      if (!Number.isInteger(progress.won) || !Number.isInteger(progress.played) || progress.played > g.window || progress.won < g.wins || progress.won > progress.played) return { ok: false as const, err: 'goal_not_met' };
      if (!(await this.store.kvPutIfAbsent(`ev:paid:${id}`, 1))) return { ok: false as const, err: 'already' }; e.state = 'claimed'; await this.store.kvPut(key, evs); return { ok: true as const, reward: g.reward }; });
  }
}
