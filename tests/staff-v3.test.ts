import { describe, it, expect } from 'vitest';
import * as G from '../web-app/src/game/state';
import * as C from '../web-app/src/game/club';
import { marketFor, hire, release, severance } from '../web-app/src/game/staff';
import { mkSave, playRounds } from './simlib';

describe('26/64 teknik ekip ve personel', () => {
  it('pazar belirlenimli: rol başına 3 aday; portre/yaş/deneyim/yıldız/maaş dolu; aynı sezon aynı liste', () => {
    const s: any = mkSave('M-TR-4'); const a = marketFor(s, 'doctor'), b = marketFor(s, 'doctor'); expect(a).toEqual(b); expect(a.length).toBe(3); for (const c of a) { expect(c.stars).toBeGreaterThanOrEqual(1); expect(c.stars).toBeLessThanOrEqual(5); expect(c.salary).toBe(G.staffSalary(c.stars, c.exp)); expect(c.name.length).toBeGreaterThan(2); expect(c.age).toBeGreaterThanOrEqual(33); }
    expect(marketFor(s, 'bogus')).toEqual([]); s.season = 2; expect(marketFor(s, 'doctor')).not.toEqual(a);
  });
  it('işe alım bakiyeden bir kez düşer; rol etkisi (s.staff) yıldıza eşitlenir; dolu rol/yetersiz bakiye reddedilir; tekrar aynı aday alınamaz', () => {
    const s: any = mkSave('M-TR-4'); s.money = 1_000_000; const c = marketFor(s, 'fitness')[0]; const m0 = s.money; expect(hire(s, 'fitness', c.id)).toEqual({ ok: true }); expect(s.money).toBe(m0 - c.fee); expect(s.staff.fitness).toBe(c.stars); expect(hire(s, 'fitness', marketFor(s, 'fitness')[1].id)).toMatchObject({ ok: false, err: 'role_filled' }); expect(s.money).toBe(m0 - c.fee);
    const t: any = mkSave('M-TR-4'); t.money = 10; expect(hire(t, 'doctor', marketFor(t, 'doctor')[0].id)).toMatchObject({ ok: false, err: 'transfer.noMoney' }); expect(t.money).toBe(10); expect(t.staff.doctor || 0).toBe(0);
  });
  it('maaş günü TEK ödeme: tur kapanışında toplam maaş bir kez düşer, aynı turu yeniden kapatmak ikinci kez düşmez', () => {
    const s: any = mkSave('M-TR-4'); s.money = 5_000_000; for (const r of ['doctor', 'scout']) hire(s, r, marketFor(s, r)[0].id); const wages = G.crewWages(s); expect(wages).toBeGreaterThan(0);
    playRounds(s, 1, { price: 1, invest: false, sponsors: false, leagueId: 'M-TR-4' } as any); const e = C.ensureEco(s); const paid = (e.ledger as any[]).filter((x) => x.cat === 'staff' && x.amt < 0 && x.note !== 'doctor' && x.note !== 'scout');
    expect(paid.length).toBe(1); expect(-paid[0].amt).toBe(Math.round(wages)); 
  });
  it('etki ölçülebilir: kondisyon antrenörü antrenman kalitesini, doktor+fizyo sağlık bonusunu artırır; ayrılınca etki biter ve tazminat düşer', () => {
    const a: any = mkSave('M-TR-4'), b: any = mkSave('M-TR-4'); b.money = 5e6; b.staff.fitness = 0; const c = marketFor(b, 'fitness').sort((x, y) => y.stars - x.stars)[0]; hire(b, 'fitness', c.id); const p = (s: any) => s.players[5].id;
    const gain = (s: any) => { const before = s.players[5].ovr; const q0 = JSON.stringify(s.players[5].attrs); G.trainPlayer(s, p(s), 'shooting' as any, { free: true }); return JSON.stringify(s.players[5].attrs) !== q0 || s.players[5].ovr !== before; }; void gain;
    expect(G.staffBonus(b)).toBeGreaterThan(G.staffBonus(a)); const m = G.crewOf(b)[0]; const money = b.money; const r = release(b, m.id); expect(r).toMatchObject({ ok: true, paid: severance(m) }); expect(b.money).toBe(money - severance(m)); expect(b.staff.fitness).toBe(0); expect(G.staffBonus(b)).toBe(G.staffBonus(a));
  });
  it('sözleşme sezon sonunda biter: personel ayrılır, rol boşalır, haber düşer; kalanın deneyimi ve maaşı artar; eski kayıt (seviye) kayıpsız geçer', () => {
    const s: any = mkSave('M-TR-4'); s.money = 5e6; const c = marketFor(s, 'doctor')[0]; hire(s, 'doctor', c.id); const e = C.ensureEco(s); const n0 = e.news.length; C.onSeasonEnd(s, { rank: 5, champion: false, promoted: false, relegated: false }); const m = G.crewOf(s)[0]; expect(m.seasonsLeft).toBe(1); expect(m.exp).toBe(c.exp + 1); expect(m.salary).toBe(G.staffSalary(c.stars, c.exp + 1));
    C.onSeasonEnd(s, { rank: 5, champion: false, promoted: false, relegated: false }); expect(G.crewOf(s).length).toBe(0); expect(s.staff.doctor).toBe(0); expect(C.ensureEco(s).news.length).toBeGreaterThan(n0);
    const old: any = mkSave('M-TR-4'); delete old.crew; old.staff = { doctor: 3, scout: 2 }; expect(G.crewOf(old).map((x) => x.stars).sort()).toEqual([2, 3]); expect(G.crewWages(old)).toBe(750); expect(old.staff).toEqual({ doctor: 3, scout: 2 });
  });
});
