import { WarService } from './war';
import { TourneyService } from './tourney';
import { registerWar } from './warRoutes';
import express from 'express';
import http from 'http';
import cors from 'cors';
import helmet from 'helmet';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { Server as IO, Socket } from 'socket.io';
import { generateBotSquad, ClubDef, createRng, Player } from '@fi/shared';
import { MatchEngine, buildSetup, MatchResult, Side, TeamSetup, Command } from '@fi/match-engine';
import { Store, ClubRec } from './store';
import { registerSkorx } from './skorx';
import { ClanService } from './clan';
import { registerClan } from './clanRoutes';
import { GoogleKeys, KeyProvider } from './ssv';

export interface Cfg { jwtSecret: string; adminToken: string; now?: () => number; ssvKeys?: KeyProvider; adUnit?: string }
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

interface Live { id: string; engine: MatchEngine; sockets: Partial<Record<Side, string>>; users: Partial<Record<Side, number>>; timer?: NodeJS.Timeout; vsBot: boolean; commands: number }

export function createApp(store: Store, cfg: Cfg) {
  const app = express();
  app.use(helmet()); app.use(cors()); app.use(express.json({ limit: '50kb' }));
  const server = http.createServer(app);
  const io = new IO(server, { cors: { origin: '*' } });
  const sign = (id: number) => jwt.sign({ id }, cfg.jwtSecret, { expiresIn: '30d' });
  const auth: express.RequestHandler = async (req, res, next) => {
    try { const tk = (req.headers.authorization || '').replace('Bearer ', ''); const p = jwt.verify(tk, cfg.jwtSecret) as any; const u = await store.byId(p.id); if (!u || u.banned) return res.status(401).json({ error: 'unauthorized' }); (req as any).user = u; next(); }
    catch { res.status(401).json({ error: 'unauthorized' }); }
  };
  app.get('/health', (_q, r) => r.json({ ok: true, name: 'futbol-imparatorlugu-server', version: '0.1.0' }));

  // --- Hesap ---
  const Reg = z.object({ username: z.string().regex(NAME_RE), email: z.string().email().optional().or(z.literal('')), password: z.string().min(6).max(100), country: z.string().length(2).optional(), guest: z.boolean().optional() });
  app.post('/api/register', async (req, res) => {
    const p = Reg.safeParse(req.body); if (!p.success) return res.status(400).json({ error: 'invalid' });
    const r = await store.createUser({ username: p.data.username, email: p.data.email || undefined, passHash: await bcrypt.hash(p.data.password, 10), country: p.data.country, guest: !!p.data.guest });
    if (r === 'taken') return res.status(409).json({ error: 'username_taken' });
    res.json({ token: sign(r.id), user: { id: r.id, username: r.username } });
  });
  app.post('/api/login', async (req, res) => {
    const u = await store.byName(String(req.body?.username || '')); if (!u || u.banned || !(await bcrypt.compare(String(req.body?.password || ''), u.passHash))) return res.status(401).json({ error: 'bad_credentials' });
    clans.checkin(u.id).catch(() => undefined); // gerçek çevrimiçi giriş: klan günlük ortak giriş görevi
    res.json({ token: sign(u.id), user: { id: u.id, username: u.username } });
  });
  app.get('/api/me', auth, async (req, res) => { const u = (req as any).user; clans.checkin(u.id).catch(() => undefined); res.json({ id: u.id, username: u.username, club: (await store.clubOf(u.id)) || null }); });
  const Club = z.object({ name: z.string().min(2).max(28), short: z.string().min(2).max(4), country: z.string().length(2), gender: z.enum(['M', 'F']), colors: z.tuple([z.string(), z.string()]), emblem: z.object({ shape: z.number(), icon: z.number(), pattern: z.number() }) });
  app.post('/api/club', auth, async (req, res) => {
    const p = Club.safeParse(req.body); if (!p.success) return res.status(400).json({ error: 'invalid' });
    const u = (req as any).user; await store.saveClub({ ...p.data, userId: u.id, seed: createRng(`${u.id}:${Date.now()}`).next().toString(36) }); res.json({ ok: true }); // Kulüp adı benzersiz olmak zorunda değil
  });

  // --- Admin ---
  const admin: express.RequestHandler = (req, res, next) => (req.headers['x-admin-token'] === cfg.adminToken && cfg.adminToken ? next() : res.status(403).json({ error: 'forbidden' }));
  app.get('/admin/users', admin, async (_q, r) => r.json((await store.listUsers()).map((u) => ({ id: u.id, username: u.username, banned: u.banned, guest: u.guest, createdAt: u.createdAt }))));
  app.post('/admin/ban/:id', admin, async (q, r) => { await store.ban(Number(q.params.id), !!q.body?.banned); r.json({ ok: true }); });

  registerSkorx(app, store, auth, admin, cfg.now || Date.now);
  const clans = new ClanService(store, cfg.now || Date.now);
  const war = new WarService(clans, store, cfg.now || Date.now); registerWar(app, war, auth); const tourney = new TourneyService(clans, war, cfg.now || Date.now);
  registerClan(app, clans, auth, admin, { keys: cfg.ssvKeys || new GoogleKeys(), adUnit: cfg.adUnit || process.env.ADMOB_REWARDED_UNIT_ID || '' });

  // --- Canlı maç (sunucu otoriter) ---
  const queue: { sock: Socket; uid: number; at: number }[] = [];
  const lives = new Map<string, Live>();
  const byUser = new Map<number, string>();
  io.use(async (sock, next) => { try { const p = jwt.verify(String(sock.handshake.auth?.token), cfg.jwtSecret) as any; const u = await store.byId(p.id); if (!u || u.banned) return next(new Error('unauthorized')); sock.data.user = u; next(); } catch { next(new Error('unauthorized')); } });
  const room = (l: Live) => `m:${l.id}`;
  const tickMs = 250;
  function startLive(a: { sock: Socket; uid: number }, b: { sock?: Socket; uid?: number }, cA: ClubRec | null, cB: ClubRec | null) {
    const id = `${Date.now().toString(36)}-${a.uid}`;
    const home = setupFor(cA, { name: 'AI', seedKey: `ai${a.uid}`, gender: 'M' });
    const away = b.uid && cB ? setupFor(cB) : setupFor(null, { name: 'Yapay Zekâ FK', seedKey: `ai-${id}`, gender: cA?.gender || 'M' });
    const engine = new MatchEngine({ id, seed: id, home, away });
    const l: Live = { id, engine, sockets: { home: a.sock.id }, users: { home: a.uid }, vsBot: !b.uid, commands: 0 };
    if (b.uid && b.sock) { l.sockets.away = b.sock.id; l.users.away = b.uid; }
    lives.set(id, l); byUser.set(a.uid, id); if (b.uid) byUser.set(b.uid, id);
    a.sock.join(room(l)); b.sock?.join(room(l));
    io.to(room(l)).emit('match:start', { id, home: { name: home.name }, away: { name: away.name, ai: !b.uid }, ai: !b.uid });
    l.timer = setInterval(() => {
      if (engine.done) { clearInterval(l.timer); const r = engine.result(); io.to(room(l)).emit('match:end', { score: r.score, winner: r.winner, stats: r.stats });
        // geçerli sportif galibiyet: yalnız iki gerçek oyuncu arasındaki sonuçlanmış maç (AI rakip sayılmaz)
        if (!l.vsBot && (r.winner === 'home' || r.winner === 'away') && l.users[r.winner as Side]) clans.recordWin(l.users[r.winner as Side]!, l.id).catch(() => undefined); for (const u of Object.values(l.users)) if (u) byUser.delete(u); lives.delete(id); return; }
      const r = engine.step(); io.to(room(l)).emit('match:tick', { tick: engine.tick, minute: engine.displayMinute, score: engine.score, frame: r.frame, events: r.events });
    }, tickMs);
  }
  io.on('connection', (sock) => {
    const u = sock.data.user; const uid = u.id as number;
    const resume = byUser.get(uid); const lv = resume && lives.get(resume);
    if (lv) { sock.join(room(lv)); const side: Side = lv.users.home === uid ? 'home' : 'away'; lv.sockets[side] = sock.id; sock.emit('match:resume', { id: lv.id, snapshot: lv.engine.snapshot() }); } // bağlantı kopması sonrası kaldığı yerden
    sock.on('queue', async () => {
      if (byUser.has(uid) || queue.some((q) => q.uid === uid)) return;
      const club = (await store.clubOf(uid)) || null; if (!club) return sock.emit('queue:error', 'no_club');
      const peer = queue.shift();
      if (peer) { const cB = await store.clubOf(peer.uid); startLive({ sock: peer.sock, uid: peer.uid }, { sock, uid }, cB || null, club); }
      else { queue.push({ sock, uid, at: Date.now() }); sock.emit('queue:waiting'); setTimeout(async () => { const i = queue.findIndex((q) => q.uid === uid); if (i >= 0) { queue.splice(i, 1); startLive({ sock, uid }, {}, club, null); } }, 8000); } // 8 sn rakip yoksa AI (açıkça etiketli)
    });
    sock.on('cmd', (cmd: Command) => {
      const id = byUser.get(uid); const l = id && lives.get(id); if (!l) return; const side: Side = l.users.home === uid ? 'home' : 'away';
      if (++l.commands > 200) return; // hız sınırı
      sock.emit('cmd:result', l.engine.command(side, cmd)); // motor tüm kuralları (bekleme süresi, değişiklik hakkı) sunucuda uygular
    });
    sock.on('chat', (m: { room?: string; body?: string }) => { const body = String(m?.body || '').slice(0, 200).trim(); if (body) io.emit('chat', { user: u.username, body, at: Date.now() }); });
    sock.on('disconnect', () => { const i = queue.findIndex((q) => q.uid === uid); if (i >= 0) queue.splice(i, 1); /* maç sunucuda devam eder; yeniden bağlanınca match:resume */ });
  });
  return { app, server, io, lives, clans, war, tourney };
}
