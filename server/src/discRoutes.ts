import express from 'express';
import { z } from 'zod';
import { DiscService } from './disc';

export function registerDisc(app: express.Express, svc: DiscService, auth: express.RequestHandler, admin: express.RequestHandler, opts: { testMode: boolean }) {
  const R = express.Router(); R.use(auth); const uid = (q: express.Request) => (q as any).user.id as number;
  const send = (res: express.Response, r: any) => (r && r.error ? res.status(r.error === 'unknown_nonce' || r.error === 'expired' ? 410 : r.error === 'invalid' ? 400 : 409).json(r) : res.json(r));
  R.get('/cfg', async (_q, res) => res.json(await svc.cfg()));
  R.post('/backup', async (q, res) => send(res, await svc.backupPut(uid(q), q.body))); R.get('/backup', async (q, res) => res.json(await svc.backupGet(uid(q))));
  R.get('/me', async (q, res) => res.json(await svc.me(uid(q))));
  R.post('/ad/start', async (q, res) => { const b = z.object({ cat: z.enum(['penalty', 'health', 'fitness', 'morale', 'training', 'stadium', 'scout', 'clan', 'analysis', 'time', 'rental', 'daily', 'lowpack', 'gold', 'diamond']), pid: z.string().min(1).max(40), pen: z.string().max(120).optional(), kind: z.enum(['yellowAcc', 'secondYellow', 'redNormal', 'redSevere', 'board']).optional(), official: z.boolean().optional() }).safeParse(q.body); if (!b.success) return res.status(400).json({ error: 'invalid' }); send(res, await svc.start(uid(q), b.data)); });
  // Üretimde ödül yalnız SSV ile (clanRoutes /api/ads/ssv akışı) verilir; istemciden commit YALNIZ test modunda açıktır.
  R.post('/ad/commit', async (q, res) => { if (!opts.testMode) return res.status(403).json({ error: 'ssv_required' }); const b = z.object({ nonce: z.string().min(8).max(64), tx: z.string().max(80).optional() }).safeParse(q.body); if (!b.success) return res.status(400).json({ error: 'invalid' }); send(res, await svc.commit(uid(q), b.data.nonce, b.data.tx)); });
  R.post('/ad/cancel', async (q, res) => { const b = z.object({ nonce: z.string().min(8).max(64) }).safeParse(q.body); if (!b.success) return res.status(400).json({ error: 'invalid' }); send(res, await svc.cancel(uid(q), b.data.nonce)); });
  R.get('/ad/status', async (q, res) => res.json(await svc.status(uid(q), String(q.query.nonce || '').slice(0, 64))));
  R.post('/penalty/close', async (q, res) => { const b = z.object({ pen: z.string().max(120) }).safeParse(q.body); if (!b.success) return res.status(400).json({ error: 'invalid' }); res.json(await svc.closePenalty(uid(q), b.data.pen)); });
  app.use('/api/disc', R);
  app.get('/admin/disc-stats', admin, async (_q, r) => r.json(await svc.stats())); app.get('/admin/disc-suspects', admin, async (_q, r) => r.json(await svc.suspects()));
  app.get('/admin/disc-cfg', admin, async (_q, r) => r.json(await svc.cfg())); app.put('/admin/disc-cfg', admin, async (q, r) => r.json(await svc.setCfg(q.body || {})));
}
