// V4.3.128: Ekonomi simülasyon donanımı (YALNIZ test). Üretim maç sonuçlarını DEĞİŞTİRMEZ: gerçek motorla üretilmiş iki örnek sonuç kopyalanır ve skor, hedef sıralamaya uygun G/B/M dizisine göre
// yazılır (ekonomi akışları — bilet, ödül, gider — gerçek oyun fonksiyonlarıyla çalışır). Sıralama, sezon sonunda yalnız TEST kaydındaki tablo satırı ayarlanarak hedeflenir.
import * as S from '@fi/shared';
import * as G from '../web-app/src/game/state';
import * as C from '../web-app/src/game/club';
import * as K from '../web-app/src/game/contracts';
import * as FR from '../web-app/src/game/finReport';
import { simulateMatch } from '@fi/match-engine';
import { sim } from './ecosimstate';
import { mkSave, policyStep } from './simlib';
export type Rank = 'first' | 'second' | 'third' | 'mid' | 'last';
export interface Sc { gen: number; rank: Rank; tier: number; seasons: number; squad?: number; legacySalaries?: boolean; mgr?: number; invest?: boolean; sponsors?: boolean }
export interface Row { season: number; rank: number; income: number; opsExp: number; contractExp: number; otherExp: number; optionalExp: number; expense: number; net: number; upcomingN: number; upcomingTotal: number; money: number; unclassified: number; inc: Record<string, number>; exp: Record<string, number> }
const FRAC: Record<Rank, [number, number]> = { first: [0.92, 0.06], second: [0.78, 0.1], third: [0.68, 0.14], mid: [0.4, 0.2], last: [0.08, 0.12] };
const TARGET: Record<Rank, (teams: number) => number> = { first: () => 1, second: () => 2, third: () => 3, mid: (t) => Math.ceil(t / 2), last: (t) => t };
const OPS = new Set(['maint', 'staff', 'stadiumStaff', 'biz', 'maint']); const OPT = new Set(['buy', 'train', 'upgrades']);
const cache: { home?: any; away?: any } = {};
function sample(s: G.Save) { if (cache.home && cache.away) return; for (const f of s.fixtures.filter((x) => !x.played)) { const mine = f.home === G.MY_ID || f.away === G.MY_ID; if (!mine) continue; const k = f.home === G.MY_ID ? 'home' : 'away'; if (!(cache as any)[k]) { sim.real = true; try { (cache as any)[k] = simulateMatch(G.matchConfig(s, f)); } finally { sim.real = false; } } if (cache.home && cache.away) return; } }
function result(s: G.Save, f: G.Fixture, o: 'W' | 'D' | 'L') { sample(s); const myHome = f.home === G.MY_ID; const r = structuredClone(myHome ? cache.home : cache.away); const [a, b] = o === 'W' ? [2, 0] : o === 'D' ? [1, 1] : [0, 1]; r.score = myHome ? [a, b] : [b, a]; return r; }
/** Kadroyu hedef GEN'e getirir: ovr/potansiyel/değer yeniden hesaplanır; sözleşmeler kademeli; maaşlar eski (legacy) ya da yeni formülle. */
export function shape(s: G.Save, o: Sc, fresh = false) {
  const n = o.squad || 22; const base = s.players.slice();
  while (s.players.length < n) { const src = base[s.players.length % base.length]; s.players.push({ ...structuredClone(src), id: `${src.id}-x${s.players.length}`, name: `${src.name} ${s.players.length}` }); }
  s.players.sort((a, b) => b.ovr - a.ovr);
  s.players.forEach((p, i) => { const ovr = Math.max(35, Math.min(99, o.gen + ((i % 7) - 3) * (o.gen >= 95 ? 0.5 : 1))); p.ovr = Math.round(ovr); p.potential = Math.min(99, p.ovr + 2); p.age = p.age < 20 || p.age > 33 ? 27 : p.age; p.marketValue = S.marketValue(p.ovr, p.age, p.potential, p.contract.seasonsLeft || 2, p.form ?? 50);
    if (fresh) { p.contract = { salary: o.legacySalaries ? S.weeklySalaryLegacy(p.marketValue) : S.weeklySalary(p.marketValue), seasonsLeft: 1 + (i % 3) }; } });
  if (fresh) { G.autoPick(s); s.managerLevel = o.mgr ?? 10; }
}
function forceRank(s: G.Save, want: number) {
  const my = s.table[G.MY_ID]; const others = Object.values(s.table).filter((r) => r.id !== G.MY_ID); const fx = s.fixtures.filter((f) => f.played);
  const gds = [-9999, 9999, ...others.flatMap((r) => [r.gd - 1, r.gd + 1, r.gd])]; const pts = [...new Set(others.flatMap((r) => [r.points - 1, r.points, r.points + 1]).concat([0, 200]))].filter((x) => x >= 0).sort((a, b) => a - b);
  const gfs = [0, 9999, ...others.flatMap((r) => [r.gf - 1, r.gf + 1, r.gf])];
  let best = { d: 1e9, p: 0, gd: 0, gf: 0 };
  for (const p of pts) for (const gd of gds) for (const gf of gfs) { my.points = p; my.gd = gd; my.gf = gf; const r = S.sortTable([...others, my], fx).findIndex((x) => x.id === G.MY_ID) + 1; const d = Math.abs(r - want); if (d < best.d) best = { d, p, gd, gf }; if (d === 0) return; }
  my.points = best.p; my.gd = best.gd; my.gf = best.gf; /* eşitlik bozulamadıysa en yakın sıra (satırın rank alanında görünür) */
}
export function run(o: Sc): Row[] {
  const s = mkSave(`M-TR-${o.tier}`); s.money = 150_000; shape(s, o, true); const rows: Row[] = [];
  const lg = G.leagueOf(s.leagueId);
  for (let y = 0; y < o.seasons; y++) {
    const mine = s.fixtures.filter((f) => f.home === G.MY_ID || f.away === G.MY_ID).length; const [w, d] = FRAC[o.rank]; let i = 0;
    const plan = Array.from({ length: mine }, (_, k) => { const x = ((k * 0.61803398875) % 1); return x < w ? 'W' : x < w + d ? 'D' : 'L'; }) as ('W' | 'D' | 'L')[];
    while (!G.seasonOver(s)) { policyStep(s, { price: 1, invest: !!o.invest, sponsors: o.sponsors !== false, leagueId: s.leagueId }); const f = G.myFixture(s)!; C.beginMatch(s, f); G.finishMyMatch(s, f, result(s, f, plan[i++ % plan.length])); if (s.round % 4 === 0) G.autoPick(s); }
    forceRank(s, TARGET[o.rank](lg.teams)); const sum = G.endSeason(s); const rep = FR.reportOf(s, s.season)!; const up = FR.upcomingRenewals(s);
    const eg: Record<string, number> = {}; for (const g of rep.exp) eg[g.id] = g.amt; const ig: Record<string, number> = {}; for (const g of rep.inc) ig[g.id] = g.amt;
    // yenileme politikası (isteğe bağlı gider): en iyi 14 + bütçe elveriyorsa kalanlar; bütçe yetmezse yenilenmez
    const list = K.renewalList(s); let k = 0; for (const r of list) { const fee = K.fee(r.salary, 2); if (k < 14 || s.money - fee > 0) { if (s.money >= fee) { K.renewAtEnd(s, r.p.id); k++; } } }
    const cEnd = -(C.ensureEco(s).ledger as any[]).filter((x) => x.season === s.season + 1 && x.cat === 'contracts').reduce((a, x) => a + x.amt, 0);
    const opsExp = ['maint', 'staff', 'maint2', 'biz', 'fines'].reduce((a, id) => a + (eg[id] || 0), 0); const optionalExp = ['buy', 'train', 'upgrades'].reduce((a, id) => a + (eg[id] || 0), 0); const contractExp = (eg.contracts || 0) + cEnd; const other = eg.other || 0;
    rows.push({ season: y + 1, rank: sum.rank, income: rep.income, opsExp, contractExp, otherExp: other, optionalExp, expense: rep.expense + cEnd, net: rep.income - rep.expense - cEnd, upcomingN: up.n, upcomingTotal: up.total, money: s.money, unclassified: other, inc: ig, exp: eg });
    G.startNextSeason(s, sum); shape(s, o, false); G.autoPick(s);
  }
  return rows;
}
/** "Anlamlı yükseltme" fiyatı: GEN+4'lük oyuncunun piyasa değeri − mevcut oyuncunun %85 satış değeri. */
export const upgradePrice = (gen: number) => Math.max(1, S.marketValue(Math.min(99, gen + 4), 26, Math.min(99, gen + 5), 2, 50) - Math.round(0.85 * S.marketValue(gen - 1, 27, gen, 2, 50)));
export const fmt = (n: number) => Math.round(n).toLocaleString('tr-TR');
