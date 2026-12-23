import express from 'express';
import { z } from 'zod';
import { PushService, CATS, INAPP_CATS } from './push';

export function registerPush(app: express.Express, svc: PushService, auth: express.RequestHandler) {
  const R = express.Router(); R.use(auth); const uid = (q: express.Request) => (q as any).user.id as number; const bad = (res: express.Response) => res.status(400).json({ error: 'invalid' });
  R.get('/status', async (q, res) => res.json(await svc.status(uid(q))));
  R.post('/device', async (q, res) => { const b = z.object({ token: z.string().min(20).max(4096), platform: z.enum(['android', 'ios', 'web']), lang: z.string().max(8).optional() }).safeParse(q.body); if (!b.success) return bad(res); const r: any = await svc.register(uid(q), b.data); res.status(r.error ? 400 : 200).json(r); });
  R.delete('/device', async (q, res) => { const b = z.object({ token: z.string().min(20).max(4096) }).safeParse(q.body); if (!b.success) return bad(res); res.json(await svc.unregister(uid(q), b.data.token)); });
  R.get('/prefs', async (q, res) => res.json(await svc.prefs(uid(q))));
  R.put('/prefs', async (q, res) => { const b = z.object({ enabled: z.boolean().optional(), cats: z.record(z.enum(CATS as [string, ...string[]]), z.boolean()).optional(), inapp: z.record(z.enum(INAPP_CATS as unknown as [string, ...string[]]), z.boolean()).optional() }).safeParse(q.body); if (!b.success) return bad(res); res.json(await svc.setPrefs(uid(q), b.data as any)); });
  // Uygulamadan gelen oyun olayı (sonuç/sakatlık/ceza/şampiyonluk) → FCM. Olay anahtarı kullanıcı başına tek kez (çift bildirim yok). Yalnız izinli şablonlar.
  R.post('/event', async (q, res) => { const b = z.object({ kind: z.enum(['matchResult', 'injury', 'suspension', 'champion', 'stadiumLevel', 'trainDone', 'genUp', 'injuryHealed', 'clanApply']), key: z.string().min(3).max(80).regex(/^[A-Za-z0-9_.:-]+$/), params: z.record(z.string().max(40), z.union([z.string().max(200), z.number()])).optional() }).safeParse(q.body); if (!b.success) return bad(res); const go = { matchResult: 'matches', injury: 'health', suspension: 'discipline', champion: 'league', stadiumLevel: 'stadium', trainDone: 'training', genUp: 'training', injuryHealed: 'health', clanApply: 'clan' }[b.data.kind]; const r: any = await svc.notify(uid(q), `ev:${b.data.kind}:${b.data.key}`, { tpl: b.data.kind, go, params: b.data.params }); res.status(r.error ? 400 : 200).json(r); });
  R.get('/inbox', async (q, res) => res.json(await svc.inbox(uid(q))));
  R.post('/inbox/read', async (q, res) => { const b = z.object({ ids: z.union([z.literal('all'), z.array(z.string().max(40)).max(100)]) }).safeParse(q.body); if (!b.success) return bad(res); res.json(await svc.markRead(uid(q), b.data.ids)); });
  R.post('/inbox/ack', async (q, res) => { const b = z.object({ ids: z.array(z.string().max(40)).min(1).max(100) }).safeParse(q.body); if (!b.success) return bad(res); res.json(await svc.ack(uid(q), b.data.ids)); });
  app.use('/api/push', R);
}
