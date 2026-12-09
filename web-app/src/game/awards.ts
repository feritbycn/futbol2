import * as S from '@fi/shared';
import type { Save } from './state';
import { MY_ID, leagueOf, totalRounds } from './state';
import * as C from './club';
import * as K from './careerHist';
import * as Board from './board';

/**
 * 53/64 Sezon sonu ödül töreni (kulüp ödülleri: kendi kadronuzdaki oyuncular + menajer).
 * Kaynak: oyuncu kariyer satırlarındaki GERÇEK sezon istatistiği (careerHist). Şeffaf, sabit kriterler; ücretle alınmaz; her sezon her ödül tek kez.
 * Eşitlik: her ödülün sıralama zinciri sabittir ve son halka oyuncu kimliğidir → aynı veri her zaman aynı kazananı verir.
 */
export type AwardId = 'boot' | 'glove' | 'player' | 'young' | 'manager';
export type Scope = 'league' | 'all';
export interface Cand { id: string; name: string; pos: string; age: number; apps: number; minutes: number; goals: number; assists: number; cleanSheets: number; rating: number; score: number }
export interface Winner { id: string; name: string; pos: string; value: number; label: { tr: string; en: string }; detail: { tr: string; en: string } }
export interface Award { id: AwardId; scope: Scope; winner: Winner | null; reason?: 'noCandidates' | 'belowThreshold'; reward: number; paid?: boolean; criteria: { tr: string; en: string } }
export interface AwardSet { season: number; awards: Award[]; manager?: { rank: number; teams: number; rankScore: number; goalsScore: number; ppmScore: number; total: number; need: number } }
export const MIN_SHARE: Record<'glove' | 'player' | 'young', number> = { glove: 0.4, player: 0.4, young: 0.25 };
export const YOUNG_MAX_AGE = 21, MANAGER_NEED = 0.6;
export const CRITERIA: Record<AwardId, { tr: string; en: string }> = {
  boot: { tr: 'Lig golleri en çok olan oyuncu. Eşitlikte: asist, daha az dakika, daha çok maç.', en: 'Most league goals. Ties: assists, fewer minutes, more appearances.' },
  glove: { tr: 'Kaleci; lig maçlarında en çok gol yemediği maç. En az sezon maçlarının %40’ı. Eşitlikte: daha çok dakika.', en: 'Goalkeeper with the most league clean sheets; at least 40% of matches. Ties: more minutes.' },
  player: { tr: 'Tüm yarışmalar; performans puanı = ort. reyting + 0,04×gol + 0,025×asist (kaleci: +0,05×gol yemediği maç). En az maçların %40’ı.', en: 'All competitions; score = avg rating + 0.04×goals + 0.025×assists (keeper: +0.05×clean sheets). At least 40% of matches.' },
  young: { tr: `Yaş ≤ ${YOUNG_MAX_AGE}; aynı performans puanı. En az maçların %25’i.`, en: `Age ≤ ${YOUNG_MAX_AGE}; same performance score. At least 25% of matches.` },
  manager: { tr: 'Lig sırası (%40) + kurul hedefleri (%30) + maç başı puan (%30) ≥ 0,60.', en: 'League rank (40%) + board goals (30%) + points per match (30%) ≥ 0.60.' },
};
const r1 = (n: number) => Math.round(n * 10) / 10, r2 = (n: number) => Math.round(n * 100) / 100;
export const store = (s: Save): Record<number, AwardSet> => { const a = s as any; return (a.awards ||= {}) as Record<number, AwardSet>; };
export const setOf = (s: Save, season: number): AwardSet | undefined => store(s)[season];

/** Sezonun adayları: yalnız bu sezon bu kulüpte satırı olan ve sezon sonunda kadroda bulunan oyuncular. */
export function candidates(s: Save, scope: Scope): Cand[] {
  const out: Cand[] = [];
  for (const p of s.players) {
    const c = K.careerOf(s, p.id); if (!c) continue; const rows = c.rows.filter((r) => r.season === s.season && r.club === MY_ID && (scope === 'all' ? r.comp !== 'prior' : r.comp === 'league'));
    if (!rows.length) continue; const t = rows.reduce((a, r) => ({ apps: a.apps + r.apps, minutes: a.minutes + (r.minutes || 0), goals: a.goals + r.goals, assists: a.assists + r.assists, cs: a.cs + r.cleanSheets, rs: a.rs + r.ratingSum }), { apps: 0, minutes: 0, goals: 0, assists: 0, cs: 0, rs: 0 });
    if (!t.apps) continue; const rating = t.rs / t.apps; const score = Math.min(10, rating + 0.04 * t.goals + 0.025 * t.assists + (p.position === 'GK' ? 0.05 * t.cs : 0));
    out.push({ id: p.id, name: p.name, pos: p.position, age: p.age, apps: t.apps, minutes: t.minutes, goals: t.goals, assists: t.assists, cleanSheets: t.cs, rating: r2(rating), score: r2(score) });
  }
  return out;
}
const cmp = (...f: ((a: Cand, b: Cand) => number)[]) => (a: Cand, b: Cand) => { for (const g of f) { const d = g(a, b); if (d) return d; } return a.id < b.id ? -1 : a.id > b.id ? 1 : 0; };
export const ORDER: Record<'boot' | 'glove' | 'player', (a: Cand, b: Cand) => number> = {
  boot: cmp((a, b) => b.goals - a.goals, (a, b) => b.assists - a.assists, (a, b) => a.minutes - b.minutes, (a, b) => b.apps - a.apps),
  glove: cmp((a, b) => b.cleanSheets - a.cleanSheets, (a, b) => b.minutes - a.minutes),
  player: cmp((a, b) => b.score - a.score, (a, b) => b.minutes - a.minutes, (a, b) => b.goals - a.goals),
};
const W = (c: Cand, value: number, label: [string, string], detail: [string, string]): Winner => ({ id: c.id, name: c.name, pos: c.pos, value, label: { tr: label[0], en: label[1] }, detail: { tr: detail[0], en: detail[1] } });
/** Tek ödülün kazananı (saf fonksiyon; test edilebilir). */
export function pick(id: Exclude<AwardId, 'manager'>, cands: Cand[], rounds: number): { winner: Winner | null; reason?: Award['reason'] } {
  let pool = cands; const need = (sh: number) => Math.ceil(rounds * sh);
  if (id === 'glove') pool = cands.filter((c) => c.pos === 'GK' && c.apps >= need(MIN_SHARE.glove)); else if (id === 'player') pool = cands.filter((c) => c.apps >= need(MIN_SHARE.player));
  else if (id === 'young') pool = cands.filter((c) => c.age <= YOUNG_MAX_AGE && c.apps >= need(MIN_SHARE.young)); else pool = cands.filter((c) => c.goals > 0);
  if (!cands.length) return { winner: null, reason: 'noCandidates' }; if (!pool.length) return { winner: null, reason: 'belowThreshold' };
  const best = pool.slice().sort(id === 'young' ? ORDER.player : ORDER[id])[0];
  if (id === 'boot') return { winner: W(best, best.goals, [`${best.goals} gol`, `${best.goals} goals`], [`${best.apps} maç • ${best.assists} asist`, `${best.apps} apps • ${best.assists} assists`]) };
  if (id === 'glove') return { winner: W(best, best.cleanSheets, [`${best.cleanSheets} maçta gol yemedi`, `${best.cleanSheets} clean sheets`], [`${best.apps} maç • ${best.minutes} dk`, `${best.apps} apps • ${best.minutes} min`]) };
  return { winner: W(best, best.score, [`Performans puanı ${String(best.score).replace('.', ',')}`, `Performance score ${best.score}`], [`ort. reyting ${best.rating} • ${best.goals} gol • ${best.assists} asist • ${best.apps} maç`, `avg rating ${best.rating} • ${best.goals} goals • ${best.assists} assists • ${best.apps} apps`]) };
}
export function managerScore(s: Save, rank: number): NonNullable<AwardSet['manager']> {
  const lg = leagueOf(s.leagueId), teams = lg.teams; const rankScore = teams > 1 ? S.clamp(1 - (rank - 1) / (teams - 1), 0, 1) : 1; const b = (s as any).board as Board.Board | undefined;
  const h = b?.season === s.season ? b.hist.find((x) => x.season === s.season) : undefined; const goalsScore = h && h.total ? h.met / h.total : 0;
  const played = s.fixtures.filter((f) => f.played && (f.home === MY_ID || f.away === MY_ID)); const row = s.table[MY_ID]; const ppmScore = played.length && row ? Math.min(1, row.points / played.length / 3) : 0;
  const total = 0.4 * rankScore + 0.3 * goalsScore + 0.3 * ppmScore;
  return { rank, teams, rankScore: r2(rankScore), goalsScore: r2(goalsScore), ppmScore: r2(ppmScore), total: r2(total), need: MANAGER_NEED };
}
/** Ödülleri hesaplar (yan etkisiz). */
export function compute(s: Save, rank: number): AwardSet {
  const rounds = totalRounds(s), lgC = candidates(s, 'league'), allC = candidates(s, 'all'); const lg = leagueOf(s.leagueId); const base = Math.max(500, Math.round(lg.prizeFirst * 0.01 / 100) * 100);
  const mk = (id: Exclude<AwardId, 'manager'>, scope: Scope): Award => ({ id, scope, ...pick(id, scope === 'league' ? lgC : allC, rounds), reward: base, criteria: CRITERIA[id] });
  const ms = managerScore(s, rank); const mgr: Award = { id: 'manager', scope: 'league', winner: ms.total >= ms.need ? { id: MY_ID, name: s.username, pos: '', value: ms.total, label: { tr: `Kriter puanı ${String(ms.total).replace('.', ',')}`, en: `Criteria score ${ms.total}` }, detail: { tr: `Sıra ${rank}/${ms.teams} • kurul hedefleri %${Math.round(ms.goalsScore * 100)} • maç başı puan %${Math.round(ms.ppmScore * 100)}`, en: `Rank ${rank}/${ms.teams} • board goals ${Math.round(ms.goalsScore * 100)}% • points/match ${Math.round(ms.ppmScore * 100)}%` } } : null, reason: ms.total >= ms.need ? undefined : 'belowThreshold', reward: base * 2, criteria: CRITERIA.manager };
  return { season: s.season, awards: [mk('boot', 'league'), mk('glove', 'league'), mk('player', 'all'), mk('young', 'all'), mgr], manager: ms };
}
/** Sezon sonunda bir kez: sonucu kaydeder, kontrollü ödülü bir kez öder, haber yazar. Tekrar çağrı aynı kaydı döndürür. */
export function settle(s: Save, rank: number): AwardSet {
  const st = store(s); if (st[s.season]) return st[s.season]; const set = compute(s, rank); st[s.season] = set;
  for (const a of set.awards) if (a.winner && C.book(s, { cat: 'prizes', amt: a.reward, key: `award:${s.season}:${a.id}`, note: `award:${a.id}` })) { a.paid = true; S.pushNews(C.ensureEco(s), { tone: 'pos', icon: 'trophy', key: `news.award.${a.id}`, p: { name: a.winner.name } }, s.season, s.round, false); }
  return set;
}
/** Kalıcı rozetler (müze): oyuncu başına kazanılan ödüller. */
export function badgesOf(s: Save, id: string): { season: number; award: AwardId }[] { const out: { season: number; award: AwardId }[] = []; for (const set of Object.values(store(s))) for (const a of set.awards) if (a.winner && a.winner.id === id && a.id !== 'manager') out.push({ season: set.season, award: a.id }); return out.sort((a, b) => a.season - b.season); }
export const managerBadges = (s: Save) => Object.values(store(s)).filter((x) => x.awards.some((a) => a.id === 'manager' && a.winner)).map((x) => x.season).sort((a, b) => a - b);
