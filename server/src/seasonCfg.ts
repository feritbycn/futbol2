// Sezon finali / sözleşme / ödül ayarları (yönetim paneli). Değerler doğrulanıp sınırlandırılır; yalnız GELECEKTEKİ hesapları etkiler (açık kutlama/animasyon başladığı süreyle biter, verilmiş ödül/sözleşme geri alınmaz).
import express from 'express';
import type { Store } from './store';
export interface SeasonCfg { celebMs: number; newSeasonMs: number; warnDays: [number, number, number]; extraMinShare: number; improvedMin: number; steadyMinRating: number; bulkSeasons: number }
export const SEASON_DEFAULTS: SeasonCfg = { celebMs: 5000, newSeasonMs: 3000, warnDays: [10, 5, 1], extraMinShare: 0.4, improvedMin: 2, steadyMinRating: 6.5, bulkSeasons: 2 };
const n = (v: any, lo: number, hi: number, d: number, step = 1) => { const x = Number(v); return Number.isFinite(x) ? Math.min(hi, Math.max(lo, Math.round(x / step) * step)) : d; };
export function mergeSeasonCfg(o: any): SeasonCfg {
  const x = o || {}; const w = Array.isArray(x.warnDays) ? x.warnDays : SEASON_DEFAULTS.warnDays; let a = n(w[0], 2, 30, 10), b = n(w[1], 1, 29, 5), c = n(w[2], 0, 28, 1);
  if (!(a > b && b > c)) [a, b, c] = SEASON_DEFAULTS.warnDays; // azalan sıra şart
  return { celebMs: n(x.celebMs, 4000, 6000, 5000, 100), newSeasonMs: n(x.newSeasonMs, 2000, 4000, 3000, 100), warnDays: [a, b, c], extraMinShare: n(x.extraMinShare, 0.1, 0.9, 0.4, 0.05), improvedMin: n(x.improvedMin, 1, 10, 2), steadyMinRating: n(x.steadyMinRating, 5, 8, 6.5, 0.1), bulkSeasons: n(x.bulkSeasons, 1, 3, 2) };
}
export class SeasonCfgService { constructor(private store: Store) {}
  async cfg() { return mergeSeasonCfg(await this.store.kvGet('seasoncfg')); }
  async setCfg(o: any) { const cur = await this.cfg(); const c = mergeSeasonCfg({ ...cur, ...(o || {}) }); await this.store.kvPut('seasoncfg', c); return c; }
}
export function registerSeasonCfg(app: express.Express, svc: SeasonCfgService, admin: express.RequestHandler) {
  app.get('/api/season/config', async (_q, r) => r.json({ cfg: await svc.cfg() }));
  app.get('/admin/season-cfg', admin, async (_q, r) => r.json(await svc.cfg())); app.put('/admin/season-cfg', admin, async (q, r) => r.json(await svc.setCfg(q.body)));
}
