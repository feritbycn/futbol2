import express from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { ClanStadiums } from './clanStadium';

export function registerClanStadium(app: express.Express, st: ClanStadiums, auth: express.RequestHandler) {
  const R = express.Router(); const lim = rateLimit({ windowMs: 60_000, limit: 60, standardHeaders: true, legacyHeaders: false }); // auth YALNIZ kendi yollarında (router düzeyinde use(auth) kimliksiz SSV geri çağrısını keserdi)
  const code = (e: string) => (e === 'forbidden' ? 403 : e === 'no_clan' ? 404 : 400); const send = (res: express.Response, r: any) => (r && r.error ? res.status(code(r.error)).json(r) : res.json(r));
  const uid = (req: express.Request) => (req as any).user.id as number;
  R.get('/clan/stadium', auth, lim, async (req, res) => send(res, await st.view(uid(req))));
  R.post('/clan/stadium/act', auth, lim, async (req, res) => { const b = z.object({ op: z.enum(['level', 'system', 'buy', 'repair', 'combined']), arg: z.union([z.string().max(40), z.number()]).optional() }).safeParse(req.body); if (!b.success) return res.status(400).json({ error: 'invalid' }); send(res, await st.act(uid(req), b.data.op, b.data.arg)); });
  app.use('/api', R);
}
