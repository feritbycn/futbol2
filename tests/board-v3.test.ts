import { describe, it, expect } from 'vitest';
import * as G from '../web-app/src/game/state';
import * as C from '../web-app/src/game/club';
import * as B from '../web-app/src/game/board';
import * as A from '../web-app/src/game/academy';
import * as Cal from '../web-app/src/game/calendar';
import { mkSave, playRounds, type Policy } from './simlib';

const POL: Policy = { price: 1, invest: false, sponsors: false, leagueId: 'M-TR-1' };
const total = (s: G.Save) => G.totalRounds(s);
describe('50/64 yönetim kurulu ve sezon hedefleri', () => {
  it('sezon başı 4 gerçekçi hedef (lig, genç, mali, taraftar); güven 0–100; kayıt sezona bağlı', () => {
    const s = mkSave('M-TR-1'); const b = B.boardOf(s); expect(b.goals.map((g) => g.id)).toEqual(['league', 'youth', 'budget', 'fans']);
    const lg = G.leagueOf(s.leagueId); const lgGoal = b.goals[0]; expect(lgGoal.target).toBeGreaterThanOrEqual(1); expect(lgGoal.target).toBeLessThanOrEqual(lg.teams - lg.downSpots);
    expect(b.goals.every((g) => g.reward > 0)).toBe(true); expect(B.trustOf(s)).toBeGreaterThanOrEqual(0); expect(B.trustOf(s)).toBeLessThanOrEqual(100); expect(B.boardOf(s)).toBe(b);
  });
  it('ilerleme gerçek olaylardan: transfer harcaması defterden, genç terfisi akademiden, taraftar ekonomiden, sıra puan tablosundan', () => {
    const s = mkSave('M-TR-1'); const b = B.boardOf(s); const budget = b.goals[2];
    expect(B.progress(s, budget).cur).toBe(0); s.money += 5_000_000; const m = s.market.slice().sort((a, c) => a.marketValue - c.marketValue)[0]; const before = s.money; expect(G.buy(s, m.id).ok).toBe(true); const spent = before - s.money;
    expect(spent).toBeGreaterThan(0); expect(B.syncSpend(s)).toBeGreaterThanOrEqual(Math.round(spent * 0.9)); expect(B.syncSpend(s)).toBe(B.syncSpend(s)); // tekrar okuma çift saymaz
    s.money += 50_000_000; for (const m2 of s.market.slice(0, 6)) if (m2.id !== m.id) G.buy(s, m2.id); expect(B.progress(s, budget).status).toBe('failed');
    const y = { ...s.players[0], id: 'y1', age: 18, name: 'Genç' } as any; A.aOf(s).youth.push(y); s.players = s.players.slice(0, 20); expect(B.progress(s, b.goals[1]).cur).toBe(0); expect(A.promote(s, 'y1').ok).toBe(true); expect(B.progress(s, b.goals[1]).cur).toBe(1);
    C.ensureEco(s).fans = b.goals[3].target + 10; expect(B.progress(s, b.goals[3]).status).toBe('done');
  });
  it('ara değerlendirme sezon yarısında yalnız bir kez; kötü gidişte baskı + toparlanma fırsatı; kovulma yok', () => {
    const s = mkSave('M-TR-1'); const b0 = B.boardOf(s); b0.goals[0].target = 1; b0.goals[3].target = 10_000_000; // ulaşılmaz hedefler
    const t0 = B.trustOf(s); playRounds(s, B.midRound(s) - 1, POL); expect(B.boardOf(s).midDone).toBe(false);
    playRounds(s, 1, POL); const b = B.boardOf(s); expect(b.midDone).toBe(true); const t1 = B.trustOf(s); expect(b.midLog!.length).toBe(4);
    const bad = b.midLog!.filter((x) => !x.ok).length; expect(bad).toBeGreaterThanOrEqual(1);
    if (bad >= 2) { expect(b.pressure).toBe(1); expect(b.recovery?.status).toBe('open'); expect(t1).toBeLessThan(t0 + 20); }
    const snap = B.trustOf(s); B.onRound(s); expect(B.trustOf(s)).toBe(snap); // ikinci kez değerlendirme yok
    expect(B.trustOf(s)).toBeGreaterThanOrEqual(0); playRounds(s, 3, POL); expect(s.players.length).toBeGreaterThan(10);
  });
  it('toparlanma: 5 maçta 2 galibiyet → güven artar, baskı kalkar; tutmazsa küçük düşüş ve oyuncu atılmaz', () => {
    const s = mkSave('M-TR-1'); const b = B.boardOf(s); b.midDone = true; b.pressure = 1; b.recovery = { rounds: 5, fromRound: 0, wins: 2, status: 'open', gain: 8 };
    const mk = (gf: number, ga: number, r: number) => ({ season: s.season, round: r, gf, ga } as any);
    const t = B.trustOf(s); s.history = [mk(2, 0, 1), mk(0, 1, 2), mk(1, 0, 3)]; B.onRound(s); expect(b.recovery!.status).toBe('ok'); expect(b.pressure).toBe(0); expect(B.trustOf(s)).toBe(Math.min(100, t + 8));
    const s2 = mkSave('M-TR-1'); const b2 = B.boardOf(s2); b2.midDone = true; b2.pressure = 1; b2.recovery = { rounds: 5, fromRound: 0, wins: 2, status: 'open', gain: 8 }; const t2 = B.trustOf(s2); s2.history = [1, 2, 3, 4, 5].map((r) => mk(0, 1, r)); B.onRound(s2); expect(b2.recovery!.status).toBe('fail'); expect(B.trustOf(s2)).toBe(t2 - 3); expect(b2.pressure).toBe(1);
  });
  it('sezon sonu primi bir kez; hedefe göre; sonraki sezon yeni hedef + önceki baskı bütçeyi daraltır', () => {
    const s = mkSave('M-TR-1'); const b = B.boardOf(s); b.goals[0].target = 99; b.goals[1].target = 0; b.goals[2].target = 1e12; b.goals[3].target = 1; // 3 hedef kesin tutar (lig ≤99, genç ≥0, bütçe, taraftar ≥1)
    playRounds(s, total(s), POL); expect(G.seasonOver(s)).toBe(true); const m0 = s.money; const sum = G.endSeason(s); const bd = B.boardOf(s); expect(bd.settled).toBe(true);
    const h = bd.hist[0]; expect(h.met).toBe(4); const prize = bd.goals.reduce((a, g) => a + g.reward, 0); expect(h.prize).toBe(prize); expect(s.money - m0).toBeGreaterThanOrEqual(prize);
    const again = B.settleSeason(s, sum.rank); expect(again.prize).toBe(prize); const m1 = s.money; B.settleSeason(s, sum.rank); expect(s.money).toBe(m1); expect(bd.hist.length).toBe(1);
    expect(C.ensureEco(s).ledger.filter((x) => x.cat === 'prizes' && x.note === 'board').length).toBe(4);
    bd.pressure = 1; G.startNextSeason(s, sum); const nb = B.boardOf(s); expect(nb.season).toBe(s.season); expect(nb.settled).toBe(false); expect(nb.hist.length).toBe(1); expect(nb.pressure).toBe(1);
  });
  it('kaçırılan hedef prim vermez, güveni düşürür; kariyer takvimine ara değerlendirme ve sezon sonu girer', () => {
    const s = mkSave('M-TR-1'); const b = B.boardOf(s); b.goals[0].target = 1; b.goals[3].target = 1e9; b.goals[1].target = 99;
    playRounds(s, total(s), POL); const t0 = B.trustOf(s); const sum = G.endSeason(s); const bd = B.boardOf(s); expect(bd.goals[1].met).toBe(false); expect(bd.goals[1].paid).toBeFalsy(); expect(bd.goals[3].paid).toBeFalsy(); expect(B.trustOf(s)).toBeLessThan(t0 + 10);
    const s2 = mkSave('M-TR-1'); B.boardOf(s2); const rounds = Cal.roundsOf(s2); const name = (id: string) => id; const evs = (d: number) => Cal.eventsOn(s2, d, name, 'tr').filter((e) => e.go === 'board');
    expect(evs(S_mid(rounds)).length).toBe(1); expect(evs(S_end(rounds)).length).toBe(1); expect(sum.rank).toBeGreaterThan(0);
  });
});
import * as S from '@fi/shared';
const S_mid = (r: number) => S.matchDay(Math.max(1, Math.ceil(r / 2))) + 1;
const S_end = (r: number) => S.seasonEndDay(r);
