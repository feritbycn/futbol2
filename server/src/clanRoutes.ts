import express from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import * as S from '@fi/shared';
import { ClanService } from './clan';
import { KeyProvider, verifySsv } from './ssv';

export const CLAN_MIN_LEVEL = 5;
const code = (e: string) => (e === 'forbidden' || e === 'level_too_low' || e === 'not_qualified' ? 403 : e === 'not_found' || e === 'no_clan' ? 404 : e === 'duplicate' || e === 'not_started' || e === 'already_done' || e === 'not_eligible' || e === 'insufficient_funds' || e === 'max_level' || e === 'already_upgraded' || e === 'already_in_clan' || e === 'name_taken' ? 409 : 400);
const ssvLog: any[] = [];
export function registerClan(app: express.Express, svc: ClanService, auth: express.RequestHandler, admin: express.RequestHandler, opts: { keys: KeyProvider; adUnit: string; vd?: { adCommitSsv(tx: string, uid: string, nonce: string, unit: string, expected: string): Promise<{ ok: true } | { ok: false; err: string }> }; disc?: { commitSsv(tx: string, uid: string, nonce: string, adUnit: string, expected: string): Promise<any> }; adpack?: { commitSsv(tx: string, uid: string, nonce: string, adUnit: string, expected: string): Promise<any> } }) {
  const limiter = rateLimit({ windowMs: 60_000, limit: 120, standardHeaders: true, legacyHeaders: false });
  const R = express.Router(); R.use(auth, limiter);
  const send = (res: express.Response, r: any) => (r && r.error ? res.status(code(r.error)).json(r) : res.json(r));
  const uid = (req: express.Request) => (req as any).user.id as number; const uname = (req: express.Request) => (req as any).user.username as string;
  const S1 = (x: z.ZodTypeAny, req: express.Request, res: express.Response) => { const p = x.safeParse(req.body); if (!p.success) { res.status(400).json({ error: 'invalid' }); return null; } return p.data; };
  const brief = (c: any) => ({ id: c.id, name: c.name, tag: c.tag, desc: c.desc, crest: c.crest, joinMode: c.joinMode, memberCount: Object.keys(c.members).length, cap: S.memberCap(c.centerLevel), prestige: c.prestige, prestigeTier: S.prestigeTier(c.prestige).name, fans: c.fans, fanTitle: S.fanTitle(c.fans).name, centerLevel: c.centerLevel });

  R.get('/clan/stat', async (req, res) => { const id = Number(req.query.id), sid = String(req.query.sid || ''); if (!svc.stats) return res.status(404).json({ error: 'off' }); if (/^SIM-C-\d{1,4}$/.test(sid)) return res.json(await svc.stats.forClan({ sid })); if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: 'invalid' }); res.json(await svc.stats.forClan({ id })); });
  R.get('/rankings/weekly', async (_q, res) => res.json(svc.liveWeek ? await svc.liveWeek() : await svc.weeklyBoard()));
  R.get('/clans', async (_q, res) => res.json((await svc.listClans()).filter((c) => Object.keys(c.members).length).map(brief)));
  R.get('/clans/search', async (req, res) => {
    { const oj = res.json.bind(res); (res as any).json = (b: any) => { void enrichItems(svc, b).then(() => oj(b), () => oj(b)); return res; }; } // V4.3.11: başarı oranı + 7 günlük aktiflik
    const q = String(req.query.q || '').trim().slice(0, 40), base = { q, filter: String(req.query.filter || 'all'), sort: String(req.query.sort || 'points'), page: Number(req.query.page) || 1, limit: Number(req.query.limit) || 20, minLevel: Number(req.query.minLevel) || 0, freeOnly: req.query.free === '1' };
    const nn = (k: string) => Math.max(0, Number(req.query[k]) || 0); const more = { maxLevel: nn('maxLevel'), minPoints: nn('minPoints'), minMembers: nn('minMembers'), joinable: req.query.joinable === '1', active: req.query.active === '1' };
    // Davet kodu yalnız TAM eşleşmede çözülür (toplu kod/bağlantı listesi dönmez); sonuç kaynak bilgisiyle klanı gösterir.
    if (/^[A-Za-z0-9]{6}$/.test(q)) { const inv = await svc.ap.lookup({ code: q }); if (inv) { const r = await svc.discover(uid(req), { ...base, q: '', onlyId: inv.clanId, page: 1 }); if (r.items.length) { const c = await svc.getPublic(inv.clanId); const m = inv.kind === 'personal' ? c?.members[inv.issuer] : undefined; if (inv.kind === 'general' || (m && c && svc.can(c, inv.issuer, 'invite'))) return void res.json({ ...r, invite: { code: inv.code, kind: inv.kind, inviterName: m?.name || null } }); } } }
    const sims = svc.sim ? await svc.sim.list(uid(req)) : []; if (sims.length || Object.values(more).some(Boolean) || base.filter === 'invite') return void res.json(await mergeDiscover(svc, sims, uid(req), { ...base, ...more }));
    res.json(await svc.discover(uid(req), base));
  });
  R.get('/clan/myhistory', async (req, res) => res.json(await svc.myHistory(uid(req))));
  R.get('/clan/applications/mine', async (req, res) => { const real = await svc.myApplications(uid(req)); const sim = svc.sim ? (await svc.sim.mine(uid(req))).map((a: any) => ({ sim: true, id: a.id, sid: a.sid, clanId: 0, name: a.name, tag: a.tag, logo: a.logo, status: a.status === 'cancelled' ? 'withdrawn' : a.status === 'accepted' ? 'approved' : a.status, at: a.at, decideAt: a.decideAt, decidedAt: a.decidedAt || 0, note: a.note, reason: a.reason || '', source: { type: 'search' } })) : []; res.json([...sim, ...real].sort((x: any, y: any) => y.at - x.at)); });
  R.post('/clan/applications/withdraw', async (req, res) => { const b = S1(z.object({ clanId: z.number().int() }), req, res); if (b) send(res, await svc.withdraw(uid(req), b.clanId)); });
  R.get('/clan/me', async (req, res) => {
    const c = await svc.clanOf(uid(req)); if (!c) return res.json({ clan: null, wallet: await svc.wallet(uid(req)) }); const me = c.members[uid(req)]; const full = svc.can(c, uid(req), 'viewFinanceDetail'); const myPerms = svc.permsOf(c, uid(req));
    const aiN = (await svc.seats?.(c.id)) || 0; /* V4.3.123: yapay zekâ oyuncuları üye sayısına dahil */ const aiView = svc.seesAi(c, uid(req)); res.json({ clan: { ...brief(c), memberCount: Object.keys(c.members).length + aiN, aiCount: aiView ? aiN : 0, aiView, center: await svc.centerInfo(c), leaderId: c.leaderId, tagPending: !!(c as any).tagPending, motivation: c.motivation, balance: c.balance, stats: c.stats, effects: c.effects, role: me.role, perms: myPerms, rolePerms: (c as any).rolePerms || {}, finLimit: (c as any).finLimit || { perTx: 0, daily: 0 }, roleCounts: await svc.roleCounts(c), applications: myPerms.includes('approve') ? c.applications : [], proposals: c.proposals.map((p) => ({ ...p, eligible: undefined })),
      members: [...(await Promise.all(Object.values(c.members).map(async (m) => { const x = await svc.memberMeta(m.userId); return { userId: m.userId, name: svc.names ? await svc.names.name(m.userId, m.name) : m.name, role: m.role, perms: (c as any).perms?.[m.userId] || {}, lastActive: Math.max(m.lastActive || 0, x.seen), joinedAt: m.joinedAt, level: x.level, online: x.online }; }))), ...(aiView ? [] : (await svc.aiRows?.(c.id)) || [])], detail: full }, wallet: await svc.wallet(uid(req)), effect: await svc.userEffect(uid(req)) });
  });
  R.post('/clan/perm', async (req, res) => { const b = S1(z.object({ userId: z.number().int(), perm: z.string().max(30), on: z.boolean() }), req, res); if (b) send(res, await svc.setPerm(uid(req), b.userId, b.perm as S.Perm, b.on)); });
  R.post('/clan', async (req, res) => { const b = S1(z.object({ name: z.string(), tag: z.string(), desc: z.string().optional(), crest: z.string().optional(), joinMode: z.enum(['open', 'approval', 'invite']).optional() }), req, res); if (!b) return;
    if (b.crest !== undefined && !/^(0[1-9]|1[0-9]|20)$/.test(b.crest)) return send(res, { error: 'invalid_crest' });
    if (!(req as any).clanUnlocked && (await svc.levelOf(uid(req))) < CLAN_MIN_LEVEL) return send(res, { error: 'level_too_low' });
    const r: any = await svc.createClan(uid(req), uname(req), { ...b, crest: b.crest || '01' }); send(res, r.error ? r : { id: r.id }); });
  // Menajer seviyesi: istemci yerel XP'sini bildirir; sunucu günlük artışı sınırlar (tam sunucu otoritesi, oyun ilerlemesi sunucuya taşınınca).
  R.post('/me/level', async (req, res) => { const n = Number(req.body?.level), x = Number(req.body?.xp ?? 0); if (!Number.isInteger(n) || n < 1 || n > 200 || !Number.isFinite(x) || x < 0 || x > 1e7) return res.status(400).json({ error: 'invalid' }); res.json({ ok: true, ...(await svc.syncLevel(uid(req), n, x)) }); });
  R.post('/clan/center/upgrade', async (req, res) => send(res, await svc.upgradeCenter(uid(req))));
  R.post('/clan/join', async (req, res) => { const b = S1(z.object({ clanId: z.number().int(), note: z.string().max(1500).optional(), chips: z.array(z.string().max(20)).max(6).optional(), code: z.string().max(8).optional(), token: z.string().max(64).optional() }), req, res); if (!b) return; send(res, await svc.join(uid(req), uname(req), b.clanId, b)); });
  R.get('/clan/cooldown', async (req, res) => res.json(await svc.cdInfo(uid(req))));
  R.post('/clan/leave', async (req, res) => send(res, await svc.leave(uid(req))));
  R.post('/clan/approve', async (req, res) => { const b = S1(z.object({ userId: z.number().int(), accept: z.boolean(), reason: z.string().max(200).optional() }), req, res); if (!b) return; send(res, await svc.approve(uid(req), b.userId, b.accept, b.reason)); });
  R.post('/clan/invite', async (req, res) => { const b = S1(z.object({ userId: z.number().int() }), req, res); if (!b) return; send(res, await svc.invite(uid(req), b.userId)); });
  R.post('/clan/kick', async (req, res) => { const b = S1(z.object({ userId: z.number().int() }), req, res); if (!b) return; send(res, await svc.kick(uid(req), b.userId)); });
  R.post('/clan/role', async (req, res) => { const b = S1(z.object({ userId: z.number().int(), role: z.enum(['leader', 'deputy', 'war', 'finance', 'mod', 'officer', 'member']) }), req, res); if (!b) return; send(res, await svc.setRole(uid(req), b.userId, b.role)); });
  R.post('/clan/transfer-leader', async (req, res) => { const b = S1(z.object({ userId: z.number().int(), confirm: z.boolean(), oldRole: z.enum(['deputy', 'war', 'finance', 'mod', 'member']).optional() }), req, res); if (b) send(res, await svc.transferLeader(uid(req), b.userId, b.confirm, b.oldRole || 'member')); });
  R.post('/clan/role-perm', async (req, res) => { const b = S1(z.object({ role: z.enum(['deputy', 'war', 'finance', 'mod']), perm: z.string().max(30), on: z.boolean() }), req, res); if (b) send(res, await svc.setRolePerm(uid(req), b.role, b.perm as S.Perm, b.on)); });
  R.post('/clan/fin-limit', async (req, res) => { const b = S1(z.object({ perTx: z.number().int(), daily: z.number().int() }), req, res); if (b) send(res, await svc.setFinLimit(uid(req), b.perTx, b.daily)); });
  R.post('/clan/settings', async (req, res) => { const b = S1(z.object({ desc: z.string().max(250).optional(), joinMode: z.enum(['open', 'approval', 'invite']).optional(), crest: z.string().max(12).optional(), minLevel: z.number().int().min(0).max(100).optional() }), req, res); if (!b) return; send(res, await svc.setSettings(uid(req), b)); });
  R.get('/clan/rebrand/info', async (req, res) => send(res, await svc.rebrandInfo(uid(req))));
  R.post('/clan/rebrand', async (req, res) => { const b = S1(z.object({ name: z.string().max(20).optional(), tag: z.string().max(8).optional(), crest: z.string().max(12).optional(), confirm: z.boolean() }), req, res); if (!b) return; if (b.confirm !== true) return send(res, { error: 'confirm_required' }); send(res, await svc.rebrand(uid(req), { name: b.name, tag: b.tag, crest: b.crest })); });
  // görevler / defter
  R.post('/clan/checkin', async (req, res) => send(res, await svc.checkin(uid(req))));
  R.post('/clan/practice/start', async (req, res) => send(res, await svc.practiceStart(uid(req))));
  R.post('/clan/practice/finish', async (req, res) => { const r: any = await svc.practiceFinish(uid(req)); r.error === 'not_finished' ? res.status(409).json(r) : send(res, r); });
  R.get('/clan/tasks/history', async (req, res) => send(res, await svc.taskHistory(uid(req))));
  R.post('/clan/donate', async (req, res) => { const b = S1(z.object({ amount: z.number().int(), key: z.string().min(8).max(64).optional() }), req, res); if (!b) return; send(res, await svc.donate(uid(req), b.amount, b.key)); });
  R.get('/clan/tasks', async (req, res) => send(res, await svc.tasksView(uid(req))));
  R.get('/clan/ledger', async (req, res) => send(res, await svc.ledgerView(uid(req), { filter: String(req.query.filter || 'all'), search: String(req.query.q || '').slice(0, 60), period: String(req.query.period || 'all'), page: Number(req.query.page) || 1, size: Number(req.query.size) || 20 })));
  R.post('/clan/spend', async (req, res) => { const b = S1(z.object({ amount: z.number().int(), note: z.string().max(80) }), req, res); if (!b) return; send(res, await svc.spend(uid(req), b.amount, b.note)); });
  R.post('/clan/vote', async (req, res) => { const b = S1(z.object({ id: z.string(), yes: z.boolean() }), req, res); if (!b) return; send(res, await svc.vote(uid(req), b.id, b.yes)); });
  R.post('/clan/tag', async (req, res) => { const b = S1(z.object({ tag: z.string().min(1).max(8) }), req, res); if (!b) return; const r = await svc.setTag(uid(req), b.tag); res.status('error' in r ? (r.error === 'forbidden' ? 403 : 400) : 200).json(r); });
  R.post('/clan/announce', async (req, res) => { const b = S1(z.object({ text: z.string().max(200) }), req, res); if (!b) return; const r = await svc.announce(uid(req), b.text); res.status('error' in r ? (r.error === 'forbidden' ? 403 : 400) : 200).json(r); });
  R.get('/clan/announcements', async (req, res) => send(res, await svc.annView(uid(req))));
  R.post('/clan/announcements', async (req, res) => { const b = S1(z.object({ title: z.string().max(60).optional(), text: z.string().max(400) }), req, res); if (!b) return; const r = await svc.annPost(uid(req), b.title || '', b.text); res.status('error' in r ? (r.error === 'forbidden' ? 403 : 400) : 200).json(r); });
  R.put('/clan/announcements/:id', async (req, res) => { const b = S1(z.object({ title: z.string().max(60).optional(), text: z.string().max(400) }), req, res); if (!b) return; const r = await svc.annEdit(uid(req), String(req.params.id).slice(0, 20), b.title || '', b.text); res.status('error' in r ? (r.error === 'forbidden' ? 403 : 400) : 200).json(r); });
  R.delete('/clan/announcements/:id', async (req, res) => { const r = await svc.annDelete(uid(req), String(req.params.id).slice(0, 20)); res.status('error' in r ? (r.error === 'forbidden' ? 403 : 400) : 200).json(r); });
  R.post('/clan/announcements/:id/pin', async (req, res) => { const b = S1(z.object({ pinned: z.boolean() }), req, res); if (!b) return; const r = await svc.annPin(uid(req), String(req.params.id).slice(0, 20), b.pinned); res.status('error' in r ? (r.error === 'forbidden' ? 403 : 400) : 200).json(r); });
  R.get('/clan/news', async (req, res) => send(res, await svc.newsList(uid(req))));
  R.get('/clan/chat', async (req, res) => send(res, await svc.chatList(uid(req))));
  R.post('/clan/chat', async (req, res) => { const b = S1(z.object({ body: z.string() }), req, res); if (!b) return; send(res, await svc.chatPost(uid(req), uname(req), b.body)); });
  R.post('/block', async (req, res) => { const b = S1(z.object({ userId: z.number().int() }), req, res); if (!b) return; send(res, await svc.block(uid(req), b.userId)); });
  R.post('/report', async (req, res) => { const b = S1(z.object({ userId: z.number().int(), reason: z.string() }), req, res); if (!b) return; send(res, await svc.report(uid(req), b.userId, b.reason)); });
  // turnuvalar
  R.get('/clan/tournaments/:id', async (req, res) => { const t = await svc.tournament(String(req.params.id)); if (!t) return res.status(404).json({ error: 'not_found' }); const { regs, ...rest } = t; res.json({ ...rest, entrants: Object.keys(regs).length, mine: regs[(await svc.clanIdOf(uid(req))) || 0] ? true : false }); });
  R.get('/clan/tournaments', async (_q, res) => res.json((await svc.listTournaments()).map((t) => ({ ...t, regs: Object.keys(t.regs).length }))));
  R.get('/clan/prizes', async (req, res) => res.json(await svc.prizeHistory(uid(req))));
  R.get('/clan/tournaments/:id/eligibility', async (req, res) => send(res, await svc.eligibility(uid(req), String(req.params.id))));
  R.post('/clan/tournaments/:id/register', async (req, res) => { const b = S1(z.object({ members: z.array(z.number().int()) }), req, res); if (!b) return; send(res, await svc.register(uid(req), String(req.params.id), b.members)); });
  R.post('/clan/tournaments/:id/cancel', async (req, res) => send(res, await svc.cancelRegistration(uid(req), String(req.params.id))));
  // reklam: başlat → (AdMob oynatır) → SSV sunucudan sunucuya ödülü işler. İstemci "tamamlandı" demesi tek başına ödül vermez.
  R.get('/clan/finance/summary', async (req, res) => send(res, await svc.financeSummary(uid(req))));
  R.get('/clan/ledger/export', async (req, res) => { const r = await svc.ledgerCsv(uid(req)); if (typeof r === 'string') { res.type('text/csv').send(r); } else send(res, r); });
  R.get('/clan/ads/history', async (req, res) => send(res, await svc.adHistory(uid(req))));
  R.get('/clan/don/center', async (req, res) => send(res, await svc.donCenter(uid(req))));
  R.post('/clan/don/ad/start', async (req, res) => send(res, await svc.donAdStart(uid(req))));
  R.post('/clan/don/ad/cancel', async (req, res) => { const b = S1(z.object({ nonce: z.string().max(64) }), req, res); if (b) send(res, await svc.donAdCancel(uid(req), b.nonce)); });
  R.get('/clan/don/ad/status', async (req, res) => res.json(await svc.donAdStatus(uid(req), String(req.query.nonce || '').slice(0, 64))));
  R.post('/ads/start', async (req, res) => send(res, await svc.adStart(uid(req))));
  R.get('/me/wallet', async (req, res) => { const w = await svc.wallet(uid(req)); const b = await svc.donBank(uid(req)); res.json({ ...w, donatable: w.earned + b.avail, bank: b.avail }); });
  const unitOf = (u: unknown) => String(u ?? '').split('/').pop() as string;
  app.get('/api/ads/ssv', async (req, res) => {
    // V4.3.153: AdMob SSV 'ad_unit' yalnız sayısal kısmı gönderir (1309670944); .env'deki tam kimlik (ca-app-pub-…/1309670944) ile karşılaştırma için iki taraf da sondaki parçaya indirilir.
    const raw = req.originalUrl.split('?')[1] || ''; const v = await verifySsv(raw, opts.keys);
    /* V4.3.173: her SSV çağrısı (imza hatası dahil) yönetici günlüğüne yazılır → "Doğrulanıyor…" takılmasının sebebi görülebilir (/admin/ssv-log) */
    const oj = res.json.bind(res); (res as any).json = (b: any) => { ssvLog.unshift({ at: Date.now(), status: res.statusCode, result: b?.reason || b?.error || (b?.ok ? 'ok' : ''), dup: !!b?.duplicate, kind: String(v.params?.custom_data || '').slice(0, 1), unit: unitOf(v.params?.ad_unit), user: v.params?.user_id }); ssvLog.length = Math.min(ssvLog.length, 40); return oj(b); };
    /* V4.3.177: AdMob "URL'yi doğrula" testi imzalı ama user_id/custom_data'sız istek yollar → 400 dönünce adres kaydedilemiyordu. İmza geçerli, alan eksikse 200 (ödül verilmez); imza/anahtar hatası 400 kalır. */
    if (!v.ok || !v.params) return res.status(v.reason === 'missing_fields' ? 200 : 400).json({ ok: false, error: v.reason });
    if (unitOf(v.params!.ad_unit) === unitOf(opts.adUnit)) void (opts as any).onSsv?.();
    if (/^v[0-9a-f]{32}$/.test(v.params!.custom_data) && opts.vd) { const d: any = await opts.vd.adCommitSsv(v.params!.transaction_id, v.params!.user_id, v.params!.custom_data, unitOf(v.params!.ad_unit), unitOf(opts.adUnit)); if (d.ok || d.err === 'duplicate') return res.json({ ok: true, duplicate: d.err === 'duplicate' }); return res.status(d.err === 'bad_ad_unit' || d.err === 'user_mismatch' ? 400 : 200).json({ ok: false, reason: d.err }); }
    if (/^f[0-9a-f]{32}$/.test(v.params!.custom_data) && opts.adpack) { const d: any = await opts.adpack.commitSsv(v.params!.transaction_id, v.params!.user_id, v.params!.custom_data, unitOf(v.params!.ad_unit), unitOf(opts.adUnit)); if (d.error === 'duplicate_tx' || d.error === 'duplicate') return res.json({ ok: true, duplicate: true }); if (d.error) { console.warn('[ssv] adpack reddedildi:', d.error, 'unit=', unitOf(v.params!.ad_unit), 'beklenen=', unitOf(opts.adUnit)); return res.status(d.error === 'bad_ad_unit' || d.error === 'user_mismatch' ? 400 : 200).json({ ok: false, reason: d.error }); } return res.json({ ok: true }); }
    if (/^d[0-9a-f]{32}$/.test(v.params!.custom_data) && opts.disc) { const d: any = await opts.disc.commitSsv(v.params!.transaction_id, v.params!.user_id, v.params!.custom_data, unitOf(v.params!.ad_unit), unitOf(opts.adUnit)); if (d.error === 'duplicate_tx' || d.error === 'duplicate' || d.error === 'duplicate_nonce') return res.json({ ok: true, duplicate: true }); if (d.error) return res.status(d.error === 'bad_ad_unit' || d.error === 'user_mismatch' ? 400 : 200).json({ ok: false, reason: d.error }); return res.json({ ok: true }); } // kişisel (disiplin/sağlık/…) reklam
    if (/^g[0-9a-f]{32}$/.test(v.params!.custom_data)) { const d: any = await svc.donAdCommit(v.params!.transaction_id, v.params!.user_id, v.params!.custom_data, unitOf(v.params!.ad_unit), unitOf(opts.adUnit)); if (d.ok || d.error === 'duplicate') return res.json({ ok: true, duplicate: d.error === 'duplicate' }); return res.status(d.error === 'expired' || d.error === 'membership_changed' || d.error === 'daily_limit' ? 200 : 400).json({ ok: false, reason: d.error }); }
    const r: any = await svc.adCommit(v.params!.transaction_id, v.params!.user_id, v.params!.custom_data, unitOf(v.params!.ad_unit), unitOf(opts.adUnit));
    // yinelenen çağrı başarılı sayılır (AdMob yeniden dener), ancak ikinci kez ödül yazılmaz
    if (r.error === 'duplicate') return res.json({ ok: true, duplicate: true }); if (r.error) return res.status(r.error === 'expired' || r.error === 'flag_off' || r.error === 'membership_changed' || r.error === 'quota_full' ? 200 : 400).json({ ok: false, reason: r.error }); res.json({ ok: true });
  });
  app.use('/api', R);
  // ---- yönetim
  const A = express.Router(); A.use(admin);
  A.get('/ssv-log', (_q, res) => res.json({ expectedUnit: String(opts.adUnit || '').split('/').pop() || null, items: ssvLog }));
  A.get('/clan-cfg', async (_q, res) => res.json(await svc.cfg()));
  A.put('/clan-cfg', async (req, res) => { const r = await svc.setCfg(req.body || {}, 'admin'); res.json(r); });
  A.post('/clan/:id/ledger/:entry/reverse', async (req, res) => send(res, await svc.reverse(Number(req.params.id), String(req.params.entry), 'admin', String(req.body?.note || 'düzeltme'))));
  A.get('/clan/:id/ledger/verify', async (req, res) => res.json(await svc.verifyLedger(Number(req.params.id))));
  A.post('/wallet/:uid/adjust', async (req, res) => { const b = z.object({ amount: z.number().int(), key: z.string().min(4), diamonds: z.number().int().optional() }).safeParse(req.body); if (!b.success) return res.status(400).json({ error: 'invalid' }); await svc.audit('admin', 'wallet_adjust', { uid: req.params.uid, ...b.data }); res.json({ ok: await svc.creditWallet(Number(req.params.uid), b.data.amount, 'admin', 'adm:' + b.data.key, b.data.diamonds || 0) }); });
  A.post('/tournaments', async (req, res) => { const b = z.object({ kind: z.enum(['amateur', 'rising', 'continents', 'europe', 'champions', 'world']), teamSize: z.union([z.literal(5), z.literal(10), z.literal(20)]), season: z.string(), opensAt: z.number(), locksAt: z.number() }).safeParse(req.body); if (!b.success) return res.status(400).json({ error: 'invalid' }); res.json(await svc.createTournament(b.data, 'admin')); });
  A.post('/tournaments/:id/lock', async (req, res) => send(res, await svc.lockTournament(String(req.params.id), 'admin')));
  /** İstisnai denetlenen düzeltme: normal işleyiş otomatiktir (sunucu maç motoru). Gerekçe zorunlu, denetim kaydına yazılır; otomatik tur sürerken engellenir. */
  const override = async (req: express.Request, res: express.Response, action: string, fn: () => Promise<any>) => {
    const reason = z.string().min(10).max(300).safeParse(req.body?.reason); if (!reason.success) return res.status(400).json({ error: 'reason_required' });
    const t = await svc.tournament(String(req.params.id)); if (!t) return res.status(404).json({ error: 'not_found' }); if (t.run && t.run.phase !== 'done' && !t.cancelled) return res.status(409).json({ error: 'auto_running' });
    await svc.audit('admin', action, { tid: t.id, reason: reason.data, body: req.body }); send(res, await fn());
  };
  A.post('/tournaments/:id/played', async (req, res) => { const b = z.object({ clanId: z.number().int(), userId: z.number().int(), played: z.number().int(), assigned: z.number().int() }).safeParse(req.body); if (!b.success) return res.status(400).json({ error: 'invalid' }); await override(req, res, 'tournament_override_played', () => svc.reportPlayed(String(req.params.id), b.data.clanId, b.data.userId, b.data.played, b.data.assigned)); });
  A.post('/tournaments/:id/settle', async (req, res) => { const b = z.object({ results: z.array(z.object({ clanId: z.number().int(), rank: z.number().int().min(1).max(64) })) }).safeParse(req.body); if (!b.success) return res.status(400).json({ error: 'invalid' }); await override(req, res, 'tournament_override_settle', () => svc.settle(String(req.params.id), b.data.results, 'admin')); });
  A.get('/audit', async (_q, res) => res.json(await svc.auditLog()));
  A.get('/reports', async (_q, res) => res.json(await svc.reports()));
  app.use('/admin', A);
}

/** V4.3.11: liste sonuçlarına başarı oranı ve son 7 günlük aktiflik (sunucu kayıtlarından, saatlik önbellekli) ekler. */
async function enrichItems(svc: any, b: any) { if (!svc.stats || !Array.isArray(b?.items)) return; await Promise.all(b.items.map(async (c: any) => { try { c.stat = await svc.stats.forClan(c.sim ? { sid: c.sid } : { id: c.id }); } catch { /* istatistik yoksa liste yine gelir */ } })); }
const fold = (x: string) => String(x || '').toLocaleLowerCase('tr-TR').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i').replace(/ş/g, 's').replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ö/g, 'o').replace(/ç/g, 'c');
/** Gerçek + simülasyon klanları tek listede birleştirir: genel sıra puana göre (filtreden bağımsız), filtre/sıralama/sayfalama burada uygulanır. */
async function mergeDiscover(svc: any, sims: any[], uid: number, q: { q: string; filter: string; sort: string; page: number; limit: number; minLevel: number; freeOnly: boolean; maxLevel?: number; minPoints?: number; minMembers?: number; joinable?: boolean; active?: boolean }) {
  const real: any[] = []; for (let p = 1; p <= 12; p++) { const r = await svc.discover(uid, { sort: 'points', limit: 50, page: p }); real.push(...r.items); if (p >= r.pages) break; }
  const calc = !!svc.calcOn?.(); if (calc) sims = sims.map((c) => ({ ...c, points: 0, calculating: true })); /* V4.3.236: hesaplama sürerken yapay zekâ klanlarının canlı puanı da sıra vermez */
  const ids = new Set<string>(); const all = [...real, ...sims].filter((c) => !ids.has(String(c.id)) && !!ids.add(String(c.id))).sort((a, b) => b.points - a.points || (b.prestige || 0) - (a.prestige || 0) || String(a.id).localeCompare(String(b.id))); 
  /* V4.3.242: sıra burada hesaplanmaz; Sıralamalar ekranının tablosundan okunur (tabloda olmayan klan: 0 = henüz sıralamada değil) */
  const wk = calc ? null : await svc.weekOf?.().catch(() => null); all.forEach((c) => { c.rank = wk?.get(c.sim ? -Number(String(c.sid).replace(/\D/g, '')) - 1_000_000 : c.id)?.rank || 0; });
  let l = all.slice(); const nq = fold(q.q); if (nq) l = l.filter((c) => fold(c.name).includes(nq) || fold(c.tag).includes(nq)); if (q.filter === 'open') l = l.filter((c) => c.joinMode === 'open'); else if (q.filter === 'approval') l = l.filter((c) => c.joinMode === 'approval'); if (q.freeOnly) l = l.filter((c) => !c.full); if (q.minLevel) l = l.filter((c) => c.level >= q.minLevel);
  /* V4.3.241 Klan Keşfet süzgeçleri: yalnız görüntülenen sonuçları daraltır; sıra/puan süzgeçten önce hesaplanmıştır */
  if (q.filter === 'invite') l = l.filter((c) => c.joinMode === 'invite'); if (q.maxLevel) l = l.filter((c) => c.level <= q.maxLevel!); if (q.minMembers) l = l.filter((c) => c.memberCount >= q.minMembers!); if (q.minPoints && !calc) l = l.filter((c) => c.points >= q.minPoints!);
  if (q.joinable) { const lv = await svc.levelOf(uid); l = l.filter((c) => !c.full && !c.mine && c.joinMode !== 'invite' && (c.minLevel || 0) <= lv); }
  if (q.active && svc.stats) { const ok = await Promise.all(l.map(async (c) => { try { const k = (await svc.stats.forClan(c.sim ? { sid: c.sid } : { id: c.id })).activity.level.key; return k === 'active' || k === 'veryActive'; } catch { return false; } })); l = l.filter((_, i) => ok[i]); }
  const so = q.sort; l.sort((a, b) => (so === 'level' ? b.level - a.level : so === 'members' ? b.memberCount - a.memberCount : so === 'wins' ? b.wins - a.wins : so === 'name' ? a.name.localeCompare(b.name, 'tr') : calc ? (b.prestige || 0) - (a.prestige || 0) || b.level - a.level : (a.rank || 1e9) - (b.rank || 1e9) || b.points - a.points || (b.prestige || 0) - (a.prestige || 0)) || String(a.id).localeCompare(String(b.id)));
  const limit = Math.min(50, Math.max(1, q.limit || 20)), pages = Math.max(1, Math.ceil(l.length / limit)), page = Math.min(pages, Math.max(1, q.page || 1)); return { items: l.slice((page - 1) * limit, page * limit), total: l.length, page, pages, ...(calc ? { calculating: true } : {}) };
}
