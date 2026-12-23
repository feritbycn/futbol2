import express from 'express';
import { z } from 'zod';
import { WarService } from './war';

const code = (e: string) => (e === 'in_match' || e === 'rate_limited' ? 429 : e === 'forbidden' || e === 'not_in_roster' ? 403 : e === 'not_found' || e === 'no_clan' || e === 'not_member' ? 404 : e === 'already_queued' || e === 'player_busy' || e === 'not_enough_free' || e === 'war_active' || e === 'daily_limit' || e === 'locked' || e === 'already_played' || e === 'ended' || e === 'cooldown' ? 409 : 400);
export function registerWar(app: express.Express, war: WarService, auth: express.RequestHandler) {
  const R = express.Router(); R.use(auth);
  const uid = (req: express.Request) => (req as any).user.id as number;
  const send = (res: express.Response, r: any) => (r && r.error ? res.status(code(r.error)).json(r) : res.json(r));
  const body = <T extends z.ZodTypeAny>(x: T, req: express.Request, res: express.Response): z.infer<T> | null => { const p = x.safeParse(req.body); if (!p.success) { res.status(400).json({ error: 'invalid' }); return null; } return p.data; };
  R.get('/discipline', async (req, res) => res.json(await war.discipline(uid(req))));
  R.post('/discipline/appeal', async (req, res) => { const b = body(z.object({ id: z.string().max(160) }), req, res); if (b) send(res, await war.disciplineAppeal(uid(req), b.id)); });
  R.get('/squad', async (req, res) => { const sq = await war.official.get(uid(req)); res.json({ ...war.official.pub(sq), candidates: await war.official.candidates(uid(req)) }); });
  R.post('/squad/develop', async (req, res) => { const b = body(z.object({ playerId: z.string().max(60) }), req, res); if (!b) return; const r: any = await war.official.develop(uid(req), b.playerId); r.error ? res.status(r.error === 'not_found' ? 404 : 409).json(r) : res.json(war.official.pub(r.squad)); });
  R.post('/squad/transfer', async (req, res) => { const b = body(z.object({ outId: z.string().max(60), candId: z.string().max(60) }), req, res); if (!b) return; const r: any = await war.official.transfer(uid(req), b.outId, b.candId); r.error ? res.status(r.error === 'not_found' ? 404 : 409).json(r) : res.json({ ...war.official.pub(r.squad), candidates: await war.official.candidates(uid(req)) }); });
  /* V4.3.200: öncelikli savaş kadrosu (elle atama) ve aktif kadro simgesi ('/squad' resmî kadroya ait olduğundan ayrı uç) */
  R.get('/priority', async (req, res) => send(res, await war.priorityOf(uid(req))));
  R.post('/priority', async (req, res) => { const b = body(z.object({ userId: z.number().int(), on: z.boolean() }), req, res); if (b) send(res, await war.setPriority(uid(req), b.userId, b.on)); });
  R.get('/in-war', async (req, res) => send(res, await war.squadOf(uid(req))));
  R.post('/find', async (req, res) => send(res, await war.findWars(uid(req))));
  R.get('/:id/replay/:idx', async (req, res) => send(res, await war.replayOf(uid(req), req.params.id, Number(req.params.idx) || 0)));
  /* V4.3.206: canlı klan maçı */
  R.get('/:id/live/:idx', async (req, res) => { res.setHeader('Cache-Control', 'no-store'); const sn = req.query.since === undefined ? NaN : Number(req.query.since); send(res, await war.liveView(uid(req), req.params.id, Number(req.params.idx) || 0, sn)); });
  R.post('/:id/live/:idx', async (req, res) => { const b = body(z.discriminatedUnion('act', [z.object({ act: z.literal('cmd'), cmd: z.record(z.any()) }), z.object({ act: z.literal('speed'), sp: z.union([z.literal(1), z.literal(2), z.literal(4)]) }), z.object({ act: z.literal('pause'), on: z.boolean() }), z.object({ act: z.literal('continue') }), z.object({ act: z.literal('skip') })]), req, res); if (b) send(res, await war.liveAct(uid(req), req.params.id, Number(req.params.idx) || 0, b as any)); });
  R.get('/me', async (req, res) => send(res, await war.me(uid(req))));
  R.get('/stats', async (req, res) => send(res, await war.stats(uid(req), req.query.period === 'wk' ? 'wk' : 'all')));
  R.get('/history', async (req, res) => send(res, await war.historyOf(uid(req), Number(req.query.n) || 20, Number(req.query.before) || undefined)));
  R.put('/prefs', async (req, res) => { const b = body(z.object({ autoPick: z.boolean() }), req, res); if (b) send(res, await war.setAutoPick(uid(req), b.autoPick)); });
  R.get('/table', async (req, res) => send(res, await war.table(uid(req))));
  R.post('/team-squad', async (req, res) => send(res, await war.submitSquad(uid(req), req.body)));
  R.get('/team-squad', async (req, res) => { const sn = await war.snaps.get(uid(req)); res.json({ power: sn?.power ?? null, rev: sn?.rev ?? 0, at: sn?.at ?? 0, bans: await war.pbanOf(uid(req)) }); });
  R.get('/:id/fx', async (req, res) => send(res, await war.fxOf(uid(req), req.params.id)));
  R.get('/:id/analysis', async (req, res) => send(res, await war.analysis(uid(req), req.params.id)));
  R.get('/:id', async (req, res) => send(res, await war.view(uid(req), req.params.id)));
  R.post('/:id/start', async (req, res) => send(res, await war.startMatch(uid(req), req.params.id)));
  R.post('/queue', async (req, res) => { const b = body(z.object({ size: z.number().int(), roster: z.array(z.number().int()).max(20).optional(), teamId: z.string().max(20).optional() }), req, res); if (b) send(res, await war.queueWar(uid(req), b.size, b.roster, b.teamId)); });
  R.put('/teams', async (req, res) => { const b = body(z.object({ teams: z.array(z.object({ id: z.string().max(20).optional(), name: z.string().max(40).optional(), size: z.number().int(), roster: z.array(z.number().int()).max(10) })).max(8) }), req, res); if (b) send(res, await war.saveDrafts(uid(req), b.teams)); });
  R.put('/auto', async (req, res) => { const b = body(z.object({ on: z.boolean().optional(), size: z.number().int().optional(), maxTeams: z.number().optional(), perDay: z.number().optional(), waitMin: z.number().optional(), from: z.number().optional(), to: z.number().optional() }), req, res); if (b) send(res, await war.setAuto(uid(req), b as any)); });
  R.post('/cancel', async (req, res) => { const b = z.object({ id: z.string().max(20).optional() }).safeParse(req.body || {}); send(res, await war.cancelQueue(uid(req), b.success ? b.data.id : undefined)); });
  R.post('/roster', async (req, res) => { const b = body(z.object({ warId: z.string(), roster: z.array(z.number().int()).max(20) }), req, res); if (b) send(res, await war.setRoster(uid(req), b.warId, b.roster)); });
  app.use('/api/war', R);
}
