import express from 'express';
import rateLimit from 'express-rate-limit';
import { GlobalRank, CLAN_CATS, USER_CATS, PERIODIC } from './globalRank';
export function registerGlobalRank(app: express.Express, g: GlobalRank, auth: express.RequestHandler) {
  const R = express.Router(); const lim = rateLimit({ windowMs: 60_000, limit: 60, standardHeaders: true, legacyHeaders: false }); const uid = (q: express.Request) => (q as any).user.id as number;
  R.get('/rank/categories', auth, lim, (_q, r) => r.json({ clan: CLAN_CATS, user: USER_CATS, periodic: PERIODIC, periods: ['wk', 'mo', 'se', 'all'] }));
  R.get('/rank/global', auth, lim, async (q, r) => { const scope = q.query.scope === 'user' ? 'user' : q.query.scope === 'clan' ? 'clan' : null; if (!scope) return r.status(400).json({ error: 'invalid_scope' }); const b = await g.board(uid(q), { scope, cat: String(q.query.cat || 'sport'), period: String(q.query.period || 'wk') as any, page: Number(q.query.page) || 1, size: Number(q.query.size) || 20 }); r.status('error' in b ? 400 : 200).json(b); });
  app.use('/api', R);
}
