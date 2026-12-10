// Antrenman / yorgunluk / sakatlık dengesi (yönetim paneli). Devam eden antrenmanlar başlangıçtaki bitiş zamanını korur; yeni değerler yeni işlere uygulanır.
import express from 'express';
import { mergeTrainCfg } from '@fi/shared';
import type { Store } from './store';
const deep = (a: any, b: any): any => (Array.isArray(b) ? b : b && typeof b === 'object' ? Object.fromEntries([...new Set([...Object.keys(a || {}), ...Object.keys(b)])].map((k) => [k, k in b ? deep(a?.[k], b[k]) : a?.[k]])) : b === undefined ? a : b);
export class TrainCfgService { constructor(private store: Store) {}
  async cfg() { return mergeTrainCfg(await this.store.kvGet('traincfg')); }
  async setCfg(o: any) { const c = mergeTrainCfg(deep(await this.cfg(), o || {})); await this.store.kvPut('traincfg', c); return c; }
}
export function registerTrainCfg(app: express.Express, svc: TrainCfgService, admin: express.RequestHandler) {
  app.get('/api/train/config', async (_q, r) => r.json({ cfg: await svc.cfg() }));
  app.get('/admin/train-cfg', admin, async (_q, r) => r.json(await svc.cfg())); app.put('/admin/train-cfg', admin, async (q, r) => r.json(await svc.setCfg(q.body)));
}
