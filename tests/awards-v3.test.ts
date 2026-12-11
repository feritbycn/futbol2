import { describe, it, expect } from 'vitest';
import * as G from '../web-app/src/game/state';
import * as A from '../web-app/src/game/awards';
import * as K from '../web-app/src/game/careerHist';
import { mkSave, playRounds, type Policy } from './simlib';

const POL: Policy = { price: 1, invest: false, sponsors: false, leagueId: 'M-TR-1' };
const cand = (o: Partial<A.Cand> & { id: string }): A.Cand => ({ name: o.id, pos: 'ST', age: 25, apps: 20, minutes: 1500, goals: 5, assists: 2, cleanSheets: 0, rating: 7, score: 7.3, ...o });
describe('53/64 sezon sonu ödül töreni', () => {
  it('eşitlik kuralları tutarlı: gol → asist → daha az dakika → daha çok maç → kimlik; giriş sırası sonucu değiştirmez', () => {
    const a = cand({ id: 'b', goals: 10, assists: 3 }), b = cand({ id: 'a', goals: 10, assists: 3 }), c = cand({ id: 'c', goals: 10, assists: 5 }), d = cand({ id: 'd', goals: 10, assists: 3, minutes: 1400 });
    expect(A.pick('boot', [a, b, c, d], 22).winner!.id).toBe('c'); expect(A.pick('boot', [a, b, d], 22).winner!.id).toBe('d'); expect(A.pick('boot', [b, a], 22).winner!.id).toBe('a'); expect(A.pick('boot', [a, b], 22).winner!.id).toBe('a');
    for (let i = 0; i < 6; i++) expect(A.pick('boot', [a, b, c, d].sort(() => Math.random() - 0.5), 22).winner!.id).toBe('c');
    expect(A.pick('boot', [cand({ id: 'z', goals: 0 })], 22)).toMatchObject({ winner: null, reason: 'belowThreshold' }); expect(A.pick('boot', [], 22)).toMatchObject({ winner: null, reason: 'noCandidates' });
  });
  it('kriterler: eldiven yalnız kaleci ve ≥%40 maç; yılın oyuncusu ≥%40 maç, genç ≤21 yaş ≥%25 maç; puan formülü', () => {
    const gk = cand({ id: 'g1', pos: 'GK', apps: 8, cleanSheets: 5 }), gk2 = cand({ id: 'g2', pos: 'GK', apps: 12, cleanSheets: 4 }), cb = cand({ id: 'cb', pos: 'CB', apps: 22, cleanSheets: 12 });
    expect(A.pick('glove', [gk, gk2, cb], 22).winner!.id).toBe('g2'); // g1: 8 < ceil(22×0.4)=9 → uygun değil
    expect(A.pick('glove', [cb], 22)).toMatchObject({ winner: null, reason: 'belowThreshold' });
    const old = cand({ id: 'o', score: 8.8, apps: 20 }), few = cand({ id: 'f', score: 9.5, apps: 5 }), yg = cand({ id: 'y', age: 20, score: 7.9, apps: 8 }), yg2 = cand({ id: 'y2', age: 22, score: 9, apps: 20 }), yg3 = cand({ id: 'y3', age: 19, score: 9.9, apps: 4 });
    expect(A.pick('player', [old, few], 22).winner!.id).toBe('o'); expect(A.pick('young', [yg, yg2, yg3, old], 22).winner!.id).toBe('y'); expect(A.pick('player', [few], 22).reason).toBe('belowThreshold');
  });
  it('ZORUNLU: sezon bittiğinde gerçek istatistiklerden her ödül tek kez; kazananlar kariyer satırlarıyla birebir', () => {
    const s = mkSave('M-TR-1'); playRounds(s, G.totalRounds(s), POL); expect(G.seasonOver(s)).toBe(true); const m0 = s.money; const sum = G.endSeason(s); const set = sum.awards!; expect(set.season).toBe(1); expect(set.awards.map((x) => x.id)).toEqual(['boot', 'glove', 'player', 'young', 'manager', 'assist', 'defender', 'midfielder', 'attacker', 'improved', 'steady']);
    const boot = set.awards[0]; const lg = s.players.map((p) => ({ id: p.id, g: K.careerOf(s, p.id)?.rows.filter((r) => r.season === 1 && r.comp === 'league').reduce((t, r) => t + r.goals, 0) || 0 })); const top = Math.max(...lg.map((x) => x.g));
    if (top > 0) { expect(boot.winner!.value).toBe(top); expect(lg.find((x) => x.id === boot.winner!.id)!.g).toBe(top); } else expect(boot.winner).toBeNull();
    const glove = set.awards[1]; if (glove.winner) expect(s.players.find((p) => p.id === glove.winner!.id)!.position).toBe('GK');
    const paid = set.awards.filter((x) => x.paid); expect(paid.length).toBe(set.awards.filter((x) => x.winner && !A.HONOR_ONLY.includes(x.id)).length); expect(s.money - m0).toBeGreaterThanOrEqual(paid.reduce((t, x) => t + x.reward, 0));
    const again = G.endSeason(s); expect(again.awards).toBe(set); expect(Object.keys(A.store(s)).length).toBe(1); const led = (s.eco as any).ledger.filter((x: any) => String(x.note).startsWith('award:')); expect(led.length).toBe(paid.length); const m1 = s.money; A.settle(s, sum.rank); expect(s.money).toBe(m1);
    for (const x of set.awards.filter((a) => a.winner && a.id !== 'manager')) expect(K.honours(s, x.winner!.id).some((h) => h.kind === 'award' && h.cup === x.id && h.season === 1)).toBe(true); for (const x of set.awards.filter((a) => a.winner && a.id !== 'manager')) expect(A.badgesOf(s, x.winner!.id).some((b) => b.award === x.id)).toBe(true);
  });
  it('menajer ödülü şeffaf eşikle: ölçüt puanı hesaplanır, ≥0,60 ise verilir; önizleme (klon) gerçek kaydı bozmaz', () => {
    const s = mkSave('M-TR-1'); playRounds(s, G.totalRounds(s), POL); const preview = G.endSeason(structuredClone(s)); expect(A.store(s)).toEqual({}); const real = G.endSeason(s); expect(real.awards!.awards.map((x) => x.winner?.id)).toEqual(preview.awards!.awards.map((x) => x.winner?.id));
    const m = real.awards!.manager!; expect(m.total).toBeCloseTo(0.4 * m.rankScore + 0.3 * m.goalsScore + 0.3 * m.ppmScore, 1); const mg = real.awards!.awards[4]; expect(!!mg.winner).toBe(m.total >= m.need); if (!mg.winner) expect(mg.reason).toBe('belowThreshold');
    const forced = A.managerScore(Object.assign(structuredClone(s), { table: { ...s.table, ME: { ...s.table.ME, points: 0 } } }), 20); expect(forced.rankScore).toBe(0); expect(forced.ppmScore).toBe(0);
  });
  it('veri yoksa boş durum (uydurma ödül yok); ödüller satın alınamaz: ücretli yol yok', () => {
    const s = mkSave('M-TR-1'); const set = A.compute(s, 5); expect(set.awards.slice(0, 4).every((x) => x.winner === null && x.reason === 'noCandidates')).toBe(true); expect(Object.keys(A.store(s)).length).toBe(0);
    expect(Object.keys(A).filter((k) => /buy|purchase|diamond|pay/i.test(k))).toEqual([]);
  });
});
