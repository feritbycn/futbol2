import { describe, it, expect } from 'vitest';
import * as K from '../web-app/src/game/coach';
import * as Pr from '../web-app/src/game/prep';
import * as TD from '../web-app/src/game/autoTd';
import * as G from '../web-app/src/game/state';
import { simulateMatch } from '@fi/match-engine';
import { mkSave } from './simlib';

const play = (s: G.Save, n: number) => { s.seasonStarted = true; for (let i = 0; i < n; i++) { const f = G.myFixture(s); if (!f) break; G.finishMyMatch(s, f, simulateMatch(G.matchConfig(s, f))); } };
describe('30-33 teknik direktör, analiz, prim', () => {
  it('paket aralıkları ve idempotent açılış; iki kez açılamaz; para düşer', () => {
    const s = mkSave('M-TR-4'); (s as any).diamonds = 1000; const g0 = (s as any).diamonds; for (const t of ['bronze', 'silver', 'gold', 'premium'] as const) { const pk = K.buyPack(s, t).pack!; const r = K.openPack(s, pk.id); expect(r.ok).toBe(true); const [lo, hi] = K.GEN_RANGE[r.coach!.stars]; expect(r.coach!.cid).toMatch(/^TD_/); expect(r.coach!.gen).toBeGreaterThanOrEqual(lo); expect(r.coach!.gen).toBeLessThanOrEqual(hi); expect(K.openPack(s, pk.id).err).toBe('already_opened'); }
    expect((s as any).diamonds).toBeLessThan(g0); expect(K.buyPack(s, 'gold', 1).err).toBe('price_changed');
    const a = K.makeCoach('same', 'M', 70, 90, 'x'), b = K.makeCoach('same', 'M', 70, 90, 'x'); expect(a).toEqual(b);
  });
  it('işe alma/görevden alma gerçek finans kaydı; aktif TD değişirse tazminat; geçmiş korunur', () => {
    const s = mkSave('M-TR-4'); s.money = 1_000_000; const c = K.candidates(s)[3]; const m0 = s.money; expect(K.hireCandidate(s, c.id).ok).toBe(true); expect(s.money).toBe(m0 - c.fee); expect(K.hireCandidate(s, c.id).ok).toBe(false);
    play(s, 3); const cur = K.coachSt(s).cur!; expect(cur.rec.m).toBe(3); const st = K.coachSt(s); const other = K.candidates(s)[2]; K.hireCandidate(s, other.id); const m1 = s.money;
    expect(K.coachSt(s).cur!.id).toBe(other.id); const old = K.coachSt(s).owned.find((o) => o.id === cur.id)!; expect(old.rec.m).toBe(3); expect(old.clubs.length).toBe(1); expect(st.cur!.id).toBe(other.id); expect(m1).toBeGreaterThan(0); expect(Object.keys((s as any).eco.keys).some((k) => k.startsWith('coachfire:'))).toBe(true);
  });
  it('resmî klan etkisi yok sabiti; üç üst üste yenilgi analizi gerçek veriden', () => {
    expect(K.COACH_OFFICIAL_EFFECT).toBe(0); const s = mkSave('M-TR-4'); expect(Pr.slumpActive(s).active).toBe(false);
    for (let i = 0; i < 3; i++) s.history.unshift({ season: 1, round: i + 1, opp: 'x', home: true, gf: 0, ga: 2, xp: 0, money: 0, motm: '' } as any); expect(Pr.slumpActive(s)).toMatchObject({ active: true, why: 'streak3' });
    s.players.forEach((p) => { p.fitness = 40; }); const r = Pr.reasons(s).map((x) => x.kind); expect(r).toContain('fitness'); expect(r).toContain('defense');
    const f = G.myFixture(s)!; const m0 = s.morale; expect(Pr.teamSupport(s, 'morale').ok).toBe(true); expect(s.morale).toBeGreaterThan(m0); expect(Pr.teamSupport(s, 'morale').err).toBe('already_used');
    Pr.afterMatch(s, f, false); expect(s.morale).toBe(m0); expect(Pr.tempOf(s)).toBeNull();
  });
  it('seri yokken destek reddedilir', () => { const s = mkSave('M-TR-4'); expect(Pr.teamSupport(s, 'fitness').err).toBe('no_slump'); });
  it('prim: şartlı prim galibiyette kalır, kaybedince iade; koşulsuz iade yok; ikinci belirleme reddedilir; etki geçici', () => {
    const s = mkSave('M-TR-4'); s.money = 100000; s.morale = 50; const f = G.myFixture(s)!; const m0 = s.money; expect(Pr.setPrime(s, 3, true, 10000).ok).toBe(true); expect(s.money).toBe(m0 - 10000); expect(s.morale).toBeGreaterThan(50); expect(Pr.setPrime(s, 1, false).err).toBe('already_set');
    Pr.afterMatch(s, f, false); expect(s.money).toBe(m0); expect(s.morale).toBe(50);
    const t = mkSave('M-TR-4'); t.money = 100000; const f2 = G.myFixture(t)!; Pr.setPrime(t, 2, true); Pr.afterMatch(t, f2, true); expect(t.money).toBe(95000);
    const u = mkSave('M-TR-4'); u.money = 100000; Pr.setPrime(u, 2, false); Pr.afterMatch(u, G.myFixture(u)!, false); expect(u.money).toBe(95000);
    const v = mkSave('M-TR-4'); v.money = 100; expect(Pr.setPrime(v, 4, false).err).toBe('no_money'); expect(Pr.setPrime(v, 4, false, 1).err).toBe('price_changed'); expect(Pr.primeGain(100, 10)).toBe(0); expect(Pr.primeGain(30, 10)).toBeGreaterThan(Pr.primeGain(80, 10));
  });
  it('şampiyonluk primi: bir kez, kutlama bütçesinden ayrı; otomatik prim varsayılan kapalı ve tavanlı', () => {
    const s = mkSave('M-TR-4'); s.money = 500000; expect(Pr.setChampPrime(s, 50000).ok).toBe(true); expect(Pr.payChampPrime(s)).toBe(50000); expect(Pr.payChampPrime(s)).toBe(0); expect(s.money).toBe(450000); expect(Pr.setChampPrime(s, 999999).err).toBe('out_of_range');
    expect(TD.tdRead(s).primeCap || 0).toBe(0); TD.setPrimeCap(s, 99999); expect(TD.tdOf(s).primeCap).toBe(25000);
  });
});
