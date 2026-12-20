import express from 'express';
import { z } from 'zod';
import { AdFreeService } from './adFree';

export function registerAdFree(app: express.Express, svc: AdFreeService, auth: express.RequestHandler, admin: express.RequestHandler) {
  const uid = (q: express.Request) => (q as any).user.id as number; const who = (q: express.Request) => String((q as any).admin?.name || (q as any).adminName || 'admin');
  const send = (res: express.Response, r: any) => (r && r.error ? res.status(r.error === 'billing_not_configured' ? 503 : r.error === 'billing_retry' ? 503 : r.error === 'invalid' || /_invalid$|^reason_required$/.test(r.error) ? 400 : 409).json(r) : res.json(r));
  // Herkese açık ayar (geçiş reklamı kuralları + satışa açık paketler): gizli veri içermez.
  app.get('/api/adfree/cfg', async (_q, res) => { res.setHeader('Cache-Control', 'no-store'); res.json(await svc.publicCfg()); });
  const R = express.Router(); R.use(auth);
  R.get('/me', async (q, res) => { res.setHeader('Cache-Control', 'no-store'); res.json(await svc.me(uid(q))); });
  R.post('/verify', async (q, res) => { const b = z.object({ sku: z.string().min(3).max(60), token: z.string().min(8).max(2000), orderId: z.string().max(80).optional() }).safeParse(q.body); if (!b.success) return res.status(400).json({ error: 'invalid' }); send(res, await svc.verify(uid(q), b.data)); });
  R.post('/restore', async (q, res) => { const b = z.object({ items: z.array(z.object({ sku: z.string().min(3).max(60), token: z.string().min(8).max(2000), orderId: z.string().max(80).optional() })).max(10) }).safeParse(q.body); if (!b.success) return res.status(400).json({ error: 'invalid' }); res.json(await svc.restore(uid(q), b.data.items)); });
  app.use('/api/adfree', R);
  // ---- yönetim (ödeme yetkisi; her değişiklik denetim kaydına yazılır)
  const A = z.object({ reason: z.string().min(3).max(200) });
  app.get('/admin/adfree', admin, async (_q, r) => r.json({ cfg: await svc.cfg(), stats: await svc.stats(), recent: await svc.recent(100), billing: svc.billingReady() }));
  app.put('/admin/adfree/cfg', admin, async (q, r) => send(r, await svc.setCfg(q.body?.cfg, who(q), String(q.body?.reason || ''))));
  app.get('/admin/adfree/user/:uid', admin, async (q, r) => { const n = Number(q.params.uid); if (!Number.isInteger(n) || n <= 0) return r.status(400).json({ error: 'invalid' }); r.json(await svc.userView(n)); });
  app.post('/admin/adfree/grant/:uid', admin, async (q, r) => { const b = A.extend({ days: z.number().int().optional(), permanent: z.boolean().optional() }).safeParse(q.body); if (!b.success) return r.status(400).json({ error: 'invalid' }); send(r, await svc.adminGrant(Number(q.params.uid), b.data, who(q), b.data.reason)); });
  app.post('/admin/adfree/end/:uid', admin, async (q, r) => { const b = A.extend({ id: z.string().min(3).max(80), state: z.enum(['refunded', 'revoked']).optional() }).safeParse(q.body); if (!b.success) return r.status(400).json({ error: 'invalid' }); send(r, await svc.adminEnd(Number(q.params.uid), b.data.id, b.data.state || 'revoked', who(q), b.data.reason)); });
  app.post('/admin/adfree/refund', admin, async (q, r) => { const b = A.extend({ token: z.string().min(8).max(2000) }).safeParse(q.body); if (!b.success) return r.status(400).json({ error: 'invalid' }); send(r, await svc.refundToken(b.data.token, who(q), b.data.reason)); });
  app.post('/admin/adfree/reconcile/:uid', admin, async (q, r) => send(r, await svc.reconcile(Number(q.params.uid), who(q))));
}
