import express from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { ClanContrib } from './clanContrib';
export function registerContrib(app: express.Express, svc: ClanContrib, auth: express.RequestHandler) {
  const R = express.Router(); const lim = rateLimit({ windowMs: 60_000, limit: 60, standardHeaders: true, legacyHeaders: false }); const uid = (q: express.Request) => (q as any).user.id as number;
  R.get('/clan/contrib', auth, lim, async (q, r) => { const k = String(q.query.period || 'wk'); if (!['wk', 'mo', 'se', 'all'].includes(k)) return r.status(400).json({ error: 'invalid' }); const key = q.query.key ? String(q.query.key).slice(0, 12) : undefined; const b = await svc.board(uid(q), k as any, key); r.status('error' in b ? 404 : 200).json(b); });
  R.get('/clan/contrib/awards', auth, lim, async (q, r) => r.json(await svc.awards(uid(q))));
  R.post('/clan/contrib/privacy', auth, lim, async (q, r) => { const b = z.object({ shareAds: z.boolean() }).safeParse(q.body ?? {}); if (!b.success) return r.status(400).json({ error: 'invalid' }); r.json(await svc.setShareAds(uid(q), b.data.shareAds)); });
  app.use('/api', R);
}
