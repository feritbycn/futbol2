// SkorX: sunucu otoriter tahmin merkezi. Maçlar sunucu kontrollü BOT organizasyonudur (kullanıcı takımı yok → kendi maçına tahmin imkânsız).
// Gerçek para, bahis, oran çarpanı yoktur. Tahmin Puanı (TP) yalnızca kozmetik ödüller içindir; kulüp parasına/oyuncu gücüne dönüşmez.
import express from 'express';
import { z } from 'zod';
import { ClubDef, generateBotSquad, mergeCfg, DEFAULT_CLUB_CFG, ClubCfg } from '@fi/shared';
import { MatchEngine, buildSetup, MatchResult, summarize, judge, validPick, PRED_TYPES, accuracy, skxLevel, SKX_COSMETICS, MatchSummary } from '@fi/match-engine';
import { Store } from './store';

export const SKX_TEAMS: { M: string[]; F: string[] } = {
  M: ['Aurora United', 'Kuzey Yıldızı', 'Demir Kartallar', 'Marmara Spor', 'Ege Fırtına', 'Anadolu Aslanları'],
  F: ['Aurora Queens', 'Kuzey Kraliçeleri', 'Lale Spor', 'Marmara Yıldızları', 'Ege Rüzgarı', 'Anadolu Kartalları'],
};
const SLOTS: { h: number; g: 'M' | 'F' }[] = [{ h: 10, g: 'M' }, { h: 14, g: 'F' }, { h: 18, g: 'M' }, { h: 21, g: 'F' }];
const LIVE_MS = 3 * 60_000;
export interface SkxMatch { id: string; g: 'M' | 'F'; kick: number; home: string; away: string; league: string }
interface SkxUser {
  tp: number; day: string; used: number; preds: Pred[]; settled: number; correct: number; streak: number; best: number; owned: string[]; equipped: Record<string, string>;
  per: Record<string, { key: string; tp: number }>; perG: Record<string, Record<string, { key: string; tp: number }>>; nextId: number; ad: { day: string; counts: Record<string, number> };
}
interface Pred { id: number; match: string; type: string; pick: string; at: number; status: 'pending' | 'correct' | 'wrong' | 'void'; tp: number; actual?: string; g: 'M' | 'F'; home: string; away: string; kick: number }
export const newUser = (): SkxUser => ({ tp: 0, day: '', used: 0, preds: [], settled: 0, correct: 0, streak: 0, best: 0, owned: [], equipped: {}, per: {}, perG: { M: {}, F: {} }, nextId: 1, ad: { day: '', counts: {} } });

const dayStr = (t: number) => new Date(t).toISOString().slice(0, 10);
const weekKey = (t: number) => { const d = new Date(t); d.setUTCHours(0, 0, 0, 0); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return d.toISOString().slice(0, 10); };
const monthKey = (t: number) => new Date(t).toISOString().slice(0, 7);
const seasonKey = (t: number) => { const d = new Date(t); return String(d.getUTCMonth() >= 6 ? d.getUTCFullYear() : d.getUTCFullYear() - 1); };
const hash = (x: string) => { let h = 2166136261; for (let i = 0; i < x.length; i++) { h ^= x.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };

/** Belirli bir gün için deterministik maç programı. */
export function scheduleFor(day: string): SkxMatch[] {
  return SLOTS.map((sl, i) => {
    const teams = [...SKX_TEAMS[sl.g]].sort((a, b) => hash(`${day}:${sl.g}:${a}`) - hash(`${day}:${sl.g}:${b}`));
    return { id: `${day}-${i}-${sl.g}`, g: sl.g, kick: Date.parse(`${day}T${String(sl.h).padStart(2, '0')}:00:00Z`), home: teams[0], away: teams[1], league: sl.g === 'M' ? 'skx.leagueM' : 'skx.leagueF' };
  });
}
const cache = new Map<string, { result: MatchResult; sum: MatchSummary; rosters: { home: { id: string; name: string; pos: string; ovr: number }[]; away: { id: string; name: string; pos: string; ovr: number }[] }; power: [number, number] }>();
function def(name: string, g: 'M' | 'F'): ClubDef { return { id: `skx-${name}`, name, short: name.slice(0, 3).toUpperCase(), country: 'TR', leagueId: 'skx', tier: 2, gender: g, colors: ['#1d4ed8', '#fbbf24'], emblem: { shape: 0, icon: 0, pattern: 0 }, baseOvr: 60 + (hash(name) % 12), fans: 5000 }; }
export function simulate(m: SkxMatch) {
  let c = cache.get(m.id); if (c) return c;
  const mk = (name: string) => buildSetup({ clubId: `skx-${name}`, name, short: name.slice(0, 3).toUpperCase(), color: '#fff', gender: m.g, players: generateBotSquad(def(name, m.g), 1), isBot: true, mode: 'auto' });
  const h = mk(m.home), a = mk(m.away);
  const engine = new MatchEngine({ id: m.id, seed: `skx:${m.id}`, home: h, away: a });
  const result = engine.runToEnd(); const ro = (t: typeof h) => [...t.lineup.map((l) => l.player), ...t.bench].map((p) => ({ id: p.id, name: p.name, pos: p.position, ovr: p.ovr }));
  c = { result, sum: summarize(result), rosters: { home: ro(h), away: ro(a) }, power: [Math.round(h.lineup.reduce((x, l) => x + l.player.ovr, 0) / 11), Math.round(a.lineup.reduce((x, l) => x + l.player.ovr, 0) / 11)] };
  cache.set(m.id, c); if (cache.size > 200) cache.delete(cache.keys().next().value as string); return c;
}
export const status = (m: SkxMatch, now: number): 'upcoming' | 'live' | 'finished' => (now < m.kick ? 'upcoming' : now < m.kick + LIVE_MS ? 'live' : 'finished');
function liveScore(m: SkxMatch, now: number): { score: [number, number]; minute: number } {
  const r = simulate(m).result, f = Math.min(1, (now - m.kick) / LIVE_MS), minute = Math.round(f * 90);
  const goals = r.events.filter((e) => (e.type === 'goal' || e.type === 'penaltyScored') && e.half <= 2 && e.minute <= minute);
  return { score: [goals.filter((g) => g.side === 'home').length, goals.filter((g) => g.side === 'away').length], minute };
}
const find = (id: string) => { const day = id.slice(0, 10); return scheduleFor(day).find((m) => m.id === id); };

export function registerSkorx(app: express.Express, store: Store, auth: express.RequestHandler, admin: express.RequestHandler, nowFn: () => number) {
  const getCfg = async (): Promise<ClubCfg> => mergeCfg(DEFAULT_CLUB_CFG, (await store.kvGet('clubcfg')) || {});
  const load = async (uid: number): Promise<SkxUser> => ({ ...newUser(), ...((await store.kvGet(`skx:${uid}`)) || {}) });
  const save = (uid: number, u: SkxUser) => store.kvPut(`skx:${uid}`, u);
  const suspicious = async (uid: number, why: string) => { const l = ((await store.kvGet('skx:suspicious')) || []) as any[]; l.unshift({ uid, why, at: nowFn() }); await store.kvPut('skx:suspicious', l.slice(0, 200)); };
  const bump = (u: SkxUser, g: 'M' | 'F', tp: number, now: number) => {
    const keys: Record<string, string> = { day: dayStr(now), week: weekKey(now), month: monthKey(now), season: seasonKey(now) };
    for (const [p, k] of Object.entries(keys)) { const c = (u.per[p] ||= { key: k, tp: 0 }); if (c.key !== k) { c.key = k; c.tp = 0; } c.tp += tp; const cg = (u.perG[g][p] ||= { key: k, tp: 0 }); if (cg.key !== k) { cg.key = k; cg.tp = 0; } cg.tp += tp; }
  };
  /** Biten maçların tahminlerini bir kez değerlendirir (sunucu saatiyle). */
  async function settle(uid: number, u: SkxUser, now: number, cfg: ClubCfg): Promise<boolean> {
    let ch = false; const cancelled = new Set(((await store.kvGet('skx:cancelled')) || []) as string[]);
    for (const p of u.preds) {
      if (p.status !== 'pending') continue; const m = find(p.match); if (!m) continue;
      if (cancelled.has(p.match)) { p.status = 'void'; if (u.day === dayStr(p.at) && u.used > 0) u.used--; ch = true; continue; }
      if (status(m, now) !== 'finished') continue;
      const j = judge(p.type, p.pick, simulate(m).sum); p.status = j.correct ? 'correct' : 'wrong'; p.actual = j.actual; u.settled++; ch = true;
      if (j.correct) { p.tp = cfg.skorx.points[p.type] || 0; u.tp += p.tp; u.correct++; u.streak++; u.best = Math.max(u.best, u.streak); bump(u, p.g, p.tp, m.kick); } else u.streak = 0;
    }
    return ch;
  }
  const brief = (m: SkxMatch, now: number) => { const st = status(m, now), sim = simulate(m); return { id: m.id, g: m.g, kick: m.kick, home: m.home, away: m.away, league: m.league, bot: true, status: st, power: sim.power, ...(st === 'live' ? liveScore(m, now) : st === 'finished' ? { score: sim.sum.score, minute: 90 } : {}) }; };

  app.get('/api/club-config', async (_q, r) => r.json(await getCfg()));
  app.get('/api/skorx/matches', auth, async (_q, r) => { const now = nowFn(), d0 = dayStr(now), d1 = dayStr(now + 86400000); r.json({ now, matches: [...scheduleFor(d0), ...scheduleFor(d1)].map((m) => brief(m, now)) }); });
  app.get('/api/skorx/match/:id', auth, async (q, r) => {
    const m = find(String(q.params.id)); if (!m) return r.status(404).json({ error: 'not_found' }); const now = nowFn(), sim = simulate(m), st = status(m, now);
    r.json({ ...brief(m, now), rosters: sim.rosters, note: 'bot', ...(st === 'finished' ? { summary: sim.sum } : {}) });
  });
  const Pr = z.object({ matchId: z.string().max(40), type: z.string().max(20), pick: z.string().max(60) });
  app.post('/api/skorx/predict', auth, async (q, r) => {
    const uid = (q as any).user.id as number, cfg = await getCfg(), now = nowFn(); if (!cfg.skorx.enabled) return r.status(403).json({ error: 'skx.off' });
    const p = Pr.safeParse(q.body); if (!p.success) return r.status(400).json({ error: 'invalid' }); const { matchId, type, pick } = p.data;
    const m = find(matchId); if (!m) return r.status(404).json({ error: 'skx.closed' });
    if (status(m, now) !== 'upcoming') { await suspicious(uid, `late:${matchId}`); return r.status(409).json({ error: 'skx.closed' }); } // başlamış maça tahmin yok (sunucu saati)
    if (!cfg.skorx.types[type] || !(PRED_TYPES as readonly string[]).includes(type)) return r.status(400).json({ error: 'invalid' });
    const sim = simulate(m), squad = [...sim.rosters.home, ...sim.rosters.away].map((x) => x.id); if (!validPick(type, pick, type === 'scorer' || type === 'motm' ? squad : undefined)) return r.status(400).json({ error: 'invalid' });
    const u = await load(uid); await settle(uid, u, now, cfg); const d = dayStr(now); if (u.day !== d) { u.day = d; u.used = 0; }
    if (u.used >= cfg.skorx.daily) return r.status(429).json({ error: 'skx.noRights' });
    const mine = u.preds.filter((x) => x.match === matchId && x.status === 'pending');
    if (mine.some((x) => x.type === type)) { await suspicious(uid, `dup:${matchId}:${type}`); return r.status(409).json({ error: 'skx.dup' }); }
    if (mine.length >= cfg.skorx.maxPerMatch) return r.status(409).json({ error: 'skx.maxMatch' });
    u.preds.unshift({ id: u.nextId++, match: matchId, type, pick, at: now, status: 'pending', tp: 0, g: m.g, home: m.home, away: m.away, kick: m.kick }); u.used++; u.preds = u.preds.slice(0, 400);
    await save(uid, u); r.json({ ok: true, left: cfg.skorx.daily - u.used });
  });
  const me = async (uid: number) => {
    const cfg = await getCfg(), now = nowFn(), u = await load(uid); if (await settle(uid, u, now, cfg)) await save(uid, u); const d = dayStr(now);
    return { tp: u.tp, level: skxLevel(u.tp), left: u.day === d ? Math.max(0, cfg.skorx.daily - u.used) : cfg.skorx.daily, daily: cfg.skorx.daily, settled: u.settled, correct: u.correct, accuracy: accuracy(u.correct, u.settled), ranked: u.settled >= cfg.skorx.minSettled, best: u.best, streak: u.streak, owned: u.owned, equipped: u.equipped, per: u.per, preds: u.preds.slice(0, 100) };
  };
  const CRESTS = Array.from({ length: 20 }, (_, i) => String(i + 1).padStart(2, '0'));
  app.post('/api/me/crest', auth, async (q, r) => { const id = String(q.body?.id ?? ''); if (id && !CRESTS.includes(id)) return r.status(400).json({ error: 'invalid' }); await store.kvPut(`crest:${(q as any).user.id}`, id); r.json({ ok: true, id }); });
  app.get('/api/me/crest', auth, async (q, r) => r.json({ id: (await store.kvGet(`crest:${(q as any).user.id}`)) || '' }));
  // --- Klan: seviye şartı, en fazla 20 üye (sunucuda denetlenir) ---
  // Menajer seviyesi şimdilik istemci kaydından gelir; oyun ilerlemesi sunucuya taşındığında sunucu otoriter olacaktır.
  app.post('/api/me/level', auth, async (q, r) => { const n = Number(q.body?.level); if (!Number.isInteger(n) || n < 1 || n > 200) return r.status(400).json({ error: 'invalid' }); await store.kvPut(`level:${(q as any).user.id}`, n); r.json({ ok: true }); });
  app.get('/api/skorx/me', auth, async (q, r) => r.json(await me((q as any).user.id)));
  app.get('/api/skorx/leaderboard', auth, async (q, r) => {
    const cat = String(q.query.cat || 'season'), g = q.query.gender === 'F' ? 'F' : q.query.gender === 'M' ? 'M' : '', cfg = await getCfg(), now = nowFn(); const rows: any[] = [];
    const keys: Record<string, string> = { day: dayStr(now), week: weekKey(now), month: monthKey(now), season: seasonKey(now) };
    for (const { key, value } of await store.kvList('skx:u')) { /* kullanıcı kayıtları skx:<id> */ void key; void value; }
    for (const { key, value } of await store.kvList('skx:')) {
      const m = key.match(/^skx:(\d+)$/); if (!m) continue; const u = { ...newUser(), ...value } as SkxUser, usr = await store.byId(Number(m[1])); if (!usr || usr.banned) continue;
      const src = g ? u.perG[g] : u.per; let tp = 0;
      if (cat === 'all') tp = u.tp; else { const c = src[cat]; tp = c && c.key === keys[cat] ? c.tp : 0; }
      if (tp > 0) rows.push({ user: usr.username, crest: await (async () => { const cid = await store.kvGet(`userclan:${usr.id}`); const c = cid ? await store.kvGet(`clan:${cid}`) : null; return c?.crest || ''; })(), tp, accuracy: accuracy(u.correct, u.settled), ranked: u.settled >= cfg.skorx.minSettled, settled: u.settled });
    }
    rows.sort((a, b) => b.tp - a.tp); r.json({ cat, gender: g, rows: rows.slice(0, 50).map((x, i) => ({ rank: i + 1, ...x })), friends: [] });
  });
  const Buy = z.object({ id: z.string().max(40) });
  app.post('/api/skorx/buy', auth, async (q, r) => {
    const p = Buy.safeParse(q.body), uid = (q as any).user.id; const it = p.success ? SKX_COSMETICS.find((c) => c.id === p.data.id) : undefined; if (!it) return r.status(400).json({ error: 'invalid' });
    const u = await load(uid); if (u.owned.includes(it.id)) return r.status(409).json({ error: 'skx.owned' }); if (u.tp < it.cost) return r.status(402).json({ error: 'skx.noTp' });
    u.tp -= it.cost; u.owned.push(it.id); await save(uid, u); r.json({ ok: true, tp: u.tp });
  });
  app.post('/api/skorx/equip', auth, async (q, r) => { const uid = (q as any).user.id, it = SKX_COSMETICS.find((c) => c.id === String(q.body?.id)); const u = await load(uid); if (!it || !u.owned.includes(it.id)) return r.status(400).json({ error: 'invalid' }); u.equipped[it.kind] = it.id; await save(uid, u); r.json({ ok: true }); });
  // Ödüllü reklam: günlük sınır sunucu saatiyle kontrol edilir; ödül yalnızca kulüp tarafı etkisi içindir (SkorX'e etkisi yoktur)
  app.post('/api/ads/claim', auth, async (q, r) => {
    const uid = (q as any).user.id as number, kind = String(q.body?.kind || ''), cfg = await getCfg(), lim = cfg.ads[kind]; if (lim == null) return r.status(400).json({ error: 'invalid' });
    const u = await load(uid), d = dayStr(nowFn()); if (u.ad.day !== d) u.ad = { day: d, counts: {} }; if ((u.ad.counts[kind] || 0) >= lim) return r.status(429).json({ error: 'store.adLimit' });
    u.ad.counts[kind] = (u.ad.counts[kind] || 0) + 1; await save(uid, u); r.json({ ok: true, left: lim - u.ad.counts[kind], day: d });
  });

  // --- Yönetim paneli (yeni APK gerektirmez; her değişiklik kayda alınır) ---
  app.get('/admin/club-config', admin, async (_q, r) => r.json({ config: await getCfg(), defaults: DEFAULT_CLUB_CFG }));
  app.put('/admin/club-config', admin, async (q, r) => {
    const body = q.body; if (!body || typeof body !== 'object') return r.status(400).json({ error: 'invalid' });
    const before = (await store.kvGet('clubcfg')) || {}; const merged = mergeCfg(DEFAULT_CLUB_CFG, { ...before, ...body, skorx: { ...(before as any).skorx, ...(body.skorx || {}) } });
    await store.kvPut('clubcfg', merged); const log = ((await store.kvGet('clubcfg:log')) || []) as any[]; log.unshift({ at: nowFn(), by: 'admin', change: body }); await store.kvPut('clubcfg:log', log.slice(0, 300)); r.json({ ok: true, config: merged });
  });
  app.get('/admin/config-log', admin, async (_q, r) => r.json((await store.kvGet('clubcfg:log')) || []));
  app.get('/admin/skx/suspicious', admin, async (_q, r) => r.json((await store.kvGet('skx:suspicious')) || []));
  app.post('/admin/skx/cancel/:id', admin, async (q, r) => { const l = ((await store.kvGet('skx:cancelled')) || []) as string[]; if (!l.includes(q.params.id)) l.push(q.params.id); await store.kvPut('skx:cancelled', l); r.json({ ok: true }); });
}
