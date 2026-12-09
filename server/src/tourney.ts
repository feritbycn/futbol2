// Klan turnuvaları: kura, grup, eleme, final, klasman ve ödül dağıtımı — hepsi gerçek maç motoru üzerinden otomatik (şartname 9, 10, 11).
import * as S from '@fi/shared';
import { createRng } from '@fi/shared';
import { ClanService, Clan } from './clan';
import { WarService } from './war';

type Err = { error: string };
export interface Fx { a: number; b: number; ga: number; gb: number; pa: number; pb: number; winner: number | null; reps: number[][]; group?: number; tb?: string }
export interface Round { name: string; kind: 'group' | 'ko' | 'class'; fixtures: { a: number; b: number; group?: number }[]; results: Fx[]; at?: number }
export interface Run {
  phase: 'groups' | 'knockout' | 'done'; entrants: { id: number; name: string; crest: string; strength: number }[]; draw: { seed: string; pots: number[][]; groups: number[][] } | null;
  rounds: Round[]; idx: number; nextAt: number; bracket: number[]; eliminated: number[][]; ranking: number[]; tables: Record<string, any[]>; champion?: number; thirdPlace?: number[];
}
export const ROUND_MS = 3_600_000;

/** Çift devre (iç saha/deplasman) round-robin; tek sayıda takımda her turda bir takım dinlenir. */
export function doubleRoundRobin(ids: number[]): [number, number][][] {
  const a: (number | null)[] = [...ids]; if (a.length % 2) a.push(null); const n = a.length; const rounds: [number, number][][] = [];
  for (let r = 0; r < n - 1; r++) { const m: [number, number][] = []; for (let i = 0; i < n / 2; i++) { const x = a[i], y = a[n - 1 - i]; if (x != null && y != null) m.push([x, y]); } rounds.push(m); a.splice(1, 0, a.pop() as number | null); }
  return [...rounds, ...rounds.map((r) => r.map(([h, aw]) => [aw, h] as [number, number]))];
}
/** Format: 8+ klan → grup aşaması (2/4/8 grup), altında doğrudan eleme (bay geçmeli). */
export function groupCount(n: number) { return n >= 32 ? 8 : n >= 16 ? 4 : n >= 8 ? 2 : 0; }
/** Güce göre yılan dağıtımı: grup büyüklükleri en fazla 1 fark eder; her torba bir sıra dilimidir. */
export function pots(sorted: number[], g: number): number[][] { const p: number[][] = []; for (let i = 0; i < sorted.length; i += g) p.push(sorted.slice(i, i + g)); return p; }
export function drawGroups(sorted: number[], g: number, seed: string): { pots: number[][]; groups: number[][] } {
  const rng = createRng(seed); const pt = pots(sorted, g); const groups: number[][] = Array.from({ length: g }, () => []);
  for (const pot of pt) { const sh = rng.shuffle([...pot]); const open = groups.map((_, i) => i).sort((x, y) => groups[x].length - groups[y].length || x - y); sh.forEach((id, i) => groups[open[i]].push(id)); }
  return { pots: pt, groups };
}
/** Eleme tablosu: tohum 1 vs en son tohum; bay geçenler otomatik turlar. null = bay. */
export function koPairs(seeds: number[]): [number, number | null][] {
  let p = 1; while (p < seeds.length) p *= 2; const full: (number | null)[] = [...seeds, ...Array(p - seeds.length).fill(null)]; const out: [number, number | null][] = [];
  for (let i = 0; i < p / 2; i++) out.push([full[i] as number, full[p - 1 - i]]); return out;
}
export const roundName = (n: number) => (n >= 32 ? 'R32' : n === 16 ? 'R16' : n === 8 ? 'QF' : n === 4 ? 'SF' : 'F');

export class TourneyService {
  constructor(private clans: ClanService, private war: WarService, private now: () => number = Date.now, private roundMs = ROUND_MS) {}
  run<T>(fn: () => Promise<T>) { return this.clans.run(fn); }

  async view(tid: string) { const t = await this.clans.tournament(tid); if (!t) return undefined; return { ...t, regs: Object.keys(t.regs).length }; }
  async detail(tid: string) { const t = await this.clans.tournament(tid); if (!t) return undefined; const { regs, ...rest } = t; return { ...rest, entrants: Object.keys(regs).length }; }

  /** Zamanlayıcı: kilitli turnuvaları başlat (kura), zamanı gelen turu oyna, bitenleri ödüllendir. */
  async advance(): Promise<{ started: string[]; rounds: string[]; settled: string[] }> {
    return this.run(async () => {
      const out = { started: [] as string[], rounds: [] as string[], settled: [] as string[] };
      for (const tour of await this.clans.listTournaments()) {
        if (tour.status !== 'locked') continue;
        if (!tour.run) { const ok = await this.start(tour); if (ok) out.started.push(tour.id); else { out.settled.push(tour.id); continue; } }
        const run: Run = tour.run; if (run.phase !== 'done' && this.now() >= run.nextAt) { await this.playRound(tour); out.rounds.push(`${tour.id}:${run.rounds[run.idx - 1]?.name}`); }
        if (run.phase === 'done') { const r = await this.finish(tour); if (r) out.settled.push(tour.id); }
      }
      return out;
    });
  }
  private async clan(id: number) { return (await this.clans.getPublic(id)) as Clan; }

  /** Kura: yeterli klan yoksa iptal ve tam iade; aksi halde grup/eleme formatı kurulur. */
  private async start(tour: any): Promise<boolean> {
    const regs = Object.values<any>(tour.regs); const ids: number[] = regs.map((r) => r.clanId);
    if (ids.length < 2) { for (const r of regs) { const c = await this.clan(r.clanId); if (c && r.paid > 0 && !r.refunded) { await this.clans.creditPublic(c, r.paid, `refund:${tour.id}:${c.id}`, `refund:${tour.id}`, `${tour.name} iptal iadesi`, 'refund'); r.refunded = true; await this.clans.news(c.id, 'tournament_cancelled', { tid: tour.id, name: tour.name }); } } tour.status = 'done'; tour.cancelled = true; await this.clans.putTour(tour); return false; }
    for (const r of regs) for (const u of r.roster) { r.assigned[u] = 0; r.played[u] = 0; } // katılım yalnız gerçek oynanan maçlardan sayılır
    const entrants: Run['entrants'] = []; for (const id of ids) { const c = await this.clan(id); entrants.push({ id, name: c.name, crest: c.crest, strength: await this.war.strength(c, tour.teamSize) }); }
    entrants.sort((a, b) => b.strength - a.strength || a.id - b.id); const sorted = entrants.map((e) => e.id); const g = groupCount(sorted.length); const now = this.now();
    const run: Run = { phase: g ? 'groups' : 'knockout', entrants, draw: null, rounds: [], idx: 0, nextAt: now + this.roundMs, bracket: [], eliminated: [], ranking: [], tables: {} };
    if (g) {
      const d = drawGroups(sorted, g, `${tour.id}:${tour.season}`); run.draw = { seed: `${tour.id}:${tour.season}`, ...d }; const rrs = d.groups.map((grp) => doubleRoundRobin(grp)); const nr = Math.max(...rrs.map((r) => r.length));
      for (let r = 0; r < nr; r++) run.rounds.push({ name: `G${r + 1}`, kind: 'group', fixtures: rrs.flatMap((rr, gi) => (rr[r] || []).map(([a, b]) => ({ a, b, group: gi }))), results: [] });
    } else this.koRound(run, sorted);
    tour.run = run; await this.clans.putTour(tour);
    for (const id of ids) await this.clans.news(id, 'tournament_draw', { tid: tour.id, name: tour.name, format: g ? `${g}x` : 'ko', entrants: ids.length });
    return true;
  }
  private koRound(run: Run, seeds: number[]) {
    run.phase = 'knockout'; const pairs = koPairs(seeds); const n = pairs.length * 2; const fx = pairs.filter((p) => p[1] != null).map(([a, b]) => ({ a, b: b as number })); const byes = pairs.filter((p) => p[1] == null).map((p) => p[0]);
    run.bracket = []; (run as any).byes = byes; run.rounds.push({ name: roundName(n), kind: 'ko', fixtures: fx, results: [] });
  }

  /** Bir turun bütün maçlarını gerçek motorla oynar; katılım kayıtları (assigned/played) işlenir. */
  private async playRound(tour: any) {
    const run: Run = tour.run; const round = run.rounds[run.idx]; const now = this.now(); round.at = now;
    for (const f of round.fixtures) {
      const ca = await this.clan(f.a), cb = await this.clan(f.b); const ra = tour.regs[f.a]?.roster || [], rb = tour.regs[f.b]?.roster || [];
      const ea = await this.war.effectiveRoster(ca, ra, 'tourney'), eb = await this.war.effectiveRoster(cb, rb, 'tourney'); const fx = await this.war.playFixture(ca, cb, ea, eb, `${tour.id}:${round.name}:${f.a}-${f.b}`, 'tourney');
      for (const [reg, roster, c] of [[tour.regs[f.a], ra, ca], [tour.regs[f.b], rb, cb]] as [any, number[], Clan][]) if (reg) for (const u of roster) { reg.assigned[u] = (reg.assigned[u] || 0) + 1; if (c.members[u]) reg.played[u] = (reg.played[u] || 0) + 1; }
      const r = fx.result; let winner: number | null = r.winner === 'a' ? f.a : r.winner === 'b' ? f.b : null; let tb: string | undefined;
      if (round.kind !== 'group' && winner == null) { const gd = fx.matches.reduce((s, m) => s + m.ga - m.gb, 0); if (gd !== 0) { winner = gd > 0 ? f.a : f.b; tb = 'goal_diff'; } else { const gf = fx.matches.reduce((s, m) => s + m.ga, 0), gf2 = fx.matches.reduce((s, m) => s + m.gb, 0); if (gf !== gf2) { winner = gf > gf2 ? f.a : f.b; tb = 'goals'; } else { const sa = run.entrants.find((e) => e.id === f.a)!.strength, sb = run.entrants.find((e) => e.id === f.b)!.strength; const rng = createRng(`pen:${tour.id}:${round.name}:${f.a}-${f.b}`); winner = rng.next() < 0.5 + (sa - sb) / 400 ? f.a : f.b; tb = 'penalties'; } } }
      round.results.push({ a: f.a, b: f.b, ga: fx.matches.reduce((s, m) => s + m.ga, 0), gb: fx.matches.reduce((s, m) => s + m.gb, 0), pa: r.a, pb: r.b, winner, reps: fx.matches.map((m) => [m.ga, m.gb]), group: f.group, tb });
    }
    run.idx++; run.nextAt = now + this.roundMs; await this.afterRound(tour, round);
    for (const id of new Set(round.fixtures.flatMap((f) => [f.a, f.b]))) await this.clans.news(id, 'tournament_round', { tid: tour.id, round: round.name, name: tour.name });
    await this.clans.putTour(tour);
  }

  private tableOf(run: Run) {
    const tabs: Record<string, any[]> = {}; (run.draw?.groups || []).forEach((grp, gi) => { tabs[gi] = grp.map((id) => ({ id, p: 0, w: 0, d: 0, l: 0, pts: 0, diff: 0, gf: 0 })); });
    for (const r of run.rounds) if (r.kind === 'group') for (const x of r.results) { const t = tabs[x.group!]; const A = t.find((q) => q.id === x.a), B = t.find((q) => q.id === x.b); const tp = S.clanMatchResult([x.pa], [x.pb]); A.p++; B.p++; A.pts += tp.tablePointsA; B.pts += tp.tablePointsB; A.gf += x.ga; B.gf += x.gb; A.diff += x.pa - x.pb; B.diff += x.pb - x.pa; if (x.winner === x.a) { A.w++; B.l++; } else if (x.winner === x.b) { B.w++; A.l++; } else { A.d++; B.d++; } }
    for (const k of Object.keys(tabs)) tabs[k].sort((a, b) => b.pts - a.pts || b.diff - a.diff || b.gf - a.gf || a.id - b.id); return tabs;
  }
  private async afterRound(tour: any, round: Round) {
    const run: Run = tour.run;
    if (round.kind === 'group') {
      if (run.idx < run.rounds.length) return; run.tables = this.tableOf(run); const tabs = Object.values(run.tables); const g = tabs.length; const winners = tabs.map((t) => t[0].id), runners = tabs.map((t) => t[1].id);
      for (const t of tabs) for (const x of t.slice(2)) run.eliminated.push([x.id]); // grup elenenleri: puan sırasına göre sonda
      const seeds: number[] = []; for (let i = 0; i < g; i += 2) { seeds.push(winners[i], runners[i + 1], winners[i + 1], runners[i]); } // A1-B2, B1-A2 ... çapraz
      const order: [number, number][] = []; for (let i = 0; i < seeds.length; i += 2) order.push([seeds[i], seeds[i + 1]]);
      run.phase = 'knockout'; run.rounds.push({ name: roundName(g * 2), kind: 'ko', fixtures: order.map(([a, b]) => ({ a, b })), results: [] }); return;
    }
    if (round.kind === 'class') return this.maybeDone(run);
    // eleme turu: kazananlar bayrakla birleştirilir
    const byes: number[] = (run as any).byes || []; (run as any).byes = []; const winners = [...byes, ...round.results.map((r) => r.winner as number)]; const losers = round.results.map((r) => (r.winner === r.a ? r.b : r.a));
    // sıralama bayrağı: bay geçenler önce, sonra sonuçlar (tohum sırası korunur)
    if (round.name === 'F' || round.name === '3P') return this.maybeDone(run, round);
    if (round.name === 'SF') { run.thirdPlace = losers; const bronze = losers.length === 2 ? [{ a: losers[0], b: losers[1] }] : []; const prevQ = run.rounds.find((r) => r.name === 'QF'); void prevQ; run.rounds.push({ name: 'F', kind: 'ko', fixtures: [{ a: winners[0], b: winners[1] }, ...bronze], results: [] }); run.rounds[run.rounds.length - 1].name = 'F'; return; }
    run.eliminated.push(losers); run.bracket = winners;
    if (round.name === 'QF' && losers.length === 4) { const st = (id: number) => run.entrants.find((e) => e.id === id)!.strength; const l = [...losers].sort((a, b) => st(b) - st(a)); run.rounds.push({ name: 'SF', kind: 'ko', fixtures: [{ a: winners[0], b: winners[1] }, { a: winners[2], b: winners[3] }], results: [] }); run.rounds.push({ name: 'CL', kind: 'class', fixtures: [{ a: l[0], b: l[3] }, { a: l[1], b: l[2] }], results: [] }); this.reorder(run); return; }
    if (winners.length === 1) { run.champion = winners[0]; return this.maybeDone(run, round); }
    const nxt = { name: roundName(winners.length), kind: 'ko' as const, fixtures: [] as { a: number; b: number }[], results: [] as Fx[] }; for (let i = 0; i < winners.length; i += 2) nxt.fixtures.push({ a: winners[i], b: winners[i + 1] }); run.rounds.push(nxt);
  }
  /** SF ve klasman (CL) aynı turda sırayla oynanır: SF önce, CL ardından. */
  private reorder(_run: Run) { /* tur sırası ekleme sırasıyla korunur */ }

  private maybeDone(run: Run, last?: Round) {
    if (run.idx < run.rounds.length) return; // bekleyen tur var
    const fin = run.rounds.find((r) => r.name === 'F'); if (fin) { const f = fin.results[0]; if (f) { run.champion = f.winner as number; } }
    // son tur eleme ile bittiyse ve henüz F yoksa (2 klanlık turnuva)
    if (!fin && last) run.champion = last.results[0]?.winner as number; run.phase = 'done';
  }
  /** Nihai sıra: şampiyon, finalist, 3-4 (klasman), 5-8 (klasman turu), sonra eleme turuna ve puana göre. */
  private ranking(tour: any): number[] {
    const run: Run = tour.run; const rank: number[] = []; const add = (id?: number | null) => { if (id != null && !rank.includes(id)) rank.push(id); };
    const fin = run.rounds.find((r) => r.name === 'F');     const finalFx = fin?.results[0]; if (finalFx) { add(finalFx.winner); add(finalFx.winner === finalFx.a ? finalFx.b : finalFx.a); } else add(run.champion);
    const bronze = fin?.results[1]; if (bronze) { add(bronze.winner); add(bronze.winner === bronze.a ? bronze.b : bronze.a); } else (run.thirdPlace || []).forEach(add);
    const cl = run.rounds.find((r) => r.name === 'CL'); if (cl) { const w = cl.results.map((r) => r.winner as number), l = cl.results.map((r) => (r.winner === r.a ? r.b : r.a)); w.forEach(add); l.forEach(add); }
    const st = (id: number) => run.entrants.find((e) => e.id === id)!.strength; const tabPts = (id: number) => { for (const t of Object.values(run.tables)) { const x = t.find((q: any) => q.id === id); if (x) return x.pts * 1000 + x.diff; } return 0; };
    for (const lvl of [...run.eliminated].reverse()) [...lvl].sort((a, b) => tabPts(b) - tabPts(a) || st(b) - st(a) || a - b).forEach(add);
    for (const e of run.entrants) add(e.id); return rank;
  }
  /** Ödül: sıralamanın ilk 10'u mevcut settle ile dağıtılır (üye başına doğru pay gerçek cüzdana). */
  private async finish(tour: any): Promise<boolean> {
    const rk = this.ranking(tour); tour.run.ranking = rk; const results = rk.slice(0, 10).map((id, i) => ({ clanId: id, rank: i + 1 }));
    const r = await this.clans.settleU(tour.id, results, 'scheduler'); if ('error' in r && r.error !== 'already_settled') return false;
    const t2 = await this.clans.tournament(tour.id); t2.run = tour.run; await this.clans.putTour(t2);
    { const cx = await this.clans.cfg(); for (const [i, id] of rk.slice(0, 10).entries()) await this.clans.addClanXpU(id, i === 0 ? cx.xp.champion : i < 3 ? cx.xp.podium : cx.xp.top10, `tour:${tour.id}:${id}`); }
    { const host = await (this.clans as any).stadiumPickHost?.(tour.id, rk.slice(0, 2)); if (host != null) await this.clans.stadiumEvent?.(host, `final:${tour.id}`, { importance: 3, neutral: true }); } // tarafsız ev sahibi, tek gelir
    const nk = S.nextKind(tour.kind); if (nk) for (const id of rk.slice(0, S.QUALIFY_TOP)) await this.clans.addQual(id, nk); // geçmiş sezon hakkı: ilk 3 bir üst kademeye hak kazanır
    for (const e of tour.run.entrants) await this.clans.news(e.id, 'tournament_final', { tid: tour.id, name: tour.name, rank: rk.indexOf(e.id) + 1 }); return true;
  }
}
