import express from 'express';
import { z } from 'zod';
import { AdPackService, isBoundId } from './adpack';

/** Hesaba bağlı (reklam ödülü) kart kimlikleri (AR-…) devir/pazar/hediye/takas/kiralama/antrenman aktarımı uçlarında sunucuda reddedilir (yalnız arayüzde değil). */
export function boundGuard(): express.RequestHandler {
  const scan = (v: unknown, d = 0): boolean => { if (d > 6 || v == null) return false; if (typeof v === 'string') return isBoundId(v); if (Array.isArray(v)) return v.slice(0, 200).some((x) => scan(x, d + 1)); if (typeof v === 'object') return Object.values(v as object).slice(0, 80).some((x) => scan(x, d + 1)); return false; };
  return (q, res, next) => { if (scan(q.body) || scan(q.query) || scan(q.params)) return res.status(403).json({ ok: false, error: 'account_bound', err: 'account_bound', message: 'Reklam ödülü kartları hesaba bağlıdır; satılamaz, devredilemez.' }); next(); };
}
export function registerAdPack(app: express.Express, svc: AdPackService, auth: express.RequestHandler, admin: express.RequestHandler, opts: { testMode: boolean }) {
  const G = boundGuard(); for (const p of ['/api/gm', '/api/td', '/api/trainxfer', '/api/vd', '/api/rental', '/api/clan/transfer', '/api/loan', '/api/gift']) app.use(p, G);
  const R = express.Router(); const uid = (q: express.Request) => (q as any).user.id as number; R.use(auth);
  const send = (res: express.Response, r: any) => (r && r.error ? res.status(r.error === 'invalid' ? 400 : 409).json(r) : res.json(r));
  R.get('/state', async (q, res) => res.json(await svc.state(uid(q))));
  R.post('/start', async (q, res) => send(res, await svc.start(uid(q), q.body?.gender)));
  R.post('/cancel', async (q, res) => { const b = z.object({ nonce: z.string().min(8).max(64) }).safeParse(q.body); if (!b.success) return res.status(400).json({ error: 'invalid' }); send(res, await svc.cancel(uid(q), b.data.nonce)); });
  R.get('/status', async (q, res) => res.json(await svc.status(uid(q), String(q.query.nonce || '').slice(0, 64))));
  // Üretimde ödül yalnız SSV ile verilir; istemciden commit YALNIZ yalıtılmış test ortamında (ADPACK_TEST=1) açıktır.
  R.post('/commit', async (q, res) => { if (!opts.testMode) return res.status(403).json({ error: 'ssv_required' }); const b = z.object({ nonce: z.string().min(8).max(64), tx: z.string().min(4).max(80) }).safeParse(q.body); if (!b.success) return res.status(400).json({ error: 'invalid' }); send(res, await svc.commit(uid(q), b.data.nonce, 'test:' + b.data.tx)); });
  R.post('/claim', async (q, res) => { const b = z.object({ id: z.string().min(4).max(40) }).safeParse(q.body); if (!b.success) return res.status(400).json({ error: 'invalid' }); send(res, await svc.claim(uid(q), b.data.id)); });
  app.use('/api/adpack', R);
  app.get('/admin/adpack', admin, async (_q, r) => r.json({ cfg: await svc.cfg(), history: await svc.history(), stats: await svc.stats() }));
  app.put('/admin/adpack', admin, async (q, r) => { const o: any = await svc.setCfg(q.body?.cfg, String((q as any).admin?.name || (q as any).adminName || 'admin'), String(q.body?.reason || '')); r.status(o.error ? 400 : 200).json(o.error ? { ok: false, err: o.error } : { ok: true, cfg: o.cfg }); });
}
