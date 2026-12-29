import express from 'express';
import { z } from 'zod';
import { AutoWar } from './autoWar';

const code = (e: string) => (e === 'forbidden' ? 403 : e === 'no_clan' || e === 'not_found' ? 404 : e === 'insufficient' || e === 'confirm_required' || e === 'limit_wars' || e === 'limit_clans' || e === 'disabled' || e === 'renew_disabled' || e === 'no_pack' || e === 'pack_removed' ? 409 : 400);
export function registerAutoWar(app: express.Express, aw: AutoWar, auth: express.RequestHandler) {
  const R = express.Router(); R.use(auth);
  /* V4.3.194: beklenmeyen hata JSON döner (istemci gerçek nedeni gösterir) ve sunucu günlüğüne yazılır */
  for (const m of ['get', 'post', 'put'] as const) { const orig = (R as any)[m].bind(R); (R as any)[m] = (path: string, h: express.RequestHandler) => orig(path, async (q: express.Request, r: express.Response, n: express.NextFunction) => { try { await h(q, r, n); } catch (e: any) { console.error('[autowar]', m, path, e); if (!r.headersSent) r.status(500).json({ error: 'server_error', detail: String(e?.message || e).slice(0, 120) }); } }); }
  const uid = (req: express.Request) => (req as any).user.id as number;
  const send = (res: express.Response, r: any) => (r && r.error ? res.status(code(String(r.error).split(':')[0])).json(r) : res.json(r));
  /** V4.3.196: doğrulama KORUNUR; reddedilen parametre ve nedeni yanıtta açıkça döner ve yönetim loguna yazılır. */
  const WHY: Record<string, string> = { packId: 'paket kimliği metin olmalı (en çok 16 karakter)', opId: 'işlem kimliği 8–64 karakter olmalı (harf, rakam, _ veya -)', renew: 'otomatik yenileme true/false olmalı', maxRenew: 'en fazla yenileme 0–1000 arası tam sayı olmalı (0 = iptal edilene kadar)', on: 'true/false olmalı', paused: 'true/false olmalı', confirm: 'true/false olmalı', ids: 'kimlik listesi geçersiz' };
  const body = <T extends z.ZodTypeAny>(x: T, req: express.Request, res: express.Response, route = 'req'): z.infer<T> | null => { const p = x.safeParse(req.body); if (!p.success) { const f = String(p.error.issues[0]?.path[0] ?? '(gövde)'); const got = (req.body as any)?.[f]; const gt = got === null ? 'null' : Array.isArray(got) ? 'dizi' : typeof got; const reason = `${WHY[f] || 'geçersiz değer'} (gelen: ${got === undefined ? 'yok' : gt})`; void aw.reject(uid(req), route, f, reason, (req.body as any)?.packId); res.status(400).json({ error: 'invalid', field: f, reason }); return null; } return p.data; };
  R.get('/', async (req, res) => send(res, await aw.view(uid(req))));
  R.post('/buy', async (req, res) => { const b = body(z.object({ packId: z.string().max(16), opId: z.string().regex(/^[A-Za-z0-9_-]{8,64}$/), renew: z.boolean().optional(), maxRenew: z.number().int().min(0).max(1000).optional(), price: z.number().int().min(0).max(1e9).optional() }), req, res, 'buy'); if (b) { const r: any = await aw.buy(uid(req), b); if (r?.ok) r.why = await aw.kickNow(uid(req)); send(res, r); } });
  R.put('/renew', async (req, res) => { const b = body(z.object({ on: z.boolean(), maxRenew: z.number().int().min(0).max(1000).optional(), confirm: z.boolean().optional() }), req, res, 'renew'); if (b) { const r: any = await aw.setRenew(uid(req), b); if (r?.ok && b.on) r.why = await aw.kickNow(uid(req)); send(res, r); } });
  R.put('/pause', async (req, res) => { const b = body(z.object({ paused: z.boolean() }), req, res); if (b) { const r: any = await aw.setPaused(uid(req), b.paused); if (r?.ok && !b.paused) r.why = await aw.kickNow(uid(req)); send(res, r); } });
  R.get('/debits', async (req, res) => res.json({ items: await aw.pendingDebits(uid(req)) }));
  R.post('/debits/ack', async (req, res) => { const b = body(z.object({ ids: z.array(z.string().max(120)).max(50) }), req, res); if (b) res.json(await aw.ackDebits(uid(req), b.ids)); });
  app.use('/api/autowar', R);
}
