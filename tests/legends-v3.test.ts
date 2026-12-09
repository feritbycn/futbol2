import { describe, it, expect } from 'vitest';
import * as S from '@fi/shared';
import * as G from '../web-app/src/game/state';
import * as K from '../web-app/src/game/careerHist';
import * as Lg from '../web-app/src/game/legends';
import * as Cal from '../web-app/src/game/calendar';
import { mkSave, playRounds, type Policy } from './simlib';

const POL: Policy = { price: 1, invest: false, sponsors: false, leagueId: 'M-TR-1' };
const prof = (o: Partial<Lg.Prof>): Lg.Prof => ({ id: 'x', name: 'X', pos: 'ST', seasons: 5, apps: 0, goals: 0, assists: 0, trophies: 0, awards: 0, retired: false, active: true, firstSeason: 1, lastSeason: 5, ...o });
const craft = (s: G.Save, p: G.Save['players'][number], seasons: number[], per: { apps: number; goals: number; assists: number }, club: string | null = 'ME') => { const c = K.ensure(s, p); for (const season of seasons) c.rows.push({ season, club, clubName: 'Sim FK', comp: 'league', apps: per.apps, starts: per.apps, minutes: per.apps * 80, goals: per.goals, assists: per.assists, yellow: 0, red: 0, ratingSum: per.apps * 7, cleanSheets: 0 }); return c; };
describe('54/64 kulüp efsaneleri', () => {
  it('eşik: süre + sportif katkı birlikte; yalnız süre veya yalnız katkı yetmez', () => {
    expect(Lg.qualifies(prof({ seasons: 4, apps: 300, goals: 90 }))).toBe(false); expect(Lg.qualifies(prof({ seasons: 5, apps: 99, goals: 49, assists: 39 }))).toBe(false);
    expect(Lg.qualifies(prof({ apps: 100 }))).toBe(true); expect(Lg.qualifies(prof({ goals: 50 }))).toBe(true); expect(Lg.qualifies(prof({ assists: 40 }))).toBe(true);
    expect(Lg.qualifies(prof({ trophies: 3, apps: 60 }))).toBe(true); expect(Lg.qualifies(prof({ trophies: 3, apps: 59 }))).toBe(false);
  });
  it('sezon sonunda gerçek kayıtlardan efsane ilan edilir (kalıcı, bir kez); az süreli yıldız efsane olmaz; satın alma yolu yok', () => {
    const s = mkSave('M-TR-1'); s.season = 15; const starters = s.players.filter((p) => s.lineupIds.includes(p.id)); const a = starters[0], b = starters[1];
    craft(s, a, [11, 12, 13, 14], { apps: 25, goals: 6, assists: 2 }); craft(s, b, [14], { apps: 38, goals: 40, assists: 10 });
    playRounds(s, G.totalRounds(s), POL); const sum = G.endSeason(s); const st = Lg.lof(s); expect(sum.rank).toBeGreaterThan(0);
    expect(st.inducted[a.id]).toEqual({ season: 15 }); expect(st.inducted[b.id]).toBeUndefined(); expect(Lg.isLegend(s, a.id)).toBe(true); const p = Lg.profile(s, a.id)!; expect(p.seasons).toBe(5); expect(p.apps).toBeGreaterThanOrEqual(100);
    expect(Lg.refresh(s)).toEqual([]); expect(Lg.hallOfFame(s).some((h) => h.id === a.id && h.since === 15)).toBe(true); expect(Object.keys(Lg).filter((k) => /buy|purchase|diamond|pay|unlock/i.test(k))).toEqual([]);
  });
  it('rekorlar gerçek kayıtlardan; kulübü bilinmeyen "önceki toplam" ve başka kulüp satırları sayılmaz', () => {
    const s = mkSave('M-TR-1'); const [a, b, c] = s.players; craft(s, a, [1, 2], { apps: 30, goals: 12, assists: 4 }); craft(s, b, [1], { apps: 38, goals: 25, assists: 1 }); craft(s, c, [3], { apps: 99, goals: 99, assists: 99 }, 'OTHER');
    const cb = K.careerOf(s, b.id)!; cb.rows.push({ season: null, club: null, clubName: null, comp: 'prior', apps: 500, starts: 500, minutes: null, goals: 300, assists: 100, yellow: 0, red: 0, ratingSum: 0, cleanSheets: 0 });
    const r = Lg.records(s); expect(r.apps[0]).toMatchObject({ id: a.id, value: 60 }); expect(r.apps[1]).toMatchObject({ id: b.id, value: 38 }); expect(r.apps.map((x) => x.value)).toEqual([60, 38]); expect(r.goals[0]).toMatchObject({ id: b.id, value: 25 }); expect(r.seasonGoals[0]).toMatchObject({ id: b.id, value: 25, season: 1 }); expect(r.seasonGoals[1]).toMatchObject({ id: a.id, value: 12 });
    expect(r.goals.some((x) => x.id === c.id)).toBe(false); expect(r.assists[0]).toMatchObject({ id: a.id, value: 8 });
  });
  it('ZORUNLU: emekli efsanenin geçmişi korunur; jübile resmi maç sayılmaz (fikstür, tablo, geçmiş, istatistik, kariyer değişmez); gelir sınırlı ve bir kez', () => {
    const s = mkSave('M-TR-1'); s.season = 15; const hero = s.players.filter((p) => s.lineupIds.includes(p.id))[0]; craft(s, hero, [11, 12, 13, 14], { apps: 25, goals: 6, assists: 2 }); hero.age = 36; hero.contract.seasonsLeft = 1; const id = hero.id;
    playRounds(s, G.totalRounds(s), POL); const sum = G.endSeason(s); expect(Lg.isLegend(s, id)).toBe(true); expect(Lg.canPlan(s, id)).toEqual({ ok: false, err: 'not_retired' });
    const before = K.totals(s, id).all; G.startNextSeason(s, sum); expect(s.players.some((p) => p.id === id)).toBe(false); expect(K.careerOf(s, id)!.end).toMatchObject({ kind: 'retired', age: 36 }); expect(K.totals(s, id).all).toEqual(before); expect(Lg.hallOfFame(s).find((h) => h.id === id)!.retired).toBe(true);
    playRounds(s, 3, POL); expect(Lg.canPlan(s, id)).toEqual({ ok: true }); const stranger = s.players[0].id; expect(Lg.canPlan(s, stranger)).toEqual({ ok: false, err: 'not_legend' });
    const rounds = G.totalRounds(s); const r = Lg.plan(s, id); expect(r.ok).toBe(true); const day = (r as any).day; expect(day).toBeGreaterThanOrEqual(Cal.calRead(s).day + Lg.PLAN_LEAD_DAYS); for (let k = 1; k <= rounds; k++) { expect(day).not.toBe(S.matchDay(k)); expect(day).not.toBe(S.matchDay(k) + 3); }
    expect(Lg.canPlan(s, id)).toEqual({ ok: false, err: 'pending' }); expect(Lg.plan(s, id).ok).toBe(false); const evs = Cal.eventsOn(s, day, (x) => x, 'tr').filter((e) => e.ref === `legend:${id}`); expect(evs.length).toBe(1);
    const snap = () => JSON.stringify({ f: s.fixtures, t: s.table, h: s.history, st: s.players.map((p) => p.stats), c: K.totals(s, id), cc: Object.values((s as any).pcareer).map((c: any) => c.rows) }); const snapA = snap(); const gate = Lg.estimate(s); const m0 = s.money;
    Lg.settleDue(s); expect(Lg.lof(s).tributes[0].done).toBeUndefined(); (Cal.calOf(s) as any).day = day; Lg.settleDue(s); const t = Lg.lof(s).tributes[0]; expect(t.done).toBeTruthy(); expect(t.official).toBe(false); expect(t.done!.income).toBe(Math.round(t.done!.gate * Lg.TESTIMONIAL_RATE)); expect(t.done!.income).toBeLessThanOrEqual(t.done!.gate / 2 + 1); expect(s.money - m0).toBe(t.done!.income); expect(gate).toBeGreaterThan(0);
    expect(snap()).toBe(snapA); Lg.settleDue(s); expect(s.money - m0).toBe(t.done!.income); expect(Lg.canPlan(s, id)).toEqual({ ok: false, err: 'already' });
  });
});
