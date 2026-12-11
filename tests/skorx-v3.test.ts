import { describe, it, expect } from 'vitest';
import * as S from '@fi/shared';
import * as G from '../web-app/src/game/state';
import * as C from '../web-app/src/game/club';
import * as SX from '../web-app/src/game/skorx';
import * as Cups from '../web-app/src/game/cups';
import { calOf } from '../web-app/src/game/calendar';
import { mkSave, playRounds, type Policy } from './simlib';

const pol: Policy = { price: 1, invest: false, sponsors: false, leagueId: 'M-TR-1' };
const withCup = () => { const s = mkSave('M-TR-1'); const ids = s.clubsInLeague.filter((x) => x !== 'ME').slice(0, 16); const ed = S.buildEdition('europe', s.season, ids.map((id, i) => ({ id, strength: 80 - i, country: G.clubDef(s, id).country })), 'ME', 2 * G.leagueOf(s.leagueId).teams - 2); Cups.cupsOf(s).eds.push(ed); const first = ed.fixtures.filter((f) => f.home !== 'ME' && f.away !== 'ME')[0]; calOf(s).day = first.day - 2; return { s, ed, first }; };
describe('37/64 SkorX gerçek fikstür, süzgeç, kupon', () => {
  it('fikstür: lig + kupa (botlar arası) maçları; kendi takımın maçı yok; bayraklar day/comp/ülke/cinsiyet; günü gelen kupa maçı kilitli', () => {
    const { s, first } = withCup(); const ms = C.skxMatches(s); expect(ms.some((m) => m.comp === 'league')).toBe(true); expect(ms.some((m) => m.comp === 'europe' && m.id === first.id && m.day === first.day)).toBe(true); expect(ms.every((m) => m.home !== 'ME' && m.away !== 'ME')).toBe(true); expect(ms.every((m) => m.country && m.gender && m.compName)).toBe(true);
    calOf(s).day = first.day; expect(C.skxMatches(s).some((m) => m.id === first.id)).toBe(false); expect(C.placeCoupon(s, [{ match: first.id, pick: '1' }])).toEqual({ ok: false, err: 'skx.closed' });
  });
  it('süzgeç: bugün/yarın/tarih, lig/kupa, ülke, cinsiyet, favori, arama', () => {
    const { s, first } = withCup(); const all = C.skxMatches(s); const f = SX.newFilt(); expect(SX.applyFilter(s, all, f).length).toBe(all.length);
    expect(SX.applyFilter(s, all, { ...f, comp: 'cups' }).every((m) => m.comp !== 'league')).toBe(true); expect(SX.applyFilter(s, all, { ...f, comp: 'league' }).every((m) => m.comp === 'league')).toBe(true); expect(SX.applyFilter(s, all, { ...f, comp: 'europe' }).length).toBeGreaterThan(0);
    expect(SX.applyFilter(s, all, { ...f, day: 'tomorrow' }).every((m) => m.day === calOf(s).day + 1)).toBe(true); expect(SX.applyFilter(s, all, { ...f, day: 'date', date: first.day }).every((m) => m.day === first.day)).toBe(true); expect(SX.applyFilter(s, all, { ...f, day: 'date', date: first.day }).some((m) => m.id === first.id)).toBe(true);
    const m0 = all[0]; expect(SX.applyFilter(s, all, { ...f, q: m0.hn.slice(0, 5) }).some((m) => m.id === m0.id)).toBe(true); expect(SX.applyFilter(s, all, { ...f, q: 'zzzz-yok' }).length).toBe(0);
    expect(SX.applyFilter(s, all, { ...f, country: m0.country }).every((m) => m.country === m0.country)).toBe(true); expect(SX.applyFilter(s, all, { ...f, gender: m0.gender as any }).length).toBeGreaterThan(0); expect(SX.applyFilter(s, all, { ...f, gender: m0.gender === 'M' ? 'F' : 'M' }).length).toBe(0);
    expect(SX.applyFilter(s, all, { ...f, fav: true }).length).toBe(0); expect(SX.toggleFav(s, m0.home)).toBe(true); expect(SX.applyFilter(s, all, { ...f, fav: true }).every((m) => m.home === m0.home || m.away === m0.home)).toBe(true); expect(SX.toggleFav(s, m0.home)).toBe(true); expect(SX.favOf(s)).toEqual([]);
  });
  it('kupon 1–6 maç: 7 reddedilir, tekrar eden maç reddedilir; kupa + lig bacağı gerçek sonuçla otomatik sonuçlanır (skor kayıtlı), tek kez; para değişmez, TP yalnız kozmetik', () => {
    const { s, ed, first } = withCup(); const lg = C.skxMatches(s).find((m) => m.comp === 'league')!; const ms = C.skxMatches(s);
    expect(C.placeCoupon(s, ms.slice(0, 7).map((m) => ({ match: m.id, pick: '1' as const }))).ok).toBe(false); expect(C.placeCoupon(s, [{ match: lg.id, pick: '1' }, { match: lg.id, pick: 'X' }]).ok).toBe(false); expect(C.placeCoupon(s, []).ok).toBe(false);
    expect(C.placeCoupon(s, [{ match: first.id, pick: '1' }, { match: lg.id, pick: '2' }])).toEqual({ ok: true }); const cp = C.ensureEco(s).skx.coupons![0]; expect(cp.legs.length).toBe(2); const l0 = C.ensureEco(s).ledger.length;
    Cups.settleOverdue(s, first.day); const cf = ed.fixtures.find((f) => f.id === first.id)!; expect(cf.played).toBe(true); const leg = cp.legs.find((l) => l.match === first.id)!; expect(leg.status).not.toBe('pending'); expect(leg.score).toBe(`${cf.hg}-${cf.ag}`); expect(cp.status).toBe('pending'); expect(C.ensureEco(s).ledger.slice(l0).every((x) => ['prizes', 'tickets', 'stadiumStaff'].includes(x.cat))).toBe(true); /* SkorX para işlemez (varsa kendi kupa ödülü) */
    const tp0 = C.ensureEco(s).skx.tp; Cups.settleOverdue(s, first.day); expect(C.ensureEco(s).skx.tp).toBe(tp0); // ikinci çağrı tekrar işlemez
    playRounds(s, 1, pol); expect(cp.legs.every((l) => l.status !== 'pending')).toBe(true); expect(['success', 'fail']).toContain(cp.status); expect(cp.correct).toBe(cp.legs.filter((l) => l.status === 'correct').length);
    const acc = SX.legTotals(s); expect(acc.ok + acc.wrong).toBe(2); expect(SX.dailyAccuracy(s).reduce((a, d) => a + d.total, 0)).toBe(2);
  });
});
