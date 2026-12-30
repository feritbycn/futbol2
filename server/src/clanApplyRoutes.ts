// V3.9.1 rotaları: herkese açık klan profili, davet çözümleme + web yedek sayfası, notlu başvuru, davet kodları/geçmişi, yönetici başvuru ekranı.
import express from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import * as S from '@fi/shared';
import type { ClanService, Clan } from './clan';
import type { Store } from './store';
import { cpLen, type AppRec } from './clanApply';

const esc = (x: unknown) => String(x ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const status = (e: string) => (e === 'forbidden' || e === 'level_too_low' ? 403 : e === 'not_found' || e === 'no_clan' || e === 'no_application' ? 404 : e === 'rate_limit' || e === 'reapply_wait' ? 429 : e === 'already_in_clan' || e === 'clan_full' || e === 'too_many_pending' || e === 'switch_cooldown' ? 409 : 400);

/** Ortamdaki SHA-256 parmak izleri: boşluk/küçük harf/tırnak düzeltilir, biçimi geçersiz olan yayınlanmaz (tek hatalı değer Android doğrulamasını bozar). */
export const certList = (v?: string): string[] => [...new Set((v || '').split(',').map((x) => x.replace(/["'\s]/g, '').replace(/^SHA-?256:/i, '').toUpperCase()).filter((x) => /^[0-9A-F]{2}(:[0-9A-F]{2}){31}$/.test(x)))];
export function registerClanApply(app: express.Express, svc: ClanService, store: Store, auth: express.RequestHandler, opts: { power?: (uid: number) => Promise<number>; publicUrl: string; playUrl?: string; androidPkg?: string; sha256?: string[] }) {
  const base = opts.publicUrl.replace(/\/+$/, '');
  const urlOf = (token: string) => `${base}/davet/${token}`;
  const send = (res: express.Response, r: any) => (r && r.error ? res.status(status(r.error)).json(r) : res.json(r));
  const uid = (req: express.Request) => (req as any).user.id as number; const uname = (req: express.Request) => (req as any).user.username as string;
  const pub = (c: Clan) => ({ id: c.id, name: c.name, tag: c.tag, crest: c.crest, desc: c.desc, joinMode: c.joinMode, minLevel: c.minLevel || 0, level: c.centerLevel, memberCount: Object.keys(c.members).length, cap: S.memberCap(c.centerLevel) });
  const pubLimiter = rateLimit({ windowMs: 60_000, limit: 30, standardHeaders: true, legacyHeaders: false });

  // ---- herkese açık (oturumsuz): davet çözümleme (hız sınırlı; toplu liste vermez, yalnız tam eşleşme)
  const resolve = async (q: { code?: string; token?: string }) => {
    const inv = await svc.ap.lookup(q); if (!inv) return undefined; const clan = (await store.kvGet(`clan:${inv.clanId}`)) as Clan | undefined; if (!clan || !Object.keys(clan.members).length) return undefined;
    let inviter: string | undefined; if (inv.kind === 'personal') { const m = clan.members[inv.issuer]; if (!m || !svc.can(clan, inv.issuer, 'invite')) return undefined; inviter = m.name; }
    return { inv, clan, inviter };
  };
  app.get('/api/invite/resolve', pubLimiter, async (req, res) => {
    const r = await resolve({ code: typeof req.query.code === 'string' ? req.query.code : undefined, token: typeof req.query.token === 'string' ? req.query.token : undefined });
    if (!r) return void res.status(404).json({ error: 'invite_invalid' }); res.json({ kind: r.inv.kind, clan: pub(r.clan), inviterName: r.inviter || null, full: Object.keys(r.clan.members).length + ((await svc.seats?.(r.clan.id)) || 0) >= S.memberCap(r.clan.centerLevel) });
  });
  /** Uygulama yüklü değilse web yedek sayfası: klanın herkese açık profili, kod, Play Store bağlantısı (yapılandırıldıysa). Link tıklaması üyelik/başvuru oluşturmaz. */
  app.get('/davet/:token', pubLimiter, async (req, res) => {
    const r = await resolve({ token: String(req.params.token).slice(0, 64) }); res.set('Cache-Control', 'no-store'); res.set('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; img-src data:"); res.type('html');
    const css = 'body{margin:0;background:#07122e;color:#eaf0ff;font-family:system-ui,sans-serif;display:grid;place-items:center;min-height:100vh}main{max-width:420px;padding:22px;border:1px solid #c7942a;border-radius:16px;background:#0b1a3f;text-align:center}h1{color:#f6c647;margin:.2em 0}a.b{display:block;margin:10px 0;padding:12px;border-radius:12px;background:#f3cf6a;color:#241800;font-weight:800;text-decoration:none}small{color:#9fb0d8}code{font-size:22px;letter-spacing:2px;color:#f6c647}';
    if (!r) return void res.status(404).send(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Davet geçersiz</title><style>${css}</style><main><h1>Davet geçersiz</h1><p>Bu davet bağlantısı iptal edilmiş, süresi dolmuş ya da klan artık yok.</p><small>Oyunda Klan → Keşfet bölümünden klanları arayabilirsin.</small></main>`);
    const c = r.clan; const intent = opts.androidPkg ? `intent://davet/${esc(req.params.token)}#Intent;scheme=https;package=${esc(opts.androidPkg)};end` : '';
    res.send(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${esc(c.name)} – Klan daveti</title><style>${css}</style><main><h1>[${esc(c.tag)}] ${esc(c.name)}</h1><p>${r.inviter ? `<b>${esc(r.inviter)}</b> seni bu klana davet etti.` : 'Klan daveti'}</p><small>Seviye ${esc(c.centerLevel)} • Üye ${Object.keys(c.members).length}/${S.memberCap(c.centerLevel)}</small><p>Davet kodu:<br><code>${esc(r.inv.code)}</code></p>${intent ? `<a class="b" href="${intent}">Uygulamada aç</a>` : ''}${opts.playUrl ? `<a class="b" href="${esc(opts.playUrl)}">Oyunu indir</a>` : ''}<small>Uygulamayı kurduktan sonra Klan → Keşfet bölümüne bu kodu yazarak klanı bulabilirsin. Bu bağlantıya tıklamak otomatik başvuru oluşturmaz.</small></main>`);
  });
  if (opts.androidPkg && opts.sha256?.length) app.get('/.well-known/assetlinks.json', (_q, res) => res.json([{ relation: ['delegate_permission/common.handle_all_urls'], target: { namespace: 'android_app', package_name: opts.androidPkg, sha256_cert_fingerprints: opts.sha256 } }]));

  // ---- oturumlu
  const R = express.Router(); const A = [auth, rateLimit({ windowMs: 60_000, limit: 120, standardHeaders: true, legacyHeaders: false })]; // yalnız bu rotalara (router.use diğer /api rotalarını da kilitlerdi)
  const S1 = (x: z.ZodTypeAny, req: express.Request, res: express.Response) => { const p = x.safeParse(req.body); if (!p.success) { res.status(400).json({ error: 'invalid' }); return null; } return p.data; };
  const memberOf = async (req: express.Request) => { const c = await svc.clanOf(uid(req)); return c ? { c, m: c.members[uid(req)] } : undefined; };

  /** Tam sayfa klan profili (herkese açık veriler). Başvuru notu, davet geçmişi, ekonomi, cihaz/IP verilmez. */
  R.get('/clans/:id(\\d+)', ...A, async (req, res) => {
    { const oj = res.json.bind(res); (res as any).json = (b: any) => { if (b && !b.error && svc.stats) void svc.stats.forClan({ id: Number(req.params.id) }).then((st: any) => { b.stat = st; oj(b); }, () => oj(b)); else oj(b); return res; }; } // V4.3.11
    const c = (await store.kvGet(`clan:${Number(req.params.id)}`)) as Clan | undefined; if (!c || !Object.keys(c.members).length) return void res.status(404).json({ error: 'not_found' });
    await svc.ap.expire(c.id); const mine = await svc.clanIdOf(uid(req)); const rec = await svc.ap.rec(c.id, uid(req));
    const wkm = svc.weekOf ? await svc.weekOf().catch(() => null) : null; const wp = (id: number) => wkm?.get(id)?.score ?? 0; const all = (await svc.listClans()).filter((x) => Object.keys(x.members).length).sort((a, b) => wp(b.id) - wp(a.id) || b.prestige - a.prestige || a.id - b.id); const rank = wkm ? (wkm.get(c.id)?.rank ?? 0) : all.findIndex((x) => x.id === c.id) + 1; const ranked = wkm ? wkm.has(c.id) : true; const calc = !!svc.calcOn?.();
    const members = await Promise.all(Object.values(c.members).map(async (m) => { const x = await svc.memberMeta(m.userId); return { userId: m.userId, name: m.name, role: m.role, lastActive: Math.max(m.lastActive || 0, x.seen), level: x.level, online: x.online }; })); const aiView = mine === c.id && svc.seesAi(c, uid(req)); if (!aiView) members.push(...((await svc.aiRows?.(c.id).catch(() => [])) || []).map(({ perms, joinedAt, ...m }) => m)); /* V4.3.253 */
    const trophies = Number(await store.kvGet(`trophies:${c.id}`)) || 0;
    const aiN = (await svc.seats?.(c.id)) || 0; res.json({ ...pub(c), memberCount: Object.keys(c.members).length + aiN, ...(aiView ? { aiCount: aiN, realCount: Object.keys(c.members).length } : {}), full: Object.keys(c.members).length + aiN >= S.memberCap(c.centerLevel), treasury: Math.round(c.balance || 0), rank, ranked, rankStatus: calc ? 'Puanlar hesaplanıyor' : ranked ? undefined : 'Sıralama Dışı', ...(calc ? { calculating: true } : {}), points: wkm ? wp(c.id) : Math.round(c.prestige), aiMembers: aiView ? (await svc.aiList?.(c.id).catch(() => [])) || [] : [], prestige: Math.round(c.prestige), fans: c.fans, stats: c.stats, weekWins: c.week?.wins || 0, trophies, members,  viewer: { mine: mine === c.id, inClan: !!mine, status: rec ? (rec.status === 'pending' && rec.expiresAt <= Date.now() ? 'expired' : rec.status) : null, retryAfter: rec?.retryAfter || 0 } });
  });

  /** Notlu başvuru / katılım. Not isteğe bağlıdır; sunucu üyelik, kontenjan, katılım türü, seviye ve davet geçerliliğini yeniden doğrular. */
  const applyBody = z.object({ clanId: z.number().int(), note: z.string().max(1500).optional(), chips: z.array(z.string().max(20)).max(6).optional(), code: z.string().max(8).optional(), token: z.string().max(64).optional() });
  const doApply = async (req: express.Request, res: express.Response) => { const b = S1(applyBody, req, res); if (!b) return; if (b.note !== undefined && cpLen(b.note) > 300) return void res.status(400).json({ error: 'note_too_long' }); send(res, await svc.join(uid(req), uname(req), b.clanId, { note: b.note, chips: b.chips, code: b.code, token: b.token })); };
  R.post('/clan/apply', ...A, doApply);

  /** Kendi davet bölümüm: genel kod (kod yetkisi olanlara), kişisel kod + bağlantı, ölçülebilir metrikler. */
  const stats = async (c: Clan, inviter?: number) => {
    const at = (await svc.ap.attrs(c.id)).filter((a) => a.kind === 'personal' && (!inviter || a.inviterId === inviter)); const firsts = at.filter((a) => a.first);
    const uniqApplied = new Set(firsts.map((a) => a.applicantId)).size; const joined = firsts.filter((a) => a.joinedAt); const still = joined.filter((a) => c.members[a.applicantId]).length; const pending = firsts.filter((a) => !a.joinedAt && c.applications.includes(a.applicantId)).length;
    return { applied: uniqApplied, joined: joined.length, stillMember: still, pending };
  };
  R.get('/clan/invite/mine', ...A, async (req, res) => {
    const x = await memberOf(req); if (!x) return void res.status(404).json({ error: 'no_clan' }); const canInv = svc.can(x.c, uid(req), 'invite'); const canGen = svc.can(x.c, uid(req), 'settings');
    const gen = canInv ? await svc.ap.ensure(x.c.id, 'general', uid(req)) : null; const per = canInv ? await svc.ap.ensure(x.c.id, 'personal', uid(req)) : null;
    res.json({ canInvite: canInv, canRotateGeneral: canGen, general: gen ? { code: gen.code, url: urlOf(gen.token) } : null, personal: per ? { code: per.code, url: urlOf(per.token), createdAt: per.createdAt } : null, stats: canInv ? await stats(x.c, uid(req)) : null });
  });
  R.post('/clan/invite/rotate', ...A, async (req, res) => {
    const b = S1(z.object({ kind: z.enum(['general', 'personal']) }), req, res); if (!b) return; const x = await memberOf(req); if (!x) return void res.status(404).json({ error: 'no_clan' });
    if (!svc.can(x.c, uid(req), b.kind === 'general' ? 'settings' : 'invite')) return void res.status(403).json({ error: 'forbidden' });
    const r = await svc.ap.rotate(x.c.id, b.kind, uid(req), uid(req)); res.json({ code: r.code, url: urlOf(r.token) });
  });
  R.post('/clan/invite/revoke', ...A, async (req, res) => { const x = await memberOf(req); if (!x) return void res.status(404).json({ error: 'no_clan' }); await svc.ap.revokeIssuer(x.c.id, uid(req), uid(req)); res.json({ ok: true }); });

  /** Davet geçmişi: yetkili (approve) tüm üyeleri; diğer yetkili üyeler yalnız kendi davetlerini görür. Toplamlar tekil ve sunucu kaynaklıdır. */
  R.get('/clan/invite/history', ...A, async (req, res) => {
    const x = await memberOf(req); if (!x) return void res.status(404).json({ error: 'no_clan' }); const mgr = svc.can(x.c, uid(req), 'approve'); if (!mgr && !svc.can(x.c, uid(req), 'invite')) return void res.status(403).json({ error: 'forbidden' });
    const q = String(req.query.q || '').toLocaleLowerCase('tr-TR').slice(0, 30); const from = Number(req.query.from) || 0; const to = Number(req.query.to) || Infinity;
    let at = (await svc.ap.attrs(x.c.id)).filter((a) => a.kind === 'personal' && a.appliedAt >= from && a.appliedAt <= to); if (!mgr) at = at.filter((a) => a.inviterId === uid(req)); if (q) at = at.filter((a) => a.inviterName.toLocaleLowerCase('tr-TR').includes(q) || a.applicantName.toLocaleLowerCase('tr-TR').includes(q));
    const by = new Map<number, { inviterId: number; name: string; applied: number; joined: number; stillMember: number; pending: number }>();
    for (const a of at.filter((a) => a.first)) { const r = by.get(a.inviterId) || { inviterId: a.inviterId, name: a.inviterName, applied: 0, joined: 0, stillMember: 0, pending: 0 }; r.applied++; if (a.joinedAt) { r.joined++; if (x.c.members[a.applicantId]) r.stillMember++; } else if (x.c.applications.includes(a.applicantId)) r.pending++; by.set(a.inviterId, r); }
    const tot = [...by.values()].reduce((s, r) => ({ applied: s.applied + r.applied, joined: s.joined + r.joined, stillMember: s.stillMember + r.stillMember, pending: s.pending + r.pending }), { applied: 0, joined: 0, stillMember: 0, pending: 0 });
    res.json({ totals: tot, members: [...by.values()].sort((a, b) => b.joined - a.joined || b.applied - a.applied), events: at.slice(-100).reverse().map((a) => ({ id: a.id, inviterName: a.inviterName, applicantName: a.applicantName, appliedAt: a.appliedAt, joinedAt: a.joinedAt || 0, first: a.first })), audit: mgr ? (await svc.ap.auditList(x.c.id)).slice(-50).reverse() : [] });
  });

  /** Yönetici başvuru listesi (approve yetkisi): not, beyan çipleri, doğrulanmış davet kaynağı, aday özeti. Özel bakiye/cihaz verilmez. */
  R.get('/clan/applications', ...A, async (req, res) => {
    const x = await memberOf(req); if (!x) return void res.status(404).json({ error: 'no_clan' }); if (!svc.can(x.c, uid(req), 'approve')) return void res.status(403).json({ error: 'forbidden' });
    const ex = await svc.ap.expire(x.c.id); if (ex.length) { /* süresi dolanlar kapatıldı */ }
    const st = String(req.query.status || 'all'); const list = (await svc.ap.list(x.c.id)).filter((r) => st === 'all' || r.status === st);
    const items = await Promise.all(list.slice(0, 100).map(async (r: AppRec) => { const m = await svc.memberMeta(r.uid); const club = await store.clubOf(r.uid); const av = ((await store.kvGet(`avatar:${r.uid}`)) as string | undefined) || ''; const pw = opts.power ? await opts.power(r.uid) : 0; return { id: r.id, uid: r.uid, name: r.name, level: m.level, team: club?.name || '', logo: av, power: pw, lastActive: m.seen, online: m.online, note: r.note, chips: r.chips, source: r.source.type === 'personal' ? { type: 'personal', inviterName: r.source.inviterName } : { type: r.source.type }, status: r.status, createdAt: r.createdAt, expiresAt: r.expiresAt, decidedAt: r.decidedAt || 0, decidedByName: r.decidedByName || '', reason: r.reason || '' }; }));
    const all = await svc.ap.list(x.c.id); const counts = { pending: 0, accepted: 0, rejected: 0, withdrawn: 0, expired: 0, closed: 0 } as Record<string, number>; for (const r of all) counts[r.status]++;
    res.json({ counts, items, full: Object.keys(x.c.members).length + ((await svc.seats?.(x.c.id)) || 0) >= S.memberCap(x.c.centerLevel), minLevel: x.c.minLevel || 0 });
  });
  R.post('/clan/applications/decide', ...A, async (req, res) => {
    const b = S1(z.object({ userId: z.number().int(), accept: z.boolean(), reason: z.string().max(200).optional() }), req, res); if (!b) return; send(res, await svc.approve(uid(req), b.userId, b.accept, b.reason));
  });
  app.use('/api', R);
}
