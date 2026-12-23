import express from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { AwayService } from './away';
export function registerAway(app: express.Express, a: AwayService, auth: express.RequestHandler) {
  const R = express.Router(); const lim = rateLimit({ windowMs: 60_000, limit: 60, standardHeaders: true, legacyHeaders: false }); const uid = (req: express.Request) => (req as any).user.id as number;
  R.get('/me/away', auth, lim, async (req, res) => res.json(await a.digest(uid(req))));
  R.post('/me/away/read', auth, lim, async (req, res) => { const b = z.object({ news: z.number().int().min(0).optional(), ledger: z.number().int().min(0).optional() }).safeParse(req.body ?? {}); if (!b.success) return res.status(400).json({ error: 'invalid' }); res.json(await a.read(uid(req), b.data)); });
  R.get('/me/welcome', auth, lim, async (req, res) => { const s = Number(req.query.since); if (!Number.isFinite(s) || s < 0) return res.status(400).json({ error: 'invalid' }); res.json(await a.welcome(uid(req), s)); });
  R.post('/me/welcome/seen', auth, lim, async (req, res) => { const b = z.object({ to: z.number().finite().min(0) }).safeParse(req.body ?? {}); if (!b.success) return res.status(400).json({ error: 'invalid' }); res.json(await a.welcomeSeen(uid(req), b.data.to)); });
  app.use('/api', R);
}
