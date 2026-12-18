import { describe, it, expect } from 'vitest';
import * as G from '../web-app/src/game/state';
import * as Cups from '../web-app/src/game/cups';
import * as P from '../web-app/src/game/prizes';
import * as C from '../web-app/src/game/club';
const mk = () => G.newSave({ lang: 'tr', username: 'p14', guest: true, club: { name: 'T', short: 'TFK', country: 'TR', leagueId: 'M-TR-1', gender: 'M', colors: ['#111111', '#ffffff'], emblem: { shape: 0, icon: 0, pattern: 0 }, stadiumName: 'A', slogan: '' } } as any) as G.Save;
describe('V3 Aşama 14: ödüller', () => {
  it('1/2/3 tablo değerleri (üst lig katsayı 1) ve diğer sıralar 3.yi geçmez', () => {
    const s = mk(); expect(P.tierCoef(s)).toBeGreaterThan(0); const k = P.tierCoef(s);
    expect(P.placementAmount(s, 'champions', 1)).toBe(Math.round(300000 * k)); expect(P.placementAmount(s, 'world', 3)).toBe(Math.round(150000 * k)); expect(P.placementAmount(s, 'league', 2)).toBe(P.leagueRankPrize(s, 2, 20)); /* V4.3.96: lig ödülü 50k–200k */
    for (let r = 4; r <= 20; r++) expect(P.leaguePrize(s, r, 20)).toBeLessThanOrEqual(P.leaguePrize(s, 3, 20));
    expect(P.leaguePrize(s, 1, 20)).toBeGreaterThan(P.leaguePrize(s, 2, 20));
  });
  it('alt lig katsayısı: sabit 60k tüm liglere uygulanmaz', () => { const a = mk(); const b = G.newSave({ lang: 'tr', username: 'p14b', guest: true, club: { name: 'T', short: 'TFK', country: 'TR', leagueId: 'M-TR-4', gender: 'M', colors: ['#111111', '#ffffff'], emblem: { shape: 0, icon: 0, pattern: 0 }, stadiumName: 'A', slogan: '' } } as any) as G.Save; expect(P.placementAmount(b, 'league', 1)).toBeLessThan(P.placementAmount(a, 'league', 1)); });
  it('çift istek tek ödeme; UCL olayları tek sefer; tur yoksa ödül yok', () => {
    const s = mk(); const m0 = s.money; const a = P.payPlacement(s, 'national', 1, 'ed1', 'x'); const b = P.payPlacement(s, 'national', 1, 'ed1', 'x'); expect(a).toBeGreaterThan(0); expect(b).toBe(0); expect(s.money - m0).toBe(a);
    expect(P.payChampEvent(s, 'e', 'entry')).toBeGreaterThan(0); expect(P.payChampEvent(s, 'e', 'entry')).toBe(0); expect(P.payChampEvent(s, 'e', 'win', 'f1')).toBeGreaterThan(0); expect(P.payChampEvent(s, 'e', 'win', 'f1')).toBe(0); expect(P.payChampEvent(s, 'e', 'win', 'f2')).toBeGreaterThan(0);
    expect(P.payChampEvent(s, 'e', 'R16', undefined, false)).toBe(0); expect(Object.keys(C.ensureEco(s).keys).filter((k) => k.startsWith('prz:')).length).toBeGreaterThan(0);
  });
  it('iki yarı finalist eşit 3. seviyesi; SF yoksa 3.lük yok; admin ayarı sürümlenir ve sınırlanır', () => {
    const s = mk(); expect(P.placementAmount(s, 'europe', 3)).toBe(Math.round(70000 * P.tierCoef(s)));
    const v0 = P.PRIZE.cfg.version; P.setPrizeCfg({ table: { champions: [999, 5, 1] } as any, champExtra: { win: -4 } as any }); expect(P.PRIZE.cfg.version).toBe(v0 + 1); expect(P.PRIZE.cfg.table.champions).toEqual([999, 5, 1]); expect(P.PRIZE.cfg.champExtra.win).toBe(5000); P.setPrizeCfg({ version: 1 });
    expect(P.PRIZE.cfg.table.champions).toEqual([300000, 180000, 90000]); void Cups;
  });
});
