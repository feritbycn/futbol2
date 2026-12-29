import express from 'express';
import { z } from 'zod';
import { ShopService, acctHash } from './shop';

export function registerShop(app: express.Express, svc: ShopService, auth: express.RequestHandler, admin: express.RequestHandler) {
  const R = express.Router(); const uid = (q: express.Request) => (q as any).user.id as number; const id = z.string().min(8).max(64).regex(/^[A-Za-z0-9_.:-]+$/);
  /* oyuncuya neyin tespit edildiği söylenmez; ayrıntı yalnız yönetim panelindedir */ const quiet = (r: any) => (r?.error && ['invalid_purchase', 'token_owned_by_other', 'unknown_sku', 'unknown_grant'].includes(r.error) ? { error: 'verify_failed' } : r);
  const send = (res: express.Response, r: any) => (r && r.error ? res.status(['billing_not_configured', 'billing_retry', 'billing_unavailable'].includes(r.error) ? 503 : r.error === 'invalid' ? 400 : 409).json(r) : res.json(r));
  R.get('/catalog', async (_q, res) => res.json({ ...(await svc.catalog()), billing: svc.billingReady() }));
  R.use(auth);
  R.get('/me', async (q, res) => res.json({ ...(await svc.me(uid(q))), acct: acctHash(uid(q)) }));
  const P = z.object({ tx: id, product: z.string().min(1).max(30) });
  R.post('/buy', async (q, res) => { const b = P.extend({ price: z.number().int().optional(), qty: z.number().int().min(1).max(99).optional() }).safeParse(q.body); if (!b.success) return res.status(400).json({ error: 'invalid' }); send(res, await svc.buy(uid(q), b.data.tx, b.data.product, b.data.price, b.data.qty)); });
  R.post('/pack', async (q, res) => { const b = z.object({ tx: id }).safeParse(q.body); if (!b.success) return res.status(400).json({ error: 'invalid' }); send(res, await svc.openPack(uid(q), b.data.tx)); });
  R.post('/use', async (q, res) => { const b = P.safeParse(q.body); if (!b.success) return res.status(400).json({ error: 'invalid' }); send(res, await svc.use(uid(q), b.data.tx, b.data.product)); });
  R.post('/use/confirm', async (q, res) => { const b = z.object({ tx: id }).safeParse(q.body); if (!b.success) return res.status(400).json({ error: 'invalid' }); send(res, await svc.confirm(uid(q), b.data.tx, q.body?.meta || {})); });
  R.post('/use/cancel', async (q, res) => { const b = z.object({ tx: id }).safeParse(q.body); if (!b.success) return res.status(400).json({ error: 'invalid' }); send(res, await svc.cancel(uid(q), b.data.tx)); });
  R.post('/starter', async (q, res) => { const u = await svc.userOf(uid(q)); if (!u) return res.status(404).json({ error: 'no_user' }); send(res, await svc.claimStarter(u.id, u.createdAt, !!u.guest)); });
  R.get('/history', async (q, res) => res.json(await svc.history(uid(q), { before: Number(q.query.before) || undefined, limit: Number(q.query.limit) || undefined })));
  R.get('/ads', async (q, res) => res.json(await svc.adLog(uid(q))));
  R.post('/offline', async (q, res) => { const b = z.object({ list: z.array(z.object({ tx: id, product: z.string().max(30), price: z.number().int().min(0).max(100000).optional() })).max(40) }).safeParse(q.body); if (!b.success) return res.status(400).json({ error: 'invalid' }); send(res, await svc.syncOffline(uid(q), b.data.list)); });
  R.post('/iap/verify', async (q, res) => { const b = z.object({ sku: z.string().min(3).max(60), token: z.string().min(8).max(2000), orderId: z.string().max(80).default('') }).safeParse(q.body); if (!b.success) return res.status(400).json({ error: 'invalid' }); send(res, quiet(await svc.iapVerify(uid(q), b.data))); });
  R.get('/grants', async (q, res) => res.json(await svc.grants(uid(q)))); R.get('/iap/restore', async (q, res) => res.json(await svc.restore(uid(q))));
  R.post('/grants/claim', async (q, res) => { const b = z.object({ id: z.string().min(3).max(120) /* V4.3.248: sunucunun ürettiği kimlik 66–68 karakter; eski 60 sınırı ödenmiş elmasın teslimini engelliyordu */ }).safeParse(q.body); if (!b.success) return res.status(400).json({ error: 'invalid' }); send(res, quiet(await svc.claim(uid(q), b.data.id))); });
  app.use('/api/shop', R);
  app.get('/admin/shop-skus', admin, async (_q, r) => r.json(await svc.skus())); app.put('/admin/shop-skus', admin, async (q, r) => r.json(await svc.setSkus(q.body || {})));
  app.post('/admin/shop-refund', admin, async (q, r) => { const b = z.object({ token: z.string().min(8).max(2000) }).safeParse(q.body); if (!b.success) return r.status(400).json({ error: 'invalid' }); send(r, await svc.iapRefund(b.data.token)); });
}
