// V4.0.6 Aşama 4 — Hediye kodu API'si. Oyuncu: /api/promo/*; yönetim: kurucu/promo.manage (oyun) + konsol (bağlı uid).
import express from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { Promo } from './promo';
import type { Store } from './store';
const rw = z.object({ type: z.enum(['gold', 'diamonds', 'money', 'xp', 'pack']), amount: z.number().int().optional(), pack: z.string().max(20).optional() });
const body = z.object({
  name: z.string().min(3).max(80), note: z.string().max(300).optional(), title: z.string().min(1).max(80), code: z.string().max(24).optional(), status: z.enum(['draft', 'active']).optional(),
  startAt: z.number(), endAt: z.number(), totalLimit: z.number().int(), perAccount: z.number().int(), mode: z.enum(['fixed', 'random', 'mixed']),
  fixed: z.array(rw).max(10).optional(), pool: z.object({ picks: z.number().int(), entries: z.array(z.object({ reward: rw, weight: z.number() })).max(30) }).optional(),
  target: z.object({ uids: z.array(z.number().int()).max(5000).optional(), minLevel: z.number().int().optional(), maxLevel: z.number().int().optional(), minAgeDays: z.number().optional(), maxAgeDays: z.number().optional(), clanOnly: z.boolean().optional(), logic: z.enum(['and', 'or']).optional() }).optional(),
  _note: z.string().max(120).optional(),
});
export function registerPromo(app: express.Express, pr: Promo, store: Store, roles: any, clanOf: (uid: number) => Promise<any>, auth: express.RequestHandler, admin: express.RequestHandler, audit: (e: any) => void) {
  const R = express.Router(); const lim = rateLimit({ windowMs: 60_000, limit: 60, standardHeaders: true, legacyHeaders: false }); const uid = (q: express.Request) => (q as any).user.id as number;
  const st = (e: string) => (e === 'forbidden' || e === 'founder_account_required' || e === 'guest_blocked' ? 403 : e === 'not_found' || e === 'unknown' ? 404 : e === 'rate_limited' ? 429 : ['stale_version', 'code_taken', 'already_used'].includes(e) ? 409 : ['invalid_code', 'not_started', 'expired', 'limit_full', 'not_eligible'].includes(e) ? 422 : 400);
  const out = (r: express.Response, x: any) => ('error' in x ? r.status(st(x.error)).json(x) : r.json(x));
  // Geçersiz kod denemesi: kullanıcı başına 10 dk'da 10 → geçici yavaşlatma (otomatik ban YOK).
  const bad = new Map<number, number[]>(); const nowF = () => Date.now(); const blocked = (u: number) => { const l = (bad.get(u) || []).filter((t) => nowF() - t < 600_000); bad.set(u, l); return l.length >= 10; };
  const user = async (q: express.Request) => { const id = uid(q); const u = await store.byId(id); const c = await clanOf(id).catch(() => undefined); return { id, guest: !!u?.guest, createdAt: u?.createdAt, level: u?.managerLevel, clanId: c?.id ?? null }; };
  R.post('/promo/preview', auth, lim, async (q, r) => { if (blocked(uid(q))) return r.status(429).json({ error: 'rate_limited' }); const p = z.object({ code: z.string().max(40) }).safeParse(q.body); if (!p.success) return r.status(400).json({ error: 'invalid' }); const x = await pr.preview(await user(q), p.data.code); if ('error' in x) bad.set(uid(q), [...(bad.get(uid(q)) || []), nowF()]); out(r, x); });
  R.post('/promo/redeem', auth, lim, async (q, r) => { if (blocked(uid(q))) return r.status(429).json({ error: 'rate_limited' }); const p = z.object({ code: z.string().max(40), opId: z.string().min(6).max(60) }).safeParse(q.body); if (!p.success) return r.status(400).json({ error: 'invalid' }); const x = await pr.redeem(await user(q), p.data.code, p.data.opId); if ('error' in x) { if (x.error === 'invalid_code') bad.set(uid(q), [...(bad.get(uid(q)) || []), nowF()]); } else if (!x.replay) audit({ method: 'GAME', path: 'promo.redeem', admin: 'u' + uid(q), actorUid: uid(q), target: uid(q), after: { campaign: x.ent.cid, code: x.ent.code }, status: 200 }); out(r, x); });
  R.get('/promo/history', auth, lim, async (q, r) => r.json({ items: [...(((q as any).giftEnts as any[]) || []), ...(await pr.history(uid(q)))] }));
  R.post('/promo/claim', auth, lim, async (q, r) => { const p = z.object({ id: z.string().min(3).max(60) }).safeParse(q.body); if (!p.success) return r.status(400).json({ error: 'invalid' }); out(r, await pr.claim(uid(q), p.data.id)); });
  // Yönetim: promo.manage yalnız kurucu (veya kurucunun açıkça verdiği kişi).
  const can = async (q: express.Request, r: express.Response) => { if (await roles.can(uid(q), 'promo.manage')) return true; r.status(403).json({ error: 'forbidden' }); return false; };
  const A = (path: string, method: 'get' | 'post' | 'put', fn: (u: number, q: express.Request) => Promise<any>) => {
    (R as any)[method](`/promo/admin${path}`, auth, lim, async (q: express.Request, r: express.Response) => { if (!(await can(q, r))) return; out(r, await fn(uid(q), q)); });
    const au = (q: any) => (q.admin?.uid as number | undefined) || 0; (app as any)[method](`/admin/promo${path}`, admin, async (q: express.Request, r: express.Response) => { const u = au(q); if (!u) return r.status(403).json({ error: 'founder_account_required' }); if (!(await roles.can(u, 'promo.manage'))) return r.status(403).json({ error: 'forbidden' }); out(r, await fn(u, q)); });
  };
  const log = (u: number, action: string, id: string, before: any, after: any) => audit({ method: 'GAME', path: action, admin: 'u' + u, actorUid: u, before, after, caseId: undefined, ref: id, status: 200 });
  A('/campaigns', 'get', async () => ({ items: await pr.list() }));
  app.use('/api', R);
  const post = (path: string, fn: (u: number, b: any, q: express.Request) => Promise<any>, schema: z.ZodTypeAny = body) => {
    const h = (getU: (q: any) => number, chk: (u: number) => Promise<boolean>) => async (q: express.Request, r: express.Response) => { const u = getU(q); if (!u) return r.status(403).json({ error: 'founder_account_required' }); if (!(await chk(u))) return r.status(403).json({ error: 'forbidden' }); const p = schema.safeParse(q.body); if (!p.success) return r.status(400).json({ error: 'invalid', issues: p.error.issues.slice(0, 3).map((i) => i.path.join('.')) }); out(r, await fn(u, p.data, q)); };
    const ok = (u: number) => roles.can(u, 'promo.manage'); app.post(`/api/promo/admin${path}`, auth, lim, h((q) => uid(q), ok)); app.post(`/admin/promo${path}`, admin, h((q) => q.admin?.uid || 0, ok));
  };
  post('/campaigns/create', async (u, b) => { const x = await pr.create(u, b); if (!('error' in x)) log(u, 'promo.create', x.campaign.id, null, { code: x.campaign.code, name: x.campaign.name, mode: x.campaign.mode, total: x.campaign.totalLimit }); return x; });
  post('/campaigns/update', async (u, b) => { const { id, version, ...rest } = b; const before = await pr.get(id); const x = await pr.update(u, id, rest, version); if (!('error' in x)) log(u, 'promo.update', id, { v: before?.version, status: before?.status, totalLimit: before?.totalLimit, endAt: before?.endAt, perAccount: before?.perAccount }, { v: x.campaign.version, status: x.campaign.status, totalLimit: x.campaign.totalLimit, endAt: x.campaign.endAt, perAccount: x.campaign.perAccount }); return x; }, body.extend({ id: z.string().max(20), version: z.number().int() }));
  post('/campaigns/status', async (u, b) => { const x = await pr.setStatus(u, b.id, b.status); if (!('error' in x)) log(u, 'promo.status', b.id, null, { status: b.status }); return x; }, z.object({ id: z.string().max(20), status: z.enum(['active', 'paused', 'draft']) }));
  post('/campaigns/simulate', async (_u, b) => { const c = await pr.get(b.id); return c ? pr.simulate(c, 1000) : { error: 'not_found' }; }, z.object({ id: z.string().max(20) }));
  post('/campaigns/report', async (_u, b) => { const x = await pr.report(b.id); return x || { error: 'not_found' }; }, z.object({ id: z.string().max(20) }));
}
