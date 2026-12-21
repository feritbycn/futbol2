import express from 'express';
import rateLimit from 'express-rate-limit';
import { GlobalRank, CLAN_CATS, USER_CATS, PERIODIC } from './globalRank';
export const AVATAR_IDS = Array.from({ length: 20 }, (_, i) => String(i + 1).padStart(2, '0'));
export function registerGlobalRank(app: express.Express, g: GlobalRank, auth: express.RequestHandler, opt?: { optUid?: (q: express.Request) => Promise<number | null>; setAvatar?: (uid: number, id: string) => Promise<void> }) {
  const R = express.Router(); const lim = rateLimit({ windowMs: 60_000, limit: 60, standardHeaders: true, legacyHeaders: false }); const uid = (q: express.Request) => (q as any).user.id as number;
  R.get('/rank/categories', auth, lim, async (_q, r) => { const c = await g.cfg(); r.json({ clan: CLAN_CATS.filter((x) => !c.disabled.clan.includes(x)), user: USER_CATS.filter((x) => !c.disabled.user.includes(x)), periodic: PERIODIC, periods: ['wk', 'mo', 'se', 'all'], defaultCat: c.defaultCat, pageSize: c.pageSize, refreshSec: c.refreshSec, filters: ['global', 'country', 'friends'] }); });
  R.get('/rank/lastweek', auth, lim, async (q, r) => { r.json(await g.lastWeekView(uid(q), q.query.scope === 'user' ? 'user' : 'clan')); });
  R.get('/rank/global', auth, lim, async (q, r) => { const scope = q.query.scope === 'user' ? 'user' : q.query.scope === 'clan' ? 'clan' : null; if (!scope) return r.status(400).json({ error: 'invalid_scope' }); const b = await g.board(uid(q), { scope, cat: String(q.query.cat || 'sport'), search: String(q.query.q || '').slice(0, 40), filter: (['country', 'friends'].includes(String(q.query.filter)) ? String(q.query.filter) : 'global') as any, period: String(q.query.period || 'wk') as any, page: Number(q.query.page) || 1, size: Number(q.query.size) || 20 }); r.status('error' in b ? 400 : 200).json(b); });
  // V3.11: girişsiz herkese açık açılış sıralaması (hız sınırlı). Oturum jetonu varsa `me` de döner.
  R.get('/rank/splash', lim, async (q, r) => { try { const uid = opt?.optUid ? await opt.optUid(q) : null; r.json(await g.splash(uid)); } catch { r.status(500).json({ error: 'splash_failed' }); } });
  // Profil resmi yalnız doğrulanmış (katalogdaki) kimliklerle saklanır; sıralama gösterimi içindir, puanı etkilemez.
  R.post('/me/avatar', auth, lim, async (q, r) => { const id = String((q.body || {}).avatar || ''); if (id && !AVATAR_IDS.includes(id) && !/^L:[A-Za-z0-9_-]{1,40}$/.test(id)) return r.status(400).json({ error: 'invalid_avatar' }); await opt?.setAvatar?.(uid(q), id); r.json({ ok: true }); });
  app.use('/api', R);
}
