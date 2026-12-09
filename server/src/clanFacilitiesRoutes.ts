import express from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { ClanFacilities } from './clanFacilities';
export function registerClanFacilities(app: express.Express, f: ClanFacilities, auth: express.RequestHandler) {
  const R = express.Router(); const lim = rateLimit({ windowMs: 60_000, limit: 60, standardHeaders: true, legacyHeaders: false }); const uid = (req: express.Request) => (req as any).user.id as number;
  const send = (res: express.Response, r: any) => (r && r.error ? res.status(r.error === 'forbidden' ? 403 : r.error === 'no_clan' ? 404 : 400).json(r) : res.json(r));
  R.get('/clan/facilities', auth, lim, async (req, res) => send(res, await f.view(uid(req))));
  R.post('/clan/facilities/act', auth, lim, async (req, res) => { const b = z.object({ fac: z.string().max(20) }).safeParse(req.body); if (!b.success) return res.status(400).json({ error: 'invalid' }); send(res, await f.act(uid(req), b.data.fac)); });
  app.use('/api', R);
}
