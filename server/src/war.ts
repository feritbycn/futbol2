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
export interface WarMatch { idx?: number; auto?: boolean; a: number; b: number; ga: number; gb: number; pa: number; pb: number; seed: string; la?: string[]; lb?: string[] }
export interface War {
  id: string; size: S.WarSize; a: number; b: number; rosterA: number[]; rosterB: number[]; strengthA: number; strengthB: number;
  status: 'scheduled' | 'locked' | 'done'; createdAt: number; lockAt: number; startAt: number; locked?: boolean; matches: WarMatch[];
  endAt?: number; pairs?: [number, number][]; ready?: number[]; reminded?: boolean; sim?: boolean;
  result?: { a: number; b: number; winner: 'a' | 'b' | 'draw'; tablePointsA: number; tablePointsB: number; goalsA?: number; goalsB?: number };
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
    for (const w of await this.listWars(clanId)) if ((w.status !== 'done' || (w.endAt ?? 0) > this.now()) && w.id !== exceptWar) (w.a === clanId ? w.rosterA : w.rosterB).forEach((u) => ids.add(u)); return [...ids];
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
    const queues = this.qs(v); const actives = await Promise.all(wars.filter((w) => w.status !== 'done').map((w) => this.enrich(w))); const histE = await Promise.all(wars.filter((w) => w.status === 'done').slice(-50).reverse().map((w) => this.enrich(w, c.id))); const busy = await this.busyOf(c.id); const free = Object.keys(c.members).map(Number).filter((u) => !busy.includes(u)); const cf = (await this.clans.cfg()).war;
    const ratings: Record<number, number> = {}; for (const m of Object.keys(c.members)) ratings[Number(m)] = await this.rating(Number(m));
    return { ratings, myClan: { id: c.id, name: c.name, tag: c.tag, crest: c.crest }, queues, actives, busy, freeMembers: free, maxActive: cf.maxActive ?? 2, league: { tier: v.tier, div: v.div, tierName: S.CLAN_TIERS[v.tier], pts: v.pts, played: v.played, w: v.w, d: v.d, l: v.l, form: v.form.slice(-10), unbeaten: v.unbeaten }, queue: queues[0] || null, active: active ? actives[0] : null, history: histE, canManage: this.isManager(c, uid), cfg: (await this.clans.cfg()).war };
  }
  /** Arayüz için zenginleştirilmiş savaş: iki klanın adı/etiketi/logosu, oyuncu adları, klan puanı ve ödül (hepsi gerçek kayıttan). */
  async enrich(w: War, forClan?: number) {
    const A = await this.clanOrSim(w.a), B = await this.clanOrSim(w.b); const names: Record<number, string> = {};
    for (const c of [A, B]) if (c) for (const m of Object.values(c.members) as any[]) names[m.userId] = m.name;
    const cfg = (await this.clans.cfg()).war; const side: 'a' | 'b' = forClan !== undefined && w.b === forClan ? 'b' : 'a'; const r = w.result;
    const pts = r ? (side === 'a' ? r.tablePointsA : r.tablePointsB) : 0; const counted = !(w.sim && !cfg.simRewards) && (forClan === undefined ? w.a > 0 : forClan > 0);
    const win = r && (r.winner === side) ; const reward = r && counted && win ? cfg.winReward : 0;
    return { ...this.pub(w), sim: !!w.sim, A: A && { id: A.id, name: A.name, tag: A.tag, crest: A.crest }, B: B && { id: B.id, name: B.name, tag: B.tag, crest: B.crest }, names, earned: { points: counted ? pts : 0, gold: reward } };
  }
  /** Klan savaş istatistikleri: yalnız tamamlanmış gerçek savaş kayıtlarından hesaplanır (rastgele/örnek değer yok). */
  async stats(uid: number, period: 'wk' | 'all'): Promise<any | Err> {
    const c = await this.clans.clanOf(uid); if (!c) return { error: 'no_clan' }; const now = this.now(); const wk = S.weekKey(now);
    const all = (await this.listWars(c.id)).filter((w) => w.status === 'done' && w.result); const sel = period === 'wk' ? all.filter((w) => S.weekKey(w.endAt ?? w.startAt) === wk) : all;
    let wn = 0, dr = 0, ls = 0, gf = 0, ga = 0, pts = 0, best = 0, cur = 0; const cfg = (await this.clans.cfg()).war;
    for (const w of sel) {
      const side: 'a' | 'b' = w.b === c.id ? 'b' : 'a'; const r = w.result!; const res = r.winner === 'draw' ? 'd' : r.winner === side ? 'w' : 'l';
      if (res === 'w') { wn++; cur++; best = Math.max(best, cur); } else { cur = 0; if (res === 'd') dr++; else ls++; }
      for (const m of w.matches) { gf += side === 'a' ? m.ga : m.gb; ga += side === 'a' ? m.gb : m.ga; }
      if (!(w.sim && !cfg.simRewards)) pts += side === 'a' ? r.tablePointsA : r.tablePointsB;
    }
    const total = sel.length; return { period, total, w: wn, d: dr, l: ls, winRate: total ? Math.round((wn / total) * 1000) / 10 : 0, gf, ga, diff: gf - ga, weekPoints: await this.weekPoints(c.id, wk), points: pts, bestStreak: best };
  }
  async weekPoints(clanId: number, wk: number): Promise<number> { return (((await this.store.kvGet(`warwk:${clanId}:${wk}`)) as { pts: number } | undefined)?.pts) ?? 0; }
  pub(w: War) { return { endAt: w.endAt, pairs: w.pairs, ready: w.ready, id: w.id, size: w.size, a: w.a, b: w.b, status: w.status, lockAt: w.lockAt, startAt: w.startAt, rosterA: w.rosterA, rosterB: w.rosterB, strengthA: w.strengthA, strengthB: w.strengthB, matches: w.matches, result: w.result }; }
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
    const oid = w.a === me.id ? w.b : w.a; const o = await this.clanOrSim(oid); if (!o) return { error: 'not_found' }; const v = await this.wc(oid);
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
      const made: string[] = []; const cfg = await this.clans.cfg(); const wc = cfg.war; const now = this.now(); const clans = await this.clans.listClans(); const wcs = new Map<number, WarClan>();
      for (const c of clans) wcs.set(c.id, await this.wc(c.id));
      const simList = wc.simEnabled ? ((await this.sims?.list()) || []) : [];
      for (const size of S.WAR_SIZES) {
        type E = { key: string; qid: string; id: number; strength: number; slot: number; v: WarClan; c: Clan; roster: number[]; at: number };
        const q: E[] = [];
        for (const c of clans) {
          const v = wcs.get(c.id)!; const l = this.qs(v); if (!l.some((x) => x.size === size)) continue;
          if (Object.keys(c.members).length < size) { v.queues = l.filter((x) => x.size !== size); delete v.queue; await this.putWc(c.id, v); continue; }
          for (const x of l) if (x.size === size) q.push({ key: `${c.id}:${x.id}`, qid: x.id, id: c.id, strength: await this.rosterStrength(x.roster), slot: S.slotIndex(v), v, c, roster: x.roster, at: x.at });
        }
        // Seçilen kadronun gücü esas alınır: ilk pencerede en dar fark/seviye, sonra genişler; çok daha güçlü rakip hiçbir zaman eşleşmez.
        const win = (age: number) => (age < wc.win1Ms ? { pct: wc.pct1, lvl: wc.lvl1 } : { pct: wc.pct2, lvl: wc.lvl2 });
        q.sort((x, y) => x.at - y.at || x.id - y.id); const used = new Set<string>();
        const create = async (a: E, bId: number, rosterB: number[], strengthB: number, bName: string, sim: boolean) => {
          const n = ((await this.store.kvGet('warnext')) as number | undefined) || 1; await this.store.kvPut('warnext', n + 1); const id = `W${n}`;
          const w: War = { id, size, a: a.id, b: bId, rosterA: a.roster, rosterB, strengthA: a.strength, strengthB, status: 'scheduled', createdAt: now, lockAt: now + wc.lockMs, startAt: now + wc.lockMs, endAt: now + wc.lockMs + wc.durationMs, matches: [], ...(sim ? { sim: true } : {}) };
          await this.store.kvPut(`war:${id}`, w); if (wc.lockMs <= 0) await this.lockWar(w);
          try { void Promise.resolve(this.onPair?.(w, { a: a.c.name, b: bName })).catch(() => undefined); } catch { /* bildirim hatası eşleşmeyi bozmaz */ }
          return w;
        };
        const finish = async (x: E, opp: { id: number; name: string }, w: War) => { const v = this.rollWc(await this.wc(x.id)); v.queues = this.qs(v).filter((z) => z.id !== x.qid); delete v.queue; v.dayCount++; await this.putWc(x.id, v); wcs.set(x.id, v); await this.clans.news(x.id, 'war_scheduled', { warId: w.id, size, opponent: opp.name, opponentId: opp.id, teamId: x.qid }); };
        for (const a of q) {
          if (used.has(a.key)) continue; const age = now - a.at; let best: E | null = null, bd = Infinity;
          for (const b of q) {
            if (b.key === a.key || used.has(b.key) || b.id === a.id) continue; const gap = Math.abs(a.slot - b.slot); if (gap > 2) continue; const w1 = win(Math.max(age, now - b.at));
            const diff = Math.abs(a.strength - b.strength); const base = Math.max(a.strength, b.strength) || 1; if ((diff / base) * 100 > w1.pct) continue; if (Math.max(a.strength, b.strength) / Math.max(1, Math.min(a.strength, b.strength)) > wc.maxRatio) continue;
            if (Math.abs((a.c.centerLevel || 1) - (b.c.centerLevel || 1)) > w1.lvl) continue; const d = diff + gap * 2; if (d < bd) { bd = d; best = b; }
          }
          if (best) { used.add(a.key); used.add(best.key); const b = best; const w = await create(a, b.id, b.roster, b.strength, b.c.name, false); { const st0 = ((await this.store.kvGet('warsim:stat')) as { real: number; sim: number } | undefined) || { real: 0, sim: 0 }; st0.real++; await this.store.kvPut('warsim:stat', st0); } await finish(a, { id: b.id, name: b.c.name }, w); await finish(b, { id: a.id, name: a.c.name }, w); made.push(w.id); continue; }
          // Gerçek rakip bulunamadı: yeterince beklediyse benzer güç ve seviyede simülasyon klanı kullanılır (admin ayarına bağlı, %80 gerçek / %20 simülasyon hedefi).
          const st = ((await this.store.kvGet('warsim:stat')) as { real: number; sim: number } | undefined) || { real: 0, sim: 0 }; const share = st.real + st.sim ? (st.sim / (st.real + st.sim)) * 100 : 0; const after = share > wc.simShare ? wc.simAfterMs * 2 : wc.simAfterMs;
          if (!wc.simEnabled || age < after || !simList.length) continue;
          const busySims = new Set((await this.listWars()).filter((x) => x.status !== 'done' && x.b < 0).map((x) => x.b)); const lvl = a.c.centerLevel || 1;
          const cands = simList.filter((x) => !busySims.has(-Number(x.sid.replace(/\D/g, ''))) && Math.abs(x.level - lvl) <= Math.max(wc.lvl2, 3)).sort((x, y) => Math.abs(x.level - lvl) - Math.abs(y.level - lvl) || x.sid.localeCompare(y.sid)); if (!cands.length) continue;
          const sim = cands[Number(createHash('sha256').update(`${a.key}:${now}`).digest()[0]) % Math.min(3, cands.length)]; const sn = Number(sim.sid.replace(/\D/g, '')); const delta = ((createHash('sha256').update(`d:${sim.sid}:${a.key}`).digest()[0] % 7) - 3) / 100; const base = Math.max(40, Math.round(a.strength * (1 + delta)));
          const roster: number[] = []; for (let k = 1; k <= size; k++) { const uid = -(sn * 100 + k); await this.official.seedSim(uid, base); roster.push(uid); }
          const w = await create(a, -sn, roster, base, sim.name, true); await finish(a, { id: -sn, name: sim.name }, w); st.sim++; await this.store.kvPut('warsim:stat', st); made.push(w.id); used.add(a.key);
        }
        for (const [k] of used.entries()) void k;
      }
      return made;
    });
  }

  // ------------------------------------------------------------ kilitleme / oynama / sonuç
  async advance(): Promise<{ locked: string[]; played: string[] }> {
    return this.run(async () => {
      const out = { locked: [] as string[], played: [] as string[] }; const now = this.now(); const cfg = (await this.clans.cfg()).war;
      for (const w of (await this.listWars()).filter((x) => x.status !== 'done')) {
        if (w.status === 'scheduled' && now >= w.lockAt) { await this.lockWar(w); out.locked.push(w.id); }
        if (w.status !== 'locked') continue; const end = w.endAt ?? w.startAt;
        if (!w.reminded && now >= end - (cfg.remindMs ?? 600_000)) { w.reminded = true; await this.store.kvPut(`war:${w.id}`, w); await this.remind(w); }
        if (now >= end - (cfg.autoStartMs ?? 300_000)) await this.autoPlay(w);
        if (await this.maybeFinish(w, now >= end)) out.played.push(w.id);
      }
      return out;
    });
  }
  /** Simülasyon klanları (gerçek insan hesabı değil, negatif kimlikli kalıcı kayıtlar). */
  sims?: { list(): Promise<{ sid: string; name: string; tag: string; logo: string; level: number }[]> };
  private simN(id: number) { return -id; }
  async clanOrSim(id: number): Promise<Clan | null> {
    if (id >= 0) return (await this.clans.getPublic(id)) ?? null; const l = (await this.sims?.list()) || []; const it = l.find((x) => Number(x.sid.replace(/\D/g, '')) === -id); if (!it) return null;
    const members: Record<number, any> = {}; for (let k = 1; k <= 30; k++) members[-(-id * 100 + k)] = { userId: -(-id * 100 + k), name: `${it.tag}-${k}`, role: 'member', joinedAt: 0 };
    return { id, name: it.name, tag: it.tag, desc: '', crest: `ai:${it.logo}`, leaderId: 0, createdAt: 0, centerLevel: it.level, xp: 0, prestige: 0, motivation: 50, seen: [], fans: 0, fanSeen: [], balance: 0, members, joinMode: 'approval', minLevel: 1, applications: [], invites: [], stats: { wins: 0, losses: 0, draws: 0, streak: 0 } } as any;
  }
  /** İki simülasyon klanı arasındaki savaş: gerçek maç motoru, kalıcı kayıt; gerçek hesap/ödül/lig etkilenmez. */
  async simVsSim(na: number, nb: number, size: 5 | 10): Promise<string | null> {
    return this.run(async () => {
      const A = await this.clanOrSim(-na), B = await this.clanOrSim(-nb); if (!A || !B) return null; const now = this.now();
      const base = (n: number, c: Clan) => 48 + Math.min(30, (c.centerLevel || 1) * 2) + (createHash('sha256').update(`sb:${n}`).digest()[0] % 6);
      const mk = async (n: number, c: Clan) => { const r: number[] = []; for (let k = 1; k <= size; k++) { const uid = -(n * 100 + k); await this.official.seedSim(uid, base(n, c)); r.push(uid); } return r; };
      const ra = await mk(na, A), rb = await mk(nb, B); const nn = ((await this.store.kvGet('warnext')) as number | undefined) || 1; await this.store.kvPut('warnext', nn + 1); const id = `W${nn}`;
      const fx = await this.playFixture(A, B, ra, rb, id); const r = WarService.decide(fx.matches);
      const w: War = { id, size, a: -na, b: -nb, rosterA: ra, rosterB: rb, strengthA: base(na, A), strengthB: base(nb, B), status: 'done', createdAt: now, lockAt: now, startAt: now, endAt: now, matches: fx.matches.map((m, i) => ({ ...m, idx: i })), sim: true, result: { a: r.a, b: r.b, winner: r.winner, tablePointsA: r.tablePointsA, tablePointsB: r.tablePointsB, goalsA: r.goalsA, goalsB: r.goalsB } };
      await this.store.kvPut(`war:${id}`, w);
      for (const side of ['a', 'b'] as const) { const n = side === 'a' ? na : nb; const k = `simwar:${n}`; const st = ((await this.store.kvGet(k)) as any) || { w: 0, d: 0, l: 0, pts: 0, gf: 0, ga: 0, played: 0, wars: [] }; st[r.winner === 'draw' ? 'd' : r.winner === side ? 'w' : 'l']++; st.played++; const tp = side === 'a' ? r.tablePointsA : r.tablePointsB; st.pts += tp; st.gf += side === 'a' ? r.goalsA : r.goalsB; st.ga += side === 'a' ? r.goalsB : r.goalsA; st.wars = [...st.wars, id].slice(-100); await this.store.kvPut(k, st); const kw = `simwarw:${n}:${S.weekKey(now)}`; const sw = ((await this.store.kvGet(kw)) as any) || { pts: 0, played: 0 }; sw.pts += tp; sw.played++; await this.store.kvPut(kw, sw); }
      return id;
    });
  }
  /** Simülasyon klanları değişken aralıklarla kendi aralarında savaş başlatır; aynı anda yalnız bir klan çifti (hepsi birden değil). */
  async autoSimWars(o: { enabled: boolean; minMin: number; maxMin: number; size: 5 | 10 }): Promise<string[]> {
    if (!o.enabled) return []; const sims = (await this.sims?.list()) || []; if (sims.length < 2) return []; const now = this.now(); const out: string[] = [];
    const nums = sims.map((x) => Number(x.sid.replace(/\D/g, ''))).sort((x, y) => x - y); const key = 'simwar:next'; const nx = ((await this.store.kvGet(key)) as Record<string, number> | undefined) || {};
    const due = nums.filter((n) => (nx[n] ?? 0) <= now); if (!due.length) return out; const a = due[Math.floor(now / 60_000) % due.length];
    const h = (n: number) => createHash('sha256').update(`${n}:${now}`).digest(); const others = nums.filter((n) => n !== a); const b = others[h(a)[1] % others.length];
    const id = await this.simVsSim(a, b, o.size); if (id) out.push(id);
    for (const n of [a, b]) nx[n] = now + (o.minMin + (h(n)[2] / 255) * (o.maxMin - o.minMin)) * 60_000; await this.store.kvPut(key, nx); return out;
  }
  onRemind?: (w: War, uids: number[]) => void | Promise<void>;
  private async remind(w: War) {
    const done = new Set((w.matches || []).flatMap((m) => [m.a, m.b])); const todo = (w.pairs || []).flat().filter((u) => !done.has(u) && !(w.ready || []).includes(u));
    try { await this.onRemind?.(w, todo); } catch { /* bildirim hatası savaşı bozmaz */ }
  }
  /** Beklemede kalan eşleşmeleri oynanmamışsa otomatik başlatır (son geçerli kadro/taktik; oynamayan mağlup sayılmaz). */
  private async autoPlay(w: War) {
    for (const [i, pr] of (w.pairs || []).entries()) if (!w.matches.some((m) => m.idx === i)) await this.playPair(w, i, true);
  }
  private async playPair(w: War, i: number, auto: boolean) {
    const ca = (await this.clanOrSim(w.a))!, cb = (await this.clanOrSim(w.b))!; const [ua, ub] = w.pairs![i]; const m = await this.playOne(ca, cb, ua, ub, `${w.id}:${i}`); m.idx = i; if (auto) m.auto = true; w.matches.push(m); w.matches.sort((x, y) => (x.idx ?? 0) - (y.idx ?? 0));
    await this.store.kvPut(`war:${w.id}`, w); await this.settleMatch(w, m); return m;
  }
  /** Oyuncu kendi maçını manuel başlatır; rakip gerçek ise iki taraf hazır olduğunda maç başlar. */
  async startMatch(uid: number, warId: string): Promise<{ ok: true; waiting?: boolean; match?: WarMatch } | Err> {
    return this.run(async () => {
      const w = await this.getWar(warId); if (!w || w.status !== 'locked' || !w.pairs) return { error: 'not_found' }; const i = w.pairs.findIndex((p) => p.includes(uid)); if (i < 0) return { error: 'not_in_roster' };
      if (this.now() >= (w.endAt ?? 0)) return { error: 'locked' }; if (w.matches.some((m) => m.idx === i)) return { error: 'already_played' };
      w.ready = w.ready || []; const [ua, ub] = w.pairs[i]; const other = uid === ua ? ub : ua; if (!w.ready.includes(uid)) w.ready.push(uid);
      if (w.ready.includes(other) || w.sim) { const m = await this.playPair(w, i, false); await this.maybeFinish(w, false); return { ok: true as const, match: m }; }
      await this.store.kvPut(`war:${w.id}`, w); return { ok: true as const, waiting: true };
    });
  }
  /** Tüm maçlar bitince (veya süre dolunca) savaş sonucu kesinleşir: toplam puan, eşitlikte gol averajı, o da eşitse beraberlik. */
  private async maybeFinish(w: War, timeUp: boolean): Promise<boolean> {
    const total = w.pairs?.length ?? w.size; if (w.status === 'done') return false;
    if (w.matches.length < total) { if (!timeUp) return false; await this.autoPlay(w); }
    await this.finishWar(w); return true;
  }
  /** Kilit anında ayrılmış temsilciler en iyi yedekle değiştirilir; kadro sabitlenir. */
  private async lockWar(w: War) {
    for (const side of ['a', 'b'] as const) {
      const c = (await this.clanOrSim(w[side]))!; const key = side === 'a' ? 'rosterA' : 'rosterB'; const keep = w[key].filter((u) => c.members[u]);
      if (keep.length < w.size) keep.push(...(await this.bestMembers(c, w.size - keep.length, [...keep, ...(await this.busyOf(c.id, w.id))]))); w[key] = (await this.excludeBanned(c, keep.slice(0, w.size), 'war'));
    }
    const ra = await this.orderRoster(w.rosterA), rb = await this.orderRoster(w.rosterB); w.pairs = ra.map((u, i) => [u, rb[i]] as [number, number]).filter((x) => x[1] !== undefined); w.ready = [];
    w.status = 'locked'; w.locked = true; await this.store.kvPut(`war:${w.id}`, w);
  }
  /** İki klanın temsilci maçları: kadrolar rating sırasıyla eşleşir, gerçek maç motoru; durum yazmaz (savaş ve turnuva ortak kullanır). */
  /** Tek bir bireysel maç: gerçek maç motoru, oyuncuların son geçerli kadro ve taktikleri (çevrimdışı olanlar dahil). */
  async playOne(ca: Clan, cb: Clan, ua: number, ub: number, seed: string, comp: 'war' | 'tourney' = 'war'): Promise<WarMatch> {
    const homeSetup = await this.squadFor(ua, ca.members[ua]?.name || `U${ua}`), awaySetup = await this.squadFor(ub, cb.members[ub]?.name || `U${ub}`); const res = simulateMatch({ id: seed, seed, home: homeSetup, away: awaySetup });
    for (const side of ['home', 'away'] as const) { const m = Math.max(0, ...res.suspensions.filter((x) => x.side === side).map((x) => x.matches)); if (m > 0) await this.recordCard(side === 'home' ? ua : ub, comp, seed, res.events.some((e) => e.type === 'secondYellow' && e.side === side) ? 'secondYellow' : 'red', m); }
    const [ga, gb] = res.score; const lineup = (s: any) => ((s.lineup || s.starters || []) as any[]).map((x) => String(x.player?.id ?? x.playerId ?? x.id ?? x)).slice(0, 11);
    return { a: ua, b: ub, ga, gb, pa: S.matchPoints(ga, gb), pb: S.matchPoints(gb, ga), seed, la: lineup(homeSetup), lb: lineup(awaySetup) };
  }
  async orderRoster(r: number[]) { return (await Promise.all(r.map(async (u) => ({ u, r: await this.rating(u) })))).sort((x, y) => y.r - x.r || x.u - y.u).map((x) => x.u); }
  async playFixture(ca: Clan, cb: Clan, rosterA: number[], rosterB: number[], seedPrefix: string, comp: 'war' | 'tourney' = 'war') {
    const ra = await this.orderRoster(rosterA), rb = await this.orderRoster(rosterB); const n = Math.min(ra.length, rb.length); const matches: WarMatch[] = [];
    for (let i = 0; i < n; i++) matches.push(await this.playOne(ca, cb, ra[i], rb[i], `${seedPrefix}:${i}`, comp));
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
  /** Her bireysel maçın etkileri (XP, resmi kadro RP, görev sayaçları) maç oynandığı anda ve yalnız bir kez uygulanır. */
  private async settleMatch(w: War, m: WarMatch) {
    const i = m.idx ?? 0;
    for (const [uid, won, drew] of [[m.a, m.ga > m.gb, m.ga === m.gb], [m.b, m.gb > m.ga, m.ga === m.gb]] as [number, boolean, boolean][]) {
      if (uid < 0) continue;
      await this.store.kvPut(`warxp:${uid}`, (await this.xp(uid)) + (won ? 10 : drew ? 4 : 2)); await this.official.credit(uid, won ? 30 : drew ? 12 : 6, `${w.id}:${i}`); await this.clans.hooks.tour?.(uid, `${w.id}:${i}`); if (won) await this.clans.recordWinU(uid, `${w.id}:${i}:${uid}`, false);
    }
  }
  static decide(matches: WarMatch[]) {
    const pa = matches.reduce((x, m) => x + m.pa, 0), pb = matches.reduce((x, m) => x + m.pb, 0); const ga = matches.reduce((x, m) => x + m.ga, 0), gb = matches.reduce((x, m) => x + m.gb, 0);
    const winner: 'a' | 'b' | 'draw' = pa !== pb ? (pa > pb ? 'a' : 'b') : ga - gb !== 0 ? (ga > gb ? 'a' : 'b') : 'draw';
    return { a: pa, b: pb, winner, tablePointsA: winner === 'a' ? 3 : winner === 'draw' ? 1 : 0, tablePointsB: winner === 'b' ? 3 : winner === 'draw' ? 1 : 0, goalsA: ga, goalsB: gb };
  }
  private async finishWar(w: War) {
    const r = WarService.decide(w.matches); w.result = { a: r.a, b: r.b, winner: r.winner, tablePointsA: r.tablePointsA, tablePointsB: r.tablePointsB, goalsA: r.goalsA, goalsB: r.goalsB } as any; w.status = 'done';
    await this.store.kvPut(`war:${w.id}`, w);
    // 2) klan düzeyi sonuç (güncel klan kayıtları yeniden okunur)
    const cfg = await this.clans.cfg();
    for (const side of ['a', 'b'] as const) {
      const id = w[side]; const oppId = side === 'a' ? w.b : w.a;
      if (id < 0) { const k = `simwar:${-id}`; const st = ((await this.store.kvGet(k)) as any) || { w: 0, d: 0, l: 0, pts: 0, gf: 0, ga: 0, played: 0, wars: [] }; const rs = r.winner === 'draw' ? 'd' : r.winner === side ? 'w' : 'l'; st[rs]++; st.played++; st.pts += side === 'a' ? r.tablePointsA : r.tablePointsB; st.gf += side === 'a' ? (r as any).goalsA : (r as any).goalsB; st.ga += side === 'a' ? (r as any).goalsB : (r as any).goalsA; st.wars = [...st.wars, w.id].slice(-100); await this.store.kvPut(k, st); { const kw = `simwarw:${-id}:${S.weekKey(this.now())}`; const sw = ((await this.store.kvGet(kw)) as any) || { pts: 0, played: 0 }; sw.pts += side === 'a' ? r.tablePointsA : r.tablePointsB; sw.played++; await this.store.kvPut(kw, sw); } continue; }
      if (oppId < 0 && !cfg.war.simRewards) { const v0 = this.rollWc(await this.wc(id)); v0.wars.push(w.id); if (v0.wars.length > 100) v0.wars.shift(); await this.putWc(id, v0); const o0 = await this.clanOrSim(oppId); await this.clans.news(id, 'war_result', { warId: w.id, size: w.size, result: r.winner === 'draw' ? 'D' : r.winner === side ? 'W' : 'L', mine: side === 'a' ? r.a : r.b, theirs: side === 'a' ? r.b : r.a, opponent: o0?.name || 'Simülasyon', opponentId: oppId, sim: true }); continue; }
      const c = (await this.clans.getPublic(id))!; await this.clans.rollPublic(c); const v = this.rollWc(await this.wc(id)); const mine = side === 'a' ? r.a : r.b, theirs = side === 'a' ? r.b : r.a;
      const res: 'W' | 'D' | 'L' = r.winner === 'draw' ? 'D' : r.winner === side ? 'W' : 'L'; const tp = side === 'a' ? r.tablePointsA : r.tablePointsB; const oppStrength = side === 'a' ? w.strengthB : w.strengthA, own = side === 'a' ? w.strengthA : w.strengthB;
      { const wkk = S.weekKey(this.now()); const kk = `warwk:${id}:${wkk}`; const cur = ((await this.store.kvGet(kk)) as { pts: number } | undefined) || { pts: 0 }; cur.pts += tp; await this.store.kvPut(kk, cur); const ka = `warall:${id}`; const all = ((await this.store.kvGet(ka)) as { pts: number } | undefined) || { pts: 0 }; all.pts += tp; await this.store.kvPut(ka, all); }
      v.pts += tp; v.played++; v.repGf += mine; v.repGa += theirs; v.repMatches += w.size; v.form.push(res); if (v.form.length > 20) v.form.shift(); v.wars.push(w.id); if (v.wars.length > 100) v.wars.shift();
      if (res === 'W') { v.w++; v.winStreak++; v.lossStreak = 0; v.unbeaten++; } else if (res === 'D') { v.d++; v.winStreak = 0; v.lossStreak = 0; v.unbeaten++; } else { v.l++; v.lossStreak++; v.winStreak = 0; v.unbeaten = 0; }
      const evs: S.ClanEv[] = res === 'W' ? ['win'] : res === 'D' ? ['draw'] : ['loss']; if (res === 'W' && oppStrength > own + 3) evs.push('winStrong'); if (res === 'W' && v.winStreak === 5) evs.push('win5'); if (res === 'L' && v.lossStreak === 5) evs.push('loss5');
      S.applyClanEvents(c, `war:${w.id}`, evs); if (res === 'W') { c.stats.wins++; c.stats.streak = Math.max(1, c.stats.streak + 1); } else if (res === 'L') { c.stats.losses++; c.stats.streak = 0; } else c.stats.draws++;
      if (res === 'W' && cfg.war.winReward > 0) await this.clans.creditPublic(c, cfg.war.winReward, `warwin:${w.id}:${id}`, `war:${w.id}`, `Klan savaşı galibiyeti (${w.size}v${w.size})`);
      const other = (await this.clanOrSim(side === 'a' ? w.b : w.a))!;
      await this.clans.savePublic(c); await this.putWc(id, v); await this.clans.addClanXpU(id, res === 'W' ? cfg.xp.win : res === 'D' ? cfg.xp.draw : cfg.xp.loss, `war:${w.id}:${id}`);
      await this.clans.news(id, 'war_result', { warId: w.id, size: w.size, result: res, mine, theirs, opponent: other.name, opponentId: other.id });
    }
    { const home = createHash('sha256').update(`home:${w.id}`).digest()[0] % 2 ? w.a : w.b; if (home >= 0 && !(w.sim && !cfg.war.simRewards)) await this.clans.stadiumEvent?.(home, `war:${w.id}`, { importance: 1 }); } // tek klan karşılaşması = tek stadyum geliri (bireysel maç sayısı çarpan değildir)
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
