// Kariyer zamanı (sunucu): günlük ücretsiz maç-tarihine-git hakları (Türkiye saati 00:00'da yenilenir, SUNUCU saati esas), yönetim paneli zaman ayarları.
// Haklar hesap başınadır; oyun içi tarih, cihaz saati, takım değişimi veya yeniden kurulum yeni hak vermez. Aynı istek anahtarı iki kez hak düşürmez.
import express from 'express';
import * as S from '@fi/shared';
import type { Store } from './store';

export interface CareerCfg { waitOpenMin: number; waitClosedMin: number; matchOpenMin: number; matchClosedMin: number; freeJumps: number; adReducePct: number; unlimitedUntil: number; midUntil: number; midJumps: number }
export const DEFAULT_CAREER_CFG: CareerCfg = { waitOpenMin: 15, waitClosedMin: 30, matchOpenMin: 5, matchClosedMin: 10, freeJumps: 3, adReducePct: 50, unlimitedUntil: 4, midUntil: 7, midJumps: 5 };
const RANGE: Record<keyof CareerCfg, [number, number]> = { waitOpenMin: [1, 10080], waitClosedMin: [1, 10080], matchOpenMin: [1, 120], matchClosedMin: [1, 240], freeJumps: [0, 50], adReducePct: [0, 90], unlimitedUntil: [0, 100], midUntil: [0, 100], midJumps: [0, 50] };
export function mergeCareerCfg(o: any): CareerCfg { const c = { ...DEFAULT_CAREER_CFG }; if (!o || typeof o !== 'object') return c; for (const k of Object.keys(c) as (keyof CareerCfg)[]) { const v = Number(o[k]); if (isFinite(v) && o[k] !== null && o[k] !== '' && o[k] !== undefined) { const n = Math.floor(v); if (n >= RANGE[k][0]) c[k] = Math.min(RANGE[k][1], n); } /* alt sınırın altı = geçersiz → yok sayılır */ } return c; }
interface J { day: number; used: number; keys: string[] }
type Err = { error: string; resetInMs?: number };

export class CareerService {
  private chain: Promise<unknown> = Promise.resolve();
  constructor(private store: Store, private now: () => number = Date.now) {}
  private lock<T>(f: () => Promise<T>): Promise<T> { const r = this.chain.then(f, f); this.chain = r.catch(() => undefined); return r; }
  async cfg(): Promise<CareerCfg> { return mergeCareerCfg(await this.store.kvGet('careercfg')); }
  /** Yönetici ayarı yalnız verilen alanları değiştirir; kullanıcıların kullandığı haklar ve ilerlemeleri silinmez. */
  async setCfg(o: any): Promise<CareerCfg> { const c = mergeCareerCfg({ ...(await this.cfg()), ...(o || {}) }); await this.store.kvPut('careercfg', c); return c; }
  private async load(uid: number): Promise<J> { const j = (await this.store.kvGet(`cjump:${uid}`)) as J | undefined; const d = S.istDay(this.now()); return j && j.day === d ? j : { day: d, used: 0, keys: [] }; }
  /** V4.3.33: seviye bazlı günlük hak. Seviye ≤ unlimitedUntil: sınırsız; ≤ midUntil: midJumps; üstü: freeJumps. Seviye sunucu kaydından okunur (sezon değişimi etkilemez). */
  async levelOf(uid: number): Promise<number> { const v = (await this.store.kvGet(`level:${uid}`)) as number | undefined; return Math.max(1, Math.floor(v ?? (await this.store.byId(uid))?.managerLevel ?? 1)); }
  async limitOf(uid: number, c?: CareerCfg): Promise<{ unlimited: boolean; max: number; level: number }> { const cfg = c || (await this.cfg()), level = await this.levelOf(uid); if (level <= cfg.unlimitedUntil) return { unlimited: true, max: 999999, level }; return { unlimited: false, max: level <= cfg.midUntil ? cfg.midJumps : cfg.freeJumps, level }; }
  async state(uid: number) { const c = await this.cfg(), j = await this.load(uid), lim = await this.limitOf(uid, c); return { now: this.now(), day: j.day, resetInMs: S.resetInMs(this.now()), cfg: c, jumps: { used: lim.unlimited ? 0 : j.used, max: lim.max, left: lim.unlimited ? lim.max : Math.max(0, lim.max - j.used), unlimited: lim.unlimited } }; }
  async jump(uid: number, key: string): Promise<{ ok: true; dup: boolean; used: number; left: number; max: number } | Err> {
    return this.lock(async () => {
      const c = await this.cfg(), j = await this.load(uid); const lim = await this.limitOf(uid, c);
      if (lim.unlimited) return { ok: true as const, dup: false, used: 0, left: lim.max, max: lim.max }; // sınırsız seviye: hak düşmez, sayaç tutulmaz
      if (j.keys.includes(key)) return { ok: true as const, dup: true, used: j.used, left: Math.max(0, lim.max - j.used), max: lim.max }; // aynı istek tekrarı hak düşürmez
      if (j.used >= lim.max) return { error: 'no_jumps_left', resetInMs: S.resetInMs(this.now()) };
      j.used++; j.keys.push(key); j.keys = j.keys.slice(-50); await this.store.kvPut(`cjump:${uid}`, j); return { ok: true as const, dup: false, used: j.used, left: Math.max(0, lim.max - j.used), max: lim.max };
    });
  }
  /** Atlama istemcide başarısız olursa (ör. başka ekran/maç engeli) hak iade edilir: "işlem başarıyla tamamlanınca düşer". Yalnız bugün alınmış anahtar iade edilir. */
  async release(uid: number, key: string): Promise<{ ok: true; left: number } | Err> {
    return this.lock(async () => { const c = await this.cfg(), j = await this.load(uid); const lim = await this.limitOf(uid, c); const i = j.keys.indexOf(key); if (i < 0) return { ok: true as const, left: lim.unlimited ? lim.max : Math.max(0, lim.max - j.used) }; j.keys.splice(i, 1); j.used = Math.max(0, j.used - 1); await this.store.kvPut(`cjump:${uid}`, j); return { ok: true as const, left: lim.unlimited ? lim.max : Math.max(0, lim.max - j.used) }; });
  }
}

export function registerCareer(app: express.Express, svc: CareerService, disc: { me(uid: number): Promise<any> }, auth: express.RequestHandler, admin: express.RequestHandler) {
  const uid = (q: express.Request) => (q as any).user.id as number; const key = (b: any) => (typeof b?.key === 'string' && /^[A-Za-z0-9_.:-]{6,64}$/.test(b.key) ? b.key : null);
  app.get('/api/career/config', async (_q, r) => r.json({ now: Date.now(), cfg: await svc.cfg() })); // herkese açık: istemci süre ayarlarını ve sunucu saatini buradan alır
  app.get('/api/career/state', auth, async (q, r) => { const st = await svc.state(uid(q)); const d = await disc.me(uid(q)).catch(() => ({} as any)); r.json({ ...st, ads: { used: d.cats?.time || 0, max: d.cfg?.limits?.time ?? 0, total: d.total, totalMax: d.cfg?.totalAdsPerDay, enabled: !!d.cfg?.adsEnabled } }); });
  app.post('/api/career/jump', auth, async (q, r) => { const k = key(q.body); if (!k) return r.status(400).json({ error: 'invalid' }); const x: any = await svc.jump(uid(q), k); r.status(x.error ? 409 : 200).json(x); });
  app.post('/api/career/jump/release', auth, async (q, r) => { const k = key(q.body); if (!k) return r.status(400).json({ error: 'invalid' }); r.json(await svc.release(uid(q), k)); });
  app.get('/admin/career-cfg', admin, async (_q, r) => r.json(await svc.cfg())); app.put('/admin/career-cfg', admin, async (q, r) => r.json(await svc.setCfg(q.body)));
}
