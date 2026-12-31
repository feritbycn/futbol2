import { initVerifiedClub, spendableGold } from './trust';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { LiveScore } from './liveScore';
import { GlobalChat } from './chatSafety';
import { UserLog } from './userLog';
import { Community } from './community';
import rateLimit from 'express-rate-limit';
import { WarService } from './war';
import { TourneyService } from './tourney';
import { ClanStadiums } from './clanStadium';
import { ClanFacilities } from './clanFacilities';
import { ClanStaff } from './clanStaff';
import { ClanSponsors } from './clanSponsors';
import { ClanMuseum } from './clanMuseum';
import { AwayService } from './away';
import { registerAway } from './awayRoutes';
import { SocialService, crestOf } from './social';
import { simNo, warScore, type PtsDoc } from './warLog';
import { Gifts, registerGifts } from './gifts';
import { AdManager, registerAdManager, type AdDefault, type AdFeature } from './adManager';
import { registerSocial } from './socialRoutes';
import { LiveUse, liveView } from './liveUse';
import { Countries } from './country';
import { Roles } from './roles';
import { ClubNames } from './clubNames';
import { SystemMod } from './chatSys';
import { SimClans } from './simClan';
import { ChatGate } from './chatGate';
import { ChatAi, T as CHAT_T } from './chatAi';
import { ClanStats } from './clanStats';
import { AdminFeed } from './adminFeed';
import { AutoMod, DEFAULT_WORDS } from './autoMod';
import { ChatPool } from './chatPool';
import { POOL_V3 } from './chatPoolData';
import { ChatConv } from './chatConv';
import { ChatGuide } from './chatGuide';
import { AiHire } from './aiHire';
import { registerAiHire } from './aiHireRoutes';
import { CONV_V1 } from './chatConvData';
import { WeeklyRewards } from './weeklyRewards';
import { Arena } from './arena';
import { creditVerified } from './trust';
import { registerArena } from './arenaRoutes';
import { Features, registerFeatures } from './features';
import { ModApply } from './modApply';
import { CommunityVote } from './communityVote';
import { TrainXfer } from './trainXfer';
import { registerRoles } from './rolesRoutes';
import { Cases } from './cases';
import { registerCases } from './casesRoutes';
import { Promo } from './promo';
import { registerPromo } from './promoRoutes';
import { ClanContrib } from './clanContrib';
import { registerContrib } from './clanContribRoutes';
import { GlobalRank, USER_CATS, CLAN_CATS } from './globalRank';
import { registerGlobalRank } from './globalRankRoutes';
import { AiRivals } from './aiRivals';
import { Eco2 } from './eco2';
import { RankFx } from './rankFx';
import { PublicIds, normPid } from './publicId';
import { TestAccess } from './testAccess';
import { CurrencyMig } from './currency';
import { EcoCfgService } from './ecoCfg';
import { CardUpgradeService } from './cardUpgrade';
import { DisplayNames } from './displayName';
import { registerClanFacilities } from './clanFacilitiesRoutes';
import { registerClanStadium } from './clanStadiumRoutes';
import { registerWar } from './warRoutes';
import { AutoWar } from './autoWar';
import { registerAutoWar } from './autoWarRoutes';
import { DiscService } from './disc';
import { registerDisc } from './discRoutes';
import { AdPackService } from './adpack';
import { registerAdPack } from './adpackRoutes';
import { CareerService, registerCareer } from './career';
import { StadiumCfgService, registerStadiumCfg } from './stadiumCfg';
import { VarCfgService, registerVarCfg } from './varCfg';
import { TrainCfgService, registerTrainCfg } from './trainCfg';
import { NotifCfgService, registerNotifCfg } from './notifCfg';
import { SeasonCfgService, registerSeasonCfg } from './seasonCfg';
import { ShopService, type PlayVerifier } from './shop';
import { registerShop } from './shopRoutes';
import { AdFreeService } from './adFree';
import { registerAdFree } from './adFreeRoutes';
import { ScreenGates, registerScreenGates } from './screenGates';
import { PushService, type FcmSender } from './push';
import { registerPush } from './pushRoutes';
import { FeedbackService } from './feedback';
import { AnnouncementService, registerAnnouncements } from './announcements';
import { registerFeedback } from './feedbackRoutes';
import { FlagService } from './flags';
import { TransferWindows } from './transferWindows';
import { PurchaseService, SKUS } from './purchases';
import { SaveAudit } from './saveAudit';
import { PlayIntegrity, registerIntegrity, type IntegCfg } from './playIntegrity';
import { verdictIssue } from './shop';
import { claimGuard } from './claimGuard';
import { GlobalMarket } from './gmarket';
import { TransferDeals, uKey } from './transferDeals';
import { UserWallet, RoutedWallet } from './transferWallets';
import { ClanTransfer } from './clanTransfer';
import { TransferAlerts } from './transferAlerts';
import { ProfileCfg } from './profileCfg';
import { LiveFootball } from './liveFootball';
import { LiveMatches } from './liveMatches';
import { cKey } from './transferDeals';
import { buildPdf } from './fdkPdf';
import { EventLedger } from './events';
import { AdminAuth, ROLES, can as adminCan } from './adminAuth';
import { RealSponsors } from './realSponsors';
import { PlayerOps, maskToken } from './adminOps';
import { readFileSync as fsRead, existsSync as fsHas } from 'node:fs';
import { resolve as pathRes } from 'node:path';
import { registerAdminOps } from './adminOpsRoutes';
import { levelOf } from './levelSource';
import { eraseAccount } from './accountErase';
import { deletePage } from './deletePage';
import { privacyPage, termsPage } from './legal';
import { OAuth, callbackPage, type Provider } from './oauth';
import { Support } from './support';
import { registerSupport } from './supportRoutes';
import { CentralLedger, CURRENCIES } from './ledger';
import { RiskEngine } from './risk';
import { Rental } from './rental';
import { CareerEvents } from './careerEvents';
import { AcademyCfgSvc } from './academyCfg';
import { MarketOps } from './marketOps';
import { StarterCal } from './starterCal';
import { NewPlayer } from './newPlayer';
import { VerbalDeals } from './verbalDeals';
import { CloudSave, registerCloud } from './cloudsave';
import { Bucket } from './boot';
import { ClanCalendar, registerClanCal } from './clanCal';
import express from 'express';
import http from 'http';
import cors from 'cors';
import helmet from 'helmet';
import { AdminSecurity } from './adminSecurity';
import { Earnings } from './earnings';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { Server as IO, Socket } from 'socket.io';
import { generateBotSquad, ClubDef, createRng, Player, qualification } from '@fi/shared';
import * as S from '@fi/shared';
import { MatchEngine, replayMatch, buildSetup, MatchResult, Side, TeamSetup, Command, AUTO_RULE_KEYS, DEFAULT_AUTO_RULES } from '@fi/match-engine';
import { Store, ClubRec } from './store';
import { registerSkorx } from './skorx';
import { ClanService } from './clan';
import { registerClanApply, certList } from './clanApplyRoutes';
import { registerClan } from './clanRoutes';
import { GoogleKeys, KeyProvider } from './ssv';

export interface Cfg { /** V4.3.245: yönetim panelinde zorunlu 2FA + sunucu oturumu. Üretimde HER ZAMAN açıktır (kapatılamaz). */ admin2fa?: boolean; /** V4.3.244: ilk kurulumdaki reklam planı (yoksa tüm reklamlar açık). Yönetim panelindeki kayıt önceliklidir. */ adPlan?: AdDefault; /** false: klan savaşı maçları anında sonuçlanır (yalnız test) */ warLive?: boolean; founderIds?: number[]; legacyDirectBan?: boolean; oauth?: import('./oauth').OAuthCfg; adminLegacy?: boolean; fcmSender?: FcmSender; playVerifier?: PlayVerifier; integrity?: IntegCfg; jwtSecret: string; adminToken: string; now?: () => number; ssvKeys?: KeyProvider; adUnit?: string; discTest?: boolean; apiLimit?: number; botWaitMs?: number; workerId?: string; leaseMs?: number; tickMs?: number }
const NAME_RE = /^[\p{L}\p{N}_.]{3,16}$/u;

/** Sunucu, kulüp kadrosunu KENDİ üretir (istemci kadro gönderemez) → hile engeli. */
export function serverSquad(c: ClubRec): Player[] {
  const def: ClubDef = { id: `U${c.userId}`, name: c.name, short: c.short, country: c.country, leagueId: 'online', tier: 3, gender: c.gender, colors: c.colors, emblem: c.emblem, baseOvr: 62, fans: 1000 };
  return generateBotSquad(def, 1);
}
export function setupFor(c: ClubRec | null, bot?: { name: string; seedKey: string; gender: 'M' | 'F' }): TeamSetup {
  if (c) return buildSetup({ clubId: `U${c.userId}`, name: c.name, short: c.short, color: c.colors[0], gender: c.gender, players: serverSquad(c), mode: 'mixed' });
  const def: ClubDef = { id: bot!.seedKey, name: bot!.name, short: 'AI', country: 'TR', leagueId: 'ai', tier: 3, gender: bot!.gender, colors: ['#444444', '#bbbbbb'], emblem: { shape: 0, icon: 0, pattern: 0 }, baseOvr: 62, fans: 0 };
  return buildSetup({ clubId: def.id, name: def.name, short: 'AI', color: '#666666', gender: def.gender, players: generateBotSquad(def, 1), isBot: true, mode: 'auto' });
}

interface Live { home: TeamSetup; away: TeamSetup; id: string; engine: MatchEngine; sockets: Partial<Record<Side, string>>; users: Partial<Record<Side, number>>; timer?: NodeJS.Timeout; vsBot: boolean; commands: number }

export function createApp(store: Store, cfg: Cfg) {
  const app = express();
  /* Ters vekil (nginx/Cloudflare) arkasında gerçek istemci IP'si: hız sınırları herkesi tek IP saymasın. Varsayılan 1 sıçrama; TRUST_PROXY=0 ile kapatılır, sayı ile ayarlanır. */
  { const tp = process.env.TRUST_PROXY; const n = tp === undefined || tp === '' ? 1 : Number(tp); app.set('trust proxy', Number.isFinite(n) && n >= 0 ? n : 1); }
  /* V4.3.237: üyelik/kadro/yapay zekâ değişikliğinde (yeni ekip hazır olabilir) Otomatik Savaş araması hemen yeniden denenir; zamanlayıcı yalnız yedektir */
  let squadChanged: () => void = () => undefined;
  app.use('/api/clan', (q, r, n) => { if (q.method !== 'GET') r.on('finish', () => { if (r.statusCode < 400) squadChanged(); }); n(); });
  let guardRef: ((e: any) => unknown) | undefined;
  app.use(helmet()); app.use(cors()); app.use((q, r, n) => (q.path.startsWith('/api/cloudsave') || (q.method === 'POST' && (q.path === '/api/feedback' || q.path === '/api/me/ops/backup')) /* kendi daha büyük gövde sınırları var */ ? n() : express.json({ limit: /^\/admin\/lf\/team\/[^/]+\/crest$/.test(q.path) || q.path === '/admin/sponsor/image' || q.path === '/admin/features' || /^\/admin\/announcements(\/[^/]+)?$/.test(q.path) ? '600kb' : '50kb' })(q, r, n))); app.use(claimGuard((e) => guardRef?.(e)));
  app.use('/api', rateLimit({ windowMs: 60_000, limit: cfg.apiLimit ?? 1200, standardHeaders: true, legacyHeaders: false })); // genel API hız sınırı (IP başına)
  const server = http.createServer(app);
  const io = new IO(server, { cors: { origin: '*' } });
  const tvOf = async (id: number) => ((await store.kvGet(`tv:${id}`)) as number | undefined) ?? 0;
  const kick = (id: number) => { io.in(`u:${id}`).disconnectSockets(true); }; // iptal/çıkış/ban: açık socket'ler hemen kapanır
  const sign = async (id: number) => jwt.sign({ id, tv: await tvOf(id) }, cfg.jwtSecret, { expiresIn: '30d' });
  const sha = (x: string) => createHash('sha256').update(x).digest('hex');
  const newRecovery = async (id: number) => { const code = randomBytes(10).toString('hex').toUpperCase().match(/.{5}/g)!.join('-'); await store.kvPut(`rec:${id}`, sha(code)); return code; };
  const authLimit = rateLimit({ windowMs: 15 * 60_000, limit: 100, standardHeaders: true, legacyHeaders: false }); const recLimit = rateLimit({ windowMs: 15 * 60_000, limit: 10, standardHeaders: true, legacyHeaders: false });
  let fxRef: RankFx | undefined; let opsRef: PlayerOps | undefined; let casesRef: Cases | undefined; let socialSvc: SocialService | undefined; let pushRef: PushService | undefined;
  const ulog = new UserLog(store, cfg.now || Date.now);
  let opsSeen: ((uid: number) => Promise<void>) | undefined;
  let banInfoOf: ((uid: number) => Promise<{ reason: string; until: number | null; at: number } | null>) | undefined; let sidOf: ((uid: number) => Promise<string>) | undefined;
  /* V4.3.248: yöneticinin verdiği geçici işlem kısıtlaması. Oyun, maç, sohbet ve ödenmiş satın almanın teslimi etkilenmez. */ const OP_PATHS = /^\/api\/(shop\/(buy|offline)|autowar\/buy|gm\/(list|buy|bid)|td\/|clan\/donate|promo\/redeem|purchases\/redeem|rental\/)/; const opRest = async (id: number) => { const x = (await store.kvGet(`oprest:${id}`)) as { until: number } | undefined; return !!x && x.until > (cfg.now || Date.now)(); };
  const authCore = (allowBanned: boolean): express.RequestHandler => async (req, res, next) => {
    try { const tk = (req.headers.authorization || '').replace('Bearer ', ''); const p = jwt.verify(tk, cfg.jwtSecret) as any; const u = await store.byId(p.id); if (!u || (p.tv ?? 0) !== (await tvOf(p.id))) return res.status(401).json({ error: 'unauthorized' });
      if (u.banned) { const bi0 = await banInfoOf?.(u.id); if (bi0?.until && bi0.until <= (cfg.now || Date.now)()) { await casesRef?.expireDue().catch(() => undefined); await opsRef?.setBan(u.id, false).catch(() => undefined); u.banned = false; } } // süre dolumu: her kontrolde sunucu saatine bakılır
      if (u.banned && !allowBanned) return res.status(403).json({ error: 'banned', ban: (await banInfoOf?.(u.id)) || null, sid: (await sidOf?.(u.id)) || null }); // yasaklı: istemci yasak ekranını gösterir
      (req as any).user = u; if (req.method === 'POST' && OP_PATHS.test(req.originalUrl.split('?')[0]) && (await opRest(u.id))) return res.status(423).json({ ok: false, error: 'op_restricted', err: 'op_restricted' }); if (!u.banned && req.method !== 'GET') { let err = ''; const send = res.json.bind(res); res.json = (b: any) => { if (res.statusCode >= 400) { const e = b?.error ?? b?.err; if (typeof e === 'string' && /^[a-z0-9_:.-]{1,40}$/i.test(e)) err = e; } return send(b); }; /* V4.3.260: ret nedeni kodu günlüğe yazılır (yalnız kısa kod; istek içeriği yazılmaz) */ res.on('finish', () => { void ulog.add(u.id, { ev: 'api', m: req.method, path: req.originalUrl, status: res.statusCode, ip: req.ip, ...(err ? { meta: { err } } : {}) }); }); } if (!u.banned) { void opsSeen?.(u.id); } next(); }
    catch { res.status(401).json({ error: 'unauthorized' }); }
  };
  const auth = authCore(false); const authB = authCore(true);
  app.get('/api/time', (_q, r) => { r.setHeader('cache-control', 'no-store'); r.json({ now: (cfg.now ? cfg.now() : Date.now()) }); }); // oyun saati kaynağı: telefon saatine güvenilmez
  app.get('/health', (_q, r) => r.json({ ok: true, name: 'futbol-imparatorlugu-server', version: '0.1.0', build: 'V4.3.266' })); /* VPS'te hangi sürümün çalıştığını görmek için */

  // --- Hesap ---
  const pids = new PublicIds(store); const dnames = new DisplayNames(store, cfg.now || Date.now);
  // Giriş tanımlayıcısı: giriş adı VEYA oyuncu kimliği (FI-########). Takım adı doğrulama için kullanılmaz.
  const byLogin = async (raw: unknown) => { const t = String(raw || '').trim(); const p = normPid(t); if (p) { const id = await pids.byCode(p); return id ? await store.byId(id) : undefined; } return store.byName(t); };
  const Reg = z.object({ username: z.string().regex(NAME_RE).optional(), teamName: z.string().min(2).max(28).optional(), email: z.string().email().optional().or(z.literal('')), password: z.string().min(6).max(100), country: z.string().length(2).optional(), guest: z.boolean().optional() });
  app.post('/api/register', authLimit, async (req, res) => {
    const p = Reg.safeParse(req.body); if (!p.success) return res.status(400).json({ error: 'invalid' });
    let r: any = 'taken'; let digits = '';
    if (p.data.username) r = await store.createUser({ username: p.data.username, email: p.data.email || undefined, passHash: await bcrypt.hash(p.data.password, 10), country: p.data.country, guest: !!p.data.guest });
    else for (let i = 0; i < 12 && r === 'taken'; i++) { digits = String(Math.floor(Math.random() * 90_000_000) + 10_000_000); if (await pids.byCode(`FI-${digits}`)) continue; r = await store.createUser({ username: `fi${digits}`, email: p.data.email || undefined, passHash: await bcrypt.hash(p.data.password, 10), country: p.data.country, guest: !!p.data.guest }); }
    if (r === 'taken') return res.status(409).json({ error: 'username_taken' });
    const playerId = await pids.ensure(r.id, digits || undefined);
    void ulog.add(r.id, { ev: 'register', ip: req.ip });
    res.json({ token: await sign(r.id), user: { id: r.id, username: r.username, playerId }, playerId, recoveryCode: await newRecovery(r.id) }); // kurtarma kodu yalnız burada bir kez gösterilir; sunucuda yalnız özeti saklanır
  });
  app.post('/api/login', authLimit, async (req, res) => {
    const u = await byLogin(req.body?.username); if (!u || !(await bcrypt.compare(String(req.body?.password || ''), u.passHash))) { if (u) void ulog.add(u.id, { ev: 'login_failed', ip: req.ip }); return res.status(401).json({ error: 'bad_credentials' }); }
    if (u.banned) { void ulog.add(u.id, { ev: 'login_banned', ip: req.ip }); return res.status(403).json({ error: 'banned', token: await sign(u.id), user: { id: u.id, username: u.username }, ban: (await banInfoOf?.(u.id)) || null, sid: (await sidOf?.(u.id)) || null }); } // doğru parola + yasaklı: yalnız destek uçlarında geçerli jeton
    void ulog.add(u.id, { ev: 'login', ip: req.ip });
    clans.checkin(u.id).catch(() => undefined); // gerçek çevrimiçi giriş: klan günlük ortak giriş görevi
    res.json({ token: await sign(u.id), user: { id: u.id, username: u.username, playerId: await pids.ensure(u.id) } });
  });
  // --- oturum yenileme/iptal, parola, kurtarma, hesap silme ---
  app.post('/api/refresh', auth, async (req, res) => res.json({ token: await sign((req as any).user.id) }));
  app.post('/api/logout-all', auth, async (req, res) => { const id = (req as any).user.id; await store.kvPut(`tv:${id}`, (await tvOf(id)) + 1); kick(id); res.json({ ok: true, token: await sign(id) }); });
  app.post('/api/password', auth, authLimit, async (req, res) => { const u = (req as any).user; const p = z.object({ oldPassword: z.string(), newPassword: z.string().min(6).max(100) }).safeParse(req.body); if (!p.success) return res.status(400).json({ error: 'invalid' }); if (!(await bcrypt.compare(p.data.oldPassword, u.passHash))) return res.status(401).json({ error: 'bad_credentials' }); await store.setPass(u.id, await bcrypt.hash(p.data.newPassword, 10)); await store.kvPut(`tv:${u.id}`, (await tvOf(u.id)) + 1); res.json({ ok: true, token: await sign(u.id) }); });
  app.post('/api/recover', recLimit, async (req, res) => {
    const p = z.object({ username: z.string(), recoveryCode: z.string().min(10).max(40), newPassword: z.string().min(6).max(100) }).safeParse(req.body); if (!p.success) return res.status(400).json({ error: 'invalid' });
    const u = await byLogin(p.data.username); const h = u ? ((await store.kvGet(`rec:${u.id}`)) as string | undefined) : undefined; const given = sha(p.data.recoveryCode.trim().toUpperCase());
    if (!u || !h || u.banned || h.length !== given.length || !timingSafeEqual(Buffer.from(h), Buffer.from(given))) return res.status(401).json({ error: 'bad_recovery' });
    await store.setPass(u.id, await bcrypt.hash(p.data.newPassword, 10)); await store.kvPut(`tv:${u.id}`, (await tvOf(u.id)) + 1); kick(u.id); res.json({ ok: true, token: await sign(u.id), recoveryCode: await newRecovery(u.id) }); // kod tek kullanımlık, yenisi verilir
  });
  // V4.3.125 Aşama 6: hesap silme — şifre VEYA (Google/Facebook ile açılmış hesaplar için) taze sağlayıcı doğrulaması + "SİL" onayı. Kalıcı; kapsamlı temizlik accountErase.ts.
  const doErase = async (uid: number) => { const r = await eraseAccount({ store, clans, gm }, uid); if ('error' in r) return r; kick(uid); await store.kvPut(`erased:${uid}`, { at: (cfg.now || Date.now)() }); return r; };
  app.delete('/api/account', auth, authLimit, async (req, res) => {
    const u = (req as any).user; const p = z.object({ password: z.string().optional(), reauth: z.boolean().optional(), confirm: z.string().optional() }).safeParse(req.body); if (!p.success) return res.status(400).json({ error: 'invalid' });
    if (p.data.confirm !== undefined && p.data.confirm.trim().toUpperCase() !== 'SİL' && p.data.confirm.trim().toUpperCase() !== 'SIL' && p.data.confirm.trim().toUpperCase() !== 'DELETE') return res.status(400).json({ error: 'confirm_required' });
    const ok = p.data.reauth ? await oauth.consumeReauth(u.id) : !!p.data.password && (await bcrypt.compare(p.data.password, u.passHash));
    if (!ok) return res.status(401).json({ error: p.data.reauth ? 'reauth_required' : 'bad_credentials' });
    const r: any = await doErase(u.id); if (r.error) return res.status(409).json(r); res.json({ ok: true, removed: r.removed, leaderTransferred: !!r.clan?.newLeader });
  });
  app.get('/gizlilik', (_q, r) => { r.setHeader('Cache-Control', 'public, max-age=300'); r.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'"); r.type('html').send(privacyPage()); });
  app.get('/kosullar', (_q, r) => { r.setHeader('Cache-Control', 'public, max-age=300'); r.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'"); r.type('html').send(termsPage()); });
  // Dış web silme talebi sayfası (Google Play "hesap silme URL'si"): uygulamaya erişemeyen kullanıcı kullanıcı adı + şifre ile silebilir.
  app.get('/hesap-sil', (_q, r) => { r.setHeader('Cache-Control', 'no-store'); r.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; form-action 'none'"); r.type('html').send(deletePage()); });
  app.post('/api/account/delete-web', authLimit, async (q, r) => {
    const p = z.object({ username: z.string().min(1).max(60), password: z.string().min(1).max(200), confirm: z.string() }).safeParse(q.body); if (!p.success || !['SİL', 'SIL', 'DELETE'].includes(p.data.confirm.trim().toUpperCase())) return r.status(400).json({ error: 'invalid' });
    const u = await byLogin(p.data.username); if (!u || !(await bcrypt.compare(p.data.password, u.passHash))) return r.status(401).json({ error: 'bad_credentials' });
    const x: any = await doErase(u.id); if (x.error) return r.status(409).json(x); r.json({ ok: true });
  });
  // 11/64 otomatik TD kuralları: kullanıcıya ait, sunucuda doğrulanır; çevrimiçi maçta bu kurallar uygulanır (bağlantı kopsa da).
  const RuleBody = z.object(Object.fromEntries(AUTO_RULE_KEYS.map((k) => [k, z.boolean()])) as Record<string, z.ZodBoolean>).partial().strict();
  const assistRules = async (uid: number) => ({ ...DEFAULT_AUTO_RULES, ...(((await store.kvGet(`asst:${uid}`)) as any) || {}) });
  app.get('/api/assistant/rules', auth, async (req, res) => res.json(await assistRules((req as any).user.id)));
  app.put('/api/assistant/rules', auth, async (req, res) => { const p = RuleBody.safeParse(req.body); if (!p.success) return res.status(400).json({ error: 'invalid' }); const uid = (req as any).user.id; await store.kvPut(`asst:${uid}`, { ...(await assistRules(uid)), ...p.data }); res.json(await assistRules(uid)); });
  app.get('/api/me', auth, async (req, res) => { const u = (req as any).user; clans.checkin(u.id).catch(() => undefined); res.json({ id: u.id, username: u.username, playerId: await pids.ensure(u.id), displayName: await dnames.name(u.id, u.username), club: (await store.clubOf(u.id)) || null }); });
  const Club = z.object({ name: z.string().min(2).max(28), short: z.string().min(2).max(4), country: z.string().length(2), gender: z.enum(['M', 'F']), colors: z.tuple([z.string(), z.string()]), emblem: z.object({ shape: z.number(), icon: z.number(), pattern: z.number() }) });
  app.post('/api/club', auth, async (req, res) => {
    const p = Club.safeParse(req.body); if (!p.success) return res.status(400).json({ error: 'invalid' });
    const u = (req as any).user; const had = await store.clubOf(u.id); const cl = await cnames.claim(u.id, p.data.name, { source: had ? 'sync' : 'create' }); if (!cl.ok) { if (!had) return res.status(cl.err === 'taken' ? 409 : 400).json({ error: cl.err === 'taken' ? 'club_name_taken' : 'club_name_invalid', reason: (cl as any).reason }); await cnames.adopt(u.id, p.data.name).catch(() => undefined); /* mevcut kayıtlar zorla değiştirilmez */ } else p.data.name = cl.value; await store.saveClub({ ...p.data, userId: u.id, seed: createRng(`${u.id}:${Date.now()}`).next().toString(36) }); if (!had) await initVerifiedClub(store, u.id); dnames.forget(u.id); res.json({ ok: true, name: p.data.name }); // Kulüp adı benzersiz olmak zorunda değil
  });

  /** Takım logosu eşitleme: yalnız görünüm (renk, amblem, katalogdaki logo kimliği). Takım adı kaydından bağımsızdır; ad çakışsa da logo görünür. */
  app.put('/api/me/crest', auth, async (req, res) => { const p = z.object({ colors: z.tuple([z.string().regex(/^#[0-9a-f]{3,8}$/i), z.string().regex(/^#[0-9a-f]{3,8}$/i)]), emblem: z.object({ shape: z.number().int().min(0).max(99), icon: z.number().int().min(0).max(99), pattern: z.number().int().min(0).max(99) }), logo: z.string().max(40).optional() }).safeParse(req.body); if (!p.success || (p.data.logo && !S.isTeamLogoId(p.data.logo))) return res.status(400).json({ error: 'invalid' }); await store.kvPut(`crest:${(req as any).user.id}`, p.data); res.json({ ok: true }); });

  // --- Admin ---
  const adminAuth = new AdminAuth(store, cfg.jwtSecret, cfg.adminToken, cfg.now || Date.now, cfg.adminLegacy !== false); const admin = adminAuth.middleware(); // RBAC + denetim kaydı (ADMIN_TOKEN yalnız acil/ilk kurulum, kapatılabilir)
  /* V4.3.245: 2FA + cihaz + oturum. Üretimde koşulsuz zorunludur; yalnız otomatik test ortamı (vitest) eski jeton başlığını kullanabilir. */
  const admin2fa = process.env.NODE_ENV === 'production' || (cfg.admin2fa ?? !process.env.VITEST);
  const adminSec = new AdminSecurity(store, adminAuth, { key: cfg.jwtSecret, legacyToken: cfg.adminLegacy === false ? '' : cfg.adminToken, now: cfg.now, notify: async (text) => { await adminFeed.push('security', text, 'sessions'); for (const f of await roles.founderIds()) await pushRef?.notify(f, `admsec:${(cfg.now || Date.now)()}`, { tpl: 'adminSec', go: '', params: { name: text }, ack: true }).catch(() => undefined); } });
  if (admin2fa) { adminAuth.session = (q) => adminSec.who(q); adminSec.register(app, admin); setInterval(() => void adminSec.sweep().catch(() => undefined), 3600_000).unref(); }
  app.get('/admin/users', admin, async (q, r) => { /* V4.3.125: sayfalı (limit ≤ 1000, after=id imleci) + doğru toplam; parametre yoksa eski davranış gibi tümü */ const lim = q.query.limit === undefined ? 0 : Math.max(1, Math.min(1000, Number(q.query.limit) || 100)); const rows = lim ? await store.listUsersPage({ afterId: q.query.after ? Number(q.query.after) : undefined, limit: lim }) : await store.listUsers(); const c = await store.countUsers(); r.json(lim ? { total: c.total, items: rows.map((u) => ({ id: u.id, username: u.username, banned: u.banned, guest: u.guest, createdAt: u.createdAt })), next: rows.length === lim ? rows[rows.length - 1].id : null } : rows.map((u) => ({ id: u.id, username: u.username, banned: u.banned, guest: u.guest, createdAt: u.createdAt }))); });
  app.post('/admin/ban/:id', admin, async (q, r) => { if (!cfg.legacyDirectBan) return r.status(409).json({ error: 'case_required', hint: 'Hesap yasağı yalnız kurucu onaylı ceza vakasıyla uygulanır.' }); await store.ban(Number(q.params.id), !!q.body?.banned); if (q.body?.banned) kick(Number(q.params.id)); r.json({ ok: true }); });
  // ---- yönetici hesapları (RBAC): giriş, roller, hesap yönetimi, denetim geçmişi
  const admErr = (r: any) => (r && r.error ? ({ locked: 429, bad_credentials: 401, exists: 409, not_found: 404 } as Record<string, number>)[r.error] || 400 : 200);
  if (!admin2fa) app.post('/admin/login', async (q, r) => { const o: any = await adminAuth.login(String(q.body?.name || ''), String(q.body?.password || '')); await adminAuth.audit({ admin: String(q.body?.name || '').slice(0, 32).toLowerCase(), roles: [], legacy: false, method: 'POST', path: '/admin/login', perm: 'login', status: admErr(o) }); r.status(admErr(o)).json(o); });
  app.get('/admin/me', admin, async (q, r) => r.json({ uid: (q as any).admin.uid || null, name: (q as any).admin.name, roles: (q as any).admin.roles, legacy: (q as any).admin.legacy, perms: ROLES }));
  app.get('/admin/accounts', admin, async (_q, r) => r.json({ accounts: await adminAuth.accounts(), roles: Object.keys(ROLES) }));
  app.post('/admin/accounts', admin, async (q, r) => { const o: any = await adminAuth.create((q as any).admin.name, q.body || {}); r.status(admErr(o)).json(o); });
  app.put('/admin/accounts/:name', admin, async (q, r) => { const o: any = await adminAuth.update(String(q.params.name), q.body || {}); if (o.ok && (q.body?.password !== undefined || q.body?.disabled || q.body?.roles)) await adminSec.endAccount(String(q.params.name), (q as any).admin.sid); r.status(admErr(o)).json(o); });
  app.get('/admin/admin-audit', admin, async (q, r) => r.json(await adminAuth.auditList(Number(q.query.before) || undefined, Number(q.query.limit) || 50)));
  app.get('/admin/audit-search', admin, async (q, r) => { const g = (k: string) => (q.query[k] === undefined ? undefined : String(q.query[k])); const w = (q as any).admin; const lg = g('role') === undefined && g('currentRole') === undefined; void lg;
    const cur = g('currentRole'); const res = await adminAuth.auditSearch({ q: g('q'), actor: g('actor'), role: g('role'), target: g('target'), cat: g('cat'), action: g('action'), result: g('result'), caseId: g('caseId'), src: g('src'), sanction: g('sanction'), from: g('from') ? Number(g('from')) : undefined, to: g('to') ? Number(g('to')) : undefined, changed: g('changed') === undefined ? undefined : g('changed') === '1', before: g('before') ? Number(g('before')) : undefined, limit: Number(g('limit')) || 50 });
    if (cur) { const keep: any[] = []; for (const it of res.items) { const act = it.actorUid ? await roles.roleOf(Number(it.actorUid)) : null; (it as any).currentRole = act; if (act === cur) keep.push(it); } res.items = keep; } void w; r.json(res); });
  app.get('/admin/audit-export', admin, async (q, r) => { const fmt = q.query.format === 'csv' ? 'csv' : 'json'; const res = await adminAuth.auditSearch({ q: q.query.q as string, cat: q.query.cat as string, result: q.query.result as string, from: q.query.from ? Number(q.query.from) : undefined, to: q.query.to ? Number(q.query.to) : undefined, limit: 200 }); await adminAuth.audit({ method: 'GET', path: '/admin/audit-export', admin: (q as any).admin.name, roles: (q as any).admin.roles, status: 200, reason: `dışa aktarma ${fmt} (${res.items.length})` });
    if (fmt === 'json') return r.json(res.items); const esc = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`; r.type('text/csv').send(['n,zaman,yapan,hedef,islem,kategori,sonuc,gerekce'].concat(res.items.map((x: any) => [x.n, new Date(x.t).toISOString(), x.admin, x.target ?? '', x.path, x.cat, x.result, x.reason || ''].map(esc).join(','))).join('\n')); });
  app.get('/admin/admin-audit/verify', admin, async (_q, r) => r.json(await adminAuth.verifyAudit()));
  // V3/20: Hile Denetim Merkezi (vaka listesi, zincir, işlem; yüksek etkili işlemde ikinci onay)
  app.get('/admin/risk/cases', admin, async (q, r) => r.json({ cases: await risk.cases({ status: q.query.status ? (String(q.query.status) as any) : undefined, accountId: q.query.account ? String(q.query.account) : undefined, level: q.query.level ? (String(q.query.level) as any) : undefined, minAmount: q.query.min ? Number(q.query.min) : undefined }) }));
  app.get('/admin/risk/chain', admin, async (q, r) => r.json({ chain: await risk.chain(String(q.query.case || '')) }));
  app.get('/admin/risk/config', admin, async (_q, r) => r.json(await risk.cfg()));
  app.post('/admin/risk/config', admin, async (q, r) => r.json(await risk.setCfg(q.body?.patch || {}, (q as any).admin?.name || 'admin')));
  app.post('/admin/risk/act', admin, async (q, r) => { const o: any = await risk.act(String(q.body?.caseId || ''), { name: (q as any).admin?.name || 'admin' }, q.body?.action, String(q.body?.reason || ''), { until: q.body?.until, approvedBy: q.body?.approvedBy, ledgerId: q.body?.ledgerId }); r.status(o.ok ? 200 : 400).json(o); });
  // V3/19: merkezi defter (yalnız yönetici; filtre + sayfalama + güvenli CSV + ters kayıt + mutabakat)
  app.get('/admin/ledger', admin, async (q, r) => { const n = (v: any) => (v === undefined || v === '' ? undefined : Number(v)); const cur = String(q.query.currency || ''); r.json(await central.query({ accountId: q.query.account ? String(q.query.account) : undefined, clanId: q.query.clan ? String(q.query.clan) : undefined, teamId: q.query.team ? String(q.query.team) : undefined, from: n(q.query.from), to: n(q.query.to), category: q.query.category ? String(q.query.category) : undefined, currency: (CURRENCIES as string[]).includes(cur) ? (cur as any) : undefined, min: n(q.query.min), max: n(q.query.max), verification: q.query.verification ? (String(q.query.verification) as any) : undefined, related: q.query.related ? String(q.query.related) : undefined, before: q.query.before ? String(q.query.before) : undefined, limit: n(q.query.limit) })); });
  app.get('/admin/ledger/export.csv', admin, async (q, r) => { const o = await central.query({ accountId: q.query.account ? String(q.query.account) : undefined, category: q.query.category ? String(q.query.category) : undefined, limit: 200 }); r.setHeader('Content-Type', 'text/csv; charset=utf-8'); r.setHeader('Content-Disposition', 'attachment; filename="ledger.csv"'); r.send(CentralLedger.csv(o.items)); });
  app.post('/admin/ledger/reverse', admin, async (q, r) => { const o = await central.reverse(String(q.body?.ledgerId || ''), (q as any).admin?.name || 'admin', String(q.body?.reason || '')); r.status(o.ok ? 200 : 400).json(o); });
  app.get('/admin/ledger/reconcile', admin, async (q, r) => r.json(await central.reconcile(String(q.query.account || ''))));
  app.get('/admin/overview', admin, async (_q, r) => { const us = await store.countUsers(); r.json({ users: us.total, banned: us.banned, guests: us.guests, disc: await disc.stats(), auditEntries: (await adminAuth.auditList(undefined, 1)).total }); });
  app.get('/admin/release-status', admin, async (_q, r) => { const dc = await disc.cfg(); r.json({ fcm: !!cfg.fcmSender, admobUnit: !!(cfg.adUnit || process.env.ADMOB_REWARDED_UNIT_ID), ssvKeys: true, billing: !!cfg.playVerifier, testAds: !!(cfg.discTest || process.env.DISC_ADS_TEST === '1'), adsEnabled: dc.adsEnabled, legacyAdminToken: cfg.adminLegacy !== false }); });

  registerSkorx(app, store, auth, admin, cfg.now || Date.now);
  const clans = new ClanService(store, cfg.now || Date.now); clans.names = dnames;
  const contrib = new ClanContrib(store, clans, cfg.now || Date.now);
  const war = new WarService(clans, store, cfg.now || Date.now); war.liveOn = cfg.warLive !== false; clans.setEligibility(async (cid, tour) => qualification(tour.kind, (await war.leagueOf(cid)).tier, ((await store.kvGet(`qual:${cid}`)) as string[] | undefined) || [])); registerWar(app, war, auth); const autoWar = new AutoWar(store, clans as any, cfg.now || Date.now); registerAutoWar(app, autoWar, auth); const tourney = new TourneyService(clans, war, cfg.now || Date.now);
  const disc = new DiscService(store, cfg.now || Date.now, async (uid) => { const c = await clans.clanOf(uid); if (!c) return false; return (await war.listWars(c.id)).some((w: any) => w.status !== 'done' && ((w.rosterA || []).includes(uid) || (w.rosterB || []).includes(uid))); }, (f) => clans.run(f)); { const cloud = new CloudSave(store, cfg.now || Date.now); cloud.onSaved = (u, d) => { void clanStats.fromSave(u, d).catch(() => undefined); }; registerCloud(app, cloud, auth); }
  const shop = new ShopService(store, () => disc.cfg(), cfg.now || Date.now, cfg.playVerifier); registerShop(app, shop, auth, admin);
  const adfree = new AdFreeService(store, cfg.now || Date.now, cfg.playVerifier, (e) => adminAuth.audit(e)); registerAdFree(app, adfree, auth, admin); const gates = new ScreenGates(store, cfg.now || Date.now, (e) => adminAuth.audit(e)); registerScreenGates(app, gates, admin); // V4.3.160: sekme durumları (yakında/bakımda/pasif + geri sayım) // V4.3.154: reklam kaldırma + geçiş reklamı ayarları
  const adm = new AdManager(store, cfg.now || Date.now, cfg.adPlan); adm.audit = (e) => adminAuth.audit(e); const freeFn: Partial<Record<AdFeature, (u: number, b: any, l: number) => Promise<any>>> = {}; registerAdManager(app, adm, auth, admin, (k) => freeFn[k]); adfree.paused = async () => (await adm.mode('inter')) !== 'ads';
  registerDisc(app, disc, auth, admin, { testMode: process.env.DISC_ADS_TEST === '1' || !!cfg.discTest });
  const adpack = new AdPackService(store, cfg.now || Date.now); adpack.paused = async () => (await adm.mode('adpack')) === 'off'; adpack.freeLimit = async () => ((await adm.mode('adpack')) === 'free' ? adm.freeLimit('adpack') : undefined); registerAdPack(app, adpack, auth, admin, { testMode: process.env.ADPACK_TEST === '1' });
  registerCareer(app, new CareerService(store, cfg.now || Date.now), disc, auth, admin);
  registerStadiumCfg(app, new StadiumCfgService(store), admin);
  registerVarCfg(app, new VarCfgService(store), admin);
  registerTrainCfg(app, new TrainCfgService(store), admin);
  registerNotifCfg(app, new NotifCfgService(store), admin);
  registerSeasonCfg(app, new SeasonCfgService(store), admin);
  registerAway(app, new AwayService(clans, store), auth);
  // 38/64 arkadaşlar/mesajlar: dostluk/rövanş maçı GERÇEK motorla sunucuda koşulur (iki kulüp de kayıtlı olmalı); ödül/lig etkisi yok.
  socialSvc = new SocialService(store, clans, cfg.now || Date.now, (uids, ev, p) => { for (const u of uids) io.to(`u:${u}`).emit(ev, p); if (ev === 'dm' && p?.to && pushRef) void pushRef.notify(p.to, `dm:${p.from}:${p.to}:${p.id}`, { tpl: 'dm', go: 'friends' }).catch(() => undefined); if (ev === 'friend:challenge' && p?.live && pushRef) for (const u of uids) void dnames.name(p.from, `#${p.from}`).then((nm) => pushRef!.notify(u, `arinv:${p.id}`, { tpl: 'arenaInvite', go: 'arena/friendly', params: { name: nm } })).catch(() => undefined); /* yalnız ilgili alıcıya */ }, async (a, b, seed) => { const cA = await store.clubOf(a), cB = await store.clubOf(b); if (!cA || !cB) return null; const r = new MatchEngine({ id: seed, seed, home: setupFor(cA), away: setupFor(cB) }).runToEnd(); return { score: [r.score[0], r.score[1]] as [number, number] }; });
  socialSvc.pids = pids; socialSvc.names = dnames;
  const cgate = new ChatGate(store, cfg.now || Date.now); cgate.audit = (e) => adminAuth.audit(e); const sysmod = new SystemMod(store, cgate, cfg.now || Date.now); sysmod.audit = (e) => adminAuth.audit(e);
  /* Sohbet kapısı: global, klan ve özel mesaj gönderimi ortak sunucu sınırlarından geçer; başarısız gönderim bekleme başlatmaz. */
  const amod = new AutoMod(store, cfg.now || Date.now, async (uid) => { const c: any = await store.clubOf(uid).catch(() => undefined); const cid = await clans.clanIdOf(uid).catch(() => 0); const cl: any = cid ? await clans.getPublic(Number(cid)).catch(() => undefined) : undefined; const nm = await dnames.name(uid, c?.name || '').catch(() => c?.name || ''); return { team: nm && !/^#?\d+$/.test(nm) ? nm : c?.name || `#${uid}`, logo: c?.crest || c?.logo, clan: cl?.name }; });
  amod.audit = (e) => adminAuth.audit({ method: 'GAME', path: String(e.action), ...e, status: 200 }); amod.notify = async (uid, text, extra) => { await (pushRef as any)?.notify(uid, `amod:${Date.now()}`, { tpl: 'sanction', go: 'chat', params: { name: text }, ...extra }).catch(() => undefined); io.to(`u:${uid}`).emit('modnotice', { text, ...extra }); };
  let guideObs: ((ch: 'global' | 'clan', uid: number, body: string) => Promise<unknown>) | undefined;
  const gateMw = (ch: 'global' | 'clan' | 'dm') => async (q: any, r: any, next: any) => { const u = q.user; if (!u) return next(); const g = await cgate.reserve(u.id, ch, q.body?.body); if (!g.ok) return r.status(g.error === 'cooldown' ? 429 : 403).json(g);
    const am: any = await amod.gate(u.id, ch, String(q.body?.body ?? '')).catch(() => null);
    if (am) { void cgate.release(u.id, g.prev); if (am.error === 'muted') return r.status(403).json({ ok: false, error: 'muted', until: am.until, reason: am.reason, remainingMs: Math.max(0, am.until - Date.now()) }); /* uyarı yalnız ilgili kullanıcıya gider; özel mesaj ihlali global sohbette duyurulmaz */ io.to(`u:${u.id}`).emit('modnotice', { text: am.notice, channel: ch, cat: am.cat, warn: am.warn, warnMax: am.warnMax, muteUntil: am.muteUntil }); return r.status(422).json({ ok: false, error: 'automod', notice: am.notice, cat: am.cat, warn: am.warn, warnMax: am.warnMax, muteUntil: am.muteUntil }); }
    r.on('finish', () => { if (r.statusCode >= 400) void cgate.release(u.id, g.prev); else if (ch !== 'dm') void guideObs?.(ch, u.id, String(q.body?.body ?? '')).catch(() => undefined); /* V4.3.20: rehber yanıtı ayrı iş olarak planlanır; gerçek mesaj geciktirilmez */ }); next(); };
  app.post('/api/chat/global', auth, gateMw('global')); app.post('/api/clan/chat', auth, gateMw('clan')); app.post('/api/social/dm', auth, gateMw('dm'));
  app.get('/api/chat/config', auth, async (_q, r) => { const c = await cgate.cfg(); r.json({ enabled: c.enabled, readOnly: c.readOnly, channels: c.channels, minLevel: c.minLevel, maxLen: c.maxLen, cooldownSec: c.cooldownSec, ai: c.ai.enabled }); });
  const am_ = (q: any) => String(q.admin?.name || 'admin');
  app.get('/admin/automod', admin, async (_q, r) => r.json({ cfg: await amod.cfg(), stats: await amod.stats(), defaults: DEFAULT_WORDS.length }));
  app.put('/admin/automod/cfg', admin, async (q, r) => { const o: any = await amod.setCfg(q.body || {}, am_(q), String(q.body?.reason || '')); r.status(o.error ? 400 : 200).json(o); });
  app.get('/admin/automod/logs', admin, async (q, r) => { let l = await amod.logs(); const t = String(q.query.tab || 'all'); const uid = Number(q.query.uid) || 0; if (uid) l = l.filter((x) => x.uid === uid); if (t === 'warn') l = l.filter((x) => x.action === 'warn'); else if (t === 'mute') l = l.filter((x) => x.muteUntil && x.muteUntil > Date.now() && x.status === 'active'); else if (t === 'past') l = l.filter((x) => x.muteUntil && x.muteUntil <= Date.now()); else if (t === 'review') l = l.filter((x) => x.status === 'review'); else if (t === 'fp') l = l.filter((x) => x.status === 'false_positive'); const can = !!(q as any).admin; r.json({ items: l.slice(0, 200).map((x) => (can ? x : { ...x, original: '', normalized: '' })), total: l.length }); });
  app.get('/admin/automod/user/:uid', admin, async (q, r) => r.json(await amod.userHistory(Number(q.params.uid))));
  app.post('/admin/automod/user/:uid', admin, async (q, r) => { const o: any = await amod.adminAct(Number(q.params.uid), q.body || {}, am_(q), String(q.body?.reason || '')); r.status(o.error ? 400 : 200).json(o); });
  app.post('/admin/automod/logs/:id/fp', admin, async (q, r) => { const o: any = await amod.falsePositive(Number(q.params.id), am_(q), String(q.body?.reason || ''), q.body?.exc); r.status(o.error ? 400 : 200).json(o); });
  app.get('/admin/automod/words', admin, async (_q, r) => r.json({ words: await amod.words(), exc: await amod.excs() }));
  app.put('/admin/automod/words', admin, async (q, r) => { const o: any = await amod.setWords(q.body?.words, am_(q), String(q.body?.reason || '')); r.status(o.error ? 400 : 200).json(o); });
  app.post('/admin/automod/exc', admin, async (q, r) => { const o: any = await amod.addExc(q.body || {}, am_(q), String(q.body?.reason || '')); r.status(o.error ? 400 : 200).json(o); });
  app.delete('/admin/automod/exc/:id', admin, async (q, r) => { const o: any = await amod.delExc(String(q.params.id), am_(q), String(q.body?.reason || q.query.reason || '')); r.status(o.error ? 400 : 200).json(o); });
  app.post('/admin/automod/test', admin, async (q, r) => r.json(await amod.test(String(q.body?.text || '').slice(0, 500))));
  app.get('/admin/automod/appeals', admin, async (_q, r) => r.json({ items: await amod.appeals() }));
  app.post('/admin/automod/appeals/:id', admin, async (q, r) => { const o: any = await amod.replyAppeal(Number(q.params.id), String(q.body?.reply || ''), am_(q)); r.status(o.error ? 400 : 200).json(o); });
  app.get('/api/chat/mute', auth, async (q, r) => { const m = await amod.muteOf((q as any).user.id); r.json({ muted: !!m, ...(m || {}), state: await amod.stateOf((q as any).user.id) }); });
  app.post('/api/chat/appeal', auth, async (q, r) => { const o: any = await amod.appeal((q as any).user.id, q.body?.logId ? Number(q.body.logId) : undefined, String(q.body?.text || '')); if (!o.error) { const nm = (await dnames.name((q as any).user.id, '').catch(() => '')) || `#${(q as any).user.id}`; void adminFeed.push('report', `Sohbet cezası itirazı: ${nm}`, 'automod', { uid: (q as any).user.id, team: nm }); } r.status(o.error ? 400 : 200).json(o); });
  app.get('/admin/chat/sys', admin, async (_q, r) => r.json({ cfg: await sysmod.cfg() }));
  app.put('/admin/chat/sys', admin, async (q, r) => { const o = await sysmod.setCfg(q.body || {}, 'console'); r.status(o.ok ? 200 : 400).json(o); });
  app.post('/admin/chat/sys/now', admin, async (q, r) => { const o = await sysmod.sendNow('console', q.body?.id ? String(q.body.id) : undefined); r.status(o.ok ? 200 : 400).json(o); });
  // V4.3.17: yönetim mesaj geçmişi (genel + klan; özel mesajlar gizlidir, yalnız rapor edilenler Şikâyet Merkezi'nde görünür)
  app.get('/admin/chat/history', admin, async (q, r) => {
    const ch = String(q.query.channel || 'all'), qq = String(q.query.q || '').trim().toLocaleLowerCase('tr').slice(0, 60), kind = String(q.query.kind || 'all'), onlyRep = q.query.reported === '1'; const page = Math.max(1, Number(q.query.page) || 1), size = 40;
    const reps = new Set<string>(); for (const x of ((await store.kvGet('soc:reports')) as any[]) || []) { const sm = x?.snap?.msg; if (sm) reps.add(`${x.snap.channel}:${sm.id ?? sm.ts}`); }
    let all: any[] = [];
    if (ch === 'all' || ch === 'global') all.push(...(await store.kvList('gchat:m:')).map((e: any) => e.value).filter(Boolean).slice(-1500).map((m: any) => ({ channel: 'global', id: m.id, ts: m.ts, uid: m.uid, name: m.name, body: m.body, sim: !!m.sim, sys: !!m.sys, logo: m.logo || '', conv: m.conv || '' })));
    if (ch === 'all' || ch === 'clan') for (const e of (await store.kvList('clanchat:')).slice(0, 200)) { const cid = Number(String(e.key).split(':').pop()); for (const m of ((e.value as any[]) || []).slice(-80)) all.push({ channel: 'clan', clanId: cid, id: m.id ?? m.ts, ts: m.ts, uid: m.uid, name: m.name, body: m.body, sim: !!m.sim, sys: !!m.sys, logo: m.logo || '' }); }
    all = all.filter((m) => (kind === 'all' || (kind === 'auto' ? m.sim || m.sys : !m.sim && !m.sys)) && (!qq || String(m.body).toLocaleLowerCase('tr').includes(qq) || String(m.name).toLocaleLowerCase('tr').includes(qq) || String(m.uid) === qq)).map((m) => ({ ...m, reported: reps.has(`${m.channel}:${m.id}`) })).filter((m) => !onlyRep || m.reported).sort((a, b) => b.ts - a.ts);
    const items = []; for (const m of all.slice((page - 1) * size, page * size)) { const real = !m.sim && !m.sys && m.uid > 0; const cr: any = real ? await crestOf(store, m.uid).catch(() => null) : null; const nm = real ? await dnames.name(m.uid, m.name).catch(() => m.name) : m.name; items.push({ ...m, name: nm, team: nm, crest: cr, aiLogo: m.sim && m.logo ? String(m.logo).replace(/[^a-z0-9_]/gi, '') : '', status: m.reported ? 'reported' : m.sys ? 'system' : m.sim ? 'auto' : 'live', who: m.sys ? 'Sistem Moderatörü' : m.sim ? `Otomatik karakter #${Math.abs(m.uid)}${m.conv ? ' • ' + m.conv : ''}` : `Kullanıcı #${m.uid}` }); }
    r.json({ ok: true, total: all.length, page, size, items });
  });
  app.get('/admin/chat/cfg', admin, async (_q, r) => r.json({ cfg: await cgate.cfg(), mutes: await cgate.mutes() }));
  app.put('/admin/chat/cfg', admin, async (q, r) => { const o = await cgate.setCfg(q.body || {}, 'console'); r.status(o.ok ? 200 : 400).json(o); });
  app.post('/admin/chat/mute', admin, async (q, r) => { const uid = Number(q.body?.uid); const reason = String(q.body?.reason || ''); if (!Number.isInteger(uid) || reason.trim().length < 3) return r.status(400).json({ error: 'invalid' }); const min = Number(q.body?.minutes); await cgate.setMute(uid, q.body?.unmute ? null : (Number.isFinite(min) && min > 0 ? Date.now() + min * 60000 : 0), reason, 'console'); r.json({ ok: true }); });
  registerSocial(app, socialSvc, auth, admin);
  const liveUse = new LiveUse(cfg.now || Date.now); socialSvc.onPing = (u, b) => liveUse.ping(u, b); liveUse.onUnknown = (code, uid) => adminAuth.audit({ method: 'GAME', path: 'live.unknown_page', admin: 'sistem', target: code, after: { code, uid }, reason: 'Canlı takipte adı tanımlı olmayan sayfa kodu', status: 200 });
  const roles = new Roles(store, cfg.now || Date.now, cfg.founderIds || [], (e) => adminAuth.audit(e), async (uid, key, role, text) => { await (pushRef as any)?.notify(uid, key, { tpl: 'roleChange', go: '', params: { name: role === 'none' || role === 'suspended' ? text : `Yeni görevin: ${text}` }, ack: true }).catch(() => undefined); }, (uid) => { io.to(`u:${uid}`).emit('role:changed', { at: Date.now() }); });
  registerRoles(app, roles, auth, admin);
  const caseAp = {
    warn: async (uid: number) => { await store.kvUpdate(`soc:warn:${uid}`, (c: number | undefined) => (c || 0) + 1); },
    mute: async (uid: number, until: number | null) => { await store.kvPut(`soc:mute:${uid}`, until === null ? Number.MAX_SAFE_INTEGER : until); },
    ban: async (uid: number, until: number | null, info: { reason: string; by: string; caseNo: string; category: string }) => { if (!opsRef) throw new Error('ops_unavailable'); await opsRef.setBan(uid, true, { minutes: until === null ? 0 : Math.max(1, Math.ceil((until - (cfg.now || Date.now)()) / 60000)), reason: info.reason, by: info.by, caseNo: info.caseNo, category: info.category }); },
    unban: async (uid: number) => { await opsRef?.setBan(uid, false); },
    notify: async (uid: number, key: string, tpl: 'penaltyReq' | 'penaltyDecision' | 'sanction', text: string, ack?: boolean) => { await (pushRef as any)?.notify(uid, key, { tpl, go: tpl === 'penaltyReq' ? 'staffTeam' : 'staffTeam', params: { name: text }, ack }).catch(() => undefined); },
    kick: (uid: number) => kick(uid),
  };
  socialSvc.appliers = caseAp as any; socialSvc.roleOf = async (u) => roles.roleOf(u); socialSvc.onEvent = (e) => { void adminFeed.push(e.type, e.text, 'reports', e.meta); };
  casesRef = new Cases(store, roles, caseAp, cfg.now || Date.now, (e) => adminAuth.audit(e)); registerCases(app, casesRef, auth, authB, admin); const promoRef = new Promo(store, cfg.now || Date.now);
  const gifts = new Gifts(store, cfg.now || Date.now, { levelOf: (u) => levelOf(store, u), linked: async () => new Set((await store.kvList('oidl:')).filter((x) => Array.isArray(x.value) && x.value.length).map((x) => Number(String(x.key).split(':')[1]))), clanMembers: async (id) => { const c = await clans.getPublic(id); return c ? Object.keys(c.members || {}).map(Number) : null; }, push: (u, k, n) => { void (pushRef as any)?.notify(u, k, { tpl: 'gift', go: 'giftCode', params: { name: n } }).catch(() => undefined); }, audit: (e) => adminAuth.audit(e) }); registerGifts(app, gifts, auth, admin); { const tm = setInterval(() => { void gifts.tick().catch(() => undefined); }, 60_000); (tm as any).unref?.(); }
  registerPromo(app, promoRef, store, roles, (u) => clans.clanOf(u), auth, admin, (e) => adminAuth.audit(e)); if (socialSvc) (socialSvc as any).enforceCases = !cfg.legacyDirectBan;
  const fbSvc = new FeedbackService(store, cfg.now || Date.now, { notify: async (u, key, tpl, text) => { await (pushRef as any)?.notify(u, key, { tpl, go: 'feedback', params: { name: text, open: String(key.split(':')[1] || '') } }).catch(() => undefined); }, audit: (e) => adminAuth.audit(e), who: async (u) => { const x = await store.byId(u); if (!x) return undefined; const c = await store.clubOf(u).catch(() => undefined); return { id: x.id, username: x.username, club: (c as any)?.name }; } });
  { const sub0 = fbSvc.submit.bind(fbSvc); fbSvc.submit = async (u: number, b: any) => { const r: any = await sub0(u, b); if (r && !r.error) void adminFeed.push('feedback', `Yeni ${String(b?.type || b?.kind || 'geri bildirim')} kaydı (#${u})`, 'feedback', { id: r.id }); return r; }; }
  registerFeedback(app, fbSvc, auth, admin); // 62/64 + 88
  const flags = new FlagService(store, process.env, cfg.now || Date.now); // 56/68: merkezi bayraklar (kiralama, canlı skor, VAR…)
  // 05/06: kalıcı sunucu zamanı — istemci saatine güvenilmez; ayarlar admin panelinden
  const clockCfgNow = async () => S.clockCfg((await store.kvGet('clock:cfg')) || {});
  const purchases = new PurchaseService(store, process.env, cfg.now || Date.now, cfg.playVerifier ? async (sku, token, u) => { const v = await cfg.playVerifier!.verify(sku, token); if (v.state === 'purchased' && v.valid && (await verdictIssue(v, Number(u), sku, (x) => tacc.active2(x)))) return { valid: false, state: 'purchased' }; return { valid: v.valid, state: v.state === 'purchased' ? 'purchased' : v.state === 'pending' ? 'pending' : 'cancelled', orderId: v.orderId }; } : undefined); /* V4.3.248: doğrulayıcı nesneydi, işlev gibi çağrılıyordu */
  app.get('/api/purchases/skus', async (_q, r) => r.json({ skus: Object.keys(SKUS), enabled: (await flags.all()).playBilling, note: 'Fiyat Play Console / Billing ProductDetails üzerinden gelir.' }));
  app.post('/api/purchases/redeem', auth, async (q, r) => { if (!(await flags.all()).playBilling && (process.env.PLAY_TEST_MODE !== '1' || process.env.NODE_ENV === 'production')) return r.status(503).json({ ok: false, err: 'billing_disabled' }); const o = await purchases.redeem((q as any).user.id, String(q.body?.sku || ''), String(q.body?.token || '')); if (o.err === 'invalid') void ops.sec({ uid: (q as any).user.id, kind: 'fake_purchase', op: 'Google Play satın alma (eski uç)', product: String(q.body?.sku || '').slice(0, 60), dk: String(q.body?.token || '').slice(-24), src: 'Google Play', reason: 'Google Play bu ödeme kaydını doğrulamadı', risk: 'high', result: 'blocked', play: 'Geçersiz', token: maskToken(String(q.body?.token || '')) }).catch(() => undefined); r.status(o.ok ? 200 : o.err === 'not_configured' || o.err === 'retry' ? 503 : 400).json(o); });
  app.get('/api/purchases/balance', auth, async (q, r) => r.json(await purchases.balance((q as any).user.id)));
  app.get('/api/purchases/restore', auth, async (q, r) => r.json({ purchases: (await purchases.restore((q as any).user.id)).map((p) => ({ sku: p.sku, state: p.state, test: p.test })) }));
  const central = new CentralLedger(store, cfg.now || Date.now);
  const risk = new RiskEngine(store, central, cfg.now || Date.now);
  const tw = new TransferWindows(store, cfg.now || Date.now);
  const gm = new GlobalMarket(store, cfg.now || Date.now, Math.random, async () => !!(await flags.all()).globalMarket, central);
  // V4.0.3: transfer dönemleri (online/klan; sunucu saati). İstemci yalnız görüntüler; işlem anında sunucu yeniden kontrol eder.
  const ct = new ClanTransfer(store, cfg.now || Date.now, clans);
  const vd = new VerbalDeals(store, cfg.now || Date.now);
  const td = new TransferDeals(store, cfg.now || Date.now, tw, new RoutedWallet(new UserWallet(gm), ct)); td.verifiedListingsOnly = true;
  // V4.0.3 — çevrimiçi işlemler (teklif/açık artırma/ön anlaşma/kiralık/takas). Para ve sahiplik yalnız sunucuda; istemci tutar iddia edemez.
  const tdOn = async () => !!(await flags.all()).globalMarket;
  /** İşlem sahibi: kullanıcı ya da (body.as==='clan') kullanıcının klanı — klan adına işlem yetkisi (lider/atanmış görevli) her istekte sunucuda denetlenir. Klan içeren işlemde klan VE çevrimiçi dönem birlikte açık olmalı. */
  const tdR = (fn: (q: any, uid: string, P: string, sc: 'online' | 'clan') => Promise<any>, opts: { write?: boolean } = {}) => async (q: any, r: any) => {
    if (!(await tdOn())) return r.status(403).json({ ok: false, err: 'disabled' }); const uid = String(q.user.id); const asClan = q.body?.as === 'clan'; let P = uKey(uid);
    if (asClan) { const cl = await clans.clanOf(Number(uid)); if (!cl) return r.status(400).json({ ok: false, err: 'no_clan' }); if (!(await ct.canAct(cl.id, Number(uid)))) return r.status(403).json({ ok: false, err: 'unauthorized' }); P = cKey(cl.id); }
    if ((asClan || q.body?.peerClan) && opts.write !== false) { if (!(await tw.gate('online')).ok) return r.status(400).json({ ok: false, err: 'window_closed' }); if (!(await tw.gate('clan')).ok) return r.status(400).json({ ok: false, err: 'window_closed' }); }
    const o = await fn(q, uid, P, asClan || q.body?.peerClan ? 'clan' : 'online'); r.status(o && o.ok === false ? 400 : 200).json(o);
  };
  const B = (q: any) => q.body || {};
  const tdUsers = async (party: string): Promise<number[]> => { if (!party.startsWith('c:')) return [Number(party.slice(2))]; const id = Number(party.slice(2)); const c: any = await store.kvGet(`clan:${id}`); if (!c) return []; return [...new Set([c.leaderId, ...((await ct.cfg(id)).agents)])]; };
  const TD_TXT: Record<string, string> = { open: 'yeni işlem', countered: 'karşı teklif geldi', completed: 'tamamlandı', rejected: 'reddedildi', expired: 'süresi doldu', ended: 'sona erdi', accepted: 'kabul edildi', failed: 'başarısız oldu', needs_reconfirm: 'yeniden onay gerekiyor', returned: 'kiralık oyuncu döndü', withdrawn: 'geri çekildi' };
  td.onEvent = (d, prev) => { void (async () => { const txt = TD_TXT[d.status]; if (!txt || !push) return; const name = `${d.snap?.name || (await td.asset(d.assetId))?.snap.name || 'Futbolcu'} — ${txt}`; const toParty = d.status === 'open' || d.status === 'countered' ? (d.status === 'countered' ? [d.counter] : [d.kind === 'offer' || d.kind === 'preagree' || d.kind === 'swap' || d.kind === 'loan' ? (d.initiator === d.owner ? d.counter : d.owner) : d.owner]) : [d.owner, d.counter]; if (prev === undefined && d.kind === 'auction') return; for (const p of new Set(toParty)) for (const u of await tdUsers(p)) await (push as any).notify(String(u), `td:${d.id}:${d.status}`, { tpl: 'transfer', go: d.scope === 'clan' ? 'clan' : 'gmarket', params: { name } }).catch(() => undefined); })(); };
  const talerts = new TransferAlerts({ store, now: cfg.now || Date.now, win: tw, push: () => pushRef as any, enabled: async () => !!(await flags.all()).globalMarket,
    recipients: async (sc) => { if (sc === 'online') return (await store.listUsers()).filter((u) => !u.guest && !u.banned).map((u) => u.id); const ids = new Set<number>(); for (const c of await clans.listClans()) { ids.add(c.leaderId); for (const a of (await ct.cfg(c.id)).agents) ids.add(a); } return [...ids]; },
    pending: async (sc, uid) => { const parties = sc === 'online' ? [uKey(String(uid))] : [cKey(Number((await clans.clanOf(uid))?.id || 0))]; return (await td.all()).filter((d) => ['open', 'countered'].includes(d.status) && (parties.includes(d.counter) || parties.includes(d.owner)) && !parties.includes(d.initiator)).length; } });
  const closeL = async (d: any, buyer: string, price: number) => !d.listingId || (await gm.externalSale(d.listingId, buyer, price)).ok;
  const peerOf = (q: any, id: any) => (B(q).peerClan ? cKey(Number(id)) : uKey(String(id || '')));
  app.get('/api/td/mine', auth, async (q, r) => { if (!(await tdOn())) return r.json({ enabled: false, deals: [] }); const uid = String((q as any).user.id); const deals = await td.dealsOf(uKey(uid));
    /* V4.3.237: gelen açık teklifte teklif veren takımın adı + arması (yalnız futbolcunun sahibine) */
    const out = await Promise.all(deals.map(async (d) => { if (d.kind !== 'offer' || d.owner !== uKey(uid) || !['open', 'countered'].includes(d.status) || !d.counter.startsWith('u:')) return d; const b = Number(d.counter.slice(2)); return { ...d, from: { name: await dnames.name(b).catch(() => ''), cr: await crestOf(store, b).catch(() => null) } }; }));
    r.json({ enabled: true, deals: out, squad: await td.squadOf(uKey(uid)) }); });
  app.get('/api/td/history', auth, async (q, r) => r.json({ items: await td.history({ party: q.query.mine ? uKey(String((q as any).user.id)) : undefined, scope: 'online', limit: 100 }), top: await td.topTransfers({ scope: 'online', limit: 10 }) }));
  app.post('/api/td/offer', auth, tdR(async (q, uid, P, sc) => { const l = await gm.listing(String(B(q).listingId || '')); if (!l || l.system || l.kind === 'auction' || l.status !== 'active' || l.expiresAt <= (cfg.now || Date.now)()) return { ok: false, err: 'not_found' }; if (l.sellerId === uid && P === uKey(uid)) return { ok: false, err: 'own_asset' }; return td.placeOffer(sc, P, uid, { listingId: l.id, assetId: l.assetId, sellerParty: uKey(l.sellerId), snap: l.snap as any, listPrice: l.price, price: Number(B(q).price) }); })); // satıcı kimliği istemciye gitmez: ilandan sunucu çözer
  app.post('/api/td/offer/respond', auth, tdR(async (q, uid, P, sc) => { if (P.startsWith('c:') && B(q).action === 'accept') { const d = await td.deal(String(B(q).id || '')); const cid = Number(P.slice(2)); if (d && (await ct.canAct(cid, Number(uid))) === 'agent' && d.price > (await ct.cfg(cid)).approvalAbove) return { ok: false, err: 'unauthorized' }; } return td.respondOffer(P, uid, String(B(q).id || ''), B(q).action, B(q).counter != null ? Number(B(q).counter) : undefined, { closeListing: closeL }); }));
  app.post('/api/td/offer/counter', auth, tdR(async (q, uid, P, sc) => td.answerCounter(P, uid, String(B(q).id || ''), !!B(q).accept, { closeListing: closeL })));
  app.post('/api/td/withdraw', auth, tdR(async (q, uid, P, sc) => td.withdraw(P, String(B(q).id || ''))));
  app.post('/api/td/auction', auth, tdR(async (q, uid, P, sc) => td.createAuction(sc, P, uid, { assetId: String(B(q).assetId || ''), snap: B(q).snap, source: B(q).source, startPrice: Number(B(q).startPrice), endAt: Number(B(q).endAt), sellOnPct: B(q).sellOnPct != null ? Number(B(q).sellOnPct) : undefined })));
  app.post('/api/td/auction/bid', auth, tdR(async (q, uid, P, sc) => td.bid(sc, P, uid, String(B(q).id || ''), Number(B(q).amount))));
  app.post('/api/td/pre', auth, tdR(async (q, uid, P, sc) => td.preAgree(sc, P, uid, { assetId: String(B(q).assetId || ''), owner: peerOf(q, B(q).ownerId), snap: B(q).snap, price: Number(B(q).price), validDays: B(q).validDays, sellOnPct: B(q).sellOnPct, salary: B(q).salary, seasons: B(q).seasons })));
  app.post('/api/td/pre/confirm', auth, tdR(async (q, uid, P, sc) => td.confirmPre(P, uid, String(B(q).id || ''), !!B(q).accept)));
  app.post('/api/td/pre/amend', auth, tdR(async (q, uid, P, sc) => td.amendPre(P, uid, String(B(q).id || ''), { price: B(q).price, salary: B(q).salary, seasons: B(q).seasons })));
  app.post('/api/td/loan', auth, tdR(async (q, uid, P, sc) => td.proposeLoan(sc, P, uid, { assetId: String(B(q).assetId || ''), snap: B(q).snap, borrower: peerOf(q, B(q).borrowerId), fee: Number(B(q).fee), wagePct: Number(B(q).wagePct), weeks: Number(B(q).weeks), optionPrice: B(q).optionPrice != null ? Number(B(q).optionPrice) : undefined })));
  app.post('/api/td/loan/answer', auth, tdR(async (q, uid, P, sc) => td.answerLoan(P, uid, String(B(q).id || ''), !!B(q).accept)));
  app.post('/api/td/loan/option', auth, tdR(async (q, uid, P, sc) => td.exerciseOption(P, uid, String(B(q).id || ''))));
  app.post('/api/td/swap', auth, tdR(async (q, uid, P, sc) => td.proposeSwap(sc, P, uid, { assetA: String(B(q).assetA || ''), snapA: B(q).snapA, b: peerOf(q, B(q).partnerId), assetB: String(B(q).assetB || ''), snapB: B(q).snapB, cash: B(q).cash != null ? Number(B(q).cash) : 0 })));
  app.post('/api/td/swap/answer', auth, tdR(async (q, uid, P, sc) => td.confirmSwap(P, uid, String(B(q).id || ''), !!B(q).accept)));
  // yönetici: işlemler, şüpheli kayıtlar, günlük, işaretleme (gerekçe zorunlu; /admin/transfer RBAC kuralı kapsar, denetim otomatik)
  // klan transfer merkezi (Klan Merkezi sekmeleri): bütçe, görevliler, onaylar, günlük, kadro
  const myClan = async (q: any, r: any) => { const cl = await clans.clanOf(Number(q.user.id)); if (!cl) { r.status(400).json({ ok: false, err: 'no_clan' }); return null; } return cl; };
  app.get('/api/ct/overview', auth, async (q, r) => { const cl = await myClan(q, r); if (!cl) return; const uid = Number((q as any).user.id); r.json({ ok: true, clanId: cl.id, ...(await ct.overview(cl.id, uid)), squad: await td.squadOf(cKey(cl.id)), deals: await td.dealsOf(cKey(cl.id)), logs: (await ct.canAct(cl.id, uid)) ? await ct.logs(cl.id, 50) : [], history: await td.history({ party: cKey(cl.id), limit: 50 }) }); });
  app.post('/api/ct/agents', auth, async (q, r) => { const cl = await myClan(q, r); if (!cl) return; const o = await ct.setAgents(cl.id, Number((q as any).user.id), Array.isArray(q.body?.agents) ? q.body.agents : []); r.status(o.ok ? 200 : 400).json(o); });
  app.post('/api/ct/limit', auth, async (q, r) => { const cl = await myClan(q, r); if (!cl) return; const o = await ct.setApprovalLimit(cl.id, Number((q as any).user.id), Number(q.body?.amount)); r.status(o.ok ? 200 : 400).json(o); });
  app.post('/api/ct/fund', auth, async (q, r) => { const cl = await myClan(q, r); if (!cl) return; const o = await ct.fund(cl.id, Number((q as any).user.id), Number(q.body?.amount), String(q.body?.opKey || '')); r.status(o.ok ? 200 : 400).json(o); });
  app.post('/api/ct/defund', auth, async (q, r) => { const cl = await myClan(q, r); if (!cl) return; const o = await ct.defund(cl.id, Number((q as any).user.id), Number(q.body?.amount), String(q.body?.opKey || '')); r.status(o.ok ? 200 : 400).json(o); });
  app.post('/api/ct/approval', auth, async (q, r) => { const cl = await myClan(q, r); if (!cl) return; const o = await ct.requestApproval(cl.id, Number((q as any).user.id), Number(q.body?.amount)); r.status(o.ok ? 200 : 400).json(o); });
  app.post('/api/ct/approval/decide', auth, async (q, r) => { const cl = await myClan(q, r); if (!cl) return; const o = await ct.decide(cl.id, Number((q as any).user.id), String(q.body?.id || ''), !!q.body?.accept); r.status(o.ok ? 200 : 400).json(o); });
  app.get('/admin/transfer/clan/:id', admin, async (q, r) => { const id = Number(q.params.id); r.json({ cfg: await ct.cfg(id), approvals: await ct.approvals(id), logs: await ct.logs(id, 200), squad: await td.squadOf(cKey(id)) }); });

  // ---- V4.0.7 Aşama 20-22: sözlü ön anlaşma + risk + takip listesi (sunucu otoritesi) ----
  const vdSt = async () => { const s = await tw.status('online'); return { open: !!(s as any).open, periodId: String((s as any).periodId ?? (s as any).idx ?? 'p'), closeAt: (s as any).closeAt }; };
  const VdOffer = z.object({ fee: z.number().min(0).max(1e10), salary: z.number().min(0).max(1e9), seasons: z.number().int().min(1).max(6), signing: z.number().min(0).max(1e10).default(0) });
  const vdUid = (q: any) => Number((q as any).user.id);
  const vdOut = (d: any, uid: number) => ({ ...d, rivals: d.rivals.map((r: any) => ({ id: r.id, club: r.club, status: r.status, at: r.at, own: r.uid === uid })), rivalPeak: undefined }); // rakip sözleşme değerleri gizli: yalnız kulüp adı/durum
  app.get('/api/vd/cfg', auth, async (_q, r) => { const c = await vd.cfg(); r.json({ cfg: { enabled: c.enabled, adsEnabled: c.adsEnabled, rivalStep: c.rivalStep, adStep: c.adStep, floor: c.floor, cap: c.cap, evalWindowMin: c.evalWindowMin, maxActive: c.maxActive, startMin: c.startMin, startMax: c.startMax }, window: await vdSt() }); });
  app.get('/api/vd/mine', auth, async (q, r) => { await vd.sweep(); const w = await vdSt(); if (w.open) await vd.onWindowOpen(w.periodId); const f = String(q.query.f || 'all') as any; const uid = vdUid(q); r.json({ rows: (await vd.list(uid, f)).map((x) => ({ ...x, deal: x.deal ? vdOut(x.deal, uid) : undefined })), unread: await vd.unread(uid), window: w }); });
  app.get('/api/vd/events', auth, async (q, r) => r.json({ events: (await vd.events(vdUid(q))).slice(0, 100), unread: await vd.unread(vdUid(q)) }));
  app.post('/api/vd/events/:id/read', auth, async (q, r) => r.json({ ok: await vd.markRead(vdUid(q), String(q.params.id)) }));
  app.get('/api/vd/deal/:id', auth, async (q, r) => { await vd.sweep(); const d = await vd.deal(String(q.params.id)); if (!d || d.uid !== vdUid(q)) return r.status(404).json({ error: 'not_found' }); r.json({ deal: vdOut(d, d.uid), window: await vdSt(), cfg: await vd.cfg() }); });
  app.post('/api/vd/open', auth, async (q, r) => { const b = z.object({ playerId: z.string().min(1).max(60), playerName: z.string().max(80).optional(), fromClub: z.string().max(80), offer: VdOffer, gameClosed: z.boolean().optional() }).safeParse(q.body); if (!b.success) return r.status(400).json({ error: 'bad_input' }); const w = await vdSt(); const o = await vd.open(vdUid(q), { ...b.data, periodId: w.periodId, windowOpen: w.open && !b.data.gameClosed } /* oyun içi takvimde dönem kapalıysa sözlü anlaşma açılabilir */); r.status(o.ok ? 200 : 400).json(o.ok ? { ok: true, deal: vdOut(o.deal, vdUid(q)) } : { ok: false, error: (o as any).err, err: (o as any).err }); });
  app.put('/api/vd/deal/:id/offer', auth, async (q, r) => { const b = VdOffer.safeParse(q.body?.offer); if (!b.success) return r.status(400).json({ error: 'bad_input' }); const o = await vd.updateOffer(vdUid(q), String(q.params.id), b.data); r.status(o.ok ? 200 : 400).json(o.ok ? { ok: true, deal: vdOut(o.deal, vdUid(q)) } : { ok: false, error: (o as any).err, err: (o as any).err }); });
  app.post('/api/vd/deal/:id/withdraw', auth, async (q, r) => { const o = await vd.withdraw(vdUid(q), String(q.params.id)); r.status(o.ok ? 200 : 400).json(o.ok ? o : { ok: false, error: (o as any).err, err: (o as any).err }); });
  app.post('/api/vd/deal/:id/rival', auth, async (q, r) => { const b = z.object({ club: z.string().min(1).max(80), offer: VdOffer }).safeParse(q.body); if (!b.success) return r.status(400).json({ error: 'bad_input' }); const o = await vd.rivalOffer(vdUid(q), b.data.club, String(q.params.id), b.data.offer); r.status(o.ok ? 200 : 400).json(o.ok ? { ok: true, counted: o.counted } : { ok: false, error: (o as any).err, err: (o as any).err }); });
  app.post('/api/vd/deal/:id/rival/withdraw', auth, async (q, r) => { const o = await vd.rivalWithdraw(vdUid(q), String(q.params.id)); r.status(o.ok ? 200 : 400).json(o.ok ? o : { ok: false, error: (o as any).err, err: (o as any).err }); });
  app.post('/api/vd/deal/:id/ad/start', auth, async (q, r) => { const o = await vd.adStart(vdUid(q), String(q.params.id)); r.status(o.ok ? 200 : 400).json(o.ok ? o : { ok: false, error: (o as any).err, err: (o as any).err }); });
  // Kesinleştirme: yerel oyunda para/kadro işlemi istemcide yapılır (oyun ilerlemesi istemci-yerel); sunucu dönem kapısını, durumu ve tek-sefer tamamlanmayı doğrular, diğer geçersiz anlaşmaları kapatır.
  app.post('/api/vd/deal/:id/finalize', auth, async (q, r) => { const w = await vdSt(); const o = await vd.finalize(vdUid(q), String(q.params.id), w.open, async () => ({ ok: true as const })); r.status(o.ok ? 200 : 400).json(o.ok ? { ok: true, deal: vdOut(o.deal, vdUid(q)) } : { ok: false, error: (o as any).err, err: (o as any).err }); });
  app.post('/api/vd/watch', auth, async (q, r) => { const b = z.object({ playerId: z.string().min(1).max(60), on: z.boolean() }).safeParse(q.body); if (!b.success) return r.status(400).json({ error: 'bad_input' }); r.json({ ok: true, watch: await vd.watch(vdUid(q), b.data.playerId, b.data.on) }); });
  app.get('/admin/vd/cfg', admin, async (_q, r) => r.json({ cfg: await vd.cfg(), history: ((await store.kvGet('vd:cfg:hist')) as any[]) || [] }));
  app.put('/admin/vd/cfg', admin, async (q, r) => { const o = await vd.setCfg(q.body?.cfg || {}, who(q), String(q.body?.reason || '')); r.status(o.ok ? 200 : 400).json(o.ok ? o : { ok: false, error: (o as any).err, err: (o as any).err }); });
  app.get('/admin/vd/deals', admin, async (_q, r) => r.json({ deals: (await store.kvList('vd:deal:')).map((x) => x.value).slice(0, 500) }));
  vd.onEvent = (e) => { void (pushRef as any)?.notify(String(e.uid), `vd:${e.id}`, { tpl: 'transfer', go: 'vdDeal', params: { name: e.text, deal: e.dealId, p: e.playerId, e: e.id } })?.catch?.(() => undefined); };
  { const tm = setInterval(() => { void vd.sweep().catch(() => undefined); }, 30_000); (tm as any).unref?.(); } // süresi dolan değerlendirmeler oturum gerekmeden karara bağlanır
  app.get('/admin/transfer/deals', admin, async (q, r) => { await td.sweep(); const kind = q.query.kind as any, status = q.query.status as any; r.json({ deals: (await td.all()).filter((d) => (!kind || d.kind === kind) && (!status || d.status === status)).sort((a, b) => b.createdAt - a.createdAt).slice(0, 300) }); });
  app.get('/admin/transfer/suspicious', admin, async (_q, r) => r.json({ items: await td.suspicious(200) }));
  app.get('/admin/transfer/tx', admin, async (q, r) => r.json({ items: await td.txs({ party: q.query.party ? String(q.query.party) : undefined, limit: 200 }) }));
  app.post('/admin/transfer/flag', admin, async (q, r) => { const ok = await td.flagHist(String(q.body?.dealId || ''), String((q as any).admin?.id || 'admin'), String(q.body?.reason || '')); r.status(ok ? 200 : 400).json({ ok }); });
  // V4.0.4.1 — gerçek futbol favori takım canlı skoru. Üretimde bayrak/yapılandırma KAPALI; test merkezi yalnız yetkili test hesaplarına görünür.
  const lf = new LiveFootball(store, cfg.now || Date.now, (cfg as any).lfFetcher, (id) => process.env[`LF_SECRET_${id.replace(/[^A-Za-z0-9]/g, '_')}`]); const lm = new LiveMatches(lf, store, cfg.now || Date.now);
  const lfOn = async () => !!(await flags.all()).liveScore;
  void lf.seed('system').then(() => lf.importProviders(undefined, { apply: true, actor: 'system' })).catch(() => undefined);
  app.get('/api/lf/catalog', auth, async (q, r) => r.json({ teams: await lf.catalog({ q: q.query.q as string, country: q.query.country as string, league: q.query.league as string }) }));
  app.get('/api/lf/me', auth, async (q, r) => { const uid = Number((q as any).user.id); const pref = await lm.pref(uid); const t = pref.teamId ? await lf.team(pref.teamId) : undefined; r.json({ pref, team: t ? { ...lf.pubTeam(t), selectable: lf.isSelectable(t), unavailable: !lf.isSelectable(t) ? (t.status === 'arsiv' ? 'archived' : 'selection_closed') : undefined } : null }); });
  app.put('/api/lf/pref', auth, async (q, r) => { const o = await lm.setPref(Number((q as any).user.id), q.body || {}); r.status(o.ok ? 200 : 400).json(o); });
  app.post('/api/lf/hide', auth, async (q, r) => r.json({ ok: true, pref: await lm.hideMatch(Number((q as any).user.id), String(q.body?.matchId || '').slice(0, 80), q.body?.on !== false) }));
  app.get('/api/lf/live', auth, async (q, r) => { const uid = Number((q as any).user.id); r.set('Cache-Control', 'no-store'); const v = await lm.publicView(uid); r.json({ ...v, enabled: v.enabled && (await lfOn()) || !!v.test }); });
  lm.emit = (teamId, ev, v) => { void (async () => { try { if (v.test || !(await lfOn()) || !(await lf.cfg()).enabled || !pushRef) return; const t = await lf.team(teamId); if (!t) return; const kind = ev.kind === 'goal' ? 'goal' : ev.kind === 'start' ? 'start' : ev.kind === 'ht' ? 'ht' : ev.kind === 'ft' ? 'ft' : ''; if (!kind) return; const sc = `${ev.score[0]} – ${ev.score[1]}`;
    const txt: Record<string, [string, string]> = { goal: [`${t.publicName}: gol! ${sc}`, `${t.publicName}: goal! ${sc}`], start: [`${t.publicName} maçı başladı`, `${t.publicName} match has started`], ht: [`Devre arası ${sc}`, `Half-time ${sc}`], ft: [`Maç sonucu ${sc}`, `Full-time ${sc}`] };
    for (const r of await store.kvList('lf:pref:')) { const uid = Number(r.key.split(':').pop()); const p = r.value as any; if (p.teamId !== teamId || !p.notif?.[kind]) continue; await (pushRef as any).notify(uid, `lf:${v.match.providerMatchId}:${ev.id}`, { tpl: 'liveMatch', go: 'liveScore', params: { tr: txt[kind][0], en: txt[kind][1] } }).catch(() => undefined); } } catch { /* bildirim hatası skoru bozmaz */ } })(); };
  const LFA = (h: (q: any) => Promise<any>) => async (q: any, r: any) => { try { const o = await h(q); r.status(o && o.ok === false ? 400 : 200).json(o); } catch (e: any) { r.status(500).json({ ok: false, err: 'internal' }); } };
  const who = (q: any) => String(q.admin?.name || 'admin');
  // ---- V4.0.5 profil özelleştirme ücretleri (fiyat sunucuda otoriter; ücretler admin panelinden)
  const pcfg = new ProfileCfg(store, cfg.now || Date.now); const cnames = new ClubNames(store, cfg.now || Date.now); cnames.audit = (e) => adminAuth.audit(e); pcfg.names = cnames; void cnames.backfill().catch(() => undefined);
  /** V4.3.259: takım kurulurken oturum henüz yoksa da ad denetlenir (yalnız uygun/dolu bilgisi; sahibi söylenmez). */
  app.post('/api/clubname/precheck', rateLimit({ windowMs: 60_000, limit: 60, standardHeaders: true, legacyHeaders: false }), async (q, r) => r.json(await cnames.check(0, q.body?.value)));
  app.post('/api/clubname/check', auth, async (q, r) => { const u = (q as any).user; const c = await cnames.check(u.id, q.body?.value); r.json(c); });
  app.get('/api/profile/prices', async (_q, r) => { r.setHeader('Cache-Control', 'no-store'); r.json({ ok: true, prices: await pcfg.prices() }); });
  app.post('/api/profile/check', auth, async (q, r) => { const u = (q as any).user; const k = q.body?.kind === 'clubName' ? 'clubName' : 'managerName'; const c = await pcfg.checkName(u.id, k, q.body?.value); r.status(c.ok ? 200 : 400).json(c); });
  app.get('/api/profile/history', auth, async (q, r) => { const u = (q as any).user; r.json({ ok: true, items: await pcfg.history(u.id) }); });
  app.post('/api/profile/change', auth, async (q, r) => { const u = (q as any).user; const b = q.body || {}; const o = await pcfg.change(u.id, { kind: b.kind, to: String(b.to ?? ''), from: b.from === undefined ? undefined : String(b.from), opId: String(b.opId || ''), priceVersion: Number(b.priceVersion), first: !!b.first, balBefore: typeof b.balBefore === 'number' ? b.balBefore : undefined, source: 'app' }); r.status(o.ok ? 200 : o.err === 'price_changed' ? 409 : 400).json(o); });
  app.get('/admin/profile/prices', admin, async (_q, r) => r.json({ ok: true, prices: await pcfg.prices(), audit: await pcfg.audit(50) }));
  app.put('/admin/profile/prices', admin, LFA(async (q) => pcfg.setPrices(q.body || {}, who(q), String(q.body?.reason || ''))));
  app.get('/admin/profile/log', admin, async (_q, r) => r.json({ ok: true, items: await pcfg.log(200) }));
  app.get('/admin/lf/overview', admin, LFA(async () => { const teams = await lf.teams(); const srcs = await lf.sources(); const c = await lf.cfg(); const live = (await store.kvList('lf:view:')).map((x) => x.value as any).filter((v) => ['live', 'ht'].includes(v.match.status)); return { cfg: c, flag: await lfOn(), teams: teams.length, published: teams.filter((t) => t.status === 'yayinda').length, activeSources: srcs.filter((s) => s.enabled && !s.paused).length, liveMatches: live.length, badSources: (await store.kvList('lf:fail:')).length, lastOk: Math.max(0, ...live.map((v) => v.updatedAt)) }; }));
  app.put('/admin/lf/cfg', admin, LFA(async (q) => lf.setCfg({ enabled: q.body?.enabled, allowedHosts: q.body?.allowedHosts, testers: q.body?.testers } as any, who(q), String(q.body?.reason || ''))));
  app.get('/admin/lf/teams', admin, LFA(async (q) => { const n = String(q.query.q || '').toLowerCase(); const st = q.query.status; const sel = q.query.sel; const all = (await lf.teams()).filter((t) => (!st || t.status === st) && (!sel || (sel === 'open') === lf.isSelectable(t)) && (!q.query.country || t.country === q.query.country) && (!n || [t.realName, t.publicName, t.publicShort, ...t.alts].some((x) => x.toLowerCase().includes(n)))); const page = Math.max(1, Number(q.query.page) || 1), size = Math.min(100, Number(q.query.size) || 25); return { total: all.length, page, size, teams: all.slice((page - 1) * size, page * size).map((t) => ({ ...t, selectable: lf.isSelectable(t) })), ids: all.map((t) => t.id) }; }));
  // V4.0.6 — takım logosu (yönetimin yüklediği PNG/WebP/güvenli SVG; resmi kulüp logosu DEĞİL). Herkese açık okuma, değişmez kimlik → uzun önbellek.
  app.get('/api/lf/crest/:cid', async (q, r) => { const c = await lf.crestGet(String(q.params.cid)); if (!c) return r.status(404).end(); r.set({ 'Content-Type': c.mime, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'public, max-age=31536000, immutable', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox", 'Cross-Origin-Resource-Policy': 'cross-origin' }); r.send(c.buf); });
  app.put('/admin/lf/team/:id/crest', admin, LFA(async (q) => lf.crestPut(String(q.params.id), String(q.body?.mime || ''), String(q.body?.data || ''), who(q))));
  app.delete('/admin/lf/team/:id/crest', admin, LFA(async (q) => lf.crestDel(String(q.params.id), who(q))));
  app.post('/admin/lf/selection', admin, LFA(async (q) => lf.setSelection({ ids: Array.isArray(q.body?.ids) ? q.body.ids.map(String) : [], enabled: !!q.body?.enabled, reason: String(q.body?.reason || ''), preview: !!q.body?.preview }, who(q))));
  app.post('/admin/lf/team', admin, LFA(async (q) => lf.saveTeam(q.body || {}, who(q))));
  app.post('/admin/lf/team/:id/status', admin, LFA(async (q) => lf.setStatus(String(q.params.id), q.body?.status, who(q), String(q.body?.reason || ''))));
  app.get('/admin/lf/team/:id/check', admin, LFA(async (q) => lf.publishCheck(String(q.params.id))));
  app.post('/admin/lf/seed', admin, LFA(async (q) => ({ ok: true, ...(await lf.seed(who(q))) })));
  app.post('/admin/lf/csv', admin, LFA(async (q) => ({ ok: true, ...(await lf.importCsv(String(q.body?.csv || '').slice(0, 200_000), { apply: !!q.body?.apply, actor: who(q) })) })));
  app.post('/admin/lf/providers', admin, LFA(async (q) => { const arr = Array.isArray(q.body?.items) ? q.body.items.slice(0, 500) : null; if (!arr) return { ok: false, err: 'bad_input' }; const rows = arr.map((x: any) => [String(x.realName || ''), String(x.displayName || ''), String(x.shortName || ''), String(x.countryCode || ''), String(x.provider || ''), Number(x.providerTeamId), String(x.sourceUrl || '')]) as any; return { ok: true, ...(await lf.importProviders(rows, { apply: !!q.body?.apply, actor: who(q) })) }; }));
  app.get('/admin/lf/sources', admin, LFA(async () => ({ sources: await lf.sources() })));
  app.post('/admin/lf/source', admin, LFA(async (q) => lf.saveSource(q.body || {}, who(q))));
  app.post('/admin/lf/source/:id/test', admin, LFA(async (q) => ({ ok: true, result: await lf.testSource(String(q.params.id), q.body?.teamId, who(q)) })));
  app.post('/admin/lf/source/:id/publish', admin, LFA(async (q) => lf.publishSource(String(q.params.id), who(q))));
  app.post('/admin/lf/source/:id/stop', admin, LFA(async (q) => lf.stopSource(String(q.params.id), who(q), q.body?.on !== false)));
  app.post('/admin/lf/source/:id/rollback', admin, LFA(async (q) => lf.rollbackSource(String(q.params.id), Number(q.body?.version), who(q))));
  app.post('/admin/lf/source/:id/refresh', admin, LFA(async (q) => ({ ok: true, ...(await lm.refreshSource(String(q.params.id), false)) })));
  app.get('/admin/lf/matches', admin, LFA(async () => ({ matches: (await store.kvList('lf:view:')).map((x) => x.value as any), rivals: await lm.rivalQueue() })));
  app.get('/admin/lf/audit', admin, LFA(async () => ({ items: await lf.auditLog(200) })));
  app.get('/admin/lf/tests', admin, LFA(async () => ({ tests: await lm.testList() })));
  app.post('/admin/lf/tests', admin, LFA(async (q) => lm.testCreate(q.body || {}, who(q))));
  app.post('/admin/lf/tests-assign', admin, LFA(async (q) => lm.testAssign(Number(q.body?.uid), String(q.body?.teamId || ''), who(q))));
  app.post('/admin/lf/tests-restore', admin, LFA(async (q) => lm.testRestore(Number(q.body?.uid), who(q))));
  app.post('/admin/lf/tests/:id/:action', admin, LFA(async (q) => lm.testAction(String(q.params.id), String(q.params.action), who(q))));
  app.get('/api/transfer/status', auth, async (_q, r) => r.json(await tw.statusAll()));
  app.get('/admin/transfer/windows', admin, async (_q, r) => r.json(await tw.overview()));
  app.put('/admin/transfer/windows/:scope', admin, async (q, r) => { const sc = String(q.params.scope) as 'online' | 'clan'; if (sc !== 'online' && sc !== 'clan') return r.status(400).json({ ok: false, err: 'bad_scope' }); const b: any = q.body || {}; const who = String((q as any).admin?.name || 'admin'); const why = String(b.reason || '');
    const o = b.action === 'weekly' ? await tw.setWeekly(sc, { openDow: Number(b.openDow), closeDow: Number(b.closeDow) }, who, why) : b.action === 'extra' || b.action === 'block' ? await tw.plan(sc, b.action, { id: b.id, from: Number(b.from), to: Number(b.to) }, who, why) : b.action === 'remove' ? await tw.remove(sc, String(b.id || ''), who, why) : b.action === 'extend' ? await tw.extend(sc, Number(b.closeAt), who, why) : { ok: false as const, err: 'bad_action' }; r.status((o as any).ok ? 200 : 400).json(o); });
  const gmUser = (q: any) => (q as any).user.id as string;
  gm.audit = (e) => adminAuth.audit(e);
  { const sw = () => { void gm.sweep().catch(() => undefined); }; setInterval(sw, 60_000).unref?.(); } // süresi dolan ilanların kilidi otomatik açılsın
  gm.systemListings = true; gm.strictCards = true; // üretimde kart tutarlılık denetimi açık
  gm.levelOf = async (uid) => levelOf(store, Number(uid));
  gm.blockedWhy = async (a: string, b: string): Promise<string | null> => { const A = Number(a), B = Number(b); if (!A || !B || A === B) return null; const c = await gm.cfg(); const now = (cfg.now || Date.now)();
    const fr = await socialSvc?.list(A).then((x: any) => (x.friends || []).some((f: any) => Number(f.id) === B)).catch(() => false); if (fr) return 'friends';
    const ca = await clans.clanOf(A), cb = await clans.clanOf(B); if (ca && cb && ca.id === cb.id) return 'same_clan';
    const brk = (await store.kvGet(`gm:brk:${A < B ? A + '|' + B : B + '|' + A}`)) as { at: number } | undefined; if (brk && now - brk.at < c.relationBlockDays * 86400_000) return 'relation_block_days';
    const dev = await (opsRef as any)?.sameDevice(A).catch(() => [] as number[]) || []; return dev.includes(B) ? 'same_device' : null; /* bağlı (aynı cihaz) hesap; yalnız IP eşleşmesi engellemez */ };
  gm.blocked = async (a: string, b: string) => !!(await gm.blockedWhy!(a, b));
  app.get('/admin/gm/user-listings', admin, async (q, r) => { let v = String(q.query.user || '').trim(); let name = ''; const us = await store.listUsers(); const u = /^\d+$/.test(v) ? us.find((x: any) => String(x.id) === v) : us.find((x: any) => String(x.username || '').toLowerCase() === v.toLowerCase()); if (u) { v = String((u as any).id); name = String((u as any).username || ''); } r.json({ username: name, ...(await gm.adminListings(v)) }); }); /* hesap ID ya da kullanıcı adı */
  app.get('/admin/gm/why', admin, async (q, r) => { let v = String(q.query.viewer || '').trim(); if (v && !/^\d+$/.test(v)) { const u = (await store.listUsers()).find((x: any) => String(x.username || '').toLowerCase() === v.toLowerCase()); if (u) v = String(u.id); } r.json(await gm.explain(v, String(q.query.q || ''))); }); /* hesap ID ya da kullanıcı adı */
  app.get('/api/gm/browse', auth, async (q, r) => { if (!(await flags.all()).globalMarket) return r.json({ enabled: false, items: [], total: 0 }); const n = (v: any) => (v === undefined || v === '' ? undefined : Number(v)); const t = (v: any) => (v === undefined || v === '' ? undefined : String(v)); const x = q.query as any; const o: any = await gm.browse(gmUser(q), { name: t(x.name), pos: t(x.pos), minOvr: n(x.minOvr), maxOvr: n(x.maxOvr), minAge: n(x.minAge), maxAge: n(x.maxAge), minPot: n(x.minPot), maxPot: n(x.maxPot), country: t(x.country), gender: t(x.gender), minPrice: n(x.minPrice), maxPrice: n(x.maxPrice), minLevel: n(x.minLevel), maxLevel: n(x.maxLevel), stars: n(x.stars), skill: t(x.skill), kind: t(x.kind), maxLeftH: n(x.maxLeftH), tab: t(x.tab), sort: t(x.sort), page: n(x.page), size: n(x.size) }); r.json({ enabled: true, ...o }); });
  app.post('/api/gm/list', auth, async (q, r) => { const o = await gm.list(gmUser(q), { assetId: String(q.body?.assetId || ''), source: q.body?.source, snap: q.body?.snap, price: Number(q.body?.price), inMatch: !!q.body?.inMatch, accountCreatedAt: (q as any).user.createdAt, card: q.body?.card, kind: q.body?.kind === 'auction' ? 'auction' : 'fixed', buyNow: q.body?.buyNow === undefined || q.body?.buyNow === null || q.body?.buyNow === '' ? undefined : Number(q.body.buyNow), hours: q.body?.hours === undefined ? undefined : Number(q.body.hours) }); r.status(o.ok ? 200 : 400).json(o); });
  app.post('/api/gm/buy', auth, async (q, r) => { const o = await gm.buy(gmUser(q), String(q.body?.id || ''), q.body?.price != null ? Number(q.body.price) : undefined); r.status(o.ok ? 200 : 400).json(o); });
  app.post('/api/gm/cancel', auth, async (_q, r) => r.status(410).json({ ok: false, err: 'not_allowed' })); // V4.3.44: ilan iptali/fiyat düzenleme yok
  app.post('/api/gm/bid', auth, async (q, r) => { const o = await gm.bid(gmUser(q), String(q.body?.id || ''), Number(q.body?.amount)); r.status(o.ok ? 200 : 400).json(o); });
  app.get('/api/gm/mybids', auth, async (q, r) => r.json({ items: await gm.myBids(gmUser(q)) }));
  app.post('/api/gm/instant/quote', auth, async (q, r) => { const o = await gm.instantQuote(gmUser(q), { assetId: String(q.body?.assetId || ''), source: q.body?.source, snap: q.body?.snap, card: q.body?.card, inMatch: !!q.body?.inMatch }); r.status(o.ok ? 200 : 400).json(o); });
  app.post('/api/gm/instant/sell', auth, async (q, r) => { const o = await gm.instantSell(gmUser(q), { assetId: String(q.body?.assetId || ''), source: q.body?.source, snap: q.body?.snap, card: q.body?.card, inMatch: !!q.body?.inMatch, quoted: q.body?.quoted != null ? Number(q.body.quoted) : undefined }); r.status(o.ok ? 200 : 400).json(o); });
  app.get('/api/gm/inbox', auth, async (q, r) => r.json(await gm.inbox(gmUser(q))));
  app.post('/api/gm/inbox/ack', auth, async (q, r) => r.json({ ok: true, n: await gm.ack(gmUser(q), Array.isArray(q.body?.ids) ? q.body.ids.map(String) : []) }));
  app.get('/api/gm/mine', auth, async (q, r) => r.json({ items: await gm.mine(gmUser(q)) }));
  app.get('/api/gm/balance', auth, async (q, r) => r.json({ balance: await gm.balance(gmUser(q)), spendable: await spendableGold(store, gmUser(q)) }));
  app.get('/api/gm/ledger', auth, async (q, r) => r.json({ items: (await gm.ledger(gmUser(q))).slice(0, 100) }));
  app.get('/api/gm/stats', auth, async (q, r) => { const pos = String(q.query.pos || ''); r.json({ d7: await gm.priceStats(pos, 7), d30: await gm.priceStats(pos, 30) }); });
  app.get('/api/gm/value', auth, async (q, r) => { const x = q.query as any; const ovr = Number(x.ovr), age = Number(x.age), pos = String(x.pos || ''); if (!pos || !Number.isFinite(ovr) || !Number.isFinite(age)) return r.status(400).json({ ok: false, err: 'bad_input' }); r.json({ ok: true, ...(await gm.valueAnalysis({ pos, ovr, age })), cfg: { commissionPct: (await gm.cfg()).commissionPct, hold24h: (await gm.cfg()).hold24h, holdHours: (await gm.cfg()).holdHours, bandEnabled: (await gm.cfg()).bandEnabled } }); });
  app.get('/api/gm/pending', auth, async (q, r) => r.json({ items: await gm.pending(gmUser(q)) }));
  const mops = new MarketOps(store, cfg.now || Date.now, central, (e) => adminAuth.audit(e));
  const acfg = new AcademyCfgSvc(store, cfg.now || Date.now, (e) => adminAuth.audit(e));
  app.get('/api/academy/cfg', auth, async (_q, r) => r.json(await acfg.cfg()));
  app.get('/admin/academy', admin, async (_q, r) => r.json({ cfg: await acfg.cfg() }));
  app.put('/admin/academy', admin, async (q, r) => { const o = await acfg.setCfg({ ...(q.body?.cfg || {}), reason: q.body?.reason }, who(q)); r.status(o.ok ? 200 : 400).json(o); });
  app.get('/admin/market/signals', admin, async (_q, r) => r.json({ signals: await mops.signals(), note: 'Otomatik kalıcı ban yok; karar gerekçeyle verilir.' }));
  app.post('/admin/market/review', admin, async (q, r) => { const o = await mops.review(String(q.body?.id || ''), q.body?.status, String(q.body?.reason || ''), who(q)); r.status(o.ok ? 200 : 400).json(o); });
  app.get('/admin/market/ledger', admin, async (_q, r) => r.json({ currencies: await mops.currencyLedger() }));
  app.get('/admin/market/retention', admin, async (_q, r) => r.json(await mops.retention()));
  app.post('/admin/gm/card-approve', admin, async (q,r) => { const o = await gm.approveCard(String(q.body?.uid || ''), q.body?.card, String(q.body?.reason || '').slice(0,300), who(q)); r.status(o.ok ? 200 : 400).json(o); });
  app.get('/admin/gm/cfg', admin, async (_q, r) => r.json({ cfg: await gm.cfg() }));
  app.put('/admin/gm/cfg', admin, async (q, r) => { const o = await gm.setCfg({ ...(q.body?.cfg || {}), reason: q.body?.reason }, who(q)); r.status(o.ok ? 200 : 400).json(o); });
  app.get('/api/gm/favs', auth, async (q, r) => r.json(await gm.favItems(gmUser(q))));
  app.post('/api/gm/fav', auth, async (q, r) => { await gm.fav(gmUser(q), String(q.body?.id || ''), !!q.body?.on); r.json({ ok: true }); });
  app.post('/api/gm/test-credit', auth, async (q, r) => { if (process.env.NODE_ENV !== 'test' || process.env.GM_TEST_MODE !== '1') return r.status(403).json({ ok: false, err: 'test_mode_off' }); r.json({ ok: await gm.earn(gmUser(q), 1_000_000, `test:${gmUser(q)}:${Math.floor((cfg.now || Date.now)() / 86400_000)}`) }); });
  // 27: kurgusal karar PDF'i (kimlik doğrulamalı, sunucuda üretilir; girdi sınırlandırılır)
  app.post('/api/fdk/pdf', auth, async (q, r) => { try { const buf = await buildPdf(q.body || {}); r.setHeader('Content-Type', 'application/pdf'); r.setHeader('Content-Disposition', `inline; filename="fdk-${String(q.body?.no || 'karar').replace(/[^A-Za-z0-9_-]/g, '')}.pdf"`); r.setHeader('Cache-Control', 'private, no-store'); r.send(buf); } catch { r.status(500).json({ error: 'pdf_failed' }); } });
  app.get('/api/clock', async (q, r) => { const c = await clockCfgNow(); const now = (cfg.now || Date.now)(); const st = Number(q.query.start); r.json({ now, cfg: c, day: isFinite(st) && st > 0 ? S.careerDay(st, now, c) : undefined, nextDayIn: isFinite(st) && st > 0 ? S.nextDayIn(st, now, c) : undefined, trDay: S.trDayKey(now) }); });
  app.post('/api/clock/heartbeat', auth, async (q, r) => { const id = (q as any).user.id; const now = (cfg.now || Date.now)(); const c = await clockCfgNow(); const key = `mclock:${id}`; const m: S.MatchClock = (await store.kvGet(key)) || S.newMatchClock(now); S.advanceMatch(m, now, c); const hb = S.heartbeat(m, now, c); await store.kvPut(key, m); r.status(hb.ok ? 200 : 429).json({ ok: hb.ok, err: hb.err, minute: Math.floor(m.minute), now }); });
  const comm = new Community(store, cfg.now);
  app.get('/api/community', async (q, r) => { let uid: number | undefined; try { uid = (q as any).user?.id; } catch { /* misafir */ } r.json(await comm.view(uid)); });
  app.get('/api/community/me', auth, async (q, r) => r.json(await comm.view((q as any).user.id)));
  app.post('/api/community/gift', auth, async (q, r) => { const res = await comm.claim((q as any).user.id); r.status('error' in res ? 400 : 200).json(res); });
  app.get('/admin/community', admin, async (_q, r) => r.json(await comm.cfg()));
  app.put('/admin/community', admin, async (q, r) => r.json(await comm.put(q.body || {})));
  app.get('/admin/clock', admin, async (_q, r) => r.json({ cfg: await clockCfgNow() }));
  app.put('/admin/clock', admin, async (q, r) => { const c = S.clockCfg(q.body || {}); await store.kvPut('clock:cfg', c); r.json({ ok: true, cfg: c }); });
  const live = new LiveScore(store, async () => !!(await flags.all()).liveScore, process.env, cfg.now || Date.now);
  app.get('/api/live-score/status', async (_q, r) => r.json({ enabled: !!(await flags.all()).liveScore }));
  app.get('/api/live-score/:team', auth, async (q, r) => { const o = await live.get(String(q.params.team)); r.status(o.enabled ? 200 : 404).json(o.enabled ? o : { enabled: false }); });
  app.get('/admin/live-score', admin, async (_q, r) => r.json(await live.status()));
  app.post('/admin/live-score/health', admin, async (q, r) => { const rd = await live.readiness(); await live.recordHealth(!!q.body?.ok && !rd.missing.includes('api_key_missing'), String(q.body?.err || '')); r.json(await live.status()); });
  app.get('/api/real-teams', async (_q, r) => { const on = (await flags.all()).favRealTeams; const dis = ((await store.kvGet('realteams:disabled')) as string[] | undefined) || []; r.json(on ? { enabled: true, disabled: dis } : { enabled: false, disabled: [] }); });
  app.put('/admin/real-teams', admin, async (q, r) => { const ids = Array.isArray(q.body?.disabled) ? q.body.disabled.map(String).slice(0, 500) : []; await store.kvPut('realteams:disabled', ids); r.json({ disabled: ids }); });
  const gchat = new GlobalChat(store, cfg.now || Date.now);
  const chatAi = new ChatAi(store, cgate, cfg.now || Date.now, async () => (await airv.rows('user').catch(() => [])).sort((a: any, b: any) => b.score - a.score), async () => (await airv.rows('clan').catch(() => [])).sort((a: any, b: any) => b.score - a.score), async () => (await airv.cfg()).aiActive !== false);
  chatAi.clean = async (t) => (await amod.scan(t)).hits.length === 0;
  // V4.3.15: karşılıklı sohbet kuyruğu (senaryolar chatConvData.ts)
  const chatConv = new ChatConv(store, CONV_V1, cfg.now || Date.now); chatConv.audit = (e) => adminAuth.audit(e); chatConv.clean = chatAi.clean;
  chatAi.origin = (id) => clans.origin(id);
  chatAi.allowIndep = async () => { const c = await chatConv.cfg(); return c.enabled && c.indep && c.global && !(await chatConv.busy()); }; chatAi.allowClan = async () => { const c = await chatConv.cfg(); return c.enabled && c.clan; }; chatAi.note = (t, u) => chatConv.note(t, u); chatAi.last = () => chatConv.last();
  const convTick = async () => { const c = await cgate.cfg(); if (!c.enabled || c.readOnly || !c.channels.global || !c.ai.enabled) return 'off'; if (await guide.hold('global')) return 'none'; /* gerçek oyuncu sorusu önceliklidir */ const rows = (await airv.rows('user').catch(() => [])).sort((a: any, b: any) => b.score - a.score).slice(0, Math.max(0, c.ai.actives)); if (rows.length < 3 || !(await airv.cfg()).aiActive) return 'none'; return chatConv.tick(rows, async (r, body, meta) => { const seq = (((await store.kvGet('gchat:seq')) as number | undefined) || 0) + 1; await store.kvPut('gchat:seq', seq); await store.kvPut(`gchat:m:${String(seq).padStart(10, '0')}`, { id: seq, ts: (cfg.now || Date.now)(), uid: r.id, name: String(r.club || r.name).slice(0, 24), body, sim: true, conv: meta.sid, logo: r.logo || '', tag: r.tag || '' }); }); };
  // Otomatik sohbet havuzu: eski şablonlar + 2.000 yeni mesaj (içe aktarma tekrar çalışsa da kopya oluşturmaz); sistem moderatörü duyuruları ayrıdır.
  const chatPool = new ChatPool(store, CHAT_T.map((f, i) => ({ id: `OLD-${String(i + 1).padStart(2, '0')}`, render: (c: any) => f(c) })), cfg.now || Date.now); chatPool.audit = (e) => adminAuth.audit(e); chatAi.pool = chatPool;
  void (async () => { try { await chatPool.ensureLegacy(); if (!(await store.kvGet('cpool:imp:v3'))) { const off = await chatPool.retire('BOT-'); await chatPool.importRows(POOL_V3.map(([id, category, topic, tg, type, tpl, text]) => ({ id, category, topic, tg, type, tpl, text }))); await store.kvPut('cpool:imp:v3', { at: Date.now(), retired: off }); } } catch { /* sonraki açılışta yeniden denenir */ } })();
  // V4.3.20: akıllı oyun rehberi (gerçek oyuncu sorularına otomatik karakter yanıtı; mevcut havuz ve senaryolara ek)
  const guide = new ChatGuide(store, cfg.now || Date.now); guide.clean = chatAi.clean; guide.audit = (e) => adminAuth.audit(e); guide.note = (t, u) => chatAi.note?.(t, u) ?? Promise.resolve();
  guide.rows = async () => (await airv.rows('user').catch(() => [])).sort((a: any, b: any) => b.score - a.score).slice(0, Math.max(3, (await cgate.cfg()).ai.actives));
  guide.clanTag = async (id) => (await clans.getPublic(id).catch(() => null))?.tag || 'KLAN';
  guide.facts = async () => { const cc = await clans.cfg(); const cd = await clans.cdCfg(); const hc = await aiHire.cfg(); const n = (x: number) => x.toLocaleString('tr-TR'); const w = cc.war.durationMs / 60_000; const sizes = [...S.WAR_SIZES];
    return { warSizes: sizes.length > 1 ? `${sizes.slice(0, -1).join(', ')} ve ${sizes[sizes.length - 1]}` : String(sizes[0]), warMin: String(sizes[0]), warDur: w % 60 === 0 ? `${w / 60} saat` : `${Math.round(w)} dakika`, createFee: n(cc.createFee), capStart: String(cc.startCap), caps: cc.memberCaps.length > 1 ? `${cc.memberCaps.slice(0, -1).join(', ')} ve ${cc.memberCaps[cc.memberCaps.length - 1]}` : String(cc.memberCaps[0]), donMin: n(cc.donate.min), donMax: n(cc.donate.max), donDay: n(cc.donate.daily),
      cdText: cd.enabled ? `klan değiştirme bekleme süresi ${cd.minutes >= 60 && cd.minutes % 60 === 0 ? `${cd.minutes / 60} saat` : `${cd.minutes} dakika`}` : 'şu an klan değiştirme bekleme süresi yok', hirePeriod: String(hc.periodDays), hirePrice: `${n(hc.price.start)} - ${n(hc.price.strong)}` }; };
  guideObs = async (ch, uid, body) => { if (ch === 'global') { const m = ((await store.kvList('gchat:m:')).map((x: any) => x.value) as any[]).filter((x) => x.uid === uid).pop(); if (m) await guide.observe('global', 0, uid, m.name, body, m.id); } else { const cid = Number(await clans.clanIdOf(uid).catch(() => 0)); if (!cid) return; const l = ((await store.kvGet(`clanchat:${cid}`)) as any[]) || []; const m = [...l].reverse().find((x) => x.uid === uid); if (m) await guide.observe('clan', cid, uid, m.name || `#${uid}`, body, m.id); } };
  const guideReal = async () => ((await store.kvList('gchat:m:')).map((x: any) => x.value) as any[]).slice(-80);
  const gAllow = chatAi.allowIndep; chatAi.allowIndep = async () => (!gAllow || (await gAllow())) && !(await guide.hold('global'));
  app.get('/admin/chatguide', admin, async (_q, r) => r.json({ ok: true, cfg: await guide.cfg(), stats: await guide.stats() }));
  app.put('/admin/chatguide/cfg', admin, async (q, r) => { const o = await guide.setCfg(q.body, who(q)); r.status(o.ok ? 200 : 400).json(o); });
  app.get('/admin/chatguide/kb', admin, async (_q, r) => r.json({ ok: true, entries: await guide.entries(true) }));
  app.post('/admin/chatguide/kb', admin, async (q, r) => { const o = await guide.saveEntry(q.body, who(q)); r.status(o.ok ? 200 : 400).json(o); });
  app.put('/admin/chatguide/kb/toggle', admin, async (q, r) => { const ok = await guide.setEntryEnabled(String(q.body?.id || ''), !!q.body?.enabled, who(q)); r.status(ok ? 200 : 404).json({ ok }); });
  app.delete('/admin/chatguide/kb/:id', admin, async (q, r) => { const ok = await guide.removeAdminEntry(String(q.params.id), who(q)); r.status(ok ? 200 : 404).json({ ok }); });
  app.get('/admin/chatguide/abbr', admin, async (_q, r) => r.json({ ok: true, custom: await guide.abbrMap() }));
  app.put('/admin/chatguide/abbr', admin, async (q, r) => { const o = await guide.setAbbr(String(q.body?.variant || ''), q.body?.canon === null ? null : String(q.body?.canon || ''), who(q)); r.status(o.ok ? 200 : 400).json(o); });
  app.get('/admin/chatguide/unanswered', admin, async (_q, r) => r.json({ ok: true, items: await guide.unanswered() }));
  app.post('/admin/chatguide/unanswered/:id/answer', admin, async (q, r) => { const o = await guide.answerUnanswered(String(q.params.id), { a: String(q.body?.a || ''), topic: q.body?.topic ? String(q.body.topic) : undefined }, who(q)); r.status(o.ok ? 200 : 400).json(o); });
  app.post('/admin/chatguide/unanswered/:id/ignore', admin, async (q, r) => { const ok = await guide.ignoreUnanswered(String(q.params.id)); r.status(ok ? 200 : 404).json({ ok }); });
  app.get('/admin/chatguide/history', admin, async (q, r) => r.json({ ok: true, items: await guide.history(Math.min(300, Number(q.query.limit) || 100)) }));
  app.post('/admin/chatguide/wrong', admin, async (q, r) => { const ok = await guide.flagWrong(String(q.body?.id || ''), q.body?.wrong !== false, who(q)); r.status(ok ? 200 : 404).json({ ok }); });
  app.post('/admin/chatguide/test', admin, async (q, r) => { const m = await guide.match(String(q.body?.text || '').slice(0, 300)); r.json({ ok: true, toks: m.toks, cue: m.cue, domain: m.domain, hits: await Promise.all(m.hits.map(async (h) => ({ id: h.e.id, label: h.e.label, score: Math.round(h.score * 100) / 100, answer: await guide.fill(h.e.a[0]) }))) }); });
  app.get('/admin/chatconv', admin, async (_q, r) => r.json({ ok: true, ...(await chatConv.stats()), history: (await chatConv.history()).slice(0, 80) }));
  app.get('/admin/chatconv/list', admin, async (q, r) => r.json({ ok: true, ...(await chatConv.list(String(q.query.q || '').slice(0, 60), Math.max(1, Number(q.query.page) || 1))) }));
  app.put('/admin/chatconv/cfg', admin, async (q, r) => { const o = await chatConv.setCfg(q.body, who(q)); r.status(o.ok ? 200 : 400).json(o); });
  app.post('/admin/chatconv/scenario', admin, async (q, r) => { const o = await chatConv.save(q.body, who(q)); r.status(o.ok ? 200 : 400).json(o); });
  app.put('/admin/chatconv/toggle', admin, async (q, r) => { const ok = await chatConv.toggle(String(q.body?.id || ''), !!q.body?.enabled, who(q)); r.status(ok ? 200 : 404).json({ ok }); });
  app.post('/admin/chatconv/stop', admin, async (q, r) => { await store.kvDel('chatconv:state'); chatConv.audit({ method: 'GAME', path: 'chat.conv.stop', admin: who(q), status: 200 }); r.json({ ok: true }); });
  app.get('/admin/chatpool', admin, async (q, r) => r.json(await chatPool.view(String(q.query.q || '').slice(0, 60), Math.max(1, Number(q.query.page) || 1))));
  app.put('/admin/chatpool/cfg', admin, async (q, r) => { const o = await chatPool.setCfg(q.body, who(q)); r.status(o.ok ? 200 : 400).json(o); });
  app.put('/admin/chatpool/msg', admin, async (q, r) => { const o = await chatPool.editMsg(String(q.body?.id || ''), { enabled: q.body?.enabled, text: q.body?.text }, who(q)); r.status(o.ok ? 200 : 400).json(o); });
  app.post('/admin/chatpool/import', admin, async (q, r) => { const rows = Array.isArray(q.body?.messages) ? q.body.messages.slice(0, 5000).map((m: any) => ({ id: m?.id, category: m?.category, topic: m?.topic, tg: m?.topic_group, type: m?.type, tpl: m?.template_id, text: m?.text })) : null; if (!rows) return r.status(400).json({ ok: false, err: 'bad_input' }); r.json({ ok: true, ...(await chatPool.importRows(rows)) }); });
  app.get('/admin/chatpool/preview', admin, async (_q, r) => r.json({ ok: true, next: await chatPool.next({ top: 'Örnek FK', a: 'A FK', b: 'B FK', clan: 'Örnek', me: 'Örnek FK', rank: 1 }, false) }));
  const enrich = async (list: any[]) => { const cfgA = await airv.cfg(); if (cfgA.aiActive === false) list = list.filter((m) => !m.sim); const tags = await roles.tagsOf(list.filter((m) => !m.sim && m.uid > 0).map((m) => m.uid)); const out: any[] = []; /* V4.3.163: yapay zekâ yazarlarına GÜNCEL klan sıralamasından klan etiketi (uid'ye göre sabit eşleme; etiket yalnız sıralamada o an var olan klanlardan) */ const aiClans = list.some((m) => m.sim && !m.sys) ? ((await airv.rows('clan').catch(() => [])) as any[]).filter((c) => c.tag).sort((x, y) => y.score - x.score).slice(0, 20) : []; /* V4.3.237: klan sohbetindeki yapay zekâ üyesi O klanın üyesidir → kendi klanının etiketi */ const ownC = new Map<number, any>(); for (const m of list) if (m.sim && m.cid && !ownC.has(m.cid)) ownC.set(m.cid, await clans.getPublic(m.cid).catch(() => null)); const aiClanOf = (m: any) => { const own = m.cid && ownC.get(m.cid); if (own) return { tag: own.tag, id: m.cid }; if (!aiClans.length) return null; const cur = m.tag ? aiClans.find((c) => c.tag === m.tag) : undefined; const c = cur || aiClans[Math.abs(Number(m.uid) || 0) % aiClans.length]; return { tag: c.tag, id: c.id }; }; for (const m of list) { const cl = !m.sim && !m.sys && m.uid > 0 ? await clans.clanOf(m.uid).catch(() => undefined) : undefined; const cr: any = m.sys ? null : m.sim ? (m.logo ? { aiLogo: String(m.logo).replace(/[^a-z0-9_]/gi, '') } : null) : m.uid > 0 ? await crestOf(store, m.uid).catch(() => null) : null; out.push({ id: m.id, ts: m.ts, uid: m.uid, name: m.sim || m.sys ? m.name : await dnames.name(m.uid, m.name), body: m.body, cr, sys: m.sys ? true : undefined, col: m.sys ? m.col : undefined, rt: m.sim || m.sys ? null : tags[m.uid] || null, clan: cl ? { tag: (cl as any).tag, id: (cl as any).id } : m.sim && !m.sys ? aiClanOf(m) : m.tag ? { tag: m.tag, ...(m.cid ? { id: m.cid } : {}) } : null, sim: m.sim ? (cfgA.aiLabels === true) : false }); } return out; };
  /** Sohbetten "Oyuncuyu incele": yalnız herkese açık bilgiler (takım adı/logo, seviye, güç, klan, yetki rozeti). */
  socialSvc!.onResult = async (u, key, text) => { await (pushRef as any)?.notify(u, key, { tpl: 'reportResult', go: 'complaints', params: { name: text } }).catch(() => undefined); };
  app.post('/api/chat/report', auth, async (q, r) => { const u = (q as any).user; const b = q.body || {}; const o: any = await socialSvc!.reportChat(u.id, { channel: String(b.channel), msgId: Number(b.msgId), other: b.other == null ? undefined : Number(b.other), category: String(b.category || ''), note: b.note, reqId: b.reqId ? String(b.reqId).slice(0, 60) : undefined }, { global: async () => (await store.kvList('gchat:m:')).map((x: any) => x.value), clan: async (uid) => { const cid = await clans.clanIdOf(uid); if (!cid) return null; const l = (((await store.kvGet(`clanchat:${cid}`)) as any[]) || []); return { clanId: Number(cid), list: l }; } });
    r.status(o.error ? ({ duplicate: 409, rate_limited: 429, not_found: 404, forbidden: 403 } as any)[o.error] || 400 : 200).json(o); });
  app.get('/api/players/:id/card', auth, async (q, r) => { const id = Number(q.params.id); if (!Number.isInteger(id) || id <= 0) return r.status(400).json({ error: 'invalid' }); const u = await store.byId(id); if (!u || u.banned) return r.status(404).json({ error: 'not_found' });
    const c: any = await crestOf(store, id).catch(() => null); const cl: any = await clans.clanOf(id).catch(() => undefined); const lv = ((await store.kvGet(`level:${id}`)) as number | undefined) ?? 1; const rt = (await roles.tagsOf([id]).catch(() => ({} as any)))[id] || null; const rating = await war.rating(id).catch(() => null);
    r.json({ id, name: await dnames.name(id, u.username), cr: c, level: lv, rating: rating == null ? null : Math.round(Number(rating) * 10) / 10, clan: cl ? { id: cl.id, name: cl.name, tag: cl.tag } : null, role: rt }); });
  app.get('/api/chat/feed', auth, async (q, r) => { const u = (q as any).user; const ch = String(q.query.channel || 'global'); const c = await cgate.cfg(); if (!c.enabled) return r.json({ off: true, msgs: [], cfg: { enabled: false } });
    if (ch === 'global') { const all = (await store.kvList('gchat:m:')).map((x: any) => x.value); const lastReal = Math.max(0, ...all.filter((m: any) => !m.sim).slice(-5).map((m: any) => m.ts)); await sysmod.tickGlobal().catch(() => false); await guide.tick('global', 0, guideReal).catch(() => 0); await convTick().catch(() => 'off'); await chatAi.tick(lastReal).catch(() => false); const l = await gchat.list(u.id, Math.max(0, Number(q.query.after) || 0)); return r.json({ msgs: await enrich(l) }); }
    if (ch === 'clan') { const cid = await clans.clanIdOf(u.id).catch(() => 0); if (cid) { await guide.tick('clan', Number(cid), async () => (((await store.kvGet(`clanchat:${Number(cid)}`)) as any[]) || []).slice(-80)).catch(() => 0); await sysmod.tickClan(Number(cid)).catch(() => false); const cc = await clans.getPublic(Number(cid)).catch(() => null); if (cc) await chatAi.tickClan(Number(cid), cc.tag).catch(() => false); await aiHire.tickChat(Number(cid), (await chatConv.cfg()).clan && (await cgate.cfg()).ai.enabled).catch(() => false); } const l = await clans.chatList(u.id); if (!Array.isArray(l)) return r.json({ msgs: [], error: (l as any).error }); return r.json({ msgs: await enrich(l.map((m: any, i: number) => ({ id: m.id ?? m.ts ?? i, ts: m.ts, uid: m.uid, name: m.name || m.user || `#${m.uid}`, body: m.body, sys: m.sys ? true : undefined, col: m.col, sim: m.sim, logo: m.logo, tag: m.tag, cid: Number(cid) || undefined }))) }); }
    r.json({ msgs: [] }); });
  app.get('/api/chat/unread', auth, async (q, r) => { const u = (q as any).user; const c = await cgate.cfg(); if (!c.enabled) return r.json({ global: 0, clan: 0, dm: 0, total: 0, off: true });
    { const all = (await store.kvList('gchat:m:')).map((x: any) => x.value); const lastReal = Math.max(0, ...all.filter((m: any) => !m.sim).slice(-5).map((m: any) => m.ts)); await sysmod.tickGlobal().catch(() => false); await guide.tick('global', 0, guideReal).catch(() => 0); await convTick().catch(() => 'off'); await chatAi.tick(lastReal).catch(() => false); } // V4.3.15: sohbet kapalıyken de otomatik mesajlar üretilir; sayaç dolsun
    const rs = await cgate.readState(u.id); const blocked = ((await store.kvGet(`blocks:${u.id}`)) as number[] | undefined) || [];
    const aiOff = (await airv.cfg()).aiActive === false; /* liste NPC mesajlarını gizliyorsa sayaç da saymaz; yoksa okunamaz sayaç kalır */ const g = (await store.kvList('gchat:m:')).map((x: any) => x.value).filter((m: any) => m.id > (rs.global || 0) && !m.sys && !m.hidden && m.uid !== u.id && !blocked.includes(m.uid) && !(aiOff && m.sim)).length; const cl = await clans.chatList(u.id); const cn = Array.isArray(cl) ? cl.filter((m: any) => (m.ts || 0) > (rs.clan || 0) && !m.sys && !m.hidden && m.uid !== u.id && !(aiOff && m.sim)).length : 0; const dmN = (await socialSvc!.inbox(u.id).catch(() => [])).reduce((a: number, x: any) => a + (x.unread || 0), 0); r.json({ global: g, clan: cn, dm: dmN, total: g + cn + dmN }); });
  app.post('/api/chat/read', auth, async (q, r) => { const u = (q as any).user; const ch = q.body?.channel === 'clan' ? 'clan' : 'global'; const upTo = Number(q.body?.upTo); if (!Number.isFinite(upTo)) return r.status(400).json({ error: 'invalid' }); await cgate.markRead(u.id, ch, upTo); r.json({ ok: true }); });
  app.get('/api/chat/global', auth, async (q, r) => r.json({ msgs: await gchat.list((q as any).user.id, Math.max(0, Number(q.query.after) || 0)) }));
  app.post('/api/chat/global', auth, async (q, r) => { const u = (q as any).user; const o: any = await gchat.post(u.id, u.name || u.username || `#${u.id}`, q.body?.body, (m) => { try { (io as any).emit?.('gchat', m); } catch { /* bağlı değil */ } }); r.status(o.error ? 400 : 200).json(o); });
  app.get('/admin/user-log/:uid', admin, async (q, r) => r.json({ uid: Number(q.params.uid), log: await ulog.list(Number(q.params.uid), Number(q.query.limit) || 100) }));
  app.get('/api/flags', async (_q, r) => r.json(await flags.all()));
  app.get('/admin/flags', admin, async (_q, r) => r.json({ flags: await flags.all(), log: await flags.log() }));
  app.put('/admin/flags/:key', admin, async (q, r) => { const o: any = await flags.set(String(q.params.key), !!q.body?.on, String((q as any).admin?.name || 'admin'), q.body?.reason); r.status(o.error ? 400 : 200).json(o); });
  const push = new PushService(store, cfg.now || Date.now, cfg.fcmSender, new Set(['communityVote', 'clan', 'globalRank', 'clanApps', 'clanInvites', 'clanDiscover', 'prizes', 'team', 'discipline', 'jobs', 'academy', 'clanCalendar', 'friends', 'contracts', 'transfer', 'cups', 'notifications', 'matches', 'health', 'fitness', 'clan', 'sponsors', 'stadiumCatalog', 'worldMarket', 'gmarket', 'arena', 'arena/rank', 'arena/friendly', 'liveScore', 'favTeam', 'staffTeam', 'feedback', 'complaints', 'chat', 'cases', 'vdDeal', 'vdwatch', 'prematch'])); registerPush(app, push, auth); pushRef = push;
  clans.onEvent = async (e) => { // başvuru/karar/davet bildirimleri: idempotent anahtar; hata üyelik işlemini bozmaz; başvuru notu/kişisel veri taşımaz
    const c = await clans.clanOf(e.uid).catch(() => undefined); const cl = await store.kvGet(`clan:${e.clanId}`) as any;
    if (e.type === 'apply') { for (const m of Object.values(cl?.members || {}) as any[]) if (['leader', 'deputy', 'officer'].includes(m.role) && S.can(m.role, 'approve')) await push.notify(m.userId, e.key, { tpl: 'clanApply', go: 'clanApps', params: { name: cl?.name || '' } }); }
    else if (e.type === 'decision') await push.notify(e.uid, e.key, { tpl: e.accepted ? 'clanAppOk' : 'clanAppNo', go: e.accepted ? 'clan' : 'clanDiscover', params: { name: cl?.name || '' } });
    else if (e.type === 'inviteJoin' && e.inviterId) await push.notify(e.inviterId, e.key, { tpl: 'clanInviteJoin', go: 'clanInvites' });
    void c;
  };
  registerClanApply(app, clans, store, auth, { power: async (u: number) => { try { return Math.round(war.official.rating(await war.official.get(u)) * 10) / 10; } catch { return 0; } }, publicUrl: process.env.PUBLIC_URL || 'https://futbol.turkuazads.com', playUrl: process.env.PLAY_URL || undefined, androidPkg: process.env.ANDROID_PKG || 'com.futbolimparatorlugu.app', sha256: certList(process.env.ANDROID_SHA256) });
  war.onPair = async (w, n) => { for (const [ros, opp] of [[w.rosterA, n.b], [w.rosterB, n.a]] as [number[], string][]) for (const u of ros.filter((x) => x > 0)) await push.notify(u, `pair:${w.id}`, { tpl: 'clanPair', go: 'clan/wars', params: { name: opp } }); };
  war.sims = { list: async () => (await simClans.all()).map((x: any) => ({ sid: x.sid, name: x.name, tag: x.tag, logo: x.logo, level: x.level, members: x.memberCount })) };
  // V4.3.15: klana yapay zekâ oyuncusu alma (klan üye kaydı değişmez; savaşta ek üye olarak görünür)
  const aiHire = new AiHire(store, clans, cfg.now || Date.now); aiHire.audit = (e) => adminAuth.audit(e); aiHire.busy = (cid) => war.busyOf(cid); aiHire.notify = async (u, key, tpl, text) => { await (pushRef as any)?.notify(u, key, { tpl, go: 'clan', params: { name: text } }).catch(() => undefined); };
  aiHire.clean = chatAi.clean; /* V4.3.237: günlük savaş sınırı kaldırıldı; yönetici panelinde kayıtlı eski değer bir kez 0 (sınırsız) yapılır, sonradan yeniden sınır konabilir */
  void (async () => { if (await store.kvGet('migr:warPerDay0')) return; await store.kvUpdate<any>('cfg:clan', (c) => (c?.war?.perDay !== undefined ? { ...c, war: { ...c.war, perDay: 0 } } : undefined)); await store.kvPut('migr:warPerDay0', 1); })().catch((e) => console.error('[migr] warPerDay', e));
  /* V4.3.237: gerçek üyeler başka savaştayken boşta kalan yapay zekâ üyeleri de ekip kurabilsin; kayıtlı eski "min. gerçek oyuncu" bir kez 0 yapılır, yönetici yeniden koyabilir. Ödül koruması (payRule) değişmez */
  /* V4.3.237: klan savaşı galibiyet ödülü 250 altın; yönetim kaydında farklı eski değer varsa bir kez güncellenir, yönetici sonradan değiştirebilir */
  void (async () => { if (await store.kvGet('migr:warWin250')) return; await store.kvUpdate<any>('cfg:clan', (c) => (c?.war?.winReward !== undefined ? { ...c, war: { ...c.war, winReward: 250 } } : undefined)); /* atomik: aynı kaydı değiştiren diğer geçişi ezmez */ await store.kvPut('migr:warWin250', 1); })().catch((e) => console.error('[migr] warWin250', e));
  void (async () => { if (await store.kvGet('migr:aiMinReal0')) return; const c: any = await store.kvGet('aihire:cfg'); if (c?.minReal) await store.kvPut('aihire:cfg', { ...c, minReal: 0 }); await store.kvPut('migr:aiMinReal0', 1); })().catch((e) => console.error('[migr] aiMinReal', e));
  /* V4.3.237: futbolcu kartından doğan eski takım cezaları bir kez silinir */
  void (async () => { if (await store.kvGet('migr:clanban0')) return; const n = await war.clearTeamBans(); await store.kvPut('migr:clanban0', 1); if (n) console.log('[migr] kaldırılan takım cezası:', n); })().then(() => war.paidKick()).catch((e) => console.error('[migr] clanban', e));
  war.hire = aiHire; { let t: NodeJS.Timeout | undefined; squadChanged = () => { if (t) return; t = setTimeout(() => { t = undefined; war.paidKick(); }, 200); (t as any).unref?.(); }; } clans.seats = (id) => aiHire.seats(id); clans.aiList = async (id) => (await aiHire.hiresOf(id)).map((h) => ({ name: h.name, logo: h.logo, power: h.power })); clans.aiRows = (id) => aiHire.memberRows(id); registerAiHire(app, aiHire, auth, admin, who);
  // V4.3.15 (Aşama 25): klan değiştirme bekleme süresi — yönetim
  app.get('/admin/clancd', admin, async (_q, r) => r.json({ ok: true, cfg: await clans.cdCfg() }));
  app.put('/admin/clancd/cfg', admin, async (q, r) => { const reason = String(q.body?.reason || '').trim(); if (reason.length < 3) return r.status(400).json({ error: 'reason_required' }); const o = await clans.cdSetCfg({ enabled: q.body?.enabled, minutes: q.body?.minutes }, who(q)); r.status((o as any).error ? 400 : 200).json(o); });
  app.get('/admin/clancd/user/:id', admin, async (q, r) => r.json({ ok: true, ...(await clans.cdInfo(Number(q.params.id))) }));
  app.delete('/admin/clancd/user/:id', admin, async (q, r) => { const reason = String(q.body?.reason || q.query?.reason || '').trim(); if (reason.length < 3) return r.status(400).json({ error: 'reason_required' }); const ok = await clans.cdClear(Number(q.params.id)); await store.kvPut(`clancd:log:${Date.now()}`, { who: who(q), clear: Number(q.params.id), reason }); r.json({ ok, cleared: ok }); });
  clans.crOf = (u) => crestOf(store, u); war.crOf = (u) => crestOf(store, u); war.realOk = async (u) => { const x = await store.byId(u); if (!x || x.banned) return false; const seen = ((await store.kvGet(`soc:${u}`)) as { seen?: number } | undefined)?.seen || 0; return (cfg.now || Date.now)() - seen < 7 * 86_400_000; }; // son 7 günde oyuna girmiş üye otomatik seçilebilir
  war.onTeam = async (t, uids) => { for (const u of uids) await push.notify(u, `team:${t.clan.id}:${t.id}`, { tpl: 'clanTeam', go: 'clan', params: { name: t.clan.name, size: t.size } }); };
  { const t = setInterval(() => { void war.seedStep(4).catch(() => undefined); }, 25_000); t.unref?.(); }
  { const t = setInterval(() => { void (async () => { try { await socialSvc?.settleNpc().catch(() => 0); const c = await simClans.cfg(); const ac = await airv.cfg(); await aiHire.tick().catch(() => undefined); await clans.cdTick(async (u) => { await (pushRef as any)?.notify(u, `clancd:${u}:${Date.now()}`, { tpl: 'clanCdEnd', go: 'clan' }); }).catch(() => undefined); await war.autoTick({ enabled: c.autoWar && ac.aiActive !== false, minMin: c.autoWarMinMin, maxMin: c.autoWarMaxMin, size: c.autoWarSize, perDay: c.autoWarPerDay, selectReal: c.autoSelectReal }); } catch (e) { console.error('auto-war', e); } })(); }, 15_000); (t as any).unref?.(); }
  war.onRemind = async (w, uids) => { for (const u of uids) await push.notify(u, `wrem:${w.id}`, { tpl: 'clanWarRemind', go: 'clan/wars', params: {} }); };
  war.onAuto = async (w, uids) => { for (const u of uids) await push.notify(u, `wauto:${w.id}`, { tpl: 'clanWarAuto', go: 'clan/wars', params: {} }); };
  war.onMatchDone = async (w, m) => { for (const u of [m.a, m.b].filter((x) => x > 0)) await push.notify(u, `wmd:${w.id}:${m.idx ?? 0}:${u}`, { tpl: 'clanMatchDone', go: 'clan/wars', params: {} }); };
  war.onWarDone = async (w) => { for (const u of new Set([...(w.rosterA || []), ...(w.rosterB || [])].filter((x) => x > 0))) await push.notify(u, `wdone:${w.id}:${u}`, { tpl: 'clanWarDone', go: 'clan/wars', params: {} });
    /* V4.3.167: savaş bitince iki klanın tüm gerçek üyelerine "hazır ver" bildirimi (yeni savaşa hazır olunması için); savaş başına üye başına tek kez */
    for (const cid of [w.a, w.b]) { const cl = await clans.getPublic(cid as number); for (const u of Object.keys(cl?.members || {}).map(Number).filter((x) => x > 0)) await push.notify(u, `wready:${w.id}:${u}`, { tpl: 'clanWarReady', go: 'clan/wars', params: {} }); } };
  /* V4.3.193: ücretli otomatik savaş — savaş motoru bağlantıları, bildirimler, bakım */
  autoWar.build = 'V4.3.266'; autoWar.warOf = async (cid, wid) => { const w = await war.log.get(wid); if (w) return w.status === 'done' ? 'done' : 'live'; return (await war.log.sums(cid)).some((x) => x.i === wid) ? 'done' : 'none'; }; autoWar.liveWars = () => war.paidLive(); autoWar.reservedOf = (cid) => war.paidReserved(cid); autoWar.nameOf = async (u) => dnames.name(u, (await store.byId(u))?.username || `#${u}`); autoWar.credit = async (u, id, n, why) => opsRef?.refundDiamonds(u, id, n, why); autoWar.kick = () => war.paidTick(); autoWar.audit = (e) => adminAuth.audit(e); autoWar.notify = async (u, key, tpl, params) => { await push.notify(u, key, { tpl, go: 'clan/wars', params }); };
  war.paidHook = { active: () => autoWar.activeClans(), consume: (cid, wid) => autoWar.consume(cid, wid), rights: (cid) => autoWar.rights(cid), status: (cid, code, extra) => autoWar.setWhy(cid, code, extra) };
  { const prev = war.onWarDone; war.onWarDone = async (w) => { /* sayaç önce: yavaş/takılan bildirim yenilemeyi bekletmesin */ for (const [on, cid] of [[w.aw?.a, w.a], [w.aw?.b, w.b]] as const) if (on) try { await autoWar.complete(cid, w.id); } catch (e) { console.error('[autowar] complete', cid, w.id, e); } try { await prev?.(w); } finally { try { void Promise.resolve(war.paidTick()).catch(() => undefined); } catch { /* sayaç hatası savaş sonucunu bozmaz */ } } }; }
  { const t = setInterval(() => { void (async () => { try { await autoWar.tick(); } catch (e) { console.error('auto-war-paid', e); } try { await war.paidTick(); } catch (e) { console.error('auto-war-paid', e); } })(); }, 15_000); (t as any).unref?.(); }
  // 63/64 kalıcı olay defteri: ödül olayı → uygulama içi kutu + FCM (olay kimliği anahtarıyla kullanıcı başına tek kez)
  const events = new EventLedger(store, cfg.now || Date.now); clans.events = events;
  events.consumer('push', ['reward'], async (ev) => { for (const u of (ev.data?.uids || []) as number[]) { const r: any = await push.notify(u, `ev:${ev.id}`, { tpl: 'prize', go: 'prizes', params: { name: String(ev.data?.name || '') } }); if (r?.error && r.error !== 'invalid') throw new Error(r.error); } });
  contrib.attach(); registerContrib(app, contrib, auth);
  const grank = new GlobalRank(store, clans, contrib, { stadium: async (id) => cstad.summary(id), power: async (u) => war.official.rating(await war.official.get(u)), seats: async (id) => (await clans.seats?.(id)) || 0, simMembers: async (sid) => (await simClans.get(sid, 0).catch(() => null))?.memberCount ?? 0 }, cfg.now || Date.now); registerGlobalRank(app, grank, auth, { optUid: async (q) => { try { const tk = (q.headers.authorization || '').replace('Bearer ', ''); if (!tk) return null; const p = jwt.verify(tk, cfg.jwtSecret) as any; const u = await store.byId(p.id); return u && !u.banned && (p.tv ?? 0) === (await tvOf(p.id)) ? u.id : null; } catch { return null; } }, setAvatar: async (u, id) => { if (id) await store.kvPut(`avatar:${u}`, id); else await store.kvDel(`avatar:${u}`); } });
  { const warm = () => { for (const scope of ['clan', 'user'] as const) void grank.board(0, { scope, cat: 'sport', size: 1 }).catch(() => undefined); }; setTimeout(warm, 3000).unref?.(); setInterval(warm, 10_000).unref?.(); }
  grank.pids = pids; grank.friendIds = (u) => (socialSvc ? socialSvc.friendIds(u) : Promise.resolve([])); grank.audit = (e) => adminAuth.audit(e);
  const wrew = new WeeklyRewards(store, grank, clans, cfg.now || Date.now); wrew.audit = (e) => adminAuth.audit(e); wrew.notify = async (u, it) => { if (it.kind === 'mod') return; const w = it.scope === 'clan' ? `${it.clan} haftayı ${it.rank}. sırada bitirdi` : `Haftayı ${it.rank}. sırada bitirdin`; const en = it.scope === 'clan' ? `${it.clan} finished the week in place ${it.rank}` : `You finished the week in place ${it.rank}`; await push.notify(u, `wkr:${it.id}`, { tpl: 'wkReward', go: 'globalRank', params: { text: `${w}; ödülünü almak için dokun`, textEn: `${en}; tap to claim`, ...(it.crest ? { crest: it.crest } : {}) } }); };
  app.get('/api/rankings/rewards/progress', auth, async (q, r) => r.json(await wrew.progress((q as any).user.id)));
  { const t = setInterval(() => { void wrew.settle().catch(() => undefined); }, 15 * 60_000); (t as any).unref?.(); }
  app.get('/api/rankings/rewards', auth, async (q, r) => { await wrew.settle().catch(() => undefined); r.json({ items: (await wrew.list((q as any).user.id)).slice().reverse() }); });
  app.post('/api/rankings/rewards/claim/:id', auth, async (q, r) => { const o = await wrew.claim((q as any).user.id, String(q.params.id)); if ('error' in o) return r.status(o.error === 'unknown' ? 404 : 409).json(o); r.json({ ok: true, reward: o.item }); });
  // V4.3.21: Moderatör başvurusu + haftalık performans ödülü (rol = mevcut MODERATÖR; ödül = mevcut ödül alma sistemi, otomatik yatırılmaz)
  const modApp = new ModApply(store, roles, {
    level: async (uid) => levelOf(store, uid),
    activeDays: async (uid, from, to) => { const l = (((await store.kvGet(`ulog:${uid}`)) as { at: number }[] | undefined) || []).filter((e) => e && e.at >= from && e.at < to); return new Set(l.map((e) => S.istDay(e.at))).size; },
    sanctionsSince: async (uid, from) => (await casesRef!.history(uid)).filter((x: any) => x.startAt >= from).length,
    reportStats: async (uid, from, to) => { const me = (await store.byId(uid))?.username; const isMe = (by: any) => by !== undefined && by !== null && (String(by) === String(uid) || (!!me && String(by) === me)); const l = (((await store.kvGet('soc:reports')) as any[]) || []); let reviewed = 0, mismatches = 0, available = 0;
      for (const r of l) { if (r.at >= from && r.at < to) available++; const hs = (r.history || []).filter((h: any) => h && h.at >= from && h.at < to && h.decision !== 'finalize' && isMe(h.by)); if (hs.length) { reviewed++; if (r.proposal && isMe(r.proposal.by) && ['no_violation', 'insufficient'].includes(r.state || '')) mismatches++; } } return { reviewed, available, mismatches }; },
    caseStats: async (uid, from, to) => { const cs = (await casesRef!.allCases()).filter((c) => c.requester === uid); const inR = cs.filter((c) => c.createdAt >= from && c.createdAt < to); return { opened: inR.length, approved: inR.filter((c) => c.decisions.some((d) => d.decision === 'approve' || d.decision === 'modify')).length, rejected: inR.filter((c) => c.status === 'rejected').length, appealsWon: cs.filter((c) => c.appeal?.status === 'accepted' && c.appeal.at >= from && c.appeal.at < to).length }; },
    playerId: async (uid) => ((await store.kvGet(`pid:${uid}`)) as string | undefined) || undefined,
    team: async (uid, fb) => dnames.name(uid, fb),
  }, cfg.now || Date.now);
  modApp.audit = (e) => adminAuth.audit(e);
  modApp.notify = async (u, key, tpl, p) => { await push.notify(u, key, { tpl, go: '', params: p, ack: tpl === 'modAccepted' }).catch(() => undefined); };
  modApp.grantReward = async (u, it) => wrew.grantMod(u, it.wk, it.gold, it.score);
  { const t = setInterval(() => { void modApp.evaluate(S.weekKey(Date.now()) - 1).catch(() => undefined); }, 30 * 60_000); (t as any).unref?.(); }
  const mlim = rateLimit({ windowMs: 60_000, limit: 30, standardHeaders: true, legacyHeaders: false });
  app.get('/api/modapp/me', auth, mlim, async (q, r) => r.json(await modApp.me((q as any).user.id)));
  app.post('/api/modapp/apply', auth, mlim, async (q, r) => { const o = await modApp.apply((q as any).user.id, q.body || {}); r.status('error' in o ? 400 : 200).json(o); });
  app.post('/api/modapp/cancel', auth, mlim, async (q, r) => { const o = await modApp.cancel((q as any).user.id, String(q.body?.id || '')); r.status('error' in o ? 400 : 200).json(o); });
  app.post('/api/modapp/reply', auth, mlim, async (q, r) => { const o = await modApp.reply((q as any).user.id, String(q.body?.id || ''), String(q.body?.text || '')); r.status('error' in o ? 400 : 200).json(o); });
  app.get('/api/modapp/duty', auth, mlim, async (q, r) => { const o = await modApp.duty((q as any).user.id); r.status('error' in o ? 403 : 200).json(o); });
  const annSvc = new AnnouncementService(store, cfg.now || Date.now); annSvc.audit = (e) => adminAuth.audit(e); annSvc.modOpen = async () => (await modApp.pub()).open; registerAnnouncements(app, annSvc, auth, admin);
  /* V4.3.260: Online Arena — mevcut kadro anlık görüntüsü, maç motoru, arkadaşlık ve haftalık ödül alma akışı kullanılır */
  const arena = new Arena(store, { name: async (u) => dnames.name(u, (await store.byId(u))?.username || `#${u}`), cr: (u) => crestOf(store, u).catch(() => null), flags: (ids) => cty.flags(ids), level: async (u) => (await levelOf(store, u)) || 1, snaps: war.snaps, pools: async () => { const c = await airv.cfg(); return { pre: c.pools.clubPre, suf: c.pools.clubSuf, off: c.disabledLogos, first: c.pools.first, last: c.pools.last }; }, mgr: async (u) => (await store.byId(u))?.username || '', staff: async (u) => ['founder', 'manager', 'admin'].includes(String(await roles.roleOf(u))),
    linked: async (x, y) => (((await (opsRef as any)?.sameDevice(x).catch(() => [])) || []) as number[]).includes(y), credit: (u, g, ref) => creditVerified(store, u, g, ref), weekPrize: async (u, wk, rank, p) => { const rw = [...(p.gold > 0 ? [{ type: 'money' as const, amount: p.gold }] : []), ...(p.diamonds > 0 ? [{ type: 'diamonds' as const, amount: p.diamonds }] : []), ...p.packs.map((k) => ({ type: 'pack' as const, amount: k.n, pack: k.type as string }))]; if (!rw.length) return;
      /* mevcut hediye hakkı altyapısı: tek kimlik, atomik alma, süresiz bekleme, gerçek paketler ve açılış animasyonu */ if (await gifts.award(u, `arw-${wk}-${u}`, { title: `Online Arena haftalık ödülü · ${rank}. sıra`, desc: `Online Arena haftasını ${rank}. sırada tamamladın.`, rewards: rw, arena: { rank, wk } })) { await push.notify(u, `arw:${wk}`, { tpl: 'wkReward', go: 'arena/rank', params: { text: `Online Arena haftasını ${rank}. sırada tamamladın; ödüllerin seni bekliyor`, textEn: `You finished the Online Arena week in place ${rank}; your rewards are waiting` } }).catch(() => undefined); } },
    valid: async (u) => { const x = await store.byId(u); return !!x && !x.banned; }, prizeState: (u, id) => gifts.awardState(u, id),
    emit: (us, ev, d) => { for (const u of us) io.to(`u:${u}`).emit(ev, d); }, onFriendly: async (m) => socialSvc?.liveResult(m.a.uid, m.b.uid, m.chal || m.id, m.score!), audit: (e) => adminAuth.audit(e), alert: (x) => adminFeed.push('case', x, 'arena') }, cfg.now || Date.now);
  gifts.onArena = (u, e) => { if (e.c?.arena) void arena.noteClaim(u, e.c.arena.rank, e.c.arena.wk).catch(() => undefined); }; grank.arena = (u) => arena.splash(u);
  socialSvc!.startLive = async (from, to, id) => { const o = await arena.friendlyPair(from, to, id); if (!('error' in o)) await push.notify(from, `arst:${id}`, { tpl: 'arenaStart', go: 'arena/friendly', params: { name: await dnames.name(to, `#${to}`) } }).catch(() => undefined); return o; };
  // V4.3.263: profil ülkesi (yalnız gösterim) ve ülke istatistikleri (listede olmayan yönetim yolu = yalnız kurucu hesabı)
  const cty = new Countries(store, cfg.now || Date.now); cty.audit = (e) => adminAuth.audit(e); const ctyLim = rateLimit({ windowMs: 60_000, limit: 90, keyGenerator: (q: any) => `cty:${q.user?.id || q.ip}`, standardHeaders: false, legacyHeaders: false });
  app.get('/api/profile/country', auth, ctyLim, async (q, r) => { r.setHeader('Cache-Control', 'no-store'); r.json({ ...(await cty.of((q as any).user.id)), now: (cfg.now || Date.now)() }); });
  app.post('/api/profile/country', auth, ctyLim, async (q, r) => { const o = await cty.set((q as any).user.id, q.body?.c); r.status('ok' in o ? 200 : o.error === 'cooldown' ? 429 : 400).json(o); });
  app.get('/api/country-flags', auth, ctyLim, async (q, r) => r.json({ f: await cty.flags(String(q.query.ids || '').split(',').map(Number).filter((x) => Number.isInteger(x) && x > 0)) }));
  app.get('/admin/countries', admin, async (q, r) => { const d = (v: unknown, z: number) => { const t = Date.parse(`${String(v || '')}T00:00:00Z`); return Number.isFinite(t) ? Math.floor(t / 86_400_000) : z; }; const td = Math.floor(((cfg.now || Date.now)() + 3 * 3_600_000) / 86_400_000); const a = d(q.query.from, 0), b = Math.min(td, d(q.query.to, td)); if (a > b) return r.status(400).json({ error: 'invalid_range' }); r.setHeader('Cache-Control', 'no-store'); r.json({ ...(await cty.stats(a, b)), log: (await cty.log()).slice(0, 50) }); });
  app.get('/admin/countries/assets', admin, (_q, r) => { const c = [pathRes(process.cwd(), '../admin-panel/countries.json'), pathRes(process.cwd(), 'admin-panel/countries.json'), pathRes(process.cwd(), '../../admin-panel/countries.json')].find((x) => fsHas(x)); if (!c) return r.status(404).json({ error: 'not_found' }); r.type('json').send(fsRead(c, 'utf8')); });
  app.put('/admin/countries/cfg', admin, async (q, r) => { const o = await cty.setCfg(q.body, String((q as any).admin?.name || 'admin')); r.status('ok' in o ? 200 : 400).json(o); });
  app.get('/admin/countries/:c/players', admin, async (q, r) => { const o: any = await cty.players(String(q.params.c), { name: (u) => dnames.name(u, `#${u}`), level: async (u) => (await levelOf(store, u)) || 1 }); r.status(o.error ? 400 : 200).json(o); });
  app.get('/admin/live-users', admin, async (_q, r) => { r.setHeader('Cache-Control', 'no-store'); r.json(await liveView(liveUse, { name: (u) => dnames.name(u, `#${u}`), user: async (u) => (await store.byId(u))?.username || `#${u}`, level: async (u) => (await levelOf(store, u)) || 1, clan: async (u) => (await clans.clanOf(u).catch(() => undefined))?.name || null, wars: () => war.liveNow(), arena: () => arena.liveNow() })); });
  registerArena(app, arena, auth, admin, { social: socialSvc!, clans, name: async (u) => dnames.name(u, (await store.byId(u))?.username || `#${u}`), cr: (u) => crestOf(store, u).catch(() => null) });
  { let on = false; const t = setInterval(() => { if (on) return; on = true; void arena.tick().catch((e) => console.error('[arena]', e)).finally(() => { on = false; }); }, 5000); (t as any).unref?.(); }
  const features = new Features(store, cfg.now || Date.now); features.audit = (e) => adminAuth.audit(e); features.open = async (rt) => { const base = rt.split('/')[0]; if (base === 'arena' && /attack|battles|friendly|rank/.test(rt) && !(await arena.cfg()).enabled) return false; return !(await gates.publicView()).gates[base]; };
  registerFeatures(app, features, auth, admin);
  // V4.3.180: Topluluk Öneri ve Oylama (sunucu doğrulamalı; bildirimler oyuncu /me çağrısında bir kez, anahtarla tekilleştirilerek üretilir)
  const cvote = new CommunityVote(store, cfg.now || Date.now); cvote.audit = (e) => adminAuth.audit(e); cvote.levelOf = async (uid) => levelOf(store, uid);
  cvote.notify = async (u, key, tpl, p) => { await push.notify(u, key, { tpl, go: 'communityVote', params: p }).catch(() => undefined); };
  annSvc.voteOpen = () => cvote.isOpen();
  cvote.announceWinner = async (a) => { const o = await annSvc.create({ kind: 'event', title: a.title, short: a.short.slice(0, 140), detail: a.detail, icon: 'trophy', label: 'Sonuçları Gör', route: 'communityVote', home: false, notif: true, priority: 2, endAt: Date.now() + 14 * 86_400_000 }, 'sistem'); if ('ok' in o) await annSvc.setActive(o.ann.id, true, 'sistem'); };
  { const t = setInterval(() => { void cvote.settle().catch(() => undefined); }, 15_000); (t as any).unref?.(); }
  const cvlim = rateLimit({ windowMs: 60_000, limit: 40, standardHeaders: true, legacyHeaders: false });
  const cvSend = (r: express.Response, o: any) => r.status('error' in o ? 400 : 200).json(o);
  cvote.teamOf = async (uid, fb) => dnames.name(uid, fb); cvote.grantGold = async (uid, gold, title, by) => { const o: any = await promoRef!.grantDirect([uid], gold, 0, title, by); if (o.error) throw new Error('grant'); void (pushRef as any)?.notify(uid, `gift:${o.batch}`, { tpl: 'gift', go: 'giftCode', params: { name: `${title}: ${gold.toLocaleString('tr-TR')} altın` } }).catch(() => undefined); return String(o.batch); };
  cvote.notifyWin = async (u, key, p) => { await push.notify(u, key, { tpl: 'cvoteWin', go: 'communityVote', params: p }).catch(() => undefined); };
  app.get('/api/cvote/me', auth, cvlim, async (q, r) => r.json(await cvote.me((q as any).user.id)));
  app.get('/api/cvote/suggestions', auth, cvlim, async (q, r) => r.json({ ...(await cvote.publicList((q as any).user.id)), enabled: (await cvote.cfg()).enabled }));
  app.post('/api/cvote/suggest', auth, cvlim, async (q, r) => { const u = (q as any).user; cvSend(r, await cvote.submit(u.id, String((await store.byId(u.id))?.username || u.name || ''), q.body || {})); });
  app.post('/api/cvote/vote', auth, cvlim, async (q, r) => cvSend(r, await cvote.vote((q as any).user.id, String(q.body?.pollId || ''), String(q.body?.optionId || ''))));
  app.get('/admin/cvote', admin, async (_q, r) => r.json({ cfg: await cvote.cfg(), polls: await cvote.adminPolls(), sugs: await cvote.adminSugs() }));
  app.put('/admin/cvote/cfg', admin, async (q, r) => cvSend(r, await cvote.setCfg(q.body || {}, who(q))));
  app.post('/admin/cvote/sug', admin, async (q, r) => cvSend(r, await cvote.adminAdd(q.body || {}, who(q))));
  app.put('/admin/cvote/sug/:id', admin, async (q, r) => cvSend(r, await cvote.moderate(String(q.params.id), q.body || {}, who(q))));
  app.post('/admin/cvote/poll', admin, async (q, r) => cvSend(r, await cvote.create(q.body || {}, who(q))));
  app.post('/admin/cvote/poll/:id/end', admin, async (q, r) => cvSend(r, await cvote.end(String(q.params.id), who(q))));
  app.post('/admin/cvote/poll/:id/pause', admin, async (q, r) => cvSend(r, await cvote.pause(String(q.params.id), String(q.body?.reason || ''), who(q))));
  app.post('/admin/cvote/poll/:id/resume', admin, async (q, r) => cvSend(r, await cvote.resume(String(q.params.id), who(q))));
  app.post('/admin/cvote/poll/:id/cancel', admin, async (q, r) => cvSend(r, await cvote.cancel(String(q.params.id), String(q.body?.reason || ''), who(q))));
  app.get('/admin/cvote/rank', admin, async (q, r) => r.json({ items: await cvote.rank(String(q.query.period || 'all')) }));
  app.get('/admin/cvote/user/:uid', admin, async (q, r) => r.json(await cvote.userHistory(Number(q.params.uid))));
  app.get('/admin/cvote/rewards', admin, async (_q, r) => r.json({ items: await cvote.rewardLog() }));
  app.get('/admin/cvote/log', admin, async (_q, r) => r.json({ items: await cvote.actionLog() }));
  app.post('/admin/cvote/poll/:id/award', admin, async (q, r) => cvSend(r, await cvote.award(String(q.params.id), q.body || {}, who(q))));
  app.post('/admin/cvote/poll/:id/rerun', admin, async (q, r) => cvSend(r, await cvote.rerun(String(q.params.id), who(q))));
  app.get('/admin/modapp', admin, async (_q, r) => { const c = await modApp.cfg(); r.json({ cfg: c, counts: await modApp.counts(), maxReward: modApp.maxReward(c), wk: S.weekKey(Date.now()) }); });
  app.put('/admin/modapp/cfg', admin, async (q, r) => { const o = await modApp.setCfg({ ...(q.body || {}) }, who(q)); r.status('error' in o ? 400 : 200).json(o); });
  app.get('/admin/modapp/list', admin, async (q, r) => r.json({ items: await modApp.list(q.query.state ? String(q.query.state) : undefined) }));
  app.get('/admin/modapp/detail/:id', admin, async (q, r) => { const d = await modApp.detail(String(q.params.id)); d ? r.json(d) : r.status(404).json({ error: 'not_found' }); });
  for (const [path, fn] of [['review', (id: string, by: string) => modApp.review(id, by)], ['info', (id: string, by: string, b: any) => modApp.requestInfo(id, by, String(b.text || ''))], ['note', (id: string, by: string, b: any) => modApp.addNote(id, by, String(b.text || ''))], ['reject', (id: string, by: string, b: any) => modApp.reject(id, by, String(b.reason || ''))], ['accept', (id: string, by: string, b: any) => modApp.accept(id, by, String(b.reason || ''))]] as const)
    app.post(`/admin/modapp/${path}/:id`, admin, async (q, r) => { const o: any = await (fn as any)(String(q.params.id), who(q), q.body || {}); r.status(o.error ? 400 : 200).json(o); });
  app.post('/admin/modapp/remove-mod', admin, async (q, r) => { const o = await modApp.removeMod(Number(q.body?.uid), who(q), String(q.body?.reason || '')); r.status('error' in o ? 400 : 200).json(o); });
  app.get('/admin/modapp/perf/:wk', admin, async (q, r) => { const wk = Number(q.params.wk); r.json({ wk, items: await modApp.listPerf(wk), comps: (await import('./modApply')).COMPS }); });
  app.post('/admin/modapp/perf/:wk/evaluate', admin, async (q, r) => { const wk = Number(q.params.wk); r.json({ wk, items: await modApp.evaluate(wk, who(q)) }); });
  app.put('/admin/modapp/perf/:wk/:uid', admin, async (q, r) => { const o = await modApp.setEval(Number(q.params.wk), Number(q.params.uid), q.body || {}, who(q)); r.status('error' in o ? 400 : 200).json(o); });
  app.post('/admin/modapp/perf/:wk/:uid/approve', admin, async (q, r) => { const o = await modApp.approve(Number(q.params.wk), Number(q.params.uid), who(q), { gold: q.body?.gold === undefined || q.body?.gold === null || q.body?.gold === '' ? undefined : Number(q.body.gold), reason: String(q.body?.reason || '') }); r.status('error' in o ? 400 : 200).json(o); });
  app.post('/admin/modapp/perf/:wk/:uid/reject', admin, async (q, r) => { const o = await modApp.rejectReward(Number(q.params.wk), Number(q.params.uid), who(q), String(q.body?.reason || '')); r.status('error' in o ? 400 : 200).json(o); });
  app.get('/admin/modapp/rewards', admin, async (_q, r) => r.json({ items: await modApp.rewardHistory() }));
  // V4.3.22: Antrenman Aktarımı (sunucu doğrulama + limit + kayıt)
  const txf = new TrainXfer(store, cfg.now || Date.now); txf.audit = (e) => adminAuth.audit(e);
  const xlim = rateLimit({ windowMs: 60_000, limit: 40, standardHeaders: true, legacyHeaders: false });
  app.get('/api/trainxfer/status', auth, xlim, async (q, r) => r.json(await txf.status((q as any).user.id)));
  app.get('/api/trainxfer/history', auth, xlim, async (q, r) => r.json({ items: await txf.history((q as any).user.id) }));
  app.post('/api/trainxfer/commit', auth, xlim, async (q, r) => { const o = await txf.commit((q as any).user.id, q.body || {}); r.status(o.ok ? 200 : 400).json(o); });
  app.post('/api/trainxfer/cancel', auth, xlim, async (q, r) => { const o = await txf.cancel((q as any).user.id, String(q.body?.opId || '')); r.status(o.ok ? 200 : 400).json(o); });
  app.get('/admin/trainxfer', admin, async (_q, r) => r.json(await txf.adminView()));
  app.put('/admin/trainxfer/cfg', admin, async (q, r) => { const o = await txf.setCfg({ ...(q.body || {}) }, who(q)); r.status(o.ok ? 200 : 400).json(o); });
  app.get('/admin/trainxfer/user/:uid', admin, async (q, r) => r.json(await txf.userView(Number(q.params.uid))));
  app.get('/admin/rank-rewards', admin, async (_q, r) => r.json({ cfg: await wrew.cfg(), recent: await wrew.recent() }));
  app.put('/admin/rank-rewards', admin, async (q, r) => { const o = await wrew.setCfg({ ...(q.body || {}) }, who(q)); r.status(o.ok ? 200 : 400).json(o); });
  app.post('/admin/rank-rewards/run', admin, async (q, r) => { const wk = Number(q.body?.wk); r.json(await wrew.settle(Number.isInteger(wk) ? wk : undefined)); });
  // V4.0.9 Aşama 70: iki para birimli ekonomi geçişi (varsayılan KAPALI; canlıya alma yalnız kurucu: /admin/eco2 kuralsız yol = owner)
  const eco2 = new Eco2(store, cfg.now || Date.now); eco2.audit = (e) => adminAuth.audit(e);
  app.get('/api/eco2/config', rateLimit({ windowMs: 60_000, limit: 120, standardHeaders: true, legacyHeaders: false }), async (_q, r) => r.json(eco2.pub(await eco2.cfg())));
  app.post('/api/eco2/report', auth, rateLimit({ windowMs: 60_000, limit: 20, standardHeaders: true, legacyHeaders: false }), async (q, r) => { const o = await eco2.report((q as any).user.id, q.body || {}); r.status(o.ok ? 200 : 400).json(o); });
  app.get('/admin/eco2', admin, async (_q, r) => r.json({ cfg: await eco2.cfg(), dry: await eco2.dry(), status: await eco2.status() }));
  app.put('/admin/eco2', admin, async (q, r) => { const o = await eco2.setCfg({ live: q.body?.live, rate: q.body?.rate, reason: q.body?.reason, ack: q.body?.ack === true }, who(q)); r.status(o.ok ? 200 : 400).json(o); });
  // V4.0.9 Aşama 63: simülasyon (AI) rakipler — gerçek hesap değildir; ayrı anahtar uzayı (airv:*)
  const airv = new AiRivals(store, cfg.now || Date.now); airv.audit = (e) => adminAuth.audit(e); grank.ai = airv; void airv.migrate().catch(() => undefined);
  // V4.3.11: klan başarı oranı + 7 günlük aktiflik + AI klan üye dağılımı
  const clanStats = new ClanStats(store, (war as any).log, (id) => clans.getPublic(id) as any, cfg.now || Date.now); clanStats.audit = (e) => adminAuth.audit(e); clans.stats = clanStats;
  const adminFeed = new AdminFeed(store, cfg.now || Date.now);
  { /* V4.3.244: Reklam Yönetimi, hak ve ödülleri mevcut servislerin kendi ayarlarından okur/yazar */
    const D = (k: 'gold' | 'diamond' | 'training' | 'scout' | 'health' | 'fitness' | 'morale' | 'stadium' | 'analysis' | 'time', rw?: keyof S.DiscCfg['reward'], rewardMax?: number, unit?: string) => { adm.bind[k] = { get: async () => { const c = await disc.cfg(); return { limit: c.limits[k], max: 20, ...(rw ? { reward: c.reward[rw], rewardMax, unit } : {}) }; }, set: async (p) => { await disc.setCfg({ ...(p.limit !== undefined ? { limits: { [k]: p.limit } } : {}), ...(rw && p.reward !== undefined ? { reward: { [rw]: p.reward } } : {}) }); } }; freeFn[k] = (u, b, l) => disc.free(u, { cat: k, pid: String(b?.pid || k).slice(0, 40) }, l); };
    D('gold', 'gold', 100_000, 'Altın'); D('diamond', 'diamond', 100, 'Elmas'); D('training', 'speedTraining', 90, '% süre'); D('scout', 'speedScout', 90, '% süre'); D('stadium', 'speedStadium', 90, '% süre'); D('health', 'healthPct', 90, '% süre'); D('fitness', 'fitness', 100, 'puan'); D('morale', 'morale', 100, 'puan'); D('analysis'); D('time');
    adm.bind.penalty = { get: async () => ({ limit: (await disc.cfg()).catAdsPerDay, max: 20 }), set: async (p) => { if (p.limit !== undefined) await disc.setCfg({ catAdsPerDay: p.limit }); } }; const PK = ['yellowAcc', 'secondYellow', 'redNormal', 'redSevere', 'board']; freeFn.penalty = (u, b, l) => (typeof b?.pen === 'string' && PK.includes(b?.kind) ? disc.free(u, { cat: 'penalty', pid: String(b.pid || '').slice(0, 40), pen: b.pen.slice(0, 120), kind: b.kind }, l) : Promise.resolve({ error: 'invalid' }));
    adm.bind.adpack = { get: async () => ({ limit: (await adpack.cfg()).daily, max: S.ADPACK_DAILY_MAX }), set: async (p, by, rs) => { if (p.limit !== undefined) { const o: any = await adpack.setCfg({ ...(await adpack.cfg()), daily: p.limit }, by, rs); return o.error ? { error: o.error } : undefined; } } }; freeFn.adpack = (u, b, l) => adpack.free(u, b?.gender, l);
    adm.bind.clanDon = { get: async () => { const d = await clans.donAdCfg(); return { limit: d.perDay, max: 20, reward: d.reward, rewardMax: 100_000, unit: 'Altın' }; }, set: async (p) => { const d = await clans.donAdCfg(); await store.kvPut('clan:donad', { reward: p.reward ?? d.reward, perDay: p.limit ?? d.perDay }); } }; freeFn.clanDon = (u, _b, l) => clans.donFree(u, l); clans.donFreeLimit = async () => ((await adm.mode('clanDon')) === 'free' ? adm.freeLimit('clanDon') : undefined);
    adm.bind.vd = { get: async () => ({ limit: (await vd.cfg()).dailyAdLimit, max: 200 }), set: async (p, by, rs) => { const o: any = await vd.setCfg({ ...(await vd.cfg()), dailyAdLimit: p.limit }, by, rs); return o.ok ? undefined : { error: o.err }; } }; freeFn.vd = (u, b, l) => vd.freeUse(u, String(b?.pid || ''), l);
    adm.alert = (t) => adminFeed.push('ads', t, 'c:adsmgr'); const tm = setInterval(() => { void adm.tick().catch(() => undefined); }, 60_000); (tm as any).unref?.(); void adm.tick().catch(() => undefined); }
  { const wrap = (o: any, m: string, kind: any, uidAt = 0) => { const f = o[m].bind(o); o[m] = async (...a: any[]) => { const r = await f(...a); if (r && !r.error) void clanStats.mark(Number(a[uidAt]), kind).catch(() => undefined); return r; }; }; wrap(clans, 'donate', 'donate'); wrap(clans, 'checkin', 'task'); wrap(clans, 'practiceFinish', 'task'); wrap(war, 'startMatch', 'war'); }
  const convertedSims = async () => { const out = new Set<number>(); for (const x of await store.kvList('simclan:real:')) { const id = Number(String(x.key).split(':').pop()); const c = await clans.getPublic(id); if (c && Object.keys(c.members || {}).length && (await clans.origin(id))) out.add(simNo((x.value as any)?.sid || '')); } return out; };
  const simWeekScore = async (n: number, wk: number) => { const d = (await store.kvGet(`simwarw:${n}:${wk}`)) as PtsDoc | undefined; return { score: warScore(d, (await clans.cfg()).war.rankMult ?? 20), sub: d?.mw || 0 }; };
  airv.clanSrc = { score: simWeekScore, hasHistory: async (n) => (((await store.kvGet(`simwar:${n}`)) as any)?.played || 0) > 0, converted: convertedSims };
  clans.weekOf = () => grank.clanWeek(); clans.calcOn = () => grank.calculating().on; clans.liveWeek = async () => { const f = async (scope: 'clan' | 'user') => { const b = await grank.board(0, { scope, cat: 'sport', period: 'wk', size: 10 }); return 'error' in b ? [] : b.rows.filter((r) => r.score > 0).map((r) => ({ rank: r.rank, id: r.id, userId: r.id, name: r.clubName && r.sim && scope === 'user' ? r.clubName : r.name, tag: r.tag || r.clan?.tag, crest: r.crest || (r.sim && r.logo ? `ai:${r.logo}` : ''), score: r.score })); }; return { week: grank.weekInfo().key, live: true, ...(grank.calculating().on ? { calculating: true } : {}), endsAt: grank.weekInfo().endsAt, clans: await f('clan'), users: await f('user') }; }; war.onSettled = () => { grank.invalidate(); fxRef?.invalidate(); }; cnames.simNames = async () => (await airv.rows('user').catch(() => [])).map((r: any) => String(r.club || r.name || '')).filter(Boolean);
  const simClans = new SimClans(store, airv, clans, cfg.now || Date.now); simClans.audit = (e) => adminAuth.audit(e); clans.sim = simClans; simClans.stats = clanStats; simClans.score = async (n) => (await simWeekScore(n, S.weekKey((cfg.now || Date.now)()))).score;
  simClans.notify = async (u, key, tpl, params) => { await (pushRef as any)?.notify(u, key, { tpl, go: 'clan', params }).catch(() => undefined); };
  { const tm = setInterval(() => { void simClans.settle().catch(() => undefined); }, 30_000); (tm as any).unref?.(); }
  app.post('/api/clan/sim/apply', auth, async (q, r) => { const u = (q as any).user; await simClans.settle(u.id).catch(() => 0); const o: any = await simClans.apply(u.id, u.username || '', String(q.body?.sid || ''), q.body?.note); r.status(o.error ? ({ not_found: 404, already_pending: 409, already_in_clan: 409 } as any)[o.error] || 400 : 200).json(o.error ? o : { ok: true, id: o.app.id, decideAt: o.app.decideAt, status: 'pending' }); });
  app.post('/api/clan/sim/cancel', auth, async (q, r) => { const o: any = await simClans.cancel((q as any).user.id, String(q.body?.id || '')); r.status(o.error ? 400 : 200).json(o); });
  app.get('/api/clan/sim/welcome', auth, async (q, r) => { const u = (q as any).user; await simClans.settle(u.id).catch(() => 0); r.json(await simClans.welcome(u.id)); });
  app.post('/api/clan/sim/welcome/ack', auth, async (q, r) => r.json(await simClans.ackWelcome((q as any).user.id, String(q.body?.id || ''))));
  /* V4.3.237: sohbet ve sıralamadaki yapay zekâ klanlarının kimliği negatiftir; klan detayı gerçek klanla aynı biçimde döner (önceden yanıt yoktu, istemci "sunucuya ulaşılamadı" gösteriyordu) */
  app.get('/api/clans/:id(-\\d+)', auth, rateLimit({ windowMs: 60_000, limit: 120, standardHeaders: true, legacyHeaders: false }), async (q, r) => { const id = Number(q.params.id), uid = (q as any).user.id; const row = (await airv.rows('clan').catch(() => [])).find((x) => x.id === id); const c = row && (await simClans.all()).find((x) => x.sid === row.simId); if (!row || !c) return r.status(404).json({ error: 'not_found' });
    const w = (await clans.weekOf?.().catch(() => null))?.get(id); const pend = (await simClans.mine(uid)).some((a) => a.sid === c.sid && a.status === 'pending'); const stat = await clanStats.forClan({ sid: c.sid }).catch(() => undefined);
    r.json({ ...c, id, simId: c.id, crest: `ai:${c.logo}`, rank: w?.rank || 0, ranked: !!w?.rank, points: clans.calcOn?.() ? 0 : row.score, ...(clans.calcOn?.() ? { calculating: true, rankStatus: 'Puanlar hesaplanıyor' } : {}), stats: { wins: c.warW, draws: 0, losses: c.warL, streak: 0 }, members: [], stat, viewer: { mine: false, inClan: !!(await clans.clanIdOf(uid)), status: pend ? 'pending' : null, retryAfter: 0 } }); });
  app.get('/api/clan/sim/:sid', auth, async (q, r) => { const o = await simClans.get(String(q.params.sid), (q as any).user.id); o ? r.json(clans.calcOn?.() ? { ...o, points: 0, calculating: true } : o) : r.status(404).json({ error: 'not_found' }); });
  app.get('/admin/simclans/cfg', admin, async (_q, r) => r.json({ cfg: await simClans.cfg() }));
  app.put('/admin/simclans/cfg', admin, async (q, r) => { const o = await simClans.setCfg(q.body || {}, 'console'); r.status(o.ok ? 200 : 400).json(o); });
  app.get('/admin/wars/seed', admin, async (_q, r) => { const sims = await (war as any).simList(true); const plan = ((await store.kvGet('warseed:plan')) as any)?.quota || {}; const rows = []; for (const x of sims) { const n = Number(String(x.sid).replace(/\D/g, '')); const sums = await war.log.sums(-n); rows.push({ n, name: x.name, tag: x.tag, played: sums.length, seeded: (await war.seedHistory(n, 400)).filter((h: any) => h.src === 'seed').length, left: plan[n] || 0, off: !!((await store.kvGet(`waradm:-${n}`)) as any)?.off }); } r.json({ cfg: await war.seedCfg(), left: Object.values(plan).reduce((a: number, b: any) => a + Number(b), 0), auto: !!(await store.kvGet('warseed:auto:v1')), rows }); });
  app.put('/admin/wars/seed-cfg', admin, async (q, r) => { const b = q.body || {}; r.json(await war.setSeedCfg({ strong: b.strong, mid: b.mid, low: b.low, days: b.days })); });
  app.post('/admin/wars/seed', admin, async (q, r) => { const id = q.body?.clanId === undefined ? undefined : Number(q.body.clanId); const cnt = q.body?.count === undefined ? undefined : Number(q.body.count); if ((id !== undefined && !Number.isInteger(id)) || (cnt !== undefined && !(Number.isInteger(cnt) && cnt >= 1 && cnt <= 100))) return void r.status(400).json({ error: 'bad_input' }); r.json(await war.seedPlan(id, cnt)); });
  app.post('/admin/wars/recalc', admin, async (_q, r) => r.json(await war.seedRecalc()));
  app.get('/admin/wars/seed/history', admin, async (q, r) => { const n = Number(q.query.clan); if (!Number.isInteger(n) || n <= 0) return void r.status(400).json({ error: 'bad_clan' }); r.json({ items: await war.seedHistory(n, 80) }); });
  app.put('/admin/wars/clan-auto', admin, async (q, r) => { const id = Number(q.body?.clanId); if (!Number.isInteger(id) || id === 0) return void r.status(400).json({ error: 'bad_clan' }); r.json(await war.adminSetClanAuto(id, !!q.body?.off)); });
  app.get('/admin/autowar', admin, async (_q, r) => r.json(await autoWar.adminList()));
  app.put('/admin/autowar/cfg', admin, async (q, r) => { const o: any = await autoWar.setCfg(q.body || {}, String((q as any).admin?.name || 'admin')); r.status(o.error ? 400 : 200).json(o); });
  app.get('/admin/autowar/log', admin, async (q, r) => { const c = Number(q.query.clan); r.json({ items: (await autoWar.logOf(Number.isInteger(c) && c > 0 ? c : undefined, 300)).map(AutoWar.describe) }); });
  app.post('/admin/autowar/clan/:id/stop', admin, async (q, r) => { const id = Number(q.params.id); if (!Number.isInteger(id) || id <= 0) return void r.status(400).json({ error: 'bad_clan' }); const o: any = await autoWar.adminStop(id, q.body?.stop !== false, String(q.body?.reason || ''), String((q as any).admin?.name || 'admin')); r.status(o.error ? 400 : 200).json(o); });
  app.post('/admin/autowar/clan/:id/renew-off', admin, async (q, r) => { const id = Number(q.params.id); if (!Number.isInteger(id) || id <= 0) return void r.status(400).json({ error: 'bad_clan' }); const o: any = await autoWar.adminRenewOff(id, String((q as any).admin?.name || 'admin')); r.status(o.error ? 404 : 200).json(o); });
  app.get('/admin/wars', admin, async (q, r) => r.json({ items: await war.adminList(q.query.status === 'done' ? 'done' : 'active', q.query.auto !== '0') }));
  app.get('/admin/simclans/track', admin, async (_q, r) => r.json(await simClans.track()));
  app.get('/admin/simclans/list', admin, async (_q, r) => r.json({ items: await simClans.list(0) }));
  app.put('/admin/simclans/:sid', admin, async (q, r) => { const o = await simClans.setOvr(String(q.params.sid), { desc: q.body?.desc, minLevel: q.body?.minLevel }, q.body?.reason, 'console'); r.status(o.ok ? 200 : 400).json(o); });
  airv.ctx = {
    realActive: (s, wk) => grank.realCount(s, wk),
    realNames: async () => { const names = new Set<string>(), clubs = new Set<string>(), cl = new Set<string>(); for (const u of await store.listUsers()) { names.add(String(u.username || '')); const c = await store.clubOf(u.id); if (c?.name) clubs.add(c.name); } const tg = new Set<string>(); for (const c of await clans.listClans()) { cl.add(c.name); if ((c as any).tag) tg.add(String((c as any).tag)); } return { names, clubs, clans: cl, tags: tg } as any; },
    counts: async () => { const us = await store.listUsers(); const t = (cfg.now || Date.now)(); let dau = 0, wau = 0; for (const u of us) { const l = ((await store.kvGet(`ulog:${u.id}`)) as { at: number }[] | undefined) || []; const last = l.length ? l[l.length - 1].at : 0; if (t - last < 86_400_000) dau++; if (t - last < 7 * 86_400_000) wau++; } return { registered: us.filter((u) => !u.guest).length, dau, wau, realRanked: await grank.realCount('user', S.weekKey(t)), realClans: (await clans.listClans()).filter((c) => c.members && Object.keys(c.members).length).length }; },
  };
  // V4.3.11: klan istatistikleri (başarı oranı, 7 günlük aktiflik, AI üye dağılımı) — yönetim
  // V4.3.13: yönetimden tek/toplu altın-elmas hediyesi (oyuncuya bildirim + "Al" butonu)
  app.get('/admin/gifts', admin, async (_q, r) => r.json({ items: await promoRef!.directLog() }));
  app.post('/admin/gifts', admin, async (q, r) => { const b = q.body || {}; const reason = String(b.reason || '').trim(); if (reason.length < 3) return r.status(400).json({ error: 'reason_required' }); if (b.confirm !== true) return r.status(400).json({ error: 'confirm_required' });
    let uids: number[] = []; if (b.all === true) uids = (await store.listUsers()).filter((u: any) => !u.banned && !u.guest).map((u: any) => u.id); else uids = [...new Set((Array.isArray(b.uids) ? b.uids : []).map(Number).filter((x: number) => Number.isInteger(x) && x > 0))] as number[];
    const ex: number[] = []; for (const u of uids) if (await store.byId(u)) ex.push(u); if (!ex.length) return r.status(400).json({ error: 'no_users' });
    const o: any = await promoRef!.grantDirect(ex, Number(b.gold) || 0, Number(b.diamonds) || 0, String(b.title || 'Yönetim hediyesi'), String((q as any).admin?.name || 'admin')); if (o.error) return r.status(400).json(o);
    adminAuth.audit({ method: 'GAME', path: 'gift.grant', admin: String((q as any).admin?.name || 'admin'), target: b.all ? 'all' : ex.join(',').slice(0, 80), after: { gold: b.gold, diamonds: b.diamonds, n: o.n }, reason, status: 200 });
    const txt = `${Number(b.gold) ? Number(b.gold).toLocaleString('tr-TR') + ' altın' : ''}${Number(b.gold) && Number(b.diamonds) ? ' + ' : ''}${Number(b.diamonds) ? Number(b.diamonds).toLocaleString('tr-TR') + ' elmas' : ''}`;
    for (const u of ex.slice(0, 20000)) void (pushRef as any)?.notify(u, `gift:${o.batch}`, { tpl: 'gift', go: 'giftCode', params: { name: `${String(b.title || 'Yönetim hediyesi').slice(0, 60)}: ${txt}` } }).catch(() => undefined);
    r.json(o); });
  app.get('/admin/feed', admin, async (q, r) => r.json(await adminFeed.list(Math.max(0, Number(q.query.since) || 0))));
  // V4.3.11: yetkili (rol sahibi) hesapların şikâyet/vaka istatistikleri
  app.get('/admin/staff-reports', admin, async (_q, r) => { const mem: any[] = await roles.members(); const staff = mem.filter((m) => m.role).map((m) => ({ id: m.id, name: m.username, role: m.role })); const cl = await socialSvc.staffStats(staff); const perf: any = await casesRef!.performance(); const rows = cl.map((s: any) => { const c = (perf.rows || []).find((x: any) => x.uid === s.id); const acc = s.violation + (c?.approved || 0), dec = s.violation + s.dismissed + (c?.approved || 0) + (c?.rejected || 0); return { ...s, cases: c ? { opened: c.opened, approved: c.approved, rejected: c.rejected, pending: c.pending, approvalRate: c.approvalRate } : null, successPct: dec ? Math.round((acc / dec) * 100) : null }; }); r.json({ staff: rows }); });
  app.get('/admin/staff-reports/:uid', admin, async (q, r) => { const uid = Number(q.params.uid); const l = (((await store.kvGet('soc:reports')) as any[]) || []).filter((x) => x.by === uid).slice(-100).reverse(); const nm = async (x: any) => { const u: any = await store.byId(x.target).catch(() => undefined); return x.kind === 'clan' ? `Klan #${x.target}` : u?.username || `#${x.target}`; }; const items = []; for (const x of l) items.push({ id: x.id, ticket: x.ticket, kind: x.kind, category: x.category, reason: x.reason, target: x.target, targetName: await nm(x), at: x.at, state: x.state, action: x.action }); const perf: any = await casesRef!.performance({ staff: uid }); r.json({ items, cases: (perf.rows || [])[0] || null }); });
  app.get('/admin/clanstats', admin, async (_q, r) => { const c = await clanStats.cfg(); const rows: any[] = []; for (const cl of await clans.listClans()) { const n = Object.keys(cl.members).length; if (!n) continue; const st = await clanStats.forClan({ id: cl.id }); rows.push({ key: String(cl.id), name: cl.name, tag: cl.tag, sim: false, members: n, cap: S.memberCap(cl.centerLevel), st }); }
    const sims = await simClans.all(); for (const x of sims) { const st = await clanStats.forClan({ sid: x.sid }); rows.push({ key: x.sid, name: x.name, tag: x.tag, sim: true, members: x.memberCount, cap: x.cap, st }); }
    const dist = c.dist.map((d, i) => ({ ...d, count: sims.filter((x) => x.memberCount >= d.min && x.memberCount <= d.max).length })); const real = rows.filter((x) => !x.sim);
    r.json({ cfg: c, rows, dist, summary: { realClans: real.length, aiClans: sims.length, full: rows.filter((x) => x.members >= x.cap).length, avgRealActivity: real.length ? Math.round(real.reduce((a, x) => a + x.st.activity.pct, 0) / real.length) : null } }); });
  app.put('/admin/clanstats/cfg', admin, async (q, r) => { const o = await clanStats.setCfg(q.body || {}, who(q)); r.status(o.ok ? 200 : 400).json(o); });
  app.post('/admin/clanstats/redistribute', admin, async (q, r) => { const sims = await simClans.all(); const o = await clanStats.redistribute(sims.map((x) => x.sid), who(q), String(q.body?.reason || '')); r.status(o.ok ? 200 : 400).json(o); });
  app.get('/admin/clans/integrity', admin, async (_q, r) => r.json(await clans.repairOrigins()));
  app.get('/admin/airivals/cfg', admin, async (_q, r) => r.json({ cfg: await airv.cfg(), stats: await airv.stats() }));
  app.put('/admin/airivals/cfg', admin, async (q, r) => { const o = await airv.setCfg({ ...(q.body?.cfg || {}), reason: q.body?.reason }, who(q)); r.status(o.ok ? 200 : 400).json(o); });
  app.get('/admin/airivals/list', admin, async (q, r) => r.json(await airv.list(q.query.scope === 'clan' ? 'clan' : 'user')));
  app.get('/admin/clubnames', admin, async (q, r) => r.json({ rows: await cnames.search(String(q.query.q || '')), dups: await cnames.dups(), cfg: await cnames.cfg() }));
  app.get('/admin/clubnames/history/:id', admin, async (q, r) => r.json({ history: await cnames.history(Number(q.params.id)) }));
  app.put('/admin/clubnames/cfg', admin, async (q, r) => { const o = await cnames.setCfg(q.body || {}, String((q as any).adminName || 'admin')); r.status(o.ok ? 200 : 400).json(o); });
  app.post('/admin/clubnames/backfill', admin, async (_q, r) => r.json(await cnames.backfill()));
  app.post('/admin/clubnames/rename', admin, async (q, r) => { const uid = Number(q.body?.uid); const reason = String(q.body?.reason || ''); if (!Number.isInteger(uid) || reason.trim().length < 3) return r.status(400).json({ error: 'invalid' }); const o = await cnames.claim(uid, q.body?.name, { source: 'admin', actor: String((q as any).adminName || 'admin'), reason }); if (!o.ok) return r.status(o.err === 'taken' ? 409 : 400).json(o); await store.kvPut(`cname:force:${uid}`, { name: o.value, at: Date.now(), reason }); r.json(o); });
  app.get('/admin/airivals/preview', admin, async (q, r) => { const sc = q.query.scope === 'clan' ? 'clan' : 'user'; const ai = await airv.rows(sc); const real = (await grank.board(0, { scope: sc, cat: 'sport', period: 'wk', size: 50, ai: false }) as any).rows || []; r.json({ preview: true, merged: [...real.map((x: any) => ({ name: x.name, score: x.score, sim: false })), ...ai.map((x) => ({ name: x.name, score: x.score, sim: true, logo: x.logo, simId: x.simId, club: x.club, lvl: x.lvl }))].sort((a, b) => b.score - a.score).slice(0, 60) }); });
  app.put('/admin/airivals/:scope/:sid', admin, async (q, r) => { const o = await airv.edit(q.params.scope === 'clan' ? 'clan' : 'user', String(q.params.sid), q.body || {}, who(q)); r.status(o.ok ? 200 : 400).json(o); });
  app.post('/admin/airivals/:scope', admin, async (q, r) => { const o = await airv.create(q.params.scope === 'clan' ? 'clan' : 'user', q.body || {}, who(q)); r.status(o.ok ? 200 : 400).json(o); });
  app.post('/admin/airivals/:scope/regenerate', admin, async (q, r) => { const o = await airv.regenerate(q.params.scope === 'clan' ? 'clan' : 'user', who(q), String(q.body?.reason || '')); r.status(o.ok ? 200 : 400).json(o); });
  app.get('/admin/rank/cfg', admin, async (_q, r) => r.json({ cfg: await grank.cfg(), cats: { user: USER_CATS, clan: CLAN_CATS } }));
  app.put('/admin/rank/cfg', admin, async (q, r) => { const o = await grank.setCfg(q.body || {}, who(q)); r.status(o.ok ? 200 : 400).json(o); });
  const eco = new EcoCfgService(store, cfg.now || Date.now, (e) => adminAuth.audit(e));
  app.get('/api/eco/cfg', rateLimit({ windowMs: 60_000, limit: 120, standardHeaders: true, legacyHeaders: false }), async (_q, r) => { r.set('Cache-Control', 'public, max-age=30'); const c = await eco.cfg(); r.json({ cfg: { v: c.v, td: c.td, packs: c.packs, obs: c.obs, gen: c.gen, packFx: c.packFx } }); });
  app.get('/admin/eco/cfg', admin, async (_q, r) => r.json({ cfg: await eco.cfg(), history: await eco.history() }));
  app.put('/admin/eco/cfg', admin, async (q, r) => { const o = await eco.set(q.body?.cfg || {}, who(q), String(q.body?.reason || ''), q.body?.preview === true); r.status(o.ok ? 200 : 400).json(o); });
  // TD satış kaydı (istemci yerel ekonomiyi yürütür; sunucu gerçek olayı idempotent kaydeder, aralık dışı tutarları işaretler)
  app.post('/api/me/td/sale', auth, rateLimit({ windowMs: 60_000, limit: 30, standardHeaders: true, legacyHeaders: false }), async (q, r) => {
    const u = (q as any).user; const b = q.body || {}; const opId = String(b.opId || ''); if (!/^[\w:.-]{6,80}$/.test(opId)) return r.status(400).json({ error: 'bad_op' });
    const n = (v: any) => (Number.isFinite(Number(v)) ? Math.round(Number(v)) : undefined); const stars = n(b.stars) as number; const c = await eco.cfg(); const rng = c.td.star[String(stars) as '1'];
    if (!rng || n(b.gross) == null || n(b.net) == null) return r.status(400).json({ error: 'bad_input' });
    const flagged = (n(b.gross) as number) > rng[1] * (c.td.sellMaxPct / 100) * 1.01 || (n(b.net) as number) > (n(b.gross) as number) || (n(b.gross) as number) < 0;
    const rec = { opId, uid: u.id, at: (cfg.now || Date.now)(), coachId: String(b.coachId || '').slice(0, 40), name: String(b.name || '').slice(0, 40), gen: n(b.gen), stars, gross: n(b.gross), deduction: n(b.deduction), severance: n(b.severance), net: n(b.net), active: !!b.active, balBefore: n(b.balBefore), balAfter: n(b.balAfter), flagged };
    if (!(await store.kvPutIfAbsent(`tdsale:${u.id}:${opId}`, rec))) return r.json({ ok: true, dup: true });
    await store.kvUpdate<any[]>(`tdsales:${u.id}`, (l) => [rec, ...(l || [])].slice(0, 200)); if (flagged) adminAuth.audit({ method: 'GAME', path: 'td.sale.flagged', admin: `player:${u.id}`, target: u.id, reason: `TD satış tutarı aralık dışı (${rec.gross} / ${stars}★)`, status: 200 }); r.json({ ok: true, dup: false, flagged });
  });
  // Gözlemci araştırması reklam hızlandırma: kalan süre sunucuda hesaplanır; araştırma başına hak sayısı + günlük sınır; aynı olay tek kez (opId).
  app.post('/api/me/scout/ad', auth, rateLimit({ windowMs: 60_000, limit: 20, standardHeaders: true, legacyHeaders: false }), async (q, r) => {
    const u = (q as any).user; const b = q.body || {}; const rid = String(b.researchId || ''); const opId = String(b.opId || ''); const left = Number(b.leftMs);
    if (!/^[\w:.-]{3,80}$/.test(rid) || !/^[\w:.-]{6,80}$/.test(opId) || !Number.isFinite(left) || left < 0 || left > 6 * 3600_000) return r.status(400).json({ error: 'bad_input' });
    const o = (await eco.cfg()).obs; const now = (cfg.now || Date.now)(); const day = new Date(now).toISOString().slice(0, 10);
    if (!o.adEnabled) return r.status(403).json({ error: 'ad_disabled' }); const prev = await store.kvGet(`scoutadop:${u.id}:${opId}`); if (prev) return r.json({ ...prev, dup: true });
    if (left < o.minRemainingSec * 1000) return r.status(409).json({ error: 'too_short' });
    const used = (await store.kvGet(`scoutad:${u.id}:${rid}`)) || 0; if (used >= o.adsPerResearch) return r.status(409).json({ error: 'ad_used' });
    const dk = `scoutadday:${u.id}:${day}`; const dn = (await store.kvGet(dk)) || 0; if (dn >= o.dailyAdLimit) return r.status(409).json({ error: 'daily_limit' });
    const newLeft = Math.round(left * (1 - o.adReducePct / 100)); const rec = { ok: true, dup: false, researchId: rid, pct: o.adReducePct, leftMs: Math.round(left), newLeftMs: newLeft, cutMs: Math.round(left) - newLeft, endAt: now + newLeft, at: now };
    if (!(await store.kvPutIfAbsent(`scoutadop:${u.id}:${opId}`, rec))) return r.json({ ...rec, dup: true });
    await store.kvPut(`scoutad:${u.id}:${rid}`, used + 1); await store.kvPut(dk, dn + 1); r.json(rec);
  });
  const curMig = new CurrencyMig(store, cfg.now || Date.now, (e) => adminAuth.audit(e));
  // KART GELİŞTİRME: ayar (herkese açık), işlem kaydı (oturumlu, tekil opId), yönetim paneli
  const upg = new CardUpgradeService(store, cfg.now || Date.now, async (u, id) => { const l = await gm.mine(String(u)); if (l.some((x) => x.assetId === id && ['checking', 'waiting', 'active'].includes(x.status))) return true; return td.assetBusy(id); });
  app.get('/api/upg/cfg', rateLimit({ windowMs: 60_000, limit: 120, standardHeaders: true, legacyHeaders: false }), async (_q, r) => r.json({ cfg: await upg.cfg() }));
  app.post('/api/upg/commit', auth, rateLimit({ windowMs: 60_000, limit: 30, standardHeaders: true, legacyHeaders: false }), async (q, r) => { const o = await upg.commit(String(gmUser(q)), q.body); r.status(o.ok ? 200 : 400).json(o); });
  app.get('/admin/upg', admin, async (_q, r) => r.json(await upg.view()));
  app.put('/admin/upg', admin, async (q, r) => { const o = await upg.setCfg(q.body?.cfg, who(q)); r.status(o.ok ? 200 : 400).json(o); });
  app.get('/api/eco/currency', async (_q, r) => { const m = await curMig.view(); r.json({ symbol: m ? '$' : 'TL', since: m?.since ?? null }); });
  app.get('/admin/eco/currency', admin, async (_q, r) => r.json({ mig: await curMig.view() }));
  app.post('/admin/eco/currency/migrate', admin, async (q, r) => { const o = await curMig.migrate(who(q), String(q.body?.reason || '')); r.status(o.ok ? 200 : 400).json(o); });
  app.post('/admin/eco/currency/rollback', admin, async (q, r) => { const o = await curMig.rollback(who(q), String(q.body?.reason || '')); r.status(o.ok ? 200 : 400).json(o); });
  const tacc = new TestAccess(store, cfg.now || Date.now, (e) => adminAuth.audit(e)); grank.isolate = (uid) => tacc.isolated(uid);
  app.get('/api/me/test-access', auth, async (q, r) => r.json(await tacc.status((q as any).user.id)));
  app.post('/api/me/test-access/use', auth, rateLimit({ windowMs: 60_000, limit: 30, standardHeaders: true, legacyHeaders: false }), async (q, r) => { const o = await tacc.use((q as any).user.id, String(q.body?.key || '')); r.status(o.ok ? 200 : o.err === 'bad_key' ? 400 : 403).json(o); });
  app.get('/admin/test-access/:uid', admin, async (q, r) => r.json(await tacc.view(Number(q.params.uid))));
  app.put('/admin/test-access/:uid', admin, async (q, r) => { const o = await tacc.grant(Number(q.params.uid), q.body || {}, who(q)); r.status(o.ok ? 200 : 400).json(o); });
  app.delete('/admin/test-access/:uid', admin, async (q, r) => { const o = await tacc.revoke(Number(q.params.uid), String(q.body?.reason || q.query.reason || ''), who(q)); r.status(o.ok ? 200 : 400).json(o); });
  // İsim efektleri: herkese açık (girişsiz) küçük görünüm; yazma yolu yalnız yönetici ayarı (gerekçe + denetim).
  const rankFx = new RankFx(store, grank, cfg.now || Date.now, (e) => adminAuth.audit(e)); fxRef = rankFx;
  app.get('/api/rankfx', rateLimit({ windowMs: 60_000, limit: 120, standardHeaders: true, legacyHeaders: false }), async (_q, r) => { r.set('Cache-Control', 'public, max-age=15'); r.json(await rankFx.view()); });
  const np = new NewPlayer(store, cfg.now || Date.now, (e) => adminAuth.audit(e), async (u) => !!(await tacc.status(u)).active);
  const npLim = rateLimit({ windowMs: 60_000, limit: 60, standardHeaders: true, legacyHeaders: false });
  // V4.0.8 Aşama 47–50: gerçek sponsorluk (varsayılan yalnız owner; sponsor.manage / sponsor.finance rolleri ayrı)
  const rsp = new RealSponsors(store, cfg.now || Date.now, (e) => adminAuth.audit(e)); const fin = (q: any) => adminCan(q.admin?.roles || [], 'sponsor.finance');
  const hideFin = (d: any) => { const { amount, payments, secret, contact, payDue, paid, remaining, pay, currency, ...rest } = d; void amount; void payments; void secret; void contact; void payDue; void paid; void remaining; void pay; void currency; return rest; };
  app.get('/admin/sponsor/deals', admin, async (q, r) => { const l = await rsp.list(); r.json({ deals: fin(q) ? l : l.map(hideFin), finance: fin(q), expiring: await rsp.expiring() }); });
  app.post('/admin/sponsor/deals', admin, async (q, r) => { const b = { ...(q.body || {}) }; if (!fin(q)) for (const k of ['amount', 'currency', 'payDue', 'contact', 'secret']) delete b[k]; const o = await rsp.save(b, who(q)); r.status(o.ok ? 200 : 400).json(o.ok ? { ...o, deal: fin(q) ? o.deal : hideFin(o.deal) } : o); });
  app.post('/admin/sponsor/deal/payment', admin, async (q, r) => { const o = await rsp.addPayment(String(q.body?.id || ''), Number(q.body?.amount), String(q.body?.note || ''), q.body?.at ? Number(q.body.at) : undefined, who(q)); r.status(o.ok ? 200 : 400).json(o); });
  app.post('/admin/sponsor/image', admin, async (q, r) => { const o = await rsp.putImage(String(q.body?.data || ''), who(q)); r.status(o.ok ? 200 : 400).json(o); });
  app.get('/admin/sponsor/stats', admin, async (_q, r) => r.json({ rows: await rsp.stats(), note: 'Yalnız gerçek kayıtlar; önizleme ve test gösterimi sayılmaz.' }));
  app.get('/admin/sponsor/stats.csv', admin, async (_q, r) => { r.setHeader('content-type', 'text/csv; charset=utf-8'); r.send(await rsp.statsCsv()); });
  app.get('/admin/sponsor/revenue', admin, async (_q, r) => r.json(await rsp.revenue()));
  app.get('/admin/sponsor/prices', admin, async (_q, r) => r.json({ prices: await rsp.prices(), packages: await rsp.packages() }));
  app.put('/admin/sponsor/prices', admin, async (q, r) => { const o = await rsp.setPrices(q.body || {}, who(q)); r.status(o.ok ? 200 : 400).json(o); });
  app.put('/admin/sponsor/packages', admin, async (q, r) => { const o = await rsp.setPackages(q.body?.packages, who(q)); r.status(o.ok ? 200 : 400).json(o); });
  app.post('/admin/sponsor/calc', admin, async (q, r) => r.json(rsp.calc(q.body || {})));
  app.get('/admin/sponsor/offers', admin, async (_q, r) => r.json({ offers: await rsp.offers() }));
  app.post('/admin/sponsor/offers', admin, async (q, r) => { const o = await rsp.saveOffer(q.body || {}, who(q)); r.status(o.ok ? 200 : 400).json(o); });
  app.post('/admin/sponsor/offer/accept', admin, async (q, r) => { const o = await rsp.acceptToDeal(String(q.body?.id || ''), who(q)); r.status(o.ok ? 200 : 400).json(o); });
  app.get('/admin/sponsor/offer/pdf', admin, async (q, r) => { const b = await rsp.offerPdf(String(q.query.id || '')); if (!b) return r.status(404).json({ ok: false, err: 'not_found' }); r.setHeader('content-type', 'application/pdf'); r.setHeader('content-disposition', 'attachment; filename="sponsorluk-teklifi.pdf"'); r.send(b); });
  app.get('/api/sponsors/public', async (_q, r) => { r.setHeader('cache-control', 'public, max-age=30'); r.json(await rsp.publicView()); });
  app.get('/api/sponsors/img/:id', async (q, r) => { const i = await rsp.image(String(q.params.id)); if (!i) return r.status(404).end(); r.setHeader('content-type', i.mime); r.setHeader('cache-control', 'public, max-age=3600'); r.send(i.buf); });
  app.post('/api/sponsors/event', auth, async (q, r) => { const b = z.object({ deal: z.string().max(40), slot: z.string().max(30), kind: z.enum(['show', 'click', 'skip', 'complete']), ms: z.number().int().min(0).max(60_000).optional() }).safeParse(q.body); if (!b.success) return r.status(400).json({ ok: false, err: 'bad_input' }); const o = await rsp.record((q as any).user.id, b.data.deal, b.data.slot, b.data.kind, b.data.ms || 0); r.status(o.ok ? 200 : 400).json(o); });
  const cev = new CareerEvents(store, cfg.now || Date.now, (e) => adminAuth.audit(e));
  app.post('/api/events/today', auth, npLim, async (q, r) => { const b = z.object({ level: z.number().int().min(1).max(100), bench: z.object({ id: z.string().max(60), name: z.string().max(60) }).nullable().optional(), youthOk: z.boolean().optional() }).safeParse(q.body); if (!b.success) return r.status(400).json({ ok: false, err: 'bad_input' }); r.json(await cev.today((q as any).user.id, b.data as any)); });
  app.post('/api/events/choose', auth, npLim, async (q, r) => { const b = z.object({ id: z.string().min(3).max(60), option: z.string().min(1).max(20) }).safeParse(q.body); if (!b.success) return r.status(400).json({ ok: false, err: 'bad_input' }); const o = await cev.choose((q as any).user.id, b.data.id, b.data.option); r.status(o.ok ? 200 : 400).json(o); });
  app.post('/api/events/claim', auth, npLim, async (q, r) => { const b = z.object({ id: z.string().min(3).max(60), won: z.number().int().min(0).max(10), played: z.number().int().min(0).max(10) }).safeParse(q.body); if (!b.success) return r.status(400).json({ ok: false, err: 'bad_input' }); const o = await cev.claim((q as any).user.id, b.data.id, { won: b.data.won, played: b.data.played }); r.status(o.ok ? 200 : 400).json(o); });
  app.get('/admin/events', admin, async (_q, r) => r.json({ cfg: await cev.cfg() }));
  app.put('/admin/events', admin, async (q, r) => { const o = await cev.setCfg({ ...(q.body?.cfg || {}), reason: q.body?.reason }, who(q)); r.status(o.ok ? 200 : 400).json(o); });
  app.get('/api/np/state', auth, npLim, async (q, r) => r.json(await np.state((q as any).user.id)));
  app.post('/api/np/complete', auth, npLim, async (q, r) => { const o = await np.complete((q as any).user.id, String(q.body?.matchId || ''), Number(q.body?.idx) || 0); r.status(o.ok ? 200 : 400).json(o); });
  const rental = new Rental(store, cfg.now || Date.now, (e) => adminAuth.audit(e), (uid, pid) => disc.consumeAd(uid, 'rental', pid)); rental.limitHook = async () => ((await adm.mode('rental')) === 'free' ? adm.freeLimit('rental') : undefined);
  adm.bind.rental = { get: async () => ({ limit: Math.min((await rental.cfg()).dailyAdMax, (await disc.cfg()).limits.rental), max: 10 }), set: async (p, by, rs) => { if (p.limit === undefined) return; const o: any = await rental.setCfg({ dailyAdMax: p.limit, reason: rs }, by); if (!o.ok) return { error: o.err }; await disc.setCfg({ limits: { rental: p.limit } }); } }; freeFn.rental = (u, b, l) => disc.free(u, { cat: 'rental', pid: String(b?.pid || '').slice(0, 40) }, l);
  rental.onEnd = (uid, rec) => { void (pushRef as any)?.notify(String(uid), `rental:${rec.id}`, { tpl: 'rentalEnd', go: 'prematch', params: {} })?.catch?.(() => undefined); };
  app.get('/api/rental/state', auth, npLim, async (q, r) => { const uid = (q as any).user.id; const me = await disc.me(uid); r.json({ ...(await rental.state(uid)), adOk: me.cfg.adsEnabled && me.total < me.cfg.totalAdsPerDay && (me.cats.rental || 0) < me.cfg.limits.rental }); });
  app.post('/api/rental/start', auth, npLim, async (q, r) => { const b = z.object({ offerId: z.string().min(3).max(60), via: z.enum(['free', 'ad']) }).safeParse(q.body); if (!b.success) return r.status(400).json({ ok: false, err: 'bad_input' }); const o = await rental.start((q as any).user.id, b.data.offerId, b.data.via); r.status(o.ok ? 200 : 400).json(o); });
  app.post('/api/rental/played', auth, npLim, async (q, r) => { const b = z.object({ id: z.string().min(3).max(60), matchId: z.string().min(1).max(80) }).safeParse(q.body); if (!b.success) return r.status(400).json({ ok: false, err: 'bad_input' }); const o = await rental.played((q as any).user.id, b.data.id, b.data.matchId); r.status(o.ok ? 200 : 400).json(o); });
  app.post('/api/rental/end', auth, npLim, async (q, r) => { const b = z.object({ id: z.string().min(3).max(60) }).safeParse(q.body); if (!b.success) return r.status(400).json({ ok: false, err: 'bad_input' }); r.json(await rental.end((q as any).user.id, b.data.id)); });
  app.get('/admin/rental', admin, async (_q, r) => r.json({ cfg: await rental.cfg(), stats: await rental.stats() }));
  app.put('/admin/rental', admin, async (q, r) => { const o = await rental.setCfg({ ...(q.body?.cfg || {}), reason: q.body?.reason }, who(q)); r.status(o.ok ? 200 : 400).json(o); });
  const starter = new StarterCal(store, cfg.now || Date.now, (e) => adminAuth.audit(e), (u, rid, items, note) => shop.grantItems(u, rid, items, note));
  app.get('/api/starter/daily', auth, npLim, async (q, r) => r.json(await starter.state((q as any).user.id)));
  app.post('/api/starter/daily/claim', auth, npLim, async (q, r) => { const o = await starter.claim((q as any).user.id); r.status(o.ok ? 200 : 400).json(o); });
  /* eski uygulama sürümleri */
  app.get('/api/starter/state', auth, npLim, async (q, r) => r.json(await starter.legacyState((q as any).user.id)));
  app.post('/api/starter/claim', auth, npLim, async (q, r) => { const o = await starter.legacyClaim((q as any).user.id); r.status(o.ok ? 200 : 400).json(o); });
  app.post('/api/starter/gift', auth, npLim, async (q, r) => { const o = await starter.legacyGift((q as any).user.id); r.status(o.ok ? 200 : 400).json(o); });
  app.post('/api/starter/ack', auth, npLim, async (q, r) => { const rid = String(q.body?.rid || '').slice(0, 60); if (!rid.includes(`-${(q as any).user.id}-`)) return r.status(400).json({ ok: false, err: 'bad_input' }); r.json(await starter.ack((q as any).user.id, rid)); });
  app.get('/admin/daily-gift', admin, async (_q, r) => r.json({ cfg: await starter.cfg(), stats: await starter.stats(), bundles: S.GIFT_BUNDLES, packs: Object.fromEntries(S.PACK_TYPES.map((k) => [k, { name: S.PACK_NAME[k][0], ovr: S.PACKS[k].ovr }])) }));
  app.get('/admin/daily-gift/log', admin, async (q, r) => { const u = Number(q.query.uid) || 0; const l = await starter.log(u > 0 ? { uid: u } : { day: String(q.query.day || '') }); const nm = new Map((await store.listUsers()).map((x) => [x.id, x.username])); r.json({ total: l.length, items: l.slice(0, 500).map((x) => ({ ...x, username: nm.get(x.uid) || '', name: S.dailyName(x.reward, x.day) })) }); });
  app.put('/admin/daily-gift', admin, async (q, r) => { const o = await starter.setCfg({ enabled: q.body?.cfg?.enabled, days: q.body?.cfg?.days, reason: q.body?.reason }, who(q)); r.status(o.ok ? 200 : 400).json(o); });
  app.get('/admin/np', admin, async (_q, r) => r.json({ cfg: await np.cfg(), funnel: await np.funnel() }));
  app.put('/admin/np', admin, async (q, r) => { const o = await np.setCfg({ ...(q.body?.cfg || {}), reason: q.body?.reason }, who(q)); r.status(o.ok ? 200 : 400).json(o); });
  app.get('/api/rank/week', auth, rateLimit({ windowMs: 60_000, limit: 120, standardHeaders: true, legacyHeaders: false }), async (_q, r) => { const w = await grank.lastWeek(); r.json({ ...grank.weekInfo(), tz: 'Europe/Istanbul', last: w ? { week: w.week, closedAt: w.closedAt } : null }); });
  app.get('/admin/rank/weeks', admin, async (_q, r) => r.json({ ...grank.weekInfo(), weeks: await grank.weekHistory(12) }));
  app.get('/admin/rankfx', admin, async (_q, r) => r.json({ cfg: await rankFx.cfg(), view: await rankFx.view() }));
  app.put('/admin/rankfx', admin, async (q, r) => { const o = await rankFx.setCfg({ enabled: q.body?.enabled, intensity: q.body?.intensity, reason: q.body?.reason }, who(q)); r.status(o.ok ? 200 : 400).json(o); });
  const cstad = new ClanStadiums(clans, store, cfg.now || Date.now); registerClanStadium(app, cstad, auth); const cfacS = new ClanFacilities(clans, store, cfg.now || Date.now), cstaffS = new ClanStaff(clans, store, cfg.now || Date.now), csponS = new ClanSponsors(clans, store, cfg.now || Date.now); registerClanFacilities(app, cfacS, auth, cstaffS, csponS, new ClanMuseum(clans, store));
  /* V4.3.237: haftalık bakım, personel maaşı ve sponsor ödemeleri sayfa açılmasını beklemeden saatte bir denetlenir (hafta anahtarlı: her hafta tek işlem) */
  { const t = setInterval(() => { void (async () => { for (const x of [csponS, cfacS, cstaffS]) await x.tick().catch((e) => console.error('[clan-week]', e)); })(); }, 3_600_000); (t as any).unref?.(); }
  registerClanCal(app, new ClanCalendar(clans, war, cfg.now || Date.now), auth); // /api/clan/calendar (registerClan'dan önce: ':id' kalıplarıyla çakışmasın)
  // Yönetim konsolu (tek sayfa): /yonetim. Giriş zorunlu (admin hesabı/RBAC); sayfanın kendisi veri içermez. Kendi CSP'si (satır içi betik) yalnız bu yolda geçerlidir.
  app.get('/yonetim', (_q, r) => { const c = [pathRes(process.cwd(), '../admin-panel/console.html'), pathRes(process.cwd(), 'admin-panel/console.html'), pathRes(process.cwd(), '../../admin-panel/console.html')].find((x) => fsHas(x)); if (!c) return r.status(404).type('text/plain').send('konsol dosyası bulunamadı');
    r.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"); r.setHeader('Cache-Control', 'no-store'); r.setHeader('X-Robots-Tag', 'noindex'); r.type('html').send(fsRead(c, 'utf8')); });
  app.get('/yonetim/klasik', (_q, r) => { const c = [pathRes(process.cwd(), '../admin-panel/index.html'), pathRes(process.cwd(), 'admin-panel/index.html'), pathRes(process.cwd(), '../../admin-panel/index.html')].find((x) => fsHas(x)); if (!c) return r.status(404).type('text/plain').send('klasik panel dosyası bulunamadı');
    r.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'self'; base-uri 'none'; form-action 'self'"); r.setHeader('Cache-Control', 'no-store'); r.setHeader('X-Robots-Tag', 'noindex'); r.type('html').send(fsRead(c, 'utf8')); }); // yönetim konsoluna gömülü ayar sekmeleri (ekonomi, VAR, sezon, bildirim, yöneticiler…)
  // Yönetim operasyonları: oyuncu profili/yedek/yönerge/şüpheli/taşıma + klan kurma seviye kapısı (yönetici kilidi açabilir)
  const ops = new PlayerOps(store, cfg.now || Date.now); opsRef = ops; ops.earn = new Earnings(store, cfg.now || Date.now, { audit: (e) => adminAuth.audit(e), alert: (x, u) => adminFeed.push('case', x, 'earnhold', { uid: u }), suspect: (u, d, delta) => ops.addSuspect({ uid: u, kind: 'earn_review', detail: d, delta }), settle: (u, c) => ops.settleSuspects(u, c), levelOf: async (u) => (await levelOf(store, u)) || 0, createdAt: async (u) => (await store.byId(u))?.createdAt || 0, adGold: async () => (await disc.cfg()).reward.gold }); { const rt = setInterval(() => void ops.reviewOld().catch(() => undefined), 60_000); (rt as any).unref?.(); } ops.clanHook = (f, t, by, rs, nm) => clans.adminTransferMembership(by, f, t, nm, rs); { const sb = ops.setBan.bind(ops); ops.setBan = (async (uid: number, on: boolean, o: any = {}) => { const r = await sb(uid, on, o); if (on) void adminFeed.push('ban', `Oyuncu yasaklandı: #${uid}${o?.minutes ? ` (${o.minutes} dk)` : ' (kalıcı)'}${o?.by ? ` · ${o.by}` : ''}`, 'banned', { uid }); return r; }) as any; } ops.curSince = () => curMig.since(); opsSeen = (id) => ops.seen(id).catch(() => undefined); void ops.loadWords().catch(() => undefined); const banTimer = setInterval(() => { void ops.sweepBans().catch(() => undefined); }, 30000); (banTimer as any).unref?.(); const caseTimer = setInterval(() => { void casesRef?.expireDue().catch(() => undefined); }, 30000); (caseTimer as any).unref?.();
  { /* V4.3.248: hile tespiti mevcut Şüpheliler kaydına bağlanır */ const sec = (e: any) => ops.sec(e).catch((x) => console.error('[güvenlik kaydı]', String(x?.message || x).slice(0, 200))); ops.alert = (x, u) => adminFeed.push('case', x, 'suspects', { uid: u }); const testOk = (u: number) => tacc.active2(u); shop.sec = sec; shop.testOk = testOk; adfree.sec = sec; adfree.testOk = testOk; autoWar.sec = sec; autoWar.heldOf = (u) => SaveAudit.held(store, u); guardRef = sec;
    const audit = new SaveAudit(store, cfg.now || Date.now, { sec: (e) => ops.sec(e), maxGain: async () => (await ops.cfg()).maxGainDiamond, maxDay: async () => (await ops.cfg()).maxDiaDay, adDia: async () => Number((await disc.cfg()).reward.diamond) || 0 }); ops.audit = audit; shop.credited = (u, k, n) => audit.credited(u, k, n);
    registerIntegrity(app, new PlayIntegrity(store, cfg.now || Date.now, cfg.integrity, sec), auth);
    if (cfg.playVerifier?.voided) { const run = () => void shop.voidedSync().then(async (r) => { for (const t of r.tokens) await adfree.refundToken(t, 'sistem', 'Google Play iade/iptal bildirimi').catch(() => undefined); }).catch(() => undefined); const a = setTimeout(run, 120_000), b = setInterval(run, 6 * 3600_000); (a as any).unref?.(); (b as any).unref?.(); } }
  app.post('/api/clan', auth, async (q, _r, n) => { (q as any).clanUnlocked = await ops.clanUnlocked((q as any).user.id); n(); }); // yönetici kilidi açtıysa route'taki seviye şartı atlanır
  const support = new Support(store, cfg.now || Date.now);
  { const c0 = support.create.bind(support); support.create = (async (uid: number, username: string, i: any) => { const r: any = await c0(uid, username, i); if (r && !r.error) void adminFeed.push('support', `Yeni destek talebi: ${username || '#' + uid}`, 'support', { id: r.id }); return r; }) as any; } banInfoOf = (id) => ops.banInfo(id); sidOf = (id) => support.sid(id);
  registerSupport(app, support, authB, admin, ops, { store, who: (q) => (q as any).admin?.name || 'admin' });
  // --- Google / Facebook girişi + hesap bağlama (anahtarlar yalnız sunucu ortamında) ---
  const env = process.env; const oauthCfg = cfg.oauth || { google: env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET ? { id: env.GOOGLE_CLIENT_ID, secret: env.GOOGLE_CLIENT_SECRET } : undefined, facebook: env.FACEBOOK_APP_ID && env.FACEBOOK_APP_SECRET ? { id: env.FACEBOOK_APP_ID, secret: env.FACEBOOK_APP_SECRET } : undefined, publicUrl: env.PUBLIC_URL };
  const summaryOf = async (uid: number) => { const u = await store.byId(uid); const p = (await store.kvGet(`prof:${uid}`)) as any; const cm = (await store.kvGet(`cloud:${uid}:main`)) as any; const clan = await clans.clanOf(uid).catch(() => undefined); const sn = await ops.snapshots(uid); const seen = ((await store.kvGet(`seen:${uid}`)) as number | undefined) ?? 0;
    let look: { emblem?: any; colors?: any; logo?: string; season?: number; pendingClub?: boolean } = {}; try { const d = JSON.parse(cm?.env?.data || 'null'); if (d && typeof d === 'object') { const c = d.club || {}; const em = c.emblem; look = { emblem: em && [em.shape, em.icon, em.pattern].every((n: unknown) => Number.isInteger(n)) ? { shape: em.shape, icon: em.icon, pattern: em.pattern } : undefined, colors: Array.isArray(c.colors) && c.colors.length === 2 && c.colors.every((x: unknown) => typeof x === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(x)) ? c.colors : undefined, logo: typeof c.logo === 'string' ? c.logo.slice(0, 60) : undefined, season: Number.isInteger(d.season) ? d.season : undefined, pendingClub: !!d.pendingClub }; } } catch { /* bozuk/boş bulut kaydı: görünüm bilgisi olmadan özet */ }
    return { id: uid, ...look, username: u?.username || '', level: await levelOf(store, uid), money: p?.money, diamonds: p?.diamonds, gold: p?.gold, club: p?.club, clan: clan?.name, lastBackup: Math.max(cm?.meta?.savedAt ?? 0, sn[0]?.ts ?? 0) || undefined, lastSeen: Math.max(p?.at ?? 0, seen) || undefined, createdAt: u?.createdAt, guest: !!u?.guest, banned: !!u?.banned }; };
  const oauth = new OAuth({ store, now: cfg.now || Date.now, sign, randomHash: async () => bcrypt.hash(randomBytes(24).toString('hex'), 10), summary: summaryOf, banInfo: (id) => ops.banInfo(id), sid: (id) => support.sid(id) }, { ...oauthCfg, fetch: oauthCfg.fetch });
  const originOf = (q: express.Request) => `${String(q.headers['x-forwarded-proto'] || q.protocol).split(',')[0]}://${String(q.headers['x-forwarded-host'] || q.get('host')).split(',')[0]}`;
  const provOf = (v: unknown): Provider | null => (v === 'google' || v === 'facebook' ? v : null);
  app.get('/api/oauth/providers', (_q, r) => r.json(oauth.enabled()));
  app.post('/api/oauth/start', authLimit, async (q, r) => { const p = provOf(q.body?.provider); const intent = q.body?.intent === 'link' ? 'link' : q.body?.intent === 'reauth' ? 'reauth' : 'login'; if (!p) return r.status(400).json({ error: 'bad_provider' });
    let uid: number | undefined; if (intent !== 'login') { try { const tk = (q.headers.authorization || '').replace('Bearer ', ''); const t = jwt.verify(tk, cfg.jwtSecret) as any; const u = await store.byId(t.id); if (!u || u.banned || (t.tv ?? 0) !== (await tvOf(t.id))) return r.status(401).json({ error: 'unauthorized' }); uid = u.id; } catch { return r.status(401).json({ error: 'unauthorized' }); } }
    const x = await oauth.start(p, intent, String(q.body?.poll || ''), originOf(q), uid); 'error' in x ? r.status(400).json(x) : r.json(x); });
  app.get('/auth/:provider/callback', async (q, r) => { const p = provOf(q.params.provider); r.setHeader('Cache-Control', 'no-store'); r.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'"); if (!p || !q.query.code || !q.query.state) return r.status(400).type('html').send(callbackPage(false)); const x = await oauth.callback(p, String(q.query.code), String(q.query.state), originOf(q)); r.type('html').send(callbackPage(x.ok)); });
  app.post('/api/oauth/poll', async (q, r) => r.json(await oauth.poll(String(q.body?.poll || ''))));
  app.post('/api/oauth/resolve', auth, async (q, r) => { const c = q.body?.choice === 'keep_server' ? 'keep_server' : q.body?.choice === 'keep_device' ? 'keep_device' : null; if (!c) return r.status(400).json({ error: 'bad_choice' }); const o = await oauth.resolve((q as any).user.id, String(q.body?.poll || ''), c); r.status('error' in o ? 400 : 200).json(o); });
  app.get('/api/me/identities', auth, async (q, r) => { await oauth.promoteGuest((q as any).user.id); /* mevcut bağlı misafir hesapları da düzeltir */ return r.json({ identities: (await oauth.identitiesOf((q as any).user.id)).map((i) => ({ provider: i.provider, email: i.email, name: i.name, at: i.at })), summary: await summaryOf((q as any).user.id) }); });
  registerAdminOps(app, ops, auth, admin, { roles, testAcc: tacc, directBan: !!cfg.legacyDirectBan, oauth, support, clans, central, store, kick, ulog, audit: async (n) => (await adminAuth.auditList(undefined, n)).items });
  registerClan(app, clans, auth, admin, { vd, keys: cfg.ssvKeys || new GoogleKeys(), adUnit: cfg.adUnit || process.env.ADMOB_REWARDED_UNIT_ID || 'ca-app-pub-4446596500153010/1309670944' /* V4.3.173: .env'de yoksa istemcideki (gizli olmayan) üretim birimi; boşsa tüm SSV reddediliyordu */, disc, adpack, onSsv: () => adm.sawSsv().catch(() => undefined) } as any);

  // --- Canlı maç (sunucu otoriter) ---
  const queue: { sock: Socket; uid: number; at: number }[] = [];
  const lives = new Map<string, Live>();
  const byUser = new Map<number, string>();
  io.use(async (sock, next) => { try { const p = jwt.verify(String(sock.handshake.auth?.token), cfg.jwtSecret) as any; const u = await store.byId(p.id); if (!u || u.banned || (p.tv ?? 0) !== (await tvOf(p.id))) return next(new Error('unauthorized')); sock.data.user = u; sock.data.tv = p.tv ?? 0; next(); } catch { next(new Error('unauthorized')); } });
  const room = (l: Live) => `m:${l.id}`;
  const tickMs = cfg.tickMs ?? 250;
  // Canlı maç kalıcılığı: snapshot (setup + seed + komut günlüğü + tick) store'da; lease ile worker kurtarma; sonuçlandırma benzersiz olay anahtarıyla tek kez.
  const now = () => (cfg.now ? cfg.now() : Date.now()); const worker = cfg.workerId || `w${process.pid}-${randomBytes(3).toString('hex')}`; const leaseMs = cfg.leaseMs ?? 15_000;
  const liveKey = (id: string) => `live:${id}`;
  const persistLive = async (l: Live) => { await store.kvPut(liveKey(l.id), { id: l.id, home: l.home, away: l.away, users: l.users, vsBot: l.vsBot, tick: l.engine.tick, commands: l.engine.commandLog, savedAt: now(), lease: { owner: worker, until: now() + leaseMs } }); };
  async function finalizeLive(l: Live) {
    const r = l.engine.result();
    const first = await store.kvPutIfAbsent(`evt:match:${l.id}:final`, { at: now(), score: r.score, winner: r.winner }); // benzersiz olay anahtarı: iki finalize çağrısı/yeniden başlatma TEK ödül
    if (first) {
      io.to(room(l)).emit('match:end', { score: r.score, winner: r.winner, stats: r.stats });
      // geçerli sportif galibiyet: yalnız iki gerçek oyuncu arasındaki sonuçlanmış maç (AI rakip sayılmaz)
      if (!l.vsBot && (r.winner === 'home' || r.winner === 'away') && l.users[r.winner as Side]) await clans.recordWin(l.users[r.winner as Side]!, l.id).catch(() => undefined);
      if (!l.vsBot) for (const side of ['home', 'away'] as Side[]) { const u = l.users[side]; if (!u) continue; const ps = r.players.filter((x) => x.side === side); await contrib.match(u, l.id, { won: r.winner === side, goals: ps.reduce((a, x) => a + x.goals, 0), assists: ps.reduce((a, x) => a + x.assists, 0), tackles: ps.reduce((a, x) => a + x.tackles, 0), saves: ps.reduce((a, x) => a + x.saves, 0) }).catch(() => undefined); }
    }
    for (const u of Object.values(l.users)) if (u) byUser.delete(u); lives.delete(l.id); await store.kvDel(liveKey(l.id));
  }
  function armTimer(l: Live) {
    const engine = l.engine; let busy = false;
    l.timer = setInterval(() => {
      if (busy) return; if (engine.done) { clearInterval(l.timer); busy = true; finalizeLive(l).catch(() => undefined); return; }
      const r = engine.step(); io.to(room(l)).emit('match:tick', { tick: engine.tick, minute: engine.displayMinute, score: engine.score, frame: r.frame, events: r.events });
      if (engine.tick % 20 === 0) persistLive(l).catch(() => undefined);
    }, tickMs);
  }
  async function startLive(a: { sock: Socket; uid: number }, b: { sock?: Socket; uid?: number }, cA: ClubRec | null, cB: ClubRec | null) {
    const id = `${Date.now().toString(36)}-${a.uid}`;
    const home = setupFor(cA, { name: 'AI', seedKey: `ai${a.uid}`, gender: 'M' });
    const away = b.uid && cB ? setupFor(cB) : setupFor(null, { name: 'Yapay Zekâ FK', seedKey: `ai-${id}`, gender: cA?.gender || 'M' });
    if (cA) home.autoRules = await assistRules(a.uid); if (b.uid && cB) away.autoRules = await assistRules(b.uid);
    const engine = new MatchEngine({ id, seed: id, home, away });
    const l: Live = { id, engine, sockets: { home: a.sock.id }, users: { home: a.uid }, vsBot: !b.uid, commands: 0, home, away };
    if (b.uid && b.sock) { l.sockets.away = b.sock.id; l.users.away = b.uid; }
    lives.set(id, l); byUser.set(a.uid, id); if (b.uid) byUser.set(b.uid, id);
    a.sock.join(room(l)); b.sock?.join(room(l)); persistLive(l).catch(() => undefined);
    io.to(room(l)).emit('match:start', { id, home: { name: home.name }, away: { name: away.name, ai: !b.uid }, ai: !b.uid });
    armTimer(l);
  }
  /** Çökme/yeniden başlatma sonrası: lease'i dolmuş kayıtları atomik olarak üstlen, aynı maçı komut günlüğünden yeniden kur ve sürdür. */
  async function recoverLives(): Promise<string[]> {
    const got: string[] = [];
    for (const { key, value } of await store.kvList('live:')) {
      const id = String(value?.id || key.slice(5)); if (lives.has(id)) continue; let claimed: any;
      await store.kvUpdate(key, (cur: any) => { if (!cur) return undefined; if (cur.lease && cur.lease.owner !== worker && cur.lease.until > now()) return undefined; claimed = cur; return { ...cur, lease: { owner: worker, until: now() + leaseMs } }; });
      if (!claimed) continue;
      if (await store.kvGet(`evt:match:${id}:final`)) { await store.kvDel(key); continue; } // zaten sonuçlanmış: yeniden oynatılmaz
      const engine = replayMatch({ id, seed: id, home: claimed.home, away: claimed.away }, claimed.commands || [], claimed.tick);
      const behind = Math.min(4000, Math.max(0, Math.floor((now() - claimed.savedAt) / tickMs))); for (let i = 0; i < behind && !engine.done; i++) engine.step(); // sunucu saati (istemci değil) ile telafi
      const l: Live = { id, engine, sockets: {}, users: claimed.users, vsBot: claimed.vsBot, commands: (claimed.commands || []).length, home: claimed.home, away: claimed.away };
      lives.set(id, l); for (const u of Object.values<number | undefined>(claimed.users)) if (u) byUser.set(u, id); armTimer(l); await persistLive(l); got.push(id);
    }
    return got;
  }
  io.on('connection', (sock) => {
    const u = sock.data.user; const uid = u.id as number; sock.join(`u:${uid}`); const chatRate = new Bucket(5, 5000), cmdRate = new Bucket(40, 5000);
    const stillValid = async () => { const cur = await store.byId(uid); const ok = !!cur && !cur.banned && (sock.data.tv ?? 0) === (await tvOf(uid)); if (!ok) sock.disconnect(true); return ok; }; // her hassas komutta yetki yeniden doğrulanır
    const resume = byUser.get(uid); const lv = resume && lives.get(resume);
    if (lv) { sock.join(room(lv)); const side: Side = lv.users.home === uid ? 'home' : 'away'; lv.sockets[side] = sock.id; sock.emit('match:resume', { id: lv.id, snapshot: lv.engine.snapshot() }); } // bağlantı kopması sonrası kaldığı yerden
    sock.on('queue', async () => {
      if (!(await stillValid())) return;
      if (byUser.has(uid) || queue.some((q) => q.uid === uid)) return;
      const club = (await store.clubOf(uid)) || null; if (!club) return sock.emit('queue:error', 'no_club');
      const peer = queue.shift();
      if (peer) { const cB = await store.clubOf(peer.uid); await startLive({ sock: peer.sock, uid: peer.uid }, { sock, uid }, cB || null, club); }
      else { queue.push({ sock, uid, at: Date.now() }); sock.emit('queue:waiting'); setTimeout(async () => { const i = queue.findIndex((q) => q.uid === uid); if (i >= 0) { queue.splice(i, 1); await startLive({ sock, uid }, {}, club, null); } }, cfg.botWaitMs ?? 8000); } // 8 sn rakip yoksa AI (açıkça etiketli)
    });
    sock.on('cmd', async (cmd: Command) => {
      if (!cmdRate.allow() || !(await stillValid())) return;
      const id = byUser.get(uid); const l = id && lives.get(id); if (!l) return; const side: Side = l.users.home === uid ? 'home' : 'away';
      if (++l.commands > 200) return; // hız sınırı
      { const cr = l.engine.command(side, cmd); sock.emit('cmd:result', cr); persistLive(l).catch(() => undefined); } // motor tüm kuralları (bekleme süresi, değişiklik hakkı) sunucuda uygular
    });
    // Sohbet yalnız yetkili alıcılara gider: 'clan' = gönderenin ŞU ANKİ klan üyeleri; 'dm' = aynı klandaki tek alıcı. Hiçbir iletiyi herkese yayınlamayız.
    sock.on('chat', async (m: { scope?: string; to?: number; body?: string }) => {
      const body = String(m?.body || '').slice(0, 200).trim(); if (!body || !chatRate.allow() || !(await stillValid())) return;
      const myClan = await clans.clanOf(uid); if (!myClan) return sock.emit('chat:error', 'no_clan');
      const msg = { scope: m?.scope === 'dm' ? 'dm' : 'clan', from: uid, user: u.username, body, at: Date.now(), rt: await roles.tagOf(uid) };
      if (m?.scope === 'dm') { const to = Number(m.to); if (!Number.isInteger(to) || to === uid) return; const c2 = await clans.clanOf(to); if (!c2 || c2.id !== myClan.id) return sock.emit('chat:error', 'not_allowed'); io.to(`u:${to}`).to(`u:${uid}`).emit('chat', { ...msg, to }); return; }
      const cache = new Map<number, boolean>(); for (const [, s2] of io.sockets.sockets) { const rid = s2.data?.user?.id as number | undefined; if (!rid) continue; if (!cache.has(rid)) { const c = await clans.clanOf(rid); cache.set(rid, !!c && c.id === myClan.id); } if (cache.get(rid)) s2.emit('chat', { ...msg, clan: myClan.id }); }
    });
    sock.on('disconnect', () => { const i = queue.findIndex((q) => q.uid === uid); if (i >= 0) queue.splice(i, 1); /* maç sunucuda devam eder; yeniden bağlanınca match:resume */ });
  });
  // V4.3.125 Aşama 9: son hata yakalayıcı — istemciye ASLA yığın izi/iç mesaj sızmaz; ayrıntı yalnız sunucu günlüğüne. Geçersiz JSON/büyük gövde temiz 4xx döner.
  app.use((err: any, q: express.Request, r: express.Response, _n: express.NextFunction) => {
    const st = Number(err?.status || err?.statusCode) || 500; const code = st >= 400 && st < 500 ? (err?.type === 'entity.too.large' ? 'payload_too_large' : err?.type === 'entity.parse.failed' ? 'invalid_json' : 'bad_request') : 'server_error';
    if (st >= 500) console.error('[hata]', q.method, q.path, err?.message || err); if (!r.headersSent) r.status(st >= 400 && st < 600 ? st : 500).json({ error: code });
  });
  return { app, server, io, adpack, roles, td, ct, talerts, lf, lm, lives, clans, war, tourney, disc, shop, push, contrib, events, recoverLives, worker, stop: () => { for (const l of lives.values()) clearInterval(l.timer); io.close(); } };
}
