import { describe, it, expect } from 'vitest';
import * as S from '@fi/shared';
import * as G from '../web-app/src/game/state';
import * as A from '../web-app/src/game/academy';
import * as J from '../web-app/src/game/jobs';
import * as WM from '../web-app/src/game/worldmkt';
import { mkSave, playRounds, type Policy } from './simlib';

const pol: Policy = { price: 1, invest: false, sponsors: false, leagueId: 'M-TR-1' };
const rich = () => { const s = mkSave('M-TR-1'); s.money = 5e6; s.staff.scout = 3; s.staff.youth = 3; s.facilities.academy = 3; s.facilities.scout = 2; return s; };
const nextSeason = (s: G.Save) => { const lg = G.leagueOf(s.leagueId); playRounds(s, lg.teams * 2 - 2 - (s.round - 1), pol); G.startNextSeason(s, G.endSeason(s)); };
describe('35/64 akademi ve gözlemciler', () => {
  it('sezon girişi gençler üretir (sezonda bir kez), kapasite ve potansiyel/özel yetenek; sezon sonu gelişir, ovr potansiyeli aşmaz', () => {
    const s = rich(); expect(A.intake(s)).toBeGreaterThan(0); expect(A.intake(s)).toBe(0); const a = A.aOf(s); expect(a.youth.length).toBeLessThanOrEqual(A.capacity(s)); expect(a.youth.every((y) => y.age >= 16 && y.age <= 17 && y.potential >= y.ovr && y.potential >= A.potRange(s)[0] && y.potential <= A.potRange(s)[1])).toBe(true);
    const y0 = a.youth[0], ovr0 = y0.ovr, id = y0.id; nextSeason(s); const y1 = A.aOf(s).youth.find((y) => y.id === id)!; expect(y1.age).toBe(y0.age); expect(y1.ovr).toBeGreaterThan(ovr0); expect(y1.ovr).toBeLessThanOrEqual(y1.potential); expect(A.aOf(s).youth.length).toBeGreaterThan(0);
  });
  it('profesyonel geçiş: 18 yaş şartı, indirimli sözleşme, tek kayıt, dünya kaydı; kadro dolu ise reddedilir', () => {
    const s = rich(); A.intake(s); const y = A.aOf(s).youth[0]; expect(A.promote(s, y.id)).toEqual({ ok: false, err: 'too_young' }); y.age = 18; const n = s.players.length; expect(A.promote(s, y.id)).toEqual({ ok: true }); expect(s.players.length).toBe(n + 1); const p = s.players.find((x) => x.id === y.id)!; expect(p.contract.seasonsLeft).toBe(3); expect(p.contract.salary).toBeGreaterThan(0); expect(WM.ownerOf(s, y.id)).toBe('ME'); expect(A.promote(s, y.id).ok).toBe(false); expect(A.aOf(s).youth.some((x) => x.id === y.id)).toBe(false);
    A.intake(s); const z = A.aOf(s).youth[0]; if (z) { z.age = 18; while (s.players.length < A.MAX_SQUAD) s.players.push({ ...s.players[0], id: `x${s.players.length}` }); expect(A.promote(s, z.id)).toEqual({ ok: false, err: 'squad_full' }); }
  });
  it('satış: ekonomiye tek sefer işler, genç kaydı silinir, tekrar satılamaz; geliştir sezonda bir kez ve ücretli', () => {
    const s = rich(); A.intake(s); const a = A.aOf(s); const y = a.youth[0]; y.age = 17; const m0 = s.money; expect(A.boost(s, y.id)).toEqual({ ok: true }); expect(s.money).toBe(m0 - A.BOOST_COST); expect(A.boost(s, y.id)).toEqual({ ok: false, err: 'already' });
    const fee = A.saleValue(y), m1 = s.money; expect(A.sell(s, y.id)).toMatchObject({ ok: true, fee }); expect(s.money).toBe(m1 + fee); expect(A.sell(s, y.id).ok).toBe(false); expect(a.youth.some((x) => x.id === y.id)).toBe(false);
  });
  it('gözlemci: işe alınmadan başlamaz; süreli araştırma bitince 3 raporlu aday; hızlandırma/reklam sonucu değiştirmez; rapor güveni seviyeye bağlı', () => {
    const s = rich(); s.staff.scout = 0; expect(J.startYouthScout(s, 'BR', 'ATT')).toEqual({ ok: false, err: 'no_scout' }); s.staff.scout = 4; const c4 = A.confidence(s, 'BR', 'ATT'); s.staff.scout = 1; expect(A.confidence(s, 'BR', 'ATT')).toBeLessThan(c4); s.staff.scout = 4;
    expect(J.startYouthScout(s, 'BR', 'ATT').ok).toBe(true); expect(J.startYouthScout(s, 'BR', 'ATT')).toEqual({ ok: false, err: 'job_exists' }); expect(A.aOf(s).reports.length).toBe(0);
    const j = J.jobsOf(s).find((x: any) => x.meta?.mode === 'youth')!; J.advanceJobs(s, 24); expect(A.aOf(s).reports.length).toBe(0); J.advanceJobs(s, 200); const reps = A.aOf(s).reports; expect(reps.length).toBe(3); expect(reps.every((r) => r.country === 'BR' && ['ST', 'CF', 'LW', 'RW'].includes(r.pos) && r.p.nationality === 'BR')).toBe(true);
    // aynı tohum: kısaltılmış (early) iş ile uzun iş aynı adayları üretir
    const s2 = rich(); s2.staff.scout = 4; const A2 = A.aOf(s2); A.onScoutDone(s2, { id: j.id, meta: j.meta }); expect(A2.reports.map((r) => [r.name, r.potTrue])).toEqual(reps.map((r) => [r.name, r.potTrue])); A.onScoutDone(s2, { id: j.id, meta: j.meta }); expect(A2.reports.length).toBe(3); expect(A.aOf(s).exp).toBe(1);
  });
  it('rapor: açılmadan alınamaz; aralık gerçek potansiyeli içerir ve tekrar açmak değiştirmez; alınca bedel bir kez, genç akademiye girer', () => {
    const s = rich(); A.onScoutDone(s, { id: 'tj1', meta: { country: 'DE', spec: 'MID', scoutLvl: 4, fac: 2 } }); const r = A.aOf(s).reports[0]; expect(A.signProspect(s, r.id)).toEqual({ ok: false, err: 'not_opened' }); const o1 = A.openReport(s, r.id)!, o2 = A.openReport(s, r.id)!; expect(o1.lo).toBe(o2.lo); expect(r.potTrue).toBeGreaterThanOrEqual(o1.lo); expect(r.potTrue).toBeLessThanOrEqual(o1.hi); expect(o1.conf).toBeGreaterThanOrEqual(40);
    const m0 = s.money; expect(A.signProspect(s, r.id)).toEqual({ ok: true }); expect(s.money).toBe(m0 - r.price); expect(A.signProspect(s, r.id)).toEqual({ ok: false, err: 'signed' }); expect(A.aOf(s).youth.some((y) => y.id === r.id && y.src === 'scout')).toBe(true);
    const poor = rich(); A.onScoutDone(poor, { id: 'tj2', meta: { country: 'DE', spec: 'any', scoutLvl: 3, fac: 0 } }); const q = A.aOf(poor).reports[0]; A.openReport(poor, q.id); poor.money = 0; expect(A.signProspect(poor, q.id)).toEqual({ ok: false, err: 'common.insufficient' }); expect(q.signed).toBe(false);
  });
});
