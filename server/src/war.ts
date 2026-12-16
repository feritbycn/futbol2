import { createHash } from 'node:crypto';
// Klan ligleri ve klan savaşları (şartname 8, 13, 14): sunucu otoriter, gerçek maç motoru, çevrimdışı üyeler dahil.
import * as S from '@fi/shared';
import { buildSetup, simulateMatch } from '@fi/match-engine';
import { Store } from './store';
import { ClanService, Clan } from './clan';
import { OfficialSquads } from './officialSquad';

type Err = { error: string };
export interface WarClan {
  tier: number; div: number; weekKey: number; pts: number; played: number; w: number; d: number; l: number; repGf: number; repGa: number; repMatches: number;
  form: ('W' | 'D' | 'L')[]; unbeaten: number; winStreak: number; lossStreak: number; wars: string[]; dayKey: number; dayCount: number;
  queue?: { size: S.WarSize; roster: number[]; at: number };
  /** Çoklu savaş: her ekip kendi kimliği, kadrosu ve kuyruğuyla ayrı bekler (kadrolar kesişmez). */
  queues?: { id: string; size: S.WarSize; roster: number[]; at: number }[];
}
export interface ClanCard { id: string; comp: 'war' | 'tourney'; kind: 'red' | 'secondYellow'; matches: number; at: number; appeal?: S.AppealResult }
export interface WarMatch { a: number; b: number; ga: number; gb: number; pa: number; pb: number; seed: string; la?: string[]; lb?: string[] }
export interface War {
  id: string; size: S.WarSize; a: number; b: number; rosterA: number[]; rosterB: number[]; strengthA: number; strengthB: number;
  status: 'scheduled' | 'locked' | 'done'; createdAt: number; lockAt: number; startAt: number; locked?: boolean; matches: WarMatch[];
  result?: { a: number; b: number; winner: 'a' | 'b' | 'draw'; tablePointsA: number; tablePointsB: number };
}
const emptyWC = (wk: number, day: number): WarClan => ({ tier: 0, div: 2, weekKey: wk, pts: 0, played: 0, w: 0, d: 0, l: 0, repGf: 0, repGa: 0, repMatches: 0, form: [], unbeaten: 0, winStreak: 0, lossStreak: 0, wars: [], dayKey: day, dayCount: 0 });

export class WarService {
  /** Eşleşme olduğunda (her iki klanın kadrosu için) çağrılır; push/uygulama içi kutu bağlanır. Hata eşleşmeyi bozmaz. */
  onPair?: (w: { id: string; a: number; b: number; rosterA: number[]; rosterB: number[] }, names: { a: string; b: string }) => void | Promise<void>;
  official: OfficialSquads;
  constructor(private clans: ClanService, private store: Store, private now: () => number = Date.now) { this.official = new OfficialSquads(store, now, (u) => this.xp(u)); }
  run<T>(fn: () => Promise<T>) { return this.clans.run(fn); }

  // ------------------------------------------------------------ yardımcılar
  /** Çevrimiçi takım gücü yalnızca sunucuda kazanılmış XP'den gelir (istemci beyanı kabul edilmez). */
  async xp(uid: number): Promise<number> { return ((await this.store.kvGet(`warxp:${uid}`)) as number | undefined) ?? 0; }
  ratingFromXp = (xp: number) => 55 + Math.min(20, Math.floor(xp / 100));
  /** Resmi takım derecesi: kalıcı, sunucu otoriter resmi kadronun en iyi 11 ortalaması (XP yalnız ilk üretimde başlangıç değeridir). */
  async rating(uid: number) { return this.official.rating(await this.official.get(uid)); }
  private async wc(clanId: number): Promise<WarClan> { const v = (await this.store.kvGet(`warclan:${clanId}`)) as WarClan | undefined; const t = this.now(); return v ?? emptyWC(S.weekKey(t), S.istDay(t)); }
  private async putWc(clanId: number, v: WarClan) { await this.store.kvPut(`warclan:${clanId}`, v); }
  private rollWc(v: WarClan) { const t = this.now(); const wk = S.weekKey(t), dk = S.istDay(t); void wk; if (v.dayKey !== dk) { v.dayKey = dk; v.dayCount = 0; } return v; }
  async strength(c: Clan, size: number): Promise<number> {
    const rs = await Promise.all(Object.keys(c.members).map((u) => this.rating(Number(u)))); rs.sort((a, b) => b - a); const top = rs.slice(0, size); return top.length ? Math.round((top.reduce((x, y) => x + y, 0) / top.length) * 10) / 10 : 0;
  }
  /** Kuyruktaki ve henüz bitmemiş savaşlardaki oyuncular: bir oyuncu aynı anda yalnız tek aktif savaşta/kuyrukta olabilir. */
  async busyOf(clanId: number, exceptWar?: string): Promise<number[]> {
    const v = await this.wc(clanId); const ids = new Set<number>(); for (const q of this.qs(v)) q.roster.forEach((u) => ids.add(u));
    for (const w of await this.listWars(clanId)) if (w.status !== 'done' && w.id !== exceptWar) (w.a === clanId ? w.rosterA : w.rosterB).forEach((u) => ids.add(u)); return [...ids];
  }
  qs(v: WarClan) { const l = v.queues ? [...v.queues] : []; if (v.queue && !l.length) l.push({ id: 'Q0', ...v.queue }); return l; }
  async rosterStrength(roster: number[]): Promise<number> { const rs = await Promise.all(roster.map((u) => this.rating(u))); return rs.length ? Math.round((rs.reduce((x, y) => x + y, 0) / rs.length) * 10) / 10 : 0; }
  private async bestMembers(c: Clan, n: number, exclude: number[] = []): Promise<number[]> {
    const l = await Promise.all(Object.values(c.members).filter((m) => !exclude.includes(m.userId)).map(async (m) => ({ id: m.userId, r: await this.rating(m.userId) }))); return l.sort((a, b) => b.r - a.r || a.id - b.id).slice(0, n).map((x) => x.id);
  }
  /** Temsilcinin kadrosu: kullanıcıya ait kalıcı resmi kadro (aynı oyuncu ID/portre). */
  async squadFor(uid: number, name: string) {
    const sq = await this.official.get(uid); return buildSetup({ clubId: `M${uid}`, name, short: name.slice(0, 3).toUpperCase(), color: '#16a34a', gender: 'M', players: sq.players, isBot: true, mode: 'auto' });
  }
  private isManager(c: Clan, uid: number) { const m = c.members[uid]; return !!m && S.ROLE_RANK[m.role] >= S.ROLE_RANK.deputy; }

  // ------------------------------------------------------------ görünümler
  async leagueOf(clanId: number) { const v = await this.wc(clanId); return { ...v, tierName: S.CLAN_TIERS[v.tier], slot: S.slotIndex(v) }; }
  async me(uid: number): Promise<any | Err> {
    const c = await this.clans.clanOf(uid); if (!c) return { error: 'no_clan' }; const v = this.rollWc(await this.wc(c.id));
    const wars = await this.listWars(c.id); const active = wars.find((w) => w.status !== 'done');
    const queues = this.qs(v); const actives = wars.filter((w) => w.status !== 'done').map((w) => this.pub(w)); const busy = await this.busyOf(c.id); const free = Object.keys(c.members).map(Number).filter((u) => !busy.includes(u)); const cf = (await this.clans.cfg()).war;
    return { queues, actives, busy, freeMembers: free, maxActive: cf.maxActive ?? 2, league: { tier: v.tier, div: v.div, tierName: S.CLAN_TIERS[v.tier], pts: v.pts, played: v.played, w: v.w, d: v.d, l: v.l, form: v.form.slice(-10), unbeaten: v.unbeaten }, queue: queues[0] || null, active: active ? this.pub(active) : null, history: wars.filter((w) => w.status === 'done').slice(-20).reverse().map((w) => this.pub(w)), canManage: this.isManager(c, uid), cfg: (await this.clans.cfg()).war };
  }
  pub(w: War) { return { id: w.id, size: w.size, a: w.a, b: w.b, status: w.status, lockAt: w.lockAt, startAt: w.startAt, rosterA: w.rosterA, rosterB: w.rosterB, strengthA: w.strengthA, strengthB: w.strengthB, matches: w.matches, result: w.result }; }
  async listWars(clanId?: number): Promise<War[]> { const l = (await this.store.kvList('war:')).map((x) => x.value as War).filter((w) => w && w.id); return (clanId ? l.filter((w) => w.a === clanId || w.b === clanId) : l).sort((x, y) => x.createdAt - y.createdAt); }
  async getWar(id: string) { return (await this.store.kvGet(`war:${id}`)) as War | undefined; }
  async table(uid: number): Promise<any | Err> {
    const c = await this.clans.clanOf(uid); if (!c) return { error: 'no_clan' }; const mine = await this.wc(c.id); const all = await this.clans.listClans(); const rows = [];
    for (const k of all) { const v = await this.wc(k.id); if (v.tier === mine.tier && v.div === mine.div) rows.push({ clanId: k.id, name: k.name, tag: k.tag, crest: k.crest, pts: v.pts, played: v.played, w: v.w, d: v.d, l: v.l, diff: v.repGf - v.repGa }); }
    rows.sort((a, b) => b.pts - a.pts || b.w - a.w || b.diff - a.diff || a.clanId - b.clanId); return { tier: mine.tier, div: mine.div, tierName: S.CLAN_TIERS[mine.tier], rows };
  }
  /** Rakip analizi: yalnızca kamuya açık gerçek klan verisi (taktik yok). */
  async analysis(uid: number, warId: string): Promise<any | Err> {
    const me = await this.clans.clanOf(uid); const w = await this.getWar(warId); if (!me || !w || (w.a !== me.id && w.b !== me.id)) return { error: 'not_found' };
    const oid = w.a === me.id ? w.b : w.a; const o = await this.clans.getPublic(oid); if (!o) return { error: 'not_found' }; const v = await this.wc(oid);
    const strength = await this.strength(o, w.size); const roster = await Promise.all(Object.values(o.members).map(async (m) => ({ name: m.name, rating: await this.rating(m.userId) })));
    const prev = (await this.listWars(oid)).filter((x) => x.status === 'done' && x.id !== warId).slice(-10).reverse().map((x) => ({ id: x.id, vs: x.a === oid ? x.b : x.a, won: x.result?.winner === (x.a === oid ? 'a' : 'b'), score: x.result ? `${x.result.a}-${x.result.b}` : '' }));
    const head = prev.filter((x) => x.vs === me.id);
    const depth = ((await (this.clans as any).facilityFx?.(me.id))?.analysis ?? 0) as number; // analiz tesisi: yalnız bilgi derinliği, güç değil
    return { depth, clan: { id: o.id, name: o.name, tag: o.tag, crest: o.crest, level: o.centerLevel, league: S.CLAN_TIERS[v.tier], fx: S.activeEffect(o.effects || [], { inClan: true, now: this.now() }).kind, prestige: o.prestige, motivation: o.motivation, fans: o.fans }, avgStrength: strength, form: v.form.slice(-10), winRate: v.played ? Math.round((v.w / v.played) * 100) : 0, unbeaten: v.unbeaten, attack: v.repMatches ? Math.round((v.repGf / v.repMatches) * 100) / 100 : 0, defense: v.repMatches ? Math.round((v.repGa / v.repMatches) * 100) / 100 : 0, titles: o.effects.length, roster: roster.sort((a, b) => b.rating - a.rating), recent: prev, headToHead: head };
  }

  // ------------------------------------------------------------ kuyruk / eşleşme / kadro
  async queueWar(uid: number, size: number, roster?: number[]): Promise<{ ok: true; id: string } | Err> {
    return this.run(async () => {
      if (!(S.WAR_SIZES as readonly number[]).includes(size)) return { error: 'bad_size' }; const c = await this.clans.clanOf(uid); if (!c) return { error: 'no_clan' }; if (!this.isManager(c, uid)) return { error: 'forbidden' };
      const cfg = await this.clans.cfg(); const v = this.rollWc(await this.wc(c.id)); const maxActive = cfg.war.maxActive ?? 2;
      const busy = await this.busyOf(c.id); const free = Object.keys(c.members).map(Number).filter((u) => !busy.includes(u));
      if (Object.keys(c.members).length < size) return { error: 'not_enough_members' }; if (free.length < size) return { error: 'not_enough_free' };
      const active = (await this.listWars(c.id)).filter((w) => w.status !== 'done').length; if (this.qs(v).length + active >= maxActive) return { error: 'war_active' };
      if (v.dayCount + this.qs(v).length >= cfg.war.perDay) return { error: 'daily_limit' };
      let r = roster; if (!r || !r.length) r = await this.bestMembers(c, size, busy); if (r.length !== size || new Set(r).size !== size || r.some((u) => !c.members[u])) return { error: 'bad_roster' };
      if (r.some((u) => busy.includes(u))) return { error: 'player_busy' };
      const n = ((await this.store.kvGet('warteam:next')) as number | undefined) || 1; await this.store.kvPut('warteam:next', n + 1); const id = `T${n}`;
      v.queues = [...this.qs(v).filter((q) => q.id !== 'Q0'), { id, size: size as S.WarSize, roster: r, at: this.now() }]; delete v.queue; await this.putWc(c.id, v); return { ok: true as const, id };
    });
  }
  async cancelQueue(uid: number, id?: string): Promise<{ ok: true } | Err> {
    return this.run(async () => {
      const c = await this.clans.clanOf(uid); if (!c) return { error: 'no_clan' }; if (!this.isManager(c, uid)) return { error: 'forbidden' }; const v = await this.wc(c.id); const l = this.qs(v); if (!l.length) return { error: 'not_queued' };
      const keep = id ? l.filter((q) => q.id !== id) : l.slice(1); if (id && keep.length === l.length) return { error: 'not_queued' }; v.queues = keep; delete v.queue; await this.putWc(c.id, v); return { ok: true as const };
    });
  }
  async setRoster(uid: number, warId: string, roster: number[]): Promise<{ ok: true } | Err> {
    return this.run(async () => {
      const c = await this.clans.clanOf(uid); const w = await this.getWar(warId); if (!c || !w || (w.a !== c.id && w.b !== c.id)) return { error: 'not_found' }; if (!this.isManager(c, uid)) return { error: 'forbidden' };
      if (w.status !== 'scheduled' || this.now() >= w.lockAt) return { error: 'locked' }; if (roster.length !== w.size || new Set(roster).size !== w.size || roster.some((u) => !c.members[u])) return { error: 'bad_roster' };
      const busy = await this.busyOf(c.id, w.id); if (roster.some((u) => busy.includes(u))) return { error: 'player_busy' };
      if (w.a === c.id) w.rosterA = roster; else w.rosterB = roster; await this.store.kvPut(`war:${w.id}`, w); return { ok: true as const };
    });
  }
  /** Kuyruktaki klanları benzer güç ve komşu ligle eşleştirir; temsilci sayıları eşittir. */
  async matchmake(): Promise<string[]> {
    return this.run(async () => {
      const made: string[] = []; const cfg = await this.clans.cfg(); const now = this.now(); const clans = await this.clans.listClans(); const wcs = new Map<number, WarClan>();
      for (const c of clans) wcs.set(c.id, await this.wc(c.id));
      for (const size of S.WAR_SIZES) {
        const maxPct = size >= 10 ? (cfg.war.diffPct10 ?? 10) : (cfg.war.diffPct5 ?? 5);
        const q: { key: string; qid: string; id: number; strength: number; slot: number; v: WarClan; c: Clan; roster: number[] }[] = [];
        for (const c of clans) {
          const v = wcs.get(c.id)!; const l = this.qs(v); if (!l.some((x) => x.size === size)) continue;
          if (Object.keys(c.members).length < size) { v.queues = l.filter((x) => x.size !== size); delete v.queue; await this.putWc(c.id, v); continue; }
          for (const x of l) if (x.size === size) q.push({ key: `${c.id}:${x.id}`, qid: x.id, id: c.id, strength: await this.rosterStrength(x.roster), slot: S.slotIndex(v), v, c, roster: x.roster });
        }
        q.sort((x, y) => x.strength - y.strength || x.id - y.id); const used = new Set<string>();
        for (const a of q) {
          if (used.has(a.key)) continue; let best: (typeof q)[number] | null = null, bd = Infinity;
          for (const b of q) { if (b.key === a.key || used.has(b.key) || b.id === a.id) continue; const gap = Math.abs(a.slot - b.slot); if (gap > 2) continue; const diff = Math.abs(a.strength - b.strength); const base = Math.max(a.strength, b.strength) || 1; if ((diff / base) * 100 > maxPct) continue; const d = diff + gap * 2; if (d < bd) { bd = d; best = b; } }
          if (!best) continue; used.add(a.key); used.add(best.key); const b = best;
          const n = ((await this.store.kvGet('warnext')) as number | undefined) || 1; await this.store.kvPut('warnext', n + 1); const id = `W${n}`;
          const w: War = { id, size, a: a.id, b: b.id, rosterA: a.roster, rosterB: b.roster, strengthA: a.strength, strengthB: b.strength, status: 'scheduled', createdAt: now, lockAt: now + cfg.war.lockMs, startAt: now + cfg.war.lockMs + 300_000, matches: [] };
          await this.store.kvPut(`war:${id}`, w);
          try { void Promise.resolve(this.onPair?.(w, { a: a.c.name, b: b.c.name })).catch(() => undefined); } catch { /* bildirim hatası eşleşmeyi bozmaz */ }
          for (const x of [a, b]) { const v = this.rollWc(await this.wc(x.id)); v.queues = this.qs(v).filter((z) => z.id !== x.qid); delete v.queue; v.dayCount++; await this.putWc(x.id, v); wcs.set(x.id, v); await this.clans.news(x.id, 'war_scheduled', { warId: id, size, opponent: x.id === a.id ? b.c.name : a.c.name, opponentId: x.id === a.id ? b.id : a.id, teamId: x.qid }); }
          made.push(id);
        }
      }
      return made;
    });
  }

  // ------------------------------------------------------------ kilitleme / oynama / sonuç
  async advance(): Promise<{ locked: string[]; played: string[] }> {
    return this.run(async () => {
      const out = { locked: [] as string[], played: [] as string[] }; const now = this.now();
      for (const w of (await this.listWars()).filter((x) => x.status !== 'done')) {
        if (w.status === 'scheduled' && now >= w.lockAt) { await this.lockWar(w); out.locked.push(w.id); }
        if (w.status === 'locked' && now >= w.startAt) { await this.playWar(w); out.played.push(w.id); }
      }
      return out;
    });
  }
  /** Kilit anında ayrılmış temsilciler en iyi yedekle değiştirilir; kadro sabitlenir. */
  private async lockWar(w: War) {
    for (const side of ['a', 'b'] as const) {
      const c = (await this.clans.getPublic(w[side]))!; const key = side === 'a' ? 'rosterA' : 'rosterB'; const keep = w[key].filter((u) => c.members[u]);
      if (keep.length < w.size) keep.push(...(await this.bestMembers(c, w.size - keep.length, [...keep, ...(await this.busyOf(c.id, w.id))]))); w[key] = (await this.excludeBanned(c, keep.slice(0, w.size), 'war'));
    }
    w.status = 'locked'; w.locked = true; await this.store.kvPut(`war:${w.id}`, w);
  }
  /** İki klanın temsilci maçları: kadrolar rating sırasıyla eşleşir, gerçek maç motoru; durum yazmaz (savaş ve turnuva ortak kullanır). */
  async playFixture(ca: Clan, cb: Clan, rosterA: number[], rosterB: number[], seedPrefix: string, comp: 'war' | 'tourney' = 'war') {
    const order = async (r: number[]) => (await Promise.all(r.map(async (u) => ({ u, r: await this.rating(u) })))).sort((x, y) => y.r - x.r || x.u - y.u).map((x) => x.u);
    const ra = await order(rosterA), rb = await order(rosterB); const n = Math.min(ra.length, rb.length); const matches: WarMatch[] = [];
    for (let i = 0; i < n; i++) {
      const seed = `${seedPrefix}:${i}`; const homeSetup = await this.squadFor(ra[i], ca.members[ra[i]]?.name || `U${ra[i]}`), awaySetup = await this.squadFor(rb[i], cb.members[rb[i]]?.name || `U${rb[i]}`); const res = simulateMatch({ id: seed, seed, home: homeSetup, away: awaySetup });
      for (const side of ['home', 'away'] as const) { const m = Math.max(0, ...res.suspensions.filter((x) => x.side === side).map((x) => x.matches)); if (m > 0) await this.recordCard(side === 'home' ? ra[i] : rb[i], comp, seed, res.events.some((e) => e.type === 'secondYellow' && e.side === side) ? 'secondYellow' : 'red', m); }
      const [ga, gb] = res.score; const lineup = (s: any) => ((s.lineup || s.starters || []) as any[]).map((x) => String(x.player?.id ?? x.playerId ?? x.id ?? x)).slice(0, 11); matches.push({ a: ra[i], b: rb[i], ga, gb, pa: S.matchPoints(ga, gb), pb: S.matchPoints(gb, ga), seed, la: lineup(homeSetup), lb: lineup(awaySetup) });
    }
    const result = S.clanMatchResult(matches.map((m) => m.pa), matches.map((m) => m.pb)); return { matches, result };
  }
  // ---- resmi klan disiplini: yalnız maç sonucundan doğar; reklam/ürünle azaltılamaz; itiraz ücretsiz, herkese eşit ve sunucuda değerlendirilir.
  async banOf(uid: number, comp: 'war' | 'tourney'): Promise<number> { return ((await this.store.kvGet(`clanban:${uid}:${comp}`)) as number | undefined) ?? 0; }
  private async recordCard(uid: number, comp: 'war' | 'tourney', seed: string, kind: 'red' | 'secondYellow', matches: number) {
    const id = `${seed}:${uid}`; const h = ((await this.store.kvGet(`clancard:${uid}`)) as ClanCard[] | undefined) ?? []; if (h.some((x) => x.id === id)) return;
    h.unshift({ id, comp, kind, matches, at: this.now() }); await this.store.kvPut(`clancard:${uid}`, h.slice(0, 30)); await this.store.kvPut(`clanban:${uid}:${comp}`, Math.max(await this.banOf(uid, comp), matches));
  }
  /** Cezalı temsilci bu maçta oynamaz (ceza çekilmiş sayılır); yerine cezasız en iyi yedek girer. */
  async excludeBanned(c: Clan, roster: number[], comp: 'war' | 'tourney'): Promise<number[]> {
    const out: number[] = []; let need = 0; for (const u of roster) { const b = await this.banOf(u, comp); if (b > 0) { await this.store.kvPut(`clanban:${u}:${comp}`, b - 1); need++; } else out.push(u); }
    if (need) { const pool = await this.bestMembers(c, Object.keys(c.members).length, out); for (const u of pool) { if (out.length >= roster.length) break; if (c.members[u] && (await this.banOf(u, comp)) <= 0 && !out.includes(u)) out.push(u); } }
    return out;
  }
  async discipline(uid: number) { return { ban: { war: await this.banOf(uid, 'war'), tourney: await this.banOf(uid, 'tourney') }, history: ((await this.store.kvGet(`clancard:${uid}`)) as ClanCard[] | undefined) ?? [] }; }
  async disciplineAppeal(uid: number, id: string): Promise<{ result: S.AppealResult; before: number; after: number } | Err> {
    const h = ((await this.store.kvGet(`clancard:${uid}`)) as ClanCard[] | undefined) ?? []; const rec = h.find((x) => x.id === id); if (!rec) return { error: 'not_found' }; if (rec.appeal) return { error: 'appeal_used' };
    const latest = h.find((x) => x.comp === rec.comp); const before = await this.banOf(uid, rec.comp); if (latest?.id !== rec.id || before <= 0) return { error: 'not_active' };
    const reds = h.filter((x) => x.id !== rec.id).length; const result = S.evaluateAppeal({ id: rec.id, kind: rec.kind === 'secondYellow' ? 'secondYellow' : rec.matches >= 3 ? 'redSevere' : 'redNormal', severity: rec.matches >= 3 ? 3 : 2, minute: 45, total: rec.matches, matchId: rec.id.split(':')[0] }, { yellow: 0, red: reds }); const after = S.appealLeft(result, before);
    rec.appeal = result; await this.store.kvPut(`clancard:${uid}`, h); await this.store.kvPut(`clanban:${uid}:${rec.comp}`, after); return { result, before, after };
  }
  /** Ayrılan temsilcinin yerine en iyi yedek; sayı korunur. Cezalılar atlanır. */
  async effectiveRoster(c: Clan, roster: number[], comp: 'war' | 'tourney' = 'war'): Promise<number[]> { let keep = roster.filter((u) => c.members[u]); if (keep.length < roster.length) keep.push(...(await this.bestMembers(c, roster.length - keep.length, keep))); return this.excludeBanned(c, keep, comp); }
  private async playWar(w: War) {
    const ca = (await this.clans.getPublic(w.a))!, cb = (await this.clans.getPublic(w.b))!;
    const fx = await this.playFixture(ca, cb, w.rosterA, w.rosterB, w.id); w.matches = fx.matches; const r = fx.result; w.result = { a: r.a, b: r.b, winner: r.winner, tablePointsA: r.tablePointsA, tablePointsB: r.tablePointsB }; w.status = 'done';
    await this.store.kvPut(`war:${w.id}`, w);
    // 1) temsilci galibiyetleri ve XP (görev sayaçları gerçek resmi sonuçlardan)
    for (const [i, m] of w.matches.entries()) for (const [uid, won, drew] of [[m.a, m.ga > m.gb, m.ga === m.gb], [m.b, m.gb > m.ga, m.ga === m.gb]] as [number, boolean, boolean][]) {
      await this.store.kvPut(`warxp:${uid}`, (await this.xp(uid)) + (won ? 10 : drew ? 4 : 2)); await this.official.credit(uid, won ? 30 : drew ? 12 : 6, `${w.id}:${i}`); await this.clans.hooks.tour?.(uid, `${w.id}:${i}`); if (won) await this.clans.recordWinU(uid, `${w.id}:${i}:${uid}`, false);
    }
    // 2) klan düzeyi sonuç (güncel klan kayıtları yeniden okunur)
    const cfg = await this.clans.cfg();
    for (const side of ['a', 'b'] as const) {
      const id = w[side]; const c = (await this.clans.getPublic(id))!; await this.clans.rollPublic(c); const v = this.rollWc(await this.wc(id)); const mine = side === 'a' ? r.a : r.b, theirs = side === 'a' ? r.b : r.a;
      const res: 'W' | 'D' | 'L' = r.winner === 'draw' ? 'D' : r.winner === side ? 'W' : 'L'; const tp = side === 'a' ? r.tablePointsA : r.tablePointsB; const oppStrength = side === 'a' ? w.strengthB : w.strengthA, own = side === 'a' ? w.strengthA : w.strengthB;
      v.pts += tp; v.played++; v.repGf += mine; v.repGa += theirs; v.repMatches += w.size; v.form.push(res); if (v.form.length > 20) v.form.shift(); v.wars.push(w.id); if (v.wars.length > 100) v.wars.shift();
      if (res === 'W') { v.w++; v.winStreak++; v.lossStreak = 0; v.unbeaten++; } else if (res === 'D') { v.d++; v.winStreak = 0; v.lossStreak = 0; v.unbeaten++; } else { v.l++; v.lossStreak++; v.winStreak = 0; v.unbeaten = 0; }
      const evs: S.ClanEv[] = res === 'W' ? ['win'] : res === 'D' ? ['draw'] : ['loss']; if (res === 'W' && oppStrength > own + 3) evs.push('winStrong'); if (res === 'W' && v.winStreak === 5) evs.push('win5'); if (res === 'L' && v.lossStreak === 5) evs.push('loss5');
      S.applyClanEvents(c, `war:${w.id}`, evs); if (res === 'W') { c.stats.wins++; c.stats.streak = Math.max(1, c.stats.streak + 1); } else if (res === 'L') { c.stats.losses++; c.stats.streak = 0; } else c.stats.draws++;
      if (res === 'W' && cfg.war.winReward > 0) await this.clans.creditPublic(c, cfg.war.winReward, `warwin:${w.id}:${id}`, `war:${w.id}`, `Klan savaşı galibiyeti (${w.size}v${w.size})`);
      const other = (await this.clans.getPublic(side === 'a' ? w.b : w.a))!;
      await this.clans.savePublic(c); await this.putWc(id, v); await this.clans.addClanXpU(id, res === 'W' ? cfg.xp.win : res === 'D' ? cfg.xp.draw : cfg.xp.loss, `war:${w.id}:${id}`);
      await this.clans.news(id, 'war_result', { warId: w.id, size: w.size, result: res, mine, theirs, opponent: other.name, opponentId: other.id });
    }
    { const home = createHash('sha256').update(`home:${w.id}`).digest()[0] % 2 ? w.a : w.b; await this.clans.stadiumEvent?.(home, `war:${w.id}`, { importance: 1 }); } // tek klan karşılaşması = tek stadyum geliri (bireysel maç sayısı çarpan değildir)
  }

  // ------------------------------------------------------------ haftalık yükselme/düşme
  async closeWeek(curWeek: number): Promise<{ moved: { clanId: number; dir: string }[] }> {
    return this.run(async () => {
      const groups = new Map<string, { c: Clan; v: WarClan }[]>(); const moved: { clanId: number; dir: string }[] = [];
      for (const c of await this.clans.listClans()) { const v = await this.wc(c.id); if (v.weekKey >= curWeek) continue; const prevWeek = v.weekKey; const k = `${v.tier}:${v.div}`; if (!groups.has(k)) groups.set(k, []); groups.get(k)!.push({ c, v }); }
      for (const [, g] of groups) {
        const act = g.filter((x) => x.v.played > 0); act.sort((a, b) => b.v.pts - a.v.pts || b.v.w - a.v.w || (b.v.repGf - b.v.repGa) - (a.v.repGf - a.v.repGa) || a.c.id - b.c.id);
        act.forEach((x, i) => {
          const mv = S.weeklyMovement(i + 1, act.length); const cur = S.slotIndex(x.v); const to = S.slotFromIndex(mv === 'up' ? cur + 1 : mv === 'down' ? cur - 1 : cur);
          if (to.tier !== x.v.tier || to.div !== x.v.div) { const promo = S.slotIndex(to) > cur; (x.v as any)._mv = { promo, tierUp: to.tier > x.v.tier, tierDown: to.tier < x.v.tier }; x.v.tier = to.tier; x.v.div = to.div; moved.push({ clanId: x.c.id, dir: promo ? 'up' : 'down' }); }
        });
        for (const x of g) {
          const mv = (x.v as any)._mv as { promo: boolean; tierUp: boolean; tierDown: boolean } | undefined; delete (x.v as any)._mv;
          if (mv?.tierUp) { S.applyClanEvents(x.c, `lg:${x.v.weekKey}:${x.c.id}`, ['promotion']); await this.clans.savePublic(x.c); await this.clans.news(x.c.id, 'league_promotion', { tier: S.CLAN_TIERS[x.v.tier] }); }
          else if (mv?.tierDown) { S.applyClanEvents(x.c, `lg:${x.v.weekKey}:${x.c.id}`, ['relegation']); await this.clans.savePublic(x.c); await this.clans.news(x.c.id, 'league_relegation', { tier: S.CLAN_TIERS[x.v.tier] }); }
          x.v.pts = 0; x.v.played = 0; x.v.w = 0; x.v.d = 0; x.v.l = 0; x.v.repGf = 0; x.v.repGa = 0; x.v.repMatches = 0; x.v.weekKey = curWeek; await this.putWc(x.c.id, x.v);
        }
      }
      return { moved };
    });
  }
}
