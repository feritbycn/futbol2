import { describe, it, expect } from 'vitest';
import * as Cel from '../web-app/src/game/celebrate';
import * as D from '../web-app/src/game/derby';
import * as C from '../web-app/src/game/club';
import * as G from '../web-app/src/game/state';
import { mkSave } from './simlib';

describe('28-29 derbi ve şampiyonluk kutlaması', () => {
  it('şampiyonluk kaydı olmadan kutlama yapılamaz; kayıtla fırsat idempotent oluşur', () => {
    const s = mkSave('M-TR-4'); expect(Cel.sync(s).length).toBe(0); expect(Cel.check(s, 'x', 'festival').err).toBe('no_occasion');
    Cel.noteLeagueTitle(s); Cel.noteLeagueTitle(s); expect(Cel.celOf(s).list.length).toBe(1);
  });
  it('maliyet/memnuniyet tablosu şartnameye uygun; maliyet kaydı tek; ana kutlama bir kez', () => {
    expect(Object.values(Cel.CEL_DEFS).map((d) => [d.cost, d.sat])).toEqual([[2500, 2], [5000, 3], [15000, 5], [25000, 7], [50000, 10]]);
    const s = mkSave('M-TR-4'); s.money = 200000; Cel.noteLeagueTitle(s); const id = Cel.celOf(s).list[0].id; const m0 = s.money, e = C.ensureEco(s); e.sat = 40; const s0 = e.sat;
    expect(Cel.run(s, id, 'festival', 50000).ok).toBe(true); expect(s.money).toBe(m0 - 50000); expect(e.sat).toBeGreaterThan(s0);
    expect(Cel.run(s, id, 'convoy').err).toBe('main_used'); expect(s.money).toBe(m0 - 50000);
  });
  it('fiyat değişmişse ve para yetmiyorsa harcama olmaz; küçük etkinlik limit/bekleme', () => {
    const s = mkSave('M-TR-4'); Cel.noteLeagueTitle(s); const id = Cel.celOf(s).list[0].id; s.money = 1000; expect(Cel.run(s, id, 'meetup').err).toBe('no_money'); expect(s.money).toBe(1000);
    s.money = 100000; expect(Cel.run(s, id, 'meetup', 1).err).toBe('price_changed'); expect(Cel.run(s, id, 'meetup', 2500).ok).toBe(true); expect(Cel.run(s, id, 'meetup').err).toBe('cooldown');
    expect(Cel.run(s, id, 'signing').ok).toBe(true); expect(Cel.run(s, id, 'signing').err).toBe('limit');
  });
  it('derbi bilgisi: rakip derbi ise gerilim yüksek, geçmiş sayıları gerçek maç kaydından', () => {
    const s = mkSave('M-TR-4'); const rv = C.rivalOf(s)!, other = s.clubsInLeague.find((i) => i !== G.MY_ID && i !== rv)!;
    expect(D.info(s, rv).derby).toBe(true); expect(D.info(s, rv).tension).toBeGreaterThan(D.info(s, other).tension);
    s.history.unshift({ season: 1, round: 1, opp: rv, home: true, gf: 2, ga: 0, xp: 0, money: 0 } as any); expect(D.h2h(s, rv)).toMatchObject({ w: 1, gf: 2 });
  });
});
