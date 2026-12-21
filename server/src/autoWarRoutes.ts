import express from 'express';
import { z } from 'zod';
import { AutoWar } from './autoWar';

const code = (e: string) => (e === 'forbidden' ? 403 : e === 'no_clan' || e === 'not_found' ? 404 : e === 'insufficient' || e === 'confirm_required' || e === 'limit_wars' || e === 'limit_clans' || e === 'disabled' || e === 'renew_disabled' || e === 'no_pack' || e === 'pack_removed' ? 409 : 400);
export function registerAutoWar(app: express.Express, aw: AutoWar, auth: express.RequestHandler) {
  const R = express.Router(); R.use(auth);
  const uid = (req: express.Request) => (req as any).user.id as number;
  const send = (res: express.Response, r: any) => (r && r.error ? res.status(code(String(r.error).split(':')[0])).json(r) : res.json(r));
  const body = <T extends z.ZodTypeAny>(x: T, req: express.Request, res: express.Response): z.infer<T> | null => { const p = x.safeParse(req.body); if (!p.success) { res.status(400).json({ error: 'invalid' }); return null; } return p.data; };
  R.get('/', async (req, res) => send(res, await aw.view(uid(req))));
  R.post('/buy', async (req, res) => { const b = body(z.object({ packId: z.string().max(16), opId: z.string().max(64), renew: z.boolean().optional(), maxRenew: z.number().int().min(0).max(1000).optional() }), req, res); if (b) send(res, await aw.buy(uid(req), b)); });
  R.put('/renew', async (req, res) => { const b = body(z.object({ on: z.boolean(), maxRenew: z.number().int().min(0).max(1000).optional(), confirm: z.boolean().optional() }), req, res); if (b) send(res, await aw.setRenew(uid(req), b)); });
  R.put('/pause', async (req, res) => { const b = body(z.object({ paused: z.boolean() }), req, res); if (b) send(res, await aw.setPaused(uid(req), b.paused)); });
  R.get('/debits', async (req, res) => res.json({ items: await aw.pendingDebits(uid(req)) }));
  R.post('/debits/ack', async (req, res) => { const b = body(z.object({ ids: z.array(z.string().max(120)).max(50) }), req, res); if (b) res.json(await aw.ackDebits(uid(req), b.ids)); });
  app.use('/api/autowar', R);
}
