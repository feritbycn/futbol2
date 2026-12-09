// Disiplin / reklam ödülleri sunucu servisi: gerçek sunucu saatiyle (İstanbul günü) hak sayar, nonce ile tek ödül verir.
// Reklam tamamlanmadan ödül yok; süresi dolan/yarım kalan nonce hak tüketmez. Test modunda (ssv yok) commit() doğrudan çağrılabilir.
import { randomBytes } from 'crypto';
import * as S from '@fi/shared';
import type { Store } from './store';

type Err = { error: string };
export type AdCat = 'penalty' | 'health' | 'fitness' | 'morale' | 'training' | 'stadium' | 'scout' | 'clan';
interface Pend { cat: AdCat; pid: string; pen?: string; kind?: S.PenaltyKind; exp: number }
interface UState { day: number; total: number; cats: Record<string, number>; players: string[]; byTarget: Record<string, number>; pen: Record<string, number>; penDay: Record<string, number>; pend: Record<string, Pend>; done: string[]; log: any[] }
const CAT_LIMIT = (cat: AdCat, c: S.DiscCfg) => (cat === 'penalty' ? c.catAdsPerDay : c.limits[cat]);
const RESERVE_MS = 10 * 60_000;

export class DiscService {
  private chain: Promise<unknown> = Promise.resolve();
  constructor(private store: Store, private now: () => number = Date.now) {}
  private lock<T>(f: () => Promise<T>): Promise<T> { const r = this.chain.then(f, f); this.chain = r.catch(() => undefined); return r; }
  async cfg(): Promise<S.DiscCfg> { return S.mergeDiscCfg(await this.store.kvGet('disccfg')); }
  async setCfg(o: any): Promise<S.DiscCfg> { const c = S.mergeDiscCfg({ ...(await this.cfg()), ...o, limits: { ...(await this.cfg()).limits, ...(o?.limits || {}) }, reward: { ...(await this.cfg()).reward, ...(o?.reward || {}) }, adsRequired: { ...(await this.cfg()).adsRequired, ...(o?.adsRequired || {}) } }); await this.store.kvPut('disccfg', c); return c; }
  private async load(uid: number): Promise<UState> {
    const day = S.istDay(this.now()); const u = (await this.store.kvGet(`disc:${uid}`)) as UState | undefined;
    if (!u) return { day, total: 0, cats: {}, players: [], byTarget: {}, pen: {}, penDay: {}, pend: {}, done: [], log: [] };
    if (u.day !== day) { u.day = day; u.total = 0; u.cats = {}; u.players = []; u.byTarget = {}; u.penDay = {}; } // ceza ilerlemesi (pen) günler arası KALIR
    return u;
  }
  private save(uid: number, u: UState) { u.done = u.done.slice(-300); u.log = u.log.slice(0, 200); return this.store.kvPut(`disc:${uid}`, u); }
  async me(uid: number) { const c = await this.cfg(), u = await this.load(uid); return { day: u.day, total: u.total, cats: u.cats, players: u.players.length, progress: u.pen, resetInMs: S.resetInMs(this.now()), cfg: c, log: u.log.slice(0, 50) }; }

  /** Reklam başlatma: haklar KONTROL edilir ama tüketilmez; yalnız commit (doğrulanmış tamamlanma) tüketir. */
  async start(uid: number, o: { cat: AdCat; pid: string; pen?: string; kind?: S.PenaltyKind; official?: boolean }): Promise<{ nonce: string; need: number; progress: number; expires: number } | Err> {
    return this.lock(async () => {
      const c = await this.cfg(), u = await this.load(uid), t = this.now();
      if (o.official) return { error: 'official_forbidden' }; // resmi klan modunda sportif reklam avantajı yok
      if (!c.adsEnabled) return { error: 'ads_disabled' }; if (u.total >= c.totalAdsPerDay) return { error: 'total_limit' }; if ((u.cats[o.cat] || 0) >= CAT_LIMIT(o.cat, c)) return { error: 'category_limit' };
      let need = 1; let progress = 0;
      if (o.cat === 'penalty') {
        if (!o.pen || !o.kind) return { error: 'invalid' }; const chk = S.canComplete({ day: u.day, total: u.total, cat: u.cats.penalty || 0, players: u.players }, o.pid, o.kind, u.pen[o.pen] || 0, c);
        if (!chk.ok) return { error: chk.reason || 'blocked' }; if ((u.penDay[o.pen] || 0) >= c.perPenaltyPerDay) return { error: 'penalty_daily_limit' }; need = S.adsNeeded(o.kind, c); progress = u.pen[o.pen] || 0;
      } else if (o.cat === 'fitness' || o.cat === 'morale') { if ((u.byTarget[`${o.cat}:${o.pid}`] || 0) >= 1) return { error: 'player_once' }; }
      for (const [k, p] of Object.entries(u.pend)) if (p.exp <= t) delete u.pend[k]; // süresi dolan rezervasyon hak tutmaz
      const nonce = randomBytes(16).toString('hex'); u.pend[nonce] = { cat: o.cat, pid: o.pid, pen: o.pen, kind: o.kind, exp: t + RESERVE_MS }; await this.save(uid, u); return { nonce, need, progress, expires: t + RESERVE_MS };
    });
  }
  /** Doğrulanmış tamamlanma (SSV veya test modu). Aynı nonce ikinci kez ödül vermez; tx tekrarında da vermez. */
  async commit(uid: number, nonce: string, tx?: string): Promise<{ ok: true; reduced: boolean; progress: number; need: number; cat: AdCat } | Err> {
    return this.lock(async () => {
      const c = await this.cfg(), u = await this.load(uid), t = this.now(); const p = u.pend[nonce];
      if (tx && u.done.includes(tx)) return { error: 'duplicate' }; if (!p) return { error: u.done.includes(nonce) ? 'duplicate' : 'unknown_nonce' }; if (p.exp <= t) { delete u.pend[nonce]; await this.save(uid, u); return { error: 'expired' }; }
      if (u.total >= c.totalAdsPerDay || (u.cats[p.cat] || 0) >= CAT_LIMIT(p.cat, c)) { delete u.pend[nonce]; await this.save(uid, u); return { error: 'limit' }; }
      delete u.pend[nonce]; u.done.push(nonce); if (tx) u.done.push(tx); u.total++; u.cats[p.cat] = (u.cats[p.cat] || 0) + 1; let reduced = true, progress = 1, need = 1;
      if (p.cat === 'penalty') { need = S.adsNeeded(p.kind!, c); progress = (u.pen[p.pen!] || 0) + 1; if (!u.players.includes(p.pid)) u.players.push(p.pid);
        if (progress >= need) { delete u.pen[p.pen!]; u.penDay[p.pen!] = 1; } else { u.pen[p.pen!] = progress; reduced = false; } }
      else if (p.cat === 'fitness' || p.cat === 'morale') u.byTarget[`${p.cat}:${p.pid}`] = 1;
      u.log.unshift({ t, id: nonce.slice(0, 8), cat: p.cat, pid: p.pid, pen: p.pen, progress, need, reduced, verified: !!tx || 'test' }); await this.save(uid, u); return { ok: true, reduced, progress, need, cat: p.cat };
    });
  }
  /** Ceza doğal yoldan bitince ilerleme kapatılır. */
  async closePenalty(uid: number, pen: string) { return this.lock(async () => { const u = await this.load(uid); delete u.pen[pen]; await this.save(uid, u); return { ok: true }; }); }
}
