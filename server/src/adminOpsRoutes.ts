import express from 'express';
import { z } from 'zod';
import type { RequestHandler } from 'express';
import type { PlayerOps } from './adminOps';
import type { ClanService } from './clan';
import type { CentralLedger } from './ledger';

/** İstemci uçları (oturum gerekir) + yönetici uçları (RBAC + denetim kaydı adminAuth middleware'inde). */
export function registerAdminOps(app: express.Express, ops: PlayerOps, auth: RequestHandler, admin: RequestHandler, deps: { clans?: ClanService; central?: CentralLedger; store: any; kick?: (uid: number) => void; getName?: (q: express.Request) => string; ulog?: { list: (uid: number, n?: number) => Promise<any[]> }; audit?: (limit: number) => Promise<any[]> }) {
  const uid = (q: express.Request) => (q as any).user.id as number; const who = (q: express.Request) => (q as any).admin?.name || 'admin';
  // ----- istemci -----
  const C = express.Router(); C.use(auth);
  const Sync = z.object({ deviceId: z.string().max(64).optional(), appVersion: z.string().max(20).optional(), platform: z.string().max(12).optional(), username: z.string().max(40).optional(), club: z.string().max(40).optional(), money: z.number().optional(), diamonds: z.number().optional(), gold: z.number().optional(), level: z.number().optional(), xp: z.number().optional(), seasonDay: z.number().optional(), players: z.number().optional(), flags: z.array(z.string().max(30)).max(8).optional(), skewMs: z.number().optional(), clockJumps: z.number().optional(), earn: z.record(z.number()).optional() });
  C.post('/sync', express.json({ limit: '20kb' }), async (q, r) => { const b = Sync.safeParse(q.body); if (!b.success) return r.status(400).json({ error: 'invalid' }); const x: any = await ops.sync(uid(q), q.ip, b.data); r.status(x.error ? 400 : 200).json({ ...x, directives: await ops.pending(uid(q)) }); });
  C.post('/backup', express.json({ limit: '8mb' }), async (q, r) => { const d = typeof q.body?.data === 'string' ? q.body.data : JSON.stringify(q.body?.save ?? null); const x: any = await ops.backup(uid(q), d, q.body?.pre ? 'pre-restore' : 'client'); r.status(x.error === 'too_soon' ? 200 : x.error ? 400 : 200).json(x); });
  C.get('/directives', async (q, r) => r.json({ directives: await ops.pending(uid(q)) }));
  C.get('/directives/:id/payload', async (q, r) => { const d = (await ops.directives(uid(q))).find((x) => x.id === q.params.id && x.status === 'pending' && x.type === 'restore'); if (!d) return r.status(404).json({ error: 'not_found' }); const sn = await ops.snapshot(Number(d.params.fromUid) || uid(q), Number(d.params.ts)); if (!sn) return r.status(404).json({ error: 'no_snapshot' }); r.json({ id: d.id, data: sn.data }); });
  C.post('/directives/:id/ack', express.json({ limit: '5kb' }), async (q, r) => r.json({ ok: await ops.ack(uid(q), String(q.params.id), !!q.body?.ok, q.body?.result) }));
  app.use('/api/me/ops', C);
  // ----- yönetici -----
  const A = express.Router(); A.use(express.json({ limit: '200kb' })); A.use(admin);
  const int = (v: any) => { const n = Number(v); return Number.isInteger(n) && n > 0 ? n : undefined; };
  A.get('/players', async (q, r) => r.json({ players: await ops.players({ search: String(q.query.q || ''), sort: String(q.query.sort || ''), flagged: q.query.flagged === '1', banned: q.query.banned === '1', activeMin: Number(q.query.activeMin) || undefined, kind: q.query.kind ? String(q.query.kind) : undefined, newDays: Number(q.query.newDays) || undefined, clanOf: async (id: number) => (await deps.clans?.clanOf(id))?.name }) }));
  A.get('/stats', async (_q, r) => r.json(await ops.stats()));
  A.get('/logs', async (q, r) => r.json(await ops.logs({ uid: int(q.query.uid), q: String(q.query.q || ''), cat: q.query.cat ? String(q.query.cat) : undefined, dir: q.query.dir ? String(q.query.dir) : undefined, from: Number(q.query.from) || undefined, to: Number(q.query.to) || undefined, limit: Number(q.query.limit) || undefined }, async (uid) => (deps.ulog ? await deps.ulog.list(uid, 200) : []), async () => ((await deps.audit?.(200)) || []).map((e: any) => ({ at: e.at ?? e.t ?? e.ts, admin: e.admin ?? e.actor, method: e.method, path: String(e.path || ''), status: e.status })))));
  A.get('/profile/:id', async (q, r) => { const p = await ops.profile(Number(q.params.id)); p ? r.json(p) : r.status(404).json({ error: 'not_found' }); });
  A.get('/snapshot/:id/:ts', async (q, r) => { const s = await ops.snapshot(Number(q.params.id), Number(q.params.ts)); if (!s) return r.status(404).json({ error: 'not_found' }); r.json({ ts: s.ts, by: s.by, summary: s.summary, bytes: s.data.length, data: q.query.full === '1' ? s.data : undefined }); });
  A.post('/backup/:id', async (q, r) => { const sn = await ops.snapshots(Number(q.params.id)); const last = sn[0] && (await ops.snapshot(Number(q.params.id), sn[0].ts)); if (!last) return r.status(404).json({ error: 'no_snapshot' }); r.json(await ops.backup(Number(q.params.id), last.data, 'admin')); });
  A.post('/directive/:id', async (q, r) => { const b = z.object({ type: z.enum(['patch', 'restore', 'message']), params: z.any(), reason: z.string().min(3).max(300) }).safeParse(q.body); if (!b.success) return r.status(400).json({ error: 'invalid' }); const id = Number(q.params.id); if (b.data.type === 'restore') b.data.params = { ts: Number(b.data.params?.ts) }; const x: any = await ops.queue(id, b.data.type, b.data.params, b.data.reason, who(q)); r.status(x.error ? 400 : 200).json(x); });
  A.post('/ban/:id', async (q, r) => { const id = int(q.params.id); if (!id) return r.status(400).json({ error: 'invalid' }); const on = !!q.body?.banned; const reason = String(q.body?.reason || '').trim();
    if (on && reason.length < 3) return r.status(400).json({ error: 'reason_required' });
    const info = await ops.setBan(id, on, { minutes: Number(q.body?.minutes) || 0, reason, by: who(q) }); if (on) deps.kick?.(id); r.json({ ok: true, ban: info }); });
  A.post('/punish/:id', async (q, r) => { // ban yerine ceza: seviye düşür + eşya/ilerleme temizle + para sınırla (yönergeye dönüşür)
    const b = z.object({ level: z.number().int().min(1).max(200).optional(), capMoney: z.number().min(0).optional(), clear: z.array(z.string()).optional(), restoreTs: z.number().optional(), reason: z.string().min(3).max(300) }).safeParse(q.body); if (!b.success) return r.status(400).json({ error: 'invalid' }); const id = Number(q.params.id); const out: any[] = [];
    if (b.data.restoreTs) out.push(await ops.queue(id, 'restore', { ts: b.data.restoreTs }, b.data.reason, who(q)));
    const patch: any = {}; if (b.data.level) patch.set = { managerLevel: b.data.level }; if (b.data.capMoney !== undefined) patch.capMoney = b.data.capMoney; if (b.data.clear?.length) patch.clear = b.data.clear; if (Object.keys(patch).length) out.push(await ops.queue(id, 'patch', patch, b.data.reason, who(q)));
    if (!out.length) return r.status(400).json({ error: 'nothing' }); r.json({ ok: !out.some((x) => x.error), results: out });
  });
  A.post('/transfer', async (q, r) => { const b = z.object({ from: z.number().int(), to: z.number().int(), reason: z.string().min(3).max(300) }).safeParse(q.body); if (!b.success) return r.status(400).json({ error: 'invalid' }); const x: any = await ops.transfer(b.data.from, b.data.to, b.data.reason, who(q)); r.status(x.error ? 400 : 200).json(x); });
  A.post('/device-move', async (q, r) => { const b = z.object({ deviceId: z.string().max(64), to: z.number().int(), reason: z.string().min(3).max(300) }).safeParse(q.body); if (!b.success) return r.status(400).json({ error: 'invalid' }); const x: any = await ops.moveDevice(b.data.deviceId, b.data.to, b.data.reason, who(q)); r.status(x.error ? 400 : 200).json(x); });
  A.get('/transfers', async (_q, r) => r.json({ transfers: await ops.transfers() }));
  A.get('/suspects', async (q, r) => { const sl = await ops.suspects({ status: q.query.status ? String(q.query.status) : undefined, uid: int(q.query.uid) }); const pm = new Map((await ops.players({})).map((x) => [x.id, x])); r.json({ suspects: sl.map((x) => ({ ...x, player: pm.get(x.uid) || null })), sources: await ops.sourceMax() }); });
  A.post('/suspects/:id', async (q, r) => { const b = z.object({ status: z.enum(['open', 'clean', 'confirmed']), note: z.string().max(300).optional() }).safeParse(q.body); if (!b.success) return r.status(400).json({ error: 'invalid' }); r.json({ ok: await ops.setSuspect(String(q.params.id), b.data.status, b.data.note || '', who(q)) }); });
  A.get('/cfg', async (_q, r) => r.json({ cfg: await ops.cfg(), sources: await ops.sourceMax(), seenSigs: await ops.seenSigs() }));
  A.put('/cfg', async (q, r) => r.json({ cfg: await ops.setCfg(q.body || {}) }));
  A.put('/srcmax', async (q, r) => { const b = z.object({ source: z.string(), max: z.number() }).safeParse(q.body); if (!b.success) return r.status(400).json({ error: 'invalid' }); r.json({ ok: await ops.setSourceMax(b.data.source, b.data.max) }); });
  A.get('/purchases', async (q, r) => r.json({ purchases: await ops.purchases({ uid: int(q.query.uid) }) }));
  A.get('/earnings/:id', async (q, r) => { const id = Number(q.params.id); const rows = deps.central ? await deps.central.query({ accountId: `u:${id}`, limit: 200 }).catch(() => []) : []; r.json({ ledger: rows, history: await ops.history(id, 30), profile: (await deps.store.kvGet(`prof:${id}`)) || null }); });
  A.get('/words', async (_q, r) => r.json({ words: await ops.words() }));
  A.put('/words', async (q, r) => { const b = z.object({ words: z.array(z.string()).max(500) }).safeParse(q.body); if (!b.success) return r.status(400).json({ error: 'invalid' }); r.json({ words: await ops.setWords(b.data.words) }); });
  A.get('/chat', async (_q, r) => r.json({ messages: await ops.chatMessages(150) }));
  A.delete('/chat/:id', async (q, r) => r.json({ ok: await ops.delChat(Number(q.params.id)) }));
  A.get('/clans', async (_q, r) => { const l: any[] = deps.clans ? await deps.clans.listClans() : []; r.json({ clans: l.map((c) => ({ id: c.id, name: c.name, tag: c.tag, crest: c.crest, leaderId: c.leaderId, members: Object.keys(c.members || {}).length, centerLevel: c.centerLevel, balance: c.balance, createdAt: c.createdAt })) }); });
  A.post('/clans/:id/rename', async (q, r) => { const b = z.object({ name: z.string().regex(/^[\p{L}\p{N} _.-]{3,24}$/u).optional(), tag: z.string().min(2).max(4).optional(), reason: z.string().min(3).max(300) }).safeParse(q.body); if (!b.success) return r.status(400).json({ error: 'invalid' }); const x: any = await (deps.clans as any)?.adminRename?.(Number(q.params.id), b.data.name, b.data.tag, who(q), b.data.reason); r.status(!x || x.error ? 400 : 200).json(x || { error: 'unavailable' }); });
  app.use('/admin/ops', A);
}
