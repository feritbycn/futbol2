// V4.0.6 Aşama 2 — Ceza vakası API'si (oyun içi + konsol). Kararlar yalnız kurucudan; her yerde sunucu doğrulaması.
import express from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { Cases, CATS, DURATIONS } from './cases';
export function registerCases(app: express.Express, cs: Cases, auth: express.RequestHandler, authB: express.RequestHandler, admin: express.RequestHandler) {
  const R = express.Router(); const lim = rateLimit({ windowMs: 60_000, limit: 120, standardHeaders: true, legacyHeaders: false }); const uid = (q: express.Request) => (q as any).user.id as number;
  const code = (e: string) => (e === 'forbidden' || e === 'target_founder' || e === 'self' ? 403 : e === 'not_found' ? 404 : ['stale_version', 'not_pending', 'already_banned', 'already_appealed', 'already_resolved', 'closed'].includes(e) ? 409 : 400);
  const out = (r: express.Response, x: any) => ('error' in x ? r.status(code(x.error)).json(x) : r.json(x)); const P = (s: z.ZodTypeAny, q: express.Request, r: express.Response) => { const p = s.safeParse(q.body ?? {}); if (!p.success) { r.status(400).json({ error: 'invalid' }); return null; } return p.data; };
  const san = z.object({ type: z.enum(['warn', 'mute', 'ban']), minutes: z.number().int().nullable().optional() }); const ev = z.object({ kind: z.enum(['chat', 'report', 'suspect']), ref: z.string().max(80) });
  const decide = z.object({ decision: z.enum(['approve', 'reject', 'modify', 'more_evidence']), reason: z.string().min(3).max(500), version: z.number().int(), modified: san.optional(), selfConfirm: z.boolean().optional() });
  R.get('/cases/meta', auth, lim, (_q, r) => r.json({ categories: CATS, durations: DURATIONS }));
  R.post('/cases/open', auth, lim, async (q, r) => { const b = P(z.object({ target: z.number().int(), category: z.string(), description: z.string().max(1500), req: san, evidence: z.array(ev).max(10), opId: z.string().min(4).max(64), conflict: z.string().max(200).optional(), reportId: z.number().int().optional() }), q, r); if (b) out(r, await cs.open(uid(q), { ...b, req: { type: b.req.type, minutes: b.req.minutes ?? null }, origin: b.evidence.some((e: { kind: string }) => e.kind === 'suspect') ? 'suspect' : b.reportId ? 'report' : 'game' })); });
  R.get('/cases/stats', auth, lim, async (q, r) => { if (!(await (cs as any).roles.isFounder(uid(q)))) return r.status(403).json({ error: 'forbidden' }); r.json(await cs.stats()); });
  R.get('/cases', auth, lim, async (q, r) => out(r, await cs.list(uid(q), { status: q.query.status as string, target: q.query.target ? Number(q.query.target) : undefined, requester: q.query.requester ? Number(q.query.requester) : undefined, category: q.query.category as string, type: q.query.type as string, q: q.query.q as string, evidence: q.query.evidence === undefined ? undefined : q.query.evidence === '1', limit: Number(q.query.limit) || 50 })));
  R.get('/cases/perf', auth, lim, async (q, r) => { const roles = (cs as any).roles; const me = uid(q); const fo = await roles.isFounder(me); if (!fo && !(await roles.can(me, 'stats.read'))) return r.status(403).json({ error: 'forbidden' }); r.json(await cs.performance({ from: q.query.from ? Number(q.query.from) : undefined, to: q.query.to ? Number(q.query.to) : undefined, staff: fo ? (q.query.staff ? Number(q.query.staff) : undefined) : me })); });
  R.get('/admin/cases-perf', admin, async (q, r) => r.json(await cs.performance({ from: q.query.from ? Number(q.query.from) : undefined, to: q.query.to ? Number(q.query.to) : undefined })));
  R.get('/cases/mine', authB, lim, async (q, r) => r.json({ sanctions: await cs.userView(uid(q)) }));
  R.get('/cases/user/:id', auth, lim, async (q, r) => { const me = uid(q); const roles = (cs as any).roles; if (!(await roles.can(me, 'profile.inspect'))) return r.status(403).json({ error: 'forbidden' }); r.json({ history: await cs.history(Number(q.params.id)) }); });
  R.get('/cases/:id', auth, lim, async (q, r) => out(r, await cs.detail(uid(q), String(q.params.id))));
  R.post('/cases/:id/evidence', auth, lim, async (q, r) => { const b = P(z.object({ evidence: z.array(ev).max(10), note: z.string().max(500).optional() }), q, r); if (b) out(r, await cs.addEvidence(uid(q), String(q.params.id), b)); });
  R.post('/cases/:id/prereview', auth, lim, async (q, r) => { const b = P(z.object({ text: z.string().max(500) }), q, r); if (b) out(r, await cs.prereview(uid(q), String(q.params.id), b.text)); });
  R.post('/cases/:id/withdraw', auth, lim, async (q, r) => out(r, await cs.withdraw(uid(q), String(q.params.id))));
  R.post('/cases/:id/decide', auth, lim, async (q, r) => { const b = P(decide, q, r); if (b) out(r, await cs.decide(uid(q), String(q.params.id), { ...b, modified: b.modified ? { type: b.modified.type, minutes: b.modified.minutes ?? null } : undefined })); });
  R.post('/cases/lift', auth, lim, async (q, r) => { const b = P(z.object({ userId: z.number().int(), reason: z.string().min(3).max(300), sanctionId: z.string().optional() }), q, r); if (b) out(r, await cs.lift(uid(q), b.userId, b)); });
  R.post('/cases/:id/appeal', authB, lim, async (q, r) => { const b = P(z.object({ text: z.string().max(1000) }), q, r); if (b) out(r, await cs.appeal(uid(q), String(q.params.id), b.text)); });
  R.post('/cases/:id/appeal/resolve', auth, lim, async (q, r) => { const b = P(z.object({ accept: z.boolean(), reason: z.string().min(3).max(300) }), q, r); if (b) out(r, await cs.resolveAppeal(uid(q), String(q.params.id), b)); });
  // Konsol: kişisel hesabı kurucu hesabına bağlı (uid) olmalı; paylaşılan/legacy token karar veremez.
  const au = (q: express.Request) => ((q as any).admin?.uid as number | undefined) || 0; const need = (q: express.Request, r: express.Response) => { if (!au(q)) { r.status(403).json({ error: 'founder_account_required' }); return false; } return true; };
  R.get('/admin/cases', admin, async (q, r) => { if (!need(q, r)) return; out(r, await cs.list(au(q), { status: q.query.status as string, category: q.query.category as string, type: q.query.type as string, q: q.query.q as string, limit: Number(q.query.limit) || 100 })); });
  R.get('/admin/cases-stats', admin, async (_q, r) => r.json(await cs.stats()));
  R.get('/admin/cases/:id', admin, async (q, r) => { if (!need(q, r)) return; out(r, await cs.detail(au(q), String(q.params.id))); });
  R.post('/admin/cases/:id/decide', admin, async (q, r) => { if (!need(q, r)) return; const b = P(decide, q, r); if (b) out(r, await cs.decide(au(q), String(q.params.id), { ...b, modified: b.modified ? { type: b.modified.type, minutes: b.modified.minutes ?? null } : undefined })); });
  R.post('/admin/cases-lift', admin, async (q, r) => { if (!need(q, r)) return; const b = P(z.object({ userId: z.number().int(), reason: z.string().min(3).max(300), sanctionId: z.string().optional() }), q, r); if (b) out(r, await cs.lift(au(q), b.userId, b)); });
  R.post('/admin/cases/:id/appeal/resolve', admin, async (q, r) => { if (!need(q, r)) return; const b = P(z.object({ accept: z.boolean(), reason: z.string().min(3).max(300) }), q, r); if (b) out(r, await cs.resolveAppeal(au(q), String(q.params.id), b)); });
  app.use('/api', R); app.use('/', R);
}
