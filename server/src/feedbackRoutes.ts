import express from 'express';
import { FeedbackService } from './feedback';
import { can } from './adminAuth';

const CODE: Record<string, number> = { rate_limited: 429, weekly_limit: 429, msg_limit: 429, unknown: 404, duplicate: 409, already_rewarded: 409, already_claimed: 409, locked: 423, cancelled: 410, not_claimable: 404, not_pending: 409, not_locked: 409, week_taken: 409, budget_exceeded: 409, rewarded: 409, disabled: 403, reward_off: 403 };
export function registerFeedback(app: express.Express, svc: FeedbackService, auth: express.RequestHandler, admin: express.RequestHandler) {
  const R = express.Router(); R.use(auth); const uid = (q: express.Request) => (q as any).user.id as number;
  const send = (res: express.Response, o: any) => res.status(o?.error ? (CODE[o.error] || 400) : 200).json(o);
  R.post('/', express.json({ limit: '400kb' }), async (q, res) => send(res, await svc.submit(uid(q), q.body)));
  R.get('/config', async (_q, res) => res.json(await svc.publicCfg()));
  R.get('/mine', async (q, res) => res.json(await svc.mine(uid(q))));
  R.get('/summary', async (q, res) => res.json(await svc.summary(uid(q))));
  R.get('/rewards', async (q, res) => res.json(await svc.rewards(uid(q))));
  R.post('/claim/:id', async (q, res) => send(res, await svc.claim(uid(q), String(q.params.id))));
  R.post('/ack', async (q, res) => res.json(await svc.ack(uid(q), q.body?.ids)));
  R.get('/item/:id', async (q, res) => { const o = await svc.mineOne(uid(q), String(q.params.id)); o ? res.json(o) : res.status(404).json({ error: 'unknown' }); });
  R.post('/item/:id/msg', async (q, res) => send(res, await svc.post(uid(q), String(q.params.id), q.body)));
  R.post('/item/:id/read', async (q, res) => res.json(await svc.markRead(uid(q), String(q.params.id))));
  R.delete('/:id', async (q, res) => send(res, await svc.remove(uid(q), String(q.params.id))));
  app.use('/api/feedback', R);
  const adm = (q: express.Request) => (q as any).admin as { name?: string; roles?: string[]; legacy?: boolean } | undefined; const by = (q: express.Request) => String(adm(q)?.name || 'admin'); const canSec = (q: express.Request) => !!adm(q)?.legacy || can(adm(q)?.roles || [], 'admins.manage');
  app.get('/admin/feedback', admin, async (q, res) => res.json(await svc.list(q.query.status ? String(q.query.status) : undefined, { cat: q.query.cat ? String(q.query.cat) : undefined, waiting: q.query.waiting === '1', canSec: canSec(q) })));
  app.get('/admin/feedback/cfg', admin, async (_q, res) => res.json({ cfg: await svc.cfg(), budget: await svc.budget() }));
  app.put('/admin/feedback/cfg', admin, async (q, res) => { const o = await svc.setCfg(q.body || {}, by(q)); res.status(o.ok ? 200 : 400).json(o); });
  app.get('/admin/feedback/rewards', admin, async (_q, res) => res.json(await svc.rewardLog()));
  app.post('/admin/feedback/:id/reward/cancel', admin, async (q, res) => { if (!(await svc.get(String(q.params.id), canSec(q)))) return res.status(404).json({ error: 'unknown' }); send(res, await svc.cancelReward(String(q.params.id), q.body?.reason, by(q))); });
  app.post('/admin/feedback/:id/note', admin, async (q, res) => { if (!(await svc.get(String(q.params.id), canSec(q)))) return res.status(404).json({ error: 'unknown' }); send(res, await svc.note(String(q.params.id), q.body?.text, by(q))); });
  app.post('/admin/feedback/:id/close', admin, async (q, res) => { if (!(await svc.get(String(q.params.id), canSec(q)))) return res.status(404).json({ error: 'unknown' }); if (q.body?.confirm !== true) return res.status(400).json({ error: 'confirm_required' }); send(res, await svc.close(String(q.params.id), q.body?.reason, by(q))); });
  app.post('/admin/feedback/:id/reopen', admin, async (q, res) => { if (!(await svc.get(String(q.params.id), canSec(q)))) return res.status(404).json({ error: 'unknown' }); send(res, await svc.reopen(String(q.params.id), q.body?.reason, by(q))); });
  app.get('/admin/feedback/:id', admin, async (q, res) => { const o = await svc.get(String(q.params.id), canSec(q)); o ? res.json(o) : res.status(404).json({ error: 'unknown' }); });
  app.put('/admin/feedback/:id', admin, async (q, res) => { if (!(await svc.get(String(q.params.id), canSec(q)))) return res.status(404).json({ error: 'unknown' }); send(res, await svc.moderate(String(q.params.id), q.body, by(q))); });
  app.post('/admin/feedback/:id/reply', admin, async (q, res) => { if (!(await svc.get(String(q.params.id), canSec(q)))) return res.status(404).json({ error: 'unknown' }); send(res, await svc.reply(String(q.params.id), q.body?.text, by(q), q.body?.status)); });
  app.post('/admin/feedback/:id/reward', admin, async (q, res) => { if (!(await svc.get(String(q.params.id), canSec(q)))) return res.status(404).json({ error: 'unknown' }); send(res, await svc.grant(String(q.params.id), q.body, by(q))); });
}
