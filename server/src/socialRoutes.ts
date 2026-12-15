import express from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { SocialService } from './social';
export function registerSocial(app: express.Express, svc: SocialService, auth: express.RequestHandler, admin: express.RequestHandler) {
  const R = express.Router(); const lim = rateLimit({ windowMs: 60_000, limit: 120, standardHeaders: true, legacyHeaders: false }); const dmLim = rateLimit({ windowMs: 60_000, limit: 40, standardHeaders: true, legacyHeaders: false }); const uid = (q: express.Request) => (q as any).user.id as number;
  const code = (e: string) => (e === 'forbidden' || e === 'not_friends' || e === 'blocked' || e === 'muted' || e === 'dm_closed' ? 403 : e === 'not_found' || e === 'no_clan' || e === 'no_request' || e === 'no_challenge' ? 404 : e === 'rate_limit' ? 429 : 400);
  const out = (res: express.Response, r: any) => ('error' in r ? res.status(code(r.error)).json(r) : res.json(r)); const P = (s: z.ZodTypeAny, q: express.Request, res: express.Response) => { const p = s.safeParse(q.body ?? {}); if (!p.success) { res.status(400).json({ error: 'invalid' }); return null; } return p.data; };
  const id = z.object({ userId: z.number().int().positive() });
  // V4.0.6: çevrimiçi durumu yalnız ön plandaki açık sinyalle (ping) güncellenir; arka plan yoklamaları kullanıcıyı çevrimiçi göstermez.
  R.post('/social/ping', auth, lim, async (q, r) => { await svc.touch(uid(q)).catch(() => undefined); r.json({ ok: true, ttl: 120 }); });
  R.get('/social/find', auth, lim, async (q, r) => { const x = await svc.find(uid(q), String(q.query.q || ''), Number(q.query.page) || 0); 'error' in x ? r.status(400).json(x) : r.json(x); });
  R.get('/social/friends', auth, lim, async (q, r) => r.json(await svc.list(uid(q))));
  R.post('/social/request', auth, lim, async (q, r) => { const b = P(z.object({ name: z.string().max(40).default(''), id: z.number().int().positive().optional() }).refine((x) => x.name.length > 0 || !!x.id), q, r); if (b) out(r, await svc.request(uid(q), b.name, b.id)); });
  R.post('/social/respond', auth, lim, async (q, r) => { const b = P(z.object({ userId: z.number().int(), accept: z.boolean() }), q, r); if (b) out(r, await svc.respond(uid(q), b.userId, b.accept)); });
  R.post('/social/cancel', auth, lim, async (q, r) => { const b = P(id, q, r); if (b) out(r, await svc.cancel(uid(q), b.userId)); });
  R.post('/social/unfriend', auth, lim, async (q, r) => { const b = P(id, q, r); if (b) out(r, await svc.unfriend(uid(q), b.userId)); });
  R.post('/social/block', auth, lim, async (q, r) => { const b = P(id, q, r); if (b) out(r, await svc.block(uid(q), b.userId)); });
  R.post('/social/unblock', auth, lim, async (q, r) => { const b = P(id, q, r); if (b) out(r, await svc.unblock(uid(q), b.userId)); });
  R.post('/social/privacy', auth, lim, async (q, r) => { const b = P(z.object({ lastSeen: z.enum(['all', 'friends', 'nobody']).optional(), showOnline: z.boolean().optional(), dm: z.enum(['friends', 'nobody']).optional() }), q, r); if (b) out(r, await svc.setPrivacy(uid(q), b)); });
  R.get('/social/inbox', auth, lim, async (q, r) => r.json(await svc.inbox(uid(q))));
  R.get('/social/dm/:id', auth, lim, async (q, r) => out(r, await svc.thread(uid(q), Number(q.params.id), Number(q.query.after) || 0)));
  R.post('/social/dm', auth, dmLim, async (q, r) => { const b = P(z.object({ to: z.number().int(), body: z.string().max(1000) }), q, r); if (b) out(r, await svc.send(uid(q), b.to, b.body)); });
  R.get('/social/announcements', auth, lim, async (q, r) => out(r, await svc.announcements(uid(q))));
  R.post('/social/announce', auth, lim, async (q, r) => { const b = P(z.object({ title: z.string().max(80), body: z.string().max(600), audience: z.enum(['all', 'officers']).optional() }), q, r); if (b) out(r, await svc.announce(uid(q), b)); });
  R.post('/social/invite', auth, lim, async (q, r) => { const b = P(id, q, r); if (b) out(r, await svc.inviteFriend(uid(q), b.userId)); });
  R.post('/social/report', auth, lim, async (q, r) => { const b = P(z.object({ target: z.number().int(), kind: z.enum(['user', 'dm', 'announce', 'clan']), reason: z.string().max(300), category: z.string().max(30).optional(), ctx: z.object({ matchId: z.string().max(64).optional(), txId: z.string().max(64).optional(), clanId: z.string().max(64).optional() }).optional(), shot: z.object({ type: z.string().max(20), size: z.number().int(), data: z.string().max(450_000) }).optional() }), q, r); if (b) out(r, await svc.report(uid(q), b)); });
  R.get('/social/reports/mine', auth, lim, async (q, r) => r.json({ reports: await svc.myReports(uid(q)) }));
  R.post('/social/rival', auth, lim, async (q, r) => { const b = P(z.object({ userId: z.number().int(), on: z.boolean() }), q, r); if (b) out(r, await svc.setRival(uid(q), b.userId, b.on)); });
  R.get('/social/h2h/:id', auth, lim, async (q, r) => r.json({ h2h: await svc.h2h(uid(q), Number(q.params.id)), open: await svc.challengeOf(uid(q), Number(q.params.id)) }));
  R.post('/social/challenge', auth, lim, async (q, r) => { const b = P(z.object({ userId: z.number().int(), kind: z.enum(['friendly', 'rematch']) }), q, r); if (b) out(r, await svc.challenge(uid(q), b.userId, b.kind)); });
  R.post('/social/challenge/accept', auth, lim, async (q, r) => { const b = P(id, q, r); if (b) out(r, await svc.accept(uid(q), b.userId)); });
  R.post('/social/challenge/decline', auth, lim, async (q, r) => { const b = P(id, q, r); if (b) out(r, await svc.decline(uid(q), b.userId)); });
  R.get('/social/weekly', auth, lim, async (q, r) => r.json(await svc.weekly(uid(q))));
  R.get('/admin/social/reports/:id/shot', admin, async (q, r) => { const x = (await svc.shot(Number(q.params.id))); if (!x) { r.status(404).json({ error: 'not_found' }); return; } r.setHeader('Content-Type', x.type); r.setHeader('X-Content-Type-Options', 'nosniff'); r.setHeader('Cache-Control', 'private, no-store'); r.send(Buffer.from(x.data, 'base64')); });
  R.get('/admin/social/reports', admin, async (q, r) => r.json(await svc.reports(q.query.status ? String(q.query.status) : undefined)));
  R.post('/admin/social/reports/:id', admin, async (q, r) => { const b = P(z.object({ action: z.enum(['dismiss', 'warn', 'mute', 'ban']), note: z.string().min(3).max(300) }), q, r); if (b) out(r, await svc.resolve(Number(q.params.id), b.action, 'admin', b.note)); });
  app.use('/api', R);
}
