import { describe, it, expect } from 'vitest';
import * as G from '../web-app/src/game/state';
import * as O from '../web-app/src/game/oppAnalysis';
import { mkSave, playRounds, type Policy } from './simlib';

const POL: Policy = { price: 1, invest: false, sponsors: false, leagueId: 'M-TR-1' };
const F = (o: Partial<O.Facts> = {}): O.Facts => ({ n: 8, form: ['W', 'W', 'D', 'L', 'W'], ppm: 1.5, gfpm: 1.5, gapm: 1.5, cleanSheets: 2, scoredIn: 6, leagueGf: 1.5, atk: 'avg', def: 'avg', ...o });
const PW = (o: Partial<{ opp: Partial<O.Lines>; mine: Partial<O.Lines> }> = {}) => ({ opp: { attack: 70, midfield: 70, defense: 70, keeper: 70, ...o.opp }, mine: { attack: 70, midfield: 70, defense: 70, keeper: 70, ...o.mine } });
describe('52/64 maç öncesi rakip analizi', () => {
  it('boş durum: oynanmış maç yoksa veri uydurulmaz, öneri yok; 1–2 maçta yetersiz veri', () => {
    const s = mkSave('M-TR-1'); const opp = (G.myFixture(s)!.home === 'ME' ? G.myFixture(s)!.away : G.myFixture(s)!.home); const a0 = O.analyze(s, opp);
    expect(a0.empty).toBe(true); expect(a0.reason).toBe('noMatches'); expect(a0.advice).toBeNull(); expect(a0.results).toEqual([]); expect(a0.strengths).toEqual([]);
    playRounds(s, 2, POL); const o2 = s.clubsInLeague.find((id) => id !== 'ME' && O.resultsOf(s, id).length === 2)!; const a2 = O.analyze(s, o2); expect(a2.empty).toBe(true); expect(a2.reason).toBe('fewMatches'); expect(a2.advice).toBeNull(); expect(a2.facts!.n).toBe(2);
  });
  it('ZORUNLU: öneri gerçek istatistikten — sonuçlar fikstürden, oranlar elle hesapla birebir, en çok 10 maç', () => {
    const s = mkSave('M-TR-1'); playRounds(s, 12, POL); const opp = s.clubsInLeague.find((id) => id !== 'ME')!; const a = O.analyze(s, opp);
    const played = s.fixtures.filter((f) => f.played && (f.home === opp || f.away === opp)).sort((x, y) => y.round - x.round).slice(0, 10); expect(a.results.length).toBe(10); expect(a.results.map((r) => r.round)).toEqual(played.map((f) => f.round));
    const gf = played.reduce((t, f) => t + (f.home === opp ? f.hg! : f.ag!), 0), ga = played.reduce((t, f) => t + (f.home === opp ? f.ag! : f.hg!), 0); expect(a.facts!.gfpm).toBe(Math.round((gf / 10) * 100) / 100); expect(a.facts!.gapm).toBe(Math.round((ga / 10) * 100) / 100);
    expect(a.empty).toBe(false); expect(a.advice!.reasons.length).toBeGreaterThan(0); expect(a.formation).toBe(G.botSetup(s, opp).formationId); expect(a.power!.opp.attack).toBeGreaterThan(0);
    for (const i of [...a.strengths, ...a.weaknesses, ...a.advice!.reasons]) expect(i.tr + i.en).toMatch(/\d|Belirgin|clear/i);
    const { advice: _adv, ...rest } = a; const json = JSON.stringify(rest); expect(json).not.toMatch(/mentality|press|passing|tactics/i); expect(Object.keys(a.power!.opp).sort()).toEqual(['attack', 'defense', 'keeper', 'midfield']);
  });
  it('kurallar: güçlü hücum → savunmacı/düşük pres; savunma açığı/formsuz → hücum/yüksek pres; nötr → dengeli; orta saha açığı → uygun diziliş', () => {
    const avail = ['4-4-2', '4-3-3', '4-2-3-1'];
    const d = O.adviseFrom(F({ atk: 'strong', gfpm: 2.4 }), PW({ opp: { attack: 78 } }), '4-4-2', avail); expect([d.mentality, d.press]).toEqual(['defensive', 'low']); expect(d.reasons[0].tr).toContain('2.4');
    const a = O.adviseFrom(F({ def: 'weak', gapm: 2.3 }), PW({ mine: { attack: 75 } }), '4-4-2', avail); expect([a.mentality, a.press]).toEqual(['attacking', 'high']); expect(a.reasons[0].tr).toContain('2.3');
    const f = O.adviseFrom(F({ ppm: 0.5 }), null, null, avail); expect(f.mentality).toBe('attacking'); expect(f.reasons[0].tr).toContain('0.5');
    const n = O.adviseFrom(F(), PW(), '4-4-2', avail); expect([n.mentality, n.press, n.formation]).toEqual(['balanced', 'normal', null]);
    const m = O.adviseFrom(F(), PW({ opp: { midfield: 76 } }), '4-2-3-1', avail); expect(m.formation).toBe('4-3-3'); expect(avail).toContain(m.formation); const m2 = O.adviseFrom(F(), PW({ opp: { midfield: 76 } }), '4-4-2', ['4-4-2']); expect(m2.formation).toBeNull();
  });
  it('taktik hazırla: öneri kayda uygulanır (mentalite, pres, açık diziliş); kilitli diziliş seçilmez', () => {
    const s = mkSave('M-TR-1'); const open = G.unlockedFormations(s).map((f) => f.id); const target = open.find((x) => x !== s.formationId)!;
    const r = O.applyAdvice(s, { formation: target, mentality: 'attacking', press: 'high', reasons: [] }); expect(r.formation).toBe(true); expect(s.tactics.mentality).toBe('attacking'); expect(s.tactics.press).toBe('high'); expect(s.formationId).toBe(target); expect(s.lineupIds.length).toBe(11);
    const before = s.formationId; const r2 = O.applyAdvice(s, { formation: 'no-such-formation', mentality: 'defensive', press: 'low', reasons: [] }); expect(r2.formation).toBe(false); expect(s.formationId).toBe(before); expect(s.tactics.mentality).toBe('defensive');
  });
  it('bizimle geçmiş maç istatistiği yalnız gerçek kayıttan; kayıt yoksa null', () => {
    const s = mkSave('M-TR-1'); const opp = s.clubsInLeague.find((id) => id !== 'ME')!; expect(O.h2hOf(s, opp)).toBeNull();
    const st = (sh: [number, number]) => ({ shots: sh, onT: [3, 2] as [number, number], poss: 60, corners: [5, 3] as [number, number], fouls: [1, 1] as [number, number] });
    s.history.unshift({ season: 1, round: 1, opp, home: true, gf: 1, ga: 0, st: st([10, 4]) } as any, { season: 1, round: 2, opp, home: false, gf: 0, ga: 2, st: st([6, 12]) } as any);
    expect(O.h2hOf(s, opp)).toMatchObject({ n: 2, shotsFor: 11, shotsAgainst: 5, onTargetFor: 2.5, onTargetAgainst: 2.5, poss: 50 });
  });
  it('klan rakibi: <3 savaş kaydında boş durum; yeterli kayıtta aynı kural mantığı', () => {
    expect(O.analyzeClan({ form: ['W', 'L'], winRate: 50, avgStrength: 70, attack: 2, defense: 1 }, 70)).toMatchObject({ empty: true, advice: null });
    const strong = O.analyzeClan({ form: ['W', 'W', 'W', 'D', 'W'], winRate: 80, avgStrength: 78, attack: 2.4, defense: 1.2 }, 70); expect(strong.empty).toBe(false); expect(strong.advice!.mentality).toBe('defensive'); expect(strong.strengths.length).toBeGreaterThanOrEqual(2);
    const weak = O.analyzeClan({ form: ['L', 'L', 'L', 'D', 'W'], winRate: 20, avgStrength: 62, attack: 1, defense: 2.1 }, 70); expect(weak.advice!.mentality).toBe('attacking'); expect(weak.weaknesses.length).toBeGreaterThanOrEqual(2);
    expect(O.analyzeClan({ form: ['W', 'L', 'D'], winRate: 40, avgStrength: 70, attack: 1.5, defense: 1.5 }, null).advice!.mentality).toBe('balanced');
  });
});
