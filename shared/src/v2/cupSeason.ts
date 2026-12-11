// 28/64 takım kupaları: sezon içi gerçek kupa organizasyonu (saf mantık, tohumlu, sunucu/istemcide aynı sonuç).
// Katılım hakkı lig sonu sırasından (qualificationZone) doğar; fikstür lig maç günleriyle ÇAKIŞMAZ (kupa günü = lig günü + 3).
import { createRng } from '../rng';
import { matchDay } from './careerCal';
import { cupFormat, drawGroups, groupFixtures, type Seeded } from './cups';

export type CupKind = 'national' | 'champions' | 'europe' | 'continents' | 'world';
export const CUP_KINDS: CupKind[] = ['national', 'champions', 'europe', 'continents', 'world'];
export interface CupFix { id: string; stage: string; md: number; day: number; round: number; home: string; away: string; played: boolean; hg?: number; ag?: number; pens?: [number, number]; auto?: boolean; winner?: string }
export interface CupEdition { id: string; cup: CupKind; season: number; entrants: Seeded[]; groups: string[][]; fixtures: CupFix[]; stages: string[]; stageRounds: number[]; done: boolean; champion?: string; runnerUp?: string; mine: boolean }
export const KO_NAMES = ['R32', 'R16', 'QF', 'SF', 'F'];
const pow2Up = (n: number) => { let p = 1; while (p < n) p *= 2; return p; };
export const koStagesFor = (n: number) => { const size = pow2Up(Math.max(2, n)); const all = [32, 16, 8, 4, 2]; const names = KO_NAMES; return all.filter((x) => x <= size).map((x) => names[all.indexOf(x)]); };
/** Aşama → lig turu: aşamalar arasında en az 1 tur, sezon içine yayılır (kupa günü = matchDay(tur)+3). */
export function stageRoundsFor(stageCount: number, leagueRounds: number): number[] {
  const out: number[] = []; const last = Math.max(stageCount, leagueRounds - 1);
  for (let i = 0; i < stageCount; i++) { const r = stageCount === 1 ? 2 : 1 + Math.round((i * (last - 1)) / (stageCount - 1)); out.push(Math.max(r, (out[i - 1] || 0) + 1)); }
  return out;
}
export const cupDay = (round: number) => matchDay(round) + 3;
export function buildEdition(cup: CupKind, season: number, entrants: Seeded[], mineId: string, leagueRounds: number): CupEdition {
  const id = `${cup}:${season}`; const f = cup === 'national' || cup === 'world' ? { groups: 0, rounds: koStagesFor(entrants.length) } : cupFormat(entrants.length); const groups = f.groups ? drawGroups(entrants, `cup:${id}`) : [];
  const gStages = groups.length ? ['G1', 'G2', 'G3', 'G4', 'G5', 'G6'] : []; const stages = [...gStages, ...(groups.length ? f.rounds : koStagesFor(entrants.length))]; const stageRounds = stageRoundsFor(stages.length, leagueRounds);
  const ed: CupEdition = { id, cup, season, entrants, groups, fixtures: [], stages, stageRounds, done: false, mine: entrants.some((e) => e.id === mineId) };
  if (groups.length) groups.forEach((g, gi) => groupFixtures(g).forEach((rd, ri) => rd.forEach(([h, a], k) => ed.fixtures.push({ id: `${id}:G${ri + 1}:${gi}:${k}`, stage: `G${ri + 1}`, md: ri + 1, day: cupDay(stageRounds[ri]), round: stageRounds[ri], home: h, away: a, played: false }))));
  else seedKnockout(ed, [...entrants].sort((a, b) => b.strength - a.strength || a.id.localeCompare(b.id)).map((e) => e.id));
  return ed;
}
const stageIdx = (ed: CupEdition, st: string) => ed.stages.indexOf(st);
function mkKo(ed: CupEdition, stage: string, pairs: [string, string][]) { const i = stageIdx(ed, stage); pairs.forEach(([h, a], k) => ed.fixtures.push({ id: `${ed.id}:${stage}:${k}`, stage, md: 0, day: cupDay(ed.stageRounds[i]), round: ed.stageRounds[i], home: h, away: a, played: false })); }
/** İlk eleme turu: güç sırasına göre tohum; 2^n'e tamamlanmayan yerlerde üst tohumlara BAY. */
function seedKnockout(ed: CupEdition, ids: string[]) {
  const stage = ed.stages.find((x) => !x.startsWith('G'))!; const size = pow2Up(ids.length); const byes = size - ids.length; const seeds = ids.map((id, i) => ({ id, i }));
  const bye = new Set(seeds.slice(0, byes).map((x) => x.id)); const play = seeds.filter((x) => !bye.has(x.id)); const pairs: [string, string][] = [];
  for (let i = 0; i < play.length / 2; i++) pairs.push([play[i].id, play[play.length - 1 - i].id]);
  (ed as any).byes = [...bye]; if (pairs.length) mkKo(ed, stage, pairs); else advance(ed);
}
export interface CupRow { id: string; p: number; w: number; d: number; l: number; gf: number; ga: number; pts: number }
export function groupTable(ed: CupEdition, gi: number): CupRow[] {
  const ids = ed.groups[gi] || []; const rows = new Map<string, CupRow>(ids.map((id) => [id, { id, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 }]));
  for (const f of ed.fixtures) { if (!f.played || !f.stage.startsWith('G') || !rows.has(f.home) || !rows.has(f.away)) continue; const h = rows.get(f.home)!, a = rows.get(f.away)!; h.p++; a.p++; h.gf += f.hg!; h.ga += f.ag!; a.gf += f.ag!; a.ga += f.hg!; if (f.hg! > f.ag!) { h.w++; a.l++; h.pts += 3; } else if (f.hg! < f.ag!) { a.w++; h.l++; a.pts += 3; } else { h.d++; a.d++; h.pts++; a.pts++; } }
  const str = new Map(ed.entrants.map((e) => [e.id, e.strength])); return [...rows.values()].sort((x, y) => y.pts - x.pts || (y.gf - y.ga) - (x.gf - x.ga) || y.gf - x.gf || (str.get(y.id)! - str.get(x.id)!) || x.id.localeCompare(y.id));
}
/** Beraberlikte penaltılar: tohumlu, güçlü takıma çok küçük avantaj. */
export function shootout(ed: CupEdition, f: CupFix): { pens: [number, number]; winner: string } {
  const rng = createRng(`pen:${f.id}`); const str = new Map(ed.entrants.map((e) => [e.id, e.strength])); const bias = ((str.get(f.home) || 60) - (str.get(f.away) || 60)) / 400; let h = 0, a = 0;
  for (let i = 0; i < 5; i++) { if (rng.next() < 0.75 + bias) h++; if (rng.next() < 0.75 - bias) a++; } while (h === a) { if (rng.next() < 0.75 + bias) h++; if (rng.next() < 0.75 - bias) a++; if (h !== a) break; }
  return { pens: [h, a], winner: h > a ? f.home : f.away };
}
export function settle(ed: CupEdition, f: CupFix, hg: number, ag: number, auto = false, livePens?: [number, number]) {
  if (f.played) return false; f.played = true; f.hg = hg; f.ag = ag; f.auto = auto;
  if (!f.stage.startsWith('G')) { if (hg === ag) { if (livePens && livePens[0] !== livePens[1]) { f.pens = livePens; f.winner = livePens[0] > livePens[1] ? f.home : f.away; } else { const p = shootout(ed, f); f.pens = p.pens; f.winner = p.winner; } } else f.winner = hg > ag ? f.home : f.away; }
  advance(ed); return true;
}
/** Aşama tamamlandıysa sonrakini kurar; final bittiyse şampiyonu yazar. */
export function advance(ed: CupEdition) {
  if (ed.done) return; for (let guard = 0; guard < 12; guard++) {
    const open = ed.fixtures.some((f) => !f.played); if (open) return;
    const last = ed.fixtures[ed.fixtures.length - 1]; const ko = ed.stages.filter((x) => !x.startsWith('G'));
    if (!last || last.stage.startsWith('G')) {
      if (!ed.groups.length && ed.fixtures.length) return;
      const first = ko[0]; const adv: string[] = []; ed.groups.forEach((_, gi) => { const t = groupTable(ed, gi); adv.push(t[0].id, t[1].id); });
      const pairs: [string, string][] = []; for (let g = 0; g < ed.groups.length; g += 2) { const a = [adv[g * 2], adv[g * 2 + 1]], b = [adv[(g + 1) * 2], adv[(g + 1) * 2 + 1]]; pairs.push([a[0], b[1]], [b[0], a[1]]); }
      if (!first) { ed.done = true; ed.champion = adv[0]; return; } mkKo(ed, first, pairs); return;
    }
    const w = ed.fixtures.filter((f) => f.stage === last.stage).map((f) => f.winner!); const byes: string[] = last.stage === ko[0] ? ((ed as any).byes || []) : [];
    if (last.stage === 'F' || ed.stages.indexOf(last.stage) === ed.stages.length - 1) { ed.done = true; ed.champion = last.winner; ed.runnerUp = last.winner === last.home ? last.away : last.home; return; }
    const next = ko[ko.indexOf(last.stage) + 1]; const pool = [...byes, ...w]; const order = ed.entrants.map((e) => e.id); pool.sort((a, b) => order.indexOf(a) - order.indexOf(b)); (ed as any).byes = [];
    const pairs: [string, string][] = []; for (let i = 0; i < pool.length / 2; i++) pairs.push([pool[i], pool[pool.length - 1 - i]]); mkKo(ed, next, pairs); return;
  }
}
export const stageLabelTr: Record<string, string> = { R32: 'Son 32', R16: 'Son 16', QF: 'Çeyrek final', SF: 'Yarı final', F: 'Final' };
