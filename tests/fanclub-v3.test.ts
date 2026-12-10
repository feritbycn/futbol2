import { describe, it, expect } from 'vitest';
import * as S from '@fi/shared';
import * as G from '../web-app/src/game/state';
import * as F from '../web-app/src/game/fanClub';
import * as Cal from '../web-app/src/game/calendar';
import * as C from '../web-app/src/game/club';
import { mkSave, playRounds, type Policy } from './simlib';

const POL: Policy = { price: 1, invest: false, sponsors: false, leagueId: 'M-TR-1' };
const setDay = (s: G.Save, d: number) => { Cal.calOf(s).day = d; };
const led = (s: G.Save) => (s as any).eco.ledger.filter((x: any) => x.note === 'fanclub');
describe('61/64 taraftar dernekleri', () => {
  it('ZORUNLU: aynı etkinlik sürekli tekrarlanamaz (bekleme + tek açık plan); sonuç ve gider kayda geçer', () => {
    const s = mkSave('M-TR-1'); s.money = 5e6; setDay(s, 1); const p = F.plan(s, 'meetup', 3); expect(p.ok).toBe(true); expect(F.plan(s, 'meetup', 4)).toEqual({ ok: false, err: 'cooldown' });
    const m0 = s.money; setDay(s, 3); expect(F.settleDue(s)).toBe(1); expect(F.settleDue(s)).toBe(0); expect(p.ev!.state).toBe('done'); expect(s.money).toBe(m0 - F.costOf(s, 'meetup')); expect(led(s).length).toBe(1); expect(led(s)[0].amt).toBe(-F.costOf(s, 'meetup'));
    const rep = F.reports(s)[0]; expect(rep.result!.paid).toBe(p.ev!.cost); expect(rep.result!.sat).toBeGreaterThan(0); expect(F.cooldownLeft(s, 'meetup')).toBe(F.DEFS.meetup.cooldown); expect(F.plan(s, 'meetup', 5)).toEqual({ ok: false, err: 'cooldown' });
    setDay(s, 3 + F.DEFS.meetup.cooldown); expect(F.cooldownLeft(s, 'meetup')).toBe(0); setDay(s, 2 + F.DEFS.meetup.cooldown + 2); const again = F.plan(s, 'meetup', 3 + F.DEFS.meetup.cooldown + 2); expect(again.ok === true || again.err === 'match_day').toBe(true);
  });
  it('kurallar: geçmiş gün, maç/kupa günü, dolu gün, bakiye, planlı sınırı; koreografi yalnız iç saha maç günü; kamp yalnız sezon öncesi', () => {
    const s = mkSave('M-TR-1'); s.money = 5e6; setDay(s, 0); expect(F.plan(s, 'meetup', -1)).toEqual({ ok: false, err: 'past' }); const md = S.matchDay(1); expect(F.plan(s, 'meetup', md)).toEqual({ ok: false, err: 'match_day' }); expect(F.plan(s, 'meetup', md + 3)).toEqual({ ok: false, err: 'match_day' });
    expect(F.plan(s, 'camp', md + 4)).toEqual({ ok: false, err: 'preseason_only' }); expect(F.plan(s, 'choreo', 2)).toEqual({ ok: false, err: 'need_home_match' }); const home = s.fixtures.find((f) => f.home === G.MY_ID && !f.played)!; const ch = F.plan(s, 'choreo', S.matchDay(home.round)); expect(ch.ok).toBe(true);
    const c = F.plan(s, 'camp', 0); expect(c.ok).toBe(true); expect(F.plan(s, 'meetup', 3)).toEqual({ ok: false, err: 'max_planned' }); expect(F.cancel(s, ch.ev!.id)).toBe(true); expect(F.plan(s, 'meetup', 1)).toEqual({ ok: false, err: 'busy' }); expect(F.plan(s, 'meetup', 3).ok).toBe(true); expect(F.plan(s, 'meetup', 4)).toMatchObject({ ok: false });
    const s2 = mkSave('M-TR-1'); s2.money = 10; expect(F.plan(s2, 'meetup', 2)).toEqual({ ok: false, err: 'no_money' }); expect(F.cancel(s, c.ev!.id)).toBe(true); expect(F.cancel(s, c.ev!.id)).toBe(false);
    const s3 = mkSave('M-TR-1'); s3.money = 5e6; playRounds(s3, 2, POL); setDay(s3, 3); expect(F.plan(s3, 'camp', 4)).toEqual({ ok: false, err: 'preseason_only' });
  });
  it('sınırlı etki: memnuniyet kazancı sezon tavanını aşmaz (sonsuz döngü yok); kampta kondisyon/kimya sınırlı; bakiye yetmezse yapılamaz ve ücret alınmaz', () => {
    const s = mkSave('M-TR-1'); s.money = 5e7; setDay(s, 0); const e = C.ensureEco(s) as any; e.sat = 50; const f = F.fOf(s);
    for (const p of s.players) p.fitness = 70; s.chemistry = 98; const camp = F.plan(s, 'camp', 0).ev!; setDay(s, 0); F.settleDue(s); expect(camp.state).toBe('done'); expect(s.players.every((p) => p.fitness === 78)).toBe(true); expect(s.chemistry).toBe(100); expect(camp.result!.chem).toBe(2); expect(camp.result!.sat).toBe(0);
    f.satGain = F.SAT_CAP - 1; e.sat = 50; const ev: any = { id: 'FEx', kind: 'meetup', season: s.season, day: 0, cost: 1000, state: 'planned' }; f.list.push(ev); F.settleDue(s); expect(ev.result.sat).toBe(1); expect(e.sat).toBe(51); expect(f.satGain).toBe(F.SAT_CAP);
    const ev2: any = { id: 'FEy', kind: 'meetup', season: s.season, day: 0, cost: 1000, state: 'planned' }; f.list.push(ev2); F.settleDue(s); expect(ev2.result.sat).toBe(0); expect(e.sat).toBe(51);
    const m = s.money; s.money = 5; const ev3: any = { id: 'FEz', kind: 'meetup', season: s.season, day: 0, cost: 1000, state: 'planned' }; f.list.push(ev3); F.settleDue(s); expect(ev3.state).toBe('failed'); expect(s.money).toBe(5); void m;
  });
  it('geri bildirim gerçek durumdan: düşük memnuniyet talebi; dinleme anahtar başına sezonda bir kez, +1 ve tavanlı; bilinmeyen talep reddedilir', () => {
    const s = mkSave('M-TR-1'); const e = C.ensureEco(s) as any; e.sat = 30; const r = F.requests(s); expect(r.some((x) => x.key === 'sat' && !x.heard)).toBe(true); expect(F.listen(s, 'yok')).toEqual({ ok: false, err: 'unknown' });
    expect(F.listen(s, 'sat')).toEqual({ ok: true, sat: 1 }); expect(e.sat).toBe(31); expect(F.listen(s, 'sat')).toEqual({ ok: false, err: 'heard' }); expect(F.requests(s).find((x) => x.key === 'sat')!.heard).toBe(true);
    e.sat = 85; expect(F.requests(s).some((x) => x.key === 'thanks')).toBe(true); expect(F.requests(s).some((x) => x.key === 'sat')).toBe(false); e.sat = 30; s.season++; expect(F.requests(s).find((x) => x.key === 'sat')!.heard).toBe(false);
  });
  it('takvimde görünür; kayıt ilerleyen sezonda tamamlananları korur', () => {
    const s = mkSave('M-TR-1'); s.money = 5e6; setDay(s, 1); const ev = F.plan(s, 'meetup', 2).ev!; const evs = Cal.eventsOn(s, 2, (x) => x, 'tr').filter((x) => x.ref === `fanev:${ev.id}`); expect(evs.length).toBe(1); expect(evs[0].go).toBe('fanClub');
    setDay(s, 2); Cal.advanceDay(s); expect(ev.state === 'done' || ev.state === 'planned').toBe(true); F.settleDue(s); expect(ev.state).toBe('done'); s.season++; expect(F.fOf(s).list.some((x) => x.id === ev.id && x.state === 'done')).toBe(true);
  });
});
