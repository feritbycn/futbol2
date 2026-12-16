// V4.3.15: klana yapay zekâ oyuncusu alma — oyuncu ve yönetim uçları. Yetki/kapasite/ücret denetimi AiHire içinde (sunucu).
import express from 'express';
import { z } from 'zod';
import type { AiHire } from './aiHire';
const code = (e: string) => (e === 'forbidden' ? 403 : e === 'not_found' || e === 'no_clan' ? 404 : e === 'insufficient_treasury' ? 402 : e === 'insufficient_funds' ? 402 : e === 'taken' || e === 'clan_full' || e === 'ai_limit' || e === 'tier_limit' || e === 'slot_cooldown' || e === 'in_war' ? 409 : 400);
export function registerAiHire(app: express.Express, hire: AiHire, auth: express.RequestHandler, admin: express.RequestHandler, who: (q: express.Request) => string) {
  const R = express.Router(); R.use('/clan/ai', auth); const uid = (q: express.Request) => (q as any).user.id as number;
  const send = (r: express.Response, x: any) => (x && x.error ? r.status(code(x.error)).json(x) : r.json(x));
  const P = <T extends z.ZodTypeAny>(s: T, q: express.Request, r: express.Response): z.infer<T> | null => { const p = s.safeParse(q.body ?? {}); if (!p.success) { r.status(400).json({ error: 'invalid' }); return null; } return p.data; };
  R.get('/clan/ai/list', async (q, r) => send(r, await hire.list(uid(q))));
  R.get('/clan/ai/info/:n', async (q, r) => send(r, await hire.info(uid(q), Number(q.params.n))));
  R.get('/clan/ai/members', async (q, r) => send(r, await hire.members(uid(q))));
  R.get('/clan/ai/finance', async (q, r) => send(r, await hire.finance(uid(q))));
  R.post('/clan/ai/hire', async (q, r) => { const b = P(z.object({ n: z.number().int(), confirm: z.boolean(), payPersonal: z.boolean().optional() }), q, r); if (b) send(r, await hire.hire(uid(q), b.n, b.confirm, b.payPersonal === true)); });
  R.post('/clan/ai/dismiss', async (q, r) => { const b = P(z.object({ uid: z.number().int() }), q, r); if (b) send(r, await hire.dismiss(uid(q), b.uid)); });
  R.post('/clan/ai/swap', async (q, r) => { const b = P(z.object({ uid: z.number().int(), n: z.number().int(), confirm: z.boolean(), payPersonal: z.boolean().optional() }), q, r); if (b) send(r, await hire.swap(uid(q), b.uid, b.n, b.confirm, b.payPersonal === true)); });
  R.post('/clan/ai/replace', async (q, r) => { const b = P(z.object({ uid: z.number().int(), applicant: z.number().int(), confirm: z.boolean() }), q, r); if (b) send(r, await hire.replaceForApplicant(uid(q), b.uid, b.applicant, b.confirm)); });
  R.post('/clan/ai/paymethod', async (q, r) => { const b = P(z.object({ method: z.string(), consent: z.boolean() }), q, r); if (b) send(r, await hire.setPayMethod(uid(q), b.method, b.consent)); });
  R.post('/clan/ai/paynow', async (q, r) => { const b = P(z.object({ payPersonal: z.boolean().optional() }), q, r); if (b) send(r, await hire.payNow(uid(q), b.payPersonal === true)); });
  R.get('/clan/ai/suggest', async (q, r) => r.json(await hire.suggestState(uid(q))));
  R.post('/clan/ai/suggest', async (q, r) => { const b = P(z.object({ action: z.enum(['shown', 'later', 'never', 'open']) }), q, r); if (b) r.json(await hire.suggestAct(uid(q), b.action)); });
  app.use('/api', R);
  app.get('/admin/aihire', admin, async (_q, r) => r.json({ ok: true, ...(await hire.overview()) }));
  app.get('/admin/aihire/team/:n', admin, async (q, r) => r.json({ ok: true, recent: await hire.wars(Number(q.params.n)) }));
  app.put('/admin/aihire/cfg', admin, async (q, r) => { const o = await hire.setCfg(q.body, who(q)); r.status(o.ok ? 200 : 400).json(o); });
  app.post('/admin/aihire/team', admin, async (q, r) => { const o = await hire.adminSave(q.body, who(q)); r.status(o.ok ? 200 : 400).json(o); });
}
