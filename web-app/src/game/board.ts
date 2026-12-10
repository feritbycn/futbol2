import * as S from '@fi/shared';
import type { Save } from './state';
import { MY_ID, leagueOf, standings, world } from './state';
import * as C from './club';
import * as Bank from './bank';

/**
 * 50/64 Yönetim kurulu ve sezon hedefleri.
 * - Hedefler sezon başında takım gücüne göre üretilir (gerçekçi: beklenen sıranın biraz üstü).
 * - İlerleme gerçek olaylardan okunur: puan tablosu, akademiden profesyonele geçişler, defter (transfer harcaması), taraftar sayısı.
 * - Güven 0–100 = kulüp ekonomisindeki yönetim güveni (trust.board); ara değerlendirme sezon yarısında bir kez.
 * - Başarısızlıkta baskı + toparlanma fırsatı; oyuncu ASLA zorla kovulmaz. Sezon primi hedef başına, sezon sonunda bir kez.
 */
export type GoalId = 'league' | 'youth' | 'budget' | 'fans';
export interface Goal { id: GoalId; target: number; base?: number; reward: number; paid?: boolean; met?: boolean }
export interface Recovery { rounds: number; fromRound: number; wins: number; status: 'open' | 'ok' | 'fail'; gain: number }
export interface Board {
  season: number; goals: Goal[]; spent: number; lastLedger: number; youth: number; midDone: boolean; settled: boolean;
  pressure: 0 | 1 | 2; recovery?: Recovery; midLog?: { id: GoalId; ok: boolean }[]; hist: { season: number; met: number; total: number; trust: number; prize: number }[];
}
export type GStatus = 'ok' | 'risk' | 'done' | 'failed';
export const TRUST_MET = 6, TRUST_MISS = -8, TRUST_MID_OK = 3, TRUST_MID_BAD = -4, RECOVERY_ROUNDS = 5, RECOVERY_WINS = 2, RECOVERY_GAIN = 8, RECOVERY_FAIL = -3, MIN_TRUST_FLOOR = 0;

const ensure = (s: Save) => C.ensureEco(s);
const roundsTotal = (s: Save) => Math.max(1, ...s.fixtures.filter((f) => f.home === MY_ID || f.away === MY_ID).map((f) => f.round));
export const played = (s: Save) => s.fixtures.filter((f) => f.played && (f.home === MY_ID || f.away === MY_ID)).length;
const playedN = (s: Save) => s.fixtures.filter((f) => f.played && (f.home === MY_ID || f.away === MY_ID)).length;
export const trustOf = (s: Save) => Math.round(ensure(s).trust.board);
const bump = (s: Save, d: number) => { const t = ensure(s).trust; t.board = S.clamp(t.board + d, MIN_TRUST_FLOOR, 100); };
const news = (s: Save, key: string, tone: 'pos' | 'neg' | 'neu', p: Record<string, any> = {}) => S.pushNews(ensure(s), { tone, icon: 'star', key, p }, s.season, s.round, false);

/** Takımın beklenen ligi sırası: ilk 11 ortalaması ile bot kulüplerin taban gücü. */
export function expectedRank(s: Save): number {
  const top = s.players.slice().sort((a, b) => b.ovr - a.ovr).slice(0, 11); const mine = top.length ? top.reduce((a, p) => a + p.ovr, 0) / top.length - 1.5 : 50;
  const others = world().clubs.filter((c) => c.leagueId === s.leagueId && c.id !== MY_ID);
  return 1 + others.filter((c) => c.baseOvr > mine).length;
}
export function makeGoals(s: Save, pressure: 0 | 1 | 2): Goal[] {
  const lg = leagueOf(s.leagueId), e = ensure(s), exp = expectedRank(s), safe = lg.teams - lg.downSpots;
  const target = exp > safe ? Math.max(1, safe) : S.clamp(exp - 1, 1, Math.max(1, safe));
  const base = Math.max(500, Math.round(lg.prizeFirst * 0.012 / 100) * 100);
  const budget = Math.max(10_000, Math.round(Math.max(0, Bank.netMoney(s)) * 0.3 / 1000) * 1000) * (pressure ? 0.8 : 1);
  const fans0 = e.seasonStart?.fans ?? e.fans;
  return [
    { id: 'league', target, reward: base * 2 },
    { id: 'youth', target: s.players.length >= 24 ? 1 : 2, reward: base },
    { id: 'budget', target: Math.round(budget / 1000) * 1000, reward: base },
    { id: 'fans', base: fans0, target: Math.max(fans0 + 1, Math.round(fans0 * 1.03)), reward: base },
  ];
}
/** Sezonun kurul kaydı: yoksa/eskiyse üretir (eski kayıtlar da çalışır). */
export function boardOf(s: Save): Board {
  const a = s as any; const old = a.board as Board | undefined;
  if (old && old.season === s.season) return old;
  const prev = old; const pressure = (prev?.pressure ?? 0) as 0 | 1 | 2; const e = ensure(s);
  a.board = { season: s.season, goals: makeGoals(s, pressure), spent: 0, lastLedger: e.nextLedger - 1, youth: 0, midDone: false, settled: false, pressure, hist: prev?.hist || [] } as Board;
  return a.board as Board;
}
/** Defterdeki yeni transfer harcamalarını işler (ledger kısalsa da kayıp olmaz: artımlı kimlikle). */
export function syncSpend(s: Save) {
  const b = boardOf(s), e = ensure(s);
  for (const x of e.ledger) { if (x.id <= b.lastLedger) continue; b.lastLedger = x.id; if (x.season === s.season && x.cat === 'transfers') b.spent = Math.max(0, b.spent - x.amt); }
  return b.spent;
}
export function onYouth(s: Save) { const b = boardOf(s); b.youth++; }

export interface Prog { goal: Goal; cur: number; status: GStatus; pace: number }
function pace(s: Save) { return S.clamp(playedN(s) / roundsTotal(s), 0, 1); }
export function progress(s: Save, g: Goal, final = false): Prog {
  const b = boardOf(s), e = ensure(s), p = pace(s); syncSpend(s);
  let cur = 0, ok = false, failedNow = false;
  if (g.id === 'league') { const rk = playedN(s) ? standings(s).findIndex((r) => r.id === MY_ID) + 1 : expectedRank(s); cur = rk; ok = rk <= g.target; }
  else if (g.id === 'youth') { cur = b.youth; ok = cur >= g.target || (!final && cur >= g.target * p); }
  else if (g.id === 'budget') { cur = b.spent; ok = cur <= g.target; failedNow = cur > g.target; }
  else { cur = e.fans; const exp = (g.base ?? 0) + (g.target - (g.base ?? 0)) * p; ok = cur >= g.target || (!final && cur >= exp * 0.98); }
  const reached = g.id === 'league' ? false : g.id === 'budget' ? false : cur >= g.target;
  const status: GStatus = final ? (metFinal(s, g) ? 'done' : 'failed') : failedNow ? 'failed' : reached ? 'done' : ok ? 'ok' : 'risk';
  return { goal: g, cur, status, pace: p };
}
/** Sezon sonu kesin sonuç (yalnızca sezon bitince anlamlı). */
export function metFinal(s: Save, g: Goal, rank?: number): boolean {
  const b = boardOf(s), e = ensure(s); syncSpend(s);
  if (g.id === 'league') return (rank ?? (standings(s).findIndex((r) => r.id === MY_ID) + 1)) <= g.target;
  if (g.id === 'youth') return b.youth >= g.target; if (g.id === 'budget') return b.spent <= g.target; return e.fans >= g.target;
}
export const midRound = (s: Save) => Math.max(1, Math.ceil(roundsTotal(s) / 2));

/** Maç sonrası: ara değerlendirme (bir kez) ve toparlanma hedefi kontrolü. */
export function onRound(s: Save) {
  const b = boardOf(s); if (b.settled) return; syncSpend(s);
  if (!b.midDone && playedN(s) >= midRound(s)) {
    b.midDone = true; b.midLog = [];
    for (const g of b.goals) { const pr = progress(s, g); const ok = pr.status !== 'risk' && pr.status !== 'failed'; b.midLog.push({ id: g.id, ok }); bump(s, ok ? TRUST_MID_OK : TRUST_MID_BAD); }
    const bad = b.midLog.filter((x) => !x.ok).length;
    if (bad >= 2) { b.pressure = Math.max(b.pressure, 1) as 0 | 1 | 2; b.recovery = { rounds: RECOVERY_ROUNDS, fromRound: playedN(s), wins: RECOVERY_WINS, status: 'open', gain: RECOVERY_GAIN }; news(s, 'news.board.pressure', 'neg', { n: bad }); }
    else news(s, bad ? 'news.board.midMixed' : 'news.board.midGood', bad ? 'neu' : 'pos', { n: b.goals.length - bad });
  }
  const rc = b.recovery; if (rc && rc.status === 'open') {
    const hs = s.history.filter((h) => h.season === s.season).sort((x, y) => x.round - y.round).slice(rc.fromRound), w = hs.filter((h) => h.gf > h.ga).length;
    if (w >= rc.wins) { rc.status = 'ok'; bump(s, rc.gain); b.pressure = 0; news(s, 'news.board.recovered', 'pos'); }
    else if (hs.length >= rc.rounds) { rc.status = 'fail'; bump(s, RECOVERY_FAIL); news(s, 'news.board.recoveryFailed', 'neg'); }
  }
}
/** Sezon sonu: hedef bazlı prim (bir kez), güven, baskı. Ödeme anahtarı tekrarlı çağrıya karşı korur. */
export function settleSeason(s: Save, rank: number): { met: number; total: number; prize: number } {
  const b = boardOf(s); const total = b.goals.length;
  if (b.settled) { const h = b.hist.find((x) => x.season === s.season); return { met: h?.met || 0, total, prize: h?.prize || 0 }; }
  syncSpend(s); let met = 0, prize = 0;
  for (const g of b.goals) {
    g.met = metFinal(s, g, rank);
    if (g.met) { met++; if (!g.paid && C.book(s, { cat: 'prizes', amt: g.reward, key: `board:${s.season}:${g.id}`, note: 'board' })) { g.paid = true; prize += g.reward; } bump(s, TRUST_MET); } else bump(s, TRUST_MISS);
  }
  b.settled = true; b.pressure = (met * 2 >= total ? 0 : met === 0 ? 2 : 1) as 0 | 1 | 2;
  b.hist = [...b.hist.filter((x) => x.season !== s.season), { season: s.season, met, total, trust: trustOf(s), prize }].slice(-12);
  news(s, met * 2 >= total ? 'news.board.seasonGood' : 'news.board.seasonBad', met * 2 >= total ? 'pos' : 'neg', { met, total });
  return { met, total, prize };
}
export function onSeasonStart(s: Save) { boardOf(s); }
