import express, { type RequestHandler } from 'express';
import type { Support } from './support';
import type { PlayerOps } from './adminOps';

/** İstemci: destek kimliği, destek talebi (yasaklı oturum da kullanabilir). Yönetici: /admin/ops/support/* (RBAC: GET users.read, yazma users.ban). */
export function registerSupport(app: express.Express, sup: Support, authB: RequestHandler, admin: RequestHandler, ops: PlayerOps, deps: { store: any; who: (q: express.Request) => string }) {
  const uidOf = (q: express.Request) => (q as any).user.id as number;
  app.get('/api/support/info', async (_q, r) => { const c = await sup.cfg(); r.json({ email: c.email, telegram: c.telegram }); });
  app.get('/api/support/me', authB, async (q, r) => { const u = (q as any).user; const ban = u.banned ? await ops.banInfo(u.id) : null; r.json({ sid: await sup.sid(u.id), username: u.username, id: u.id, banned: !!u.banned, ban, tickets: (await sup.mine(u.id)).map((t) => sup.publicView(t)) }); });
  app.post('/api/support/ticket', authB, express.json({ limit: '24kb' }), async (q, r) => {
    const u = (q as any).user; const ban = u.banned ? await ops.banInfo(u.id) : null;
    const t = await sup.create(u.id, u.username, { cat: q.body?.cat || (u.banned ? 'ban_appeal' : 'other'), message: q.body?.message, contact: q.body?.contact, device: q.body?.device, ban: ban ? { reason: ban.reason, until: ban.until, at: ban.at } : u.banned ? { reason: '' } : null });
    if ('error' in t) return r.status(t.error === 'rate_limited' || t.error === 'appeal_open' ? 429 : 400).json({ error: t.error });
    r.json({ ok: true, id: t.id, sid: t.sid });
  });
  const A = express.Router();
  A.get('/tickets', async (q, r) => r.json({ tickets: await sup.list({ status: q.query.status ? String(q.query.status) : undefined, q: String(q.query.q || ''), uid: Number(q.query.uid) || undefined }) }));
  A.get('/tickets/:id', async (q, r) => { const t = await sup.get(String(q.params.id)); if (!t) return r.status(404).json({ error: 'not_found' }); const user = await deps.store.byId(t.uid); r.json({ ticket: t, user: user ? { id: user.id, username: user.username, banned: !!user.banned, guest: !!user.guest, createdAt: user.createdAt } : null, ban: user?.banned ? await ops.banInfo(t.uid) : null }); });
  A.post('/tickets/:id', express.json({ limit: '8kb' }), async (q, r) => { const t = await sup.update(String(q.params.id), { status: q.body?.status, note: q.body?.note, reply: q.body?.reply }, deps.who(q)); if (!t) return r.status(404).json({ error: 'not_found' }); r.json({ ok: true, ticket: t }); });
  A.get('/cfg', async (_q, r) => r.json({ cfg: await sup.cfg() }));
  A.put('/cfg', express.json({ limit: '2kb' }), async (q, r) => r.json({ ok: true, cfg: await sup.setCfg({ email: q.body?.email, telegram: q.body?.telegram }) }));
  A.get('/sid/:sid', async (q, r) => { const uid = await sup.uidOfSid(String(q.params.sid)); if (!uid) return r.status(404).json({ error: 'not_found' }); r.json({ uid }); });
  void uidOf;
  app.use('/admin/ops/support', admin, A);
}
