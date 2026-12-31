// V4.3.260 — Online Arena uçları. Kimlik oturumdan gelir; istemci skor, güç veya ödül gönderemez.
import express from 'express';
import rateLimit from 'express-rate-limit';
import type { Arena } from './arena';
import type { SocialService } from './social';
import type { ClanService } from './clan';

export interface ArenaSocial { social: SocialService; clans: ClanService; name(uid: number): Promise<string>; cr(uid: number): Promise<any> }
export function registerArena(app: express.Express, a: Arena, auth: express.RequestHandler, admin: express.RequestHandler, soc: ArenaSocial) {
  const uid = (q: any) => q.user.id as number, by = (q: any) => String(q.admin?.name || 'admin'); const CODE: Record<string, number> = { not_found: 404, forbidden: 403, cooldown: 429, stale: 409, ended: 409, closed: 423 };
  const out = (r: express.Response, o: any) => { r.setHeader('Cache-Control', 'no-store'); r.status(o?.error ? CODE[o.error] || 400 : 200).json(o); };
  const lim = rateLimit({ windowMs: 60_000, limit: 240, keyGenerator: (q: any) => `ar:${q.user?.id || q.ip}`, standardHeaders: false, legacyHeaders: false, message: { error: 'rate_limited' } });
  app.get('/api/arena/state', auth, lim, async (q, r) => out(r, { ...(await a.state(uid(q))), invites: (await soc.social.invites(uid(q))).filter((x) => !x.mine).length }));
  app.post('/api/arena/q/join', auth, lim, async (q, r) => out(r, await a.join(uid(q), q.body?.mode === 'friendly' ? 'friendly' : 'ranked')));
  app.get('/api/arena/q', auth, lim, async (q, r) => out(r, await a.poll(uid(q))));
  app.post('/api/arena/q/leave', auth, lim, async (q, r) => out(r, a.leaveQ(uid(q))));
  app.get('/api/arena/m/:id', auth, lim, async (q, r) => out(r, await a.view(uid(q), String(q.params.id), q.query.since === undefined ? NaN : Number(q.query.since))));
  app.post('/api/arena/m/:id/leave', auth, lim, async (q, r) => out(r, await a.leave(uid(q), String(q.params.id))));
  app.post('/api/arena/m/:id', auth, lim, async (q, r) => out(r, await a.act(uid(q), String(q.params.id), q.body)));
  app.get('/api/arena/scenarios', auth, lim, async (q, r) => out(r, await a.scenarios(uid(q))));
  app.post('/api/arena/scenario', auth, lim, async (q, r) => out(r, await a.startScenario(uid(q), String(q.body?.id || ''), q.body?.diff)));
  app.get('/api/arena/rank', auth, lim, async (q, r) => out(r, await a.rank(uid(q), q.query.prev === '1')));
  app.get('/api/arena/history', auth, lim, async (q, r) => out(r, { items: await a.history(uid(q)) }));
  app.post('/api/arena/claim', auth, lim, async (q, r) => out(r, await a.claim(uid(q), String(q.body?.id || '').slice(0, 60))));
  app.post('/api/arena/friendly/ai', auth, lim, async (q, r) => out(r, await a.friendlyAi(uid(q), q.body?.diff)));
  /** Dostluk merkezi: arkadaşlar + klan arkadaşları + bekleyen davetler. */
  app.get('/api/arena/friendly', auth, lim, async (q, r) => { const u = uid(q); const fr = await soc.social.list(u) as any; const cl = await soc.clans.clanOf(u).catch(() => undefined); const f = (fr.friends || []).map((x: any) => ({ id: x.id, name: x.name, cr: x.cr, lvl: x.lvl, on: x.presence?.state === 'online' })); const have = new Set(f.map((x: any) => x.id)); const mates: any[] = []; for (const m of Object.keys(cl?.members || {}).map(Number)) if (m > 0 && m !== u && !have.has(m)) mates.push({ id: m, name: await soc.name(m), cr: await soc.cr(m) }); const inv = await Promise.all((await soc.social.invites(u)).map(async (i) => ({ ...i, name: await soc.name(i.other), cr: await soc.cr(i.other) }))); out(r, { friends: f, mates, clan: cl ? { name: cl.name, tag: cl.tag } : null, invites: inv, cur: await a.curOf(u) }); });
  app.get('/admin/arena', admin, async (_q, r) => r.json(await a.admin()));
  app.put('/admin/arena/cfg', admin, async (q, r) => out(r, await a.setCfg(q.body, by(q))));
  app.put('/admin/arena/scenario', admin, async (q, r) => out(r, await a.setScn(q.body?.scn, by(q), q.body?.reason)));
  app.post('/admin/arena/suspicious/:id', admin, async (q, r) => out(r, await a.susAct(String(q.params.id), q.body?.action === 'cancel' ? 'cancel' : 'clean', by(q), q.body?.reason)));
}
