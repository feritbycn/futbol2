import express from 'express';
import { FeedbackService } from './feedback';

export function registerFeedback(app: express.Express, svc: FeedbackService, auth: express.RequestHandler, admin: express.RequestHandler) {
  const R = express.Router(); R.use(auth); const uid = (q: express.Request) => (q as any).user.id as number;
  const send = (res: express.Response, o: any) => res.status(o?.error ? (o.error === 'rate_limited' ? 429 : o.error === 'unknown' ? 404 : o.error === 'duplicate' ? 409 : 400) : 200).json(o);
  R.post('/', express.json({ limit: '400kb' }), async (q, res) => send(res, await svc.submit(uid(q), q.body)));
  R.get('/mine', async (q, res) => res.json(await svc.mine(uid(q))));
  R.delete('/:id', async (q, res) => send(res, await svc.remove(uid(q), String(q.params.id))));
  app.use('/api/feedback', R);
  app.get('/admin/feedback', admin, async (q, res) => res.json(await svc.list(q.query.status ? String(q.query.status) : undefined)));
  app.get('/admin/feedback/:id', admin, async (q, res) => { const o = await svc.get(String(q.params.id)); o ? res.json(o) : res.status(404).json({ error: 'unknown' }); });
  app.put('/admin/feedback/:id', admin, async (q, res) => send(res, await svc.moderate(String(q.params.id), q.body, String((q as any).admin?.name || 'admin'))));
}
