// V4.0.6 Aşama 1 — Oyun içi yönetim rolleri API'si. Tüm yetki kontrolü sunucuda; istemci iddiası dikkate alınmaz.
import express from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { Roles, GPERMS, ROLE_META, type GPerm } from './roles';
export function registerRoles(app: express.Express, roles: Roles, auth: express.RequestHandler, admin: express.RequestHandler) {
  const R = express.Router(); const lim = rateLimit({ windowMs: 60_000, limit: 120, standardHeaders: true, legacyHeaders: false }); const uid = (q: express.Request) => (q as any).user.id as number;
  const code = (e: string) => (e === 'forbidden' || e === 'target_founder' ? 403 : e === 'not_found' || e === 'no_role' ? 404 : 400);
  const out = (r: express.Response, x: any) => ('error' in x ? r.status(code(x.error)).json(x) : r.json(x)); const P = (s: z.ZodTypeAny, q: express.Request, r: express.Response) => { const p = s.safeParse(q.body ?? {}); if (!p.success) { r.status(400).json({ error: 'invalid' }); return null; } return p.data; };
  const F: express.RequestHandler = async (q, r, n) => { if (!(await roles.isFounder(uid(q)))) return r.status(403).json({ error: 'forbidden' }); n(); };
  const base = { reason: z.string().min(3).max(300), confirm: z.boolean() };
  R.get('/roles/team', auth, lim, async (q, r) => { if (!(await roles.canViewTeam(uid(q)))) return r.status(403).json({ error: 'forbidden' }); r.json({ team: await roles.publicTeam(), meta: ROLE_META }); }); // V4.3.15: yalnız sistem sahibi / özel izinli hesap
  R.get('/roles/team-access', auth, F, lim, async (_q, r) => r.json({ viewers: await roles.teamViewers() }));
  R.post('/roles/team-access', auth, F, lim, async (q, r) => { const b = P(z.object({ userId: z.number().int(), on: z.boolean(), ...base }), q, r); if (b) out(r, await roles.setTeamView(uid(q), b.userId, b.on, b)); });
  /** V4.3.97 GEÇİCİ: Şampiyonluk Videosu Testi yetkisi. Yalnız kurucu/yönetici/admin; CHAMP_TEST=off ile tamamen kapanır. Oyun verisine dokunmaz. */
  R.get('/roles/champ-test', auth, lim, async (q, r) => { if (String(process.env.CHAMP_TEST || '').toLowerCase() === 'off') return r.status(403).json({ error: 'disabled' }); const role = await roles.roleOf(uid(q)); if (!role || !['founder', 'manager', 'admin'].includes(role)) return r.status(403).json({ error: 'forbidden' }); r.json({ ok: true, role }); });
  R.get('/roles/me', auth, lim, async (q, r) => r.json(await roles.me(uid(q))));
  R.post('/roles/tags', auth, lim, async (q, r) => { const b = P(z.object({ ids: z.array(z.number().int()).max(200) }), q, r); if (b) r.json({ tags: await roles.tagsOf(b.ids) }); });
  R.get('/roles/search', auth, F, lim, async (q, r) => r.json({ users: await roles.search(String(q.query.q || '')) }));
  R.get('/roles/members', auth, F, lim, async (_q, r) => r.json({ members: await roles.members(), templates: await roles.tpl(), perms: GPERMS }));
  R.get('/roles/history', auth, F, lim, async (q, r) => r.json({ history: await roles.history(q.query.uid ? Number(q.query.uid) : undefined, Math.min(200, Number(q.query.limit) || 100)) }));
  R.post('/roles/assign', auth, F, lim, async (q, r) => { const b = P(z.object({ userId: z.number().int(), role: z.enum(['manager', 'admin', 'mod', 'support']), duty: z.string().max(60).optional(), until: z.number().int().optional(), ...base }), q, r); if (b) out(r, await roles.assign(uid(q), b.userId, b.role, b)); });
  R.post('/roles/remove', auth, F, lim, async (q, r) => { const b = P(z.object({ userId: z.number().int(), ...base }), q, r); if (b) out(r, await roles.remove(uid(q), b.userId, b)); });
  R.post('/roles/suspend', auth, F, lim, async (q, r) => { const b = P(z.object({ userId: z.number().int(), on: z.boolean(), ...base }), q, r); if (b) out(r, await roles.suspend(uid(q), b.userId, b.on, b)); });
  R.post('/roles/edit', auth, F, lim, async (q, r) => { const b = P(z.object({ userId: z.number().int(), deny: z.array(z.enum(GPERMS)).optional(), duty: z.string().max(60).optional(), ...base }), q, r); if (b) out(r, await roles.editMember(uid(q), b.userId, { ...b, deny: b.deny as GPerm[] | undefined })); });
  R.post('/roles/template', auth, F, lim, async (q, r) => { const b = P(z.object({ role: z.enum(['manager', 'admin', 'mod', 'support']), perms: z.array(z.enum(GPERMS)), ...base }), q, r); if (b) out(r, await roles.setTemplates(uid(q), b.role, b.perms as GPerm[], b)); });
  // Konsol (owner) — kurucu hesabı tanımı: oyun arayüzünden yapılamaz, yalnız kişisel/owner yönetim oturumundan.
  R.get('/roles/badge-cfg', auth, lim, async (_q, r) => r.json({ cfg: await roles.badgeCfg() }));
  R.get('/admin/roles/badge-cfg', admin, async (_q, r) => r.json({ cfg: await roles.badgeCfg() }));
  R.put('/admin/roles/badge-cfg', admin, async (q, r) => { const x: any = await roles.setBadgeCfg({ ...(q.body?.cfg || {}), reason: q.body?.reason }, 'console'); r.status(x.error ? 400 : 200).json(x); });
  R.get('/admin/roles/founders', admin, async (_q, r) => r.json({ founders: await roles.founderIds() }));
  R.post('/admin/roles/founder', admin, async (q, r) => { const b = P(z.object({ userId: z.number().int(), on: z.boolean(), reason: z.string().min(3).max(300) }), q, r); if (b) out(r, await roles.setFounder(b.userId, b.on, String((q as any).admin?.name || 'admin'), b.reason)); });
  app.use('/api', R); app.use('/', R);
}
