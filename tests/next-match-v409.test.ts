import { describe, it, expect } from 'vitest';
import * as G from '../web-app/src/game/state';
import * as Cups from '../web-app/src/game/cups';
import { nextMatchInfo } from '../web-app/src/game/nextMatch';
import { buildWidgetData } from '../web-app/src/game/widget';
import { nextUserMatch } from '../web-app/src/game/fixtureHub';
const mk = () => G.newSave({ lang: 'tr', username: 'T', guest: true, club: { name: 'Yeni FK', short: 'YFK', country: 'TR', leagueId: 'M-TR-1', gender: 'male', colors: ['#123456', '#ffcc00'], emblem: { shape: 1, icon: 1, pattern: 1 }, stadiumName: 'A', slogan: 'x' } } as any);
describe('Aşama 60: tek ortak sıradaki maç', () => {
  it('lig maçı sırada → servis, widget ve ortak kaynak aynı maçı gösterir', () => {
    const s = mk(); const n = nextMatchInfo(s)!; const u = nextUserMatch(s)!; expect(n.fixtureId).toBe(u.fixtureId); const w = buildWidgetData(s); expect(w.fixtureId).toBe(n.fixtureId); expect(w.round).toBe(n.round);
  });
  it('kupa maçı ligden önce gelirse (Ulusal Kupa/Şampiyonlar Arenası) widget da kupa maçını gösterir; hazırlık maçı sayılmaz', () => {
    const s = mk(); const ed: any = Cups.cupsOf(s).eds[0]; if (!ed) return; const lf = nextUserMatch(s)!; const cf: any = { id: 'CUPX1', home: G.MY_ID, away: s.fixtures.find((f) => f.home !== G.MY_ID && f.away !== G.MY_ID)!.home, round: 1, day: Math.max(1, lf.day - 3), stage: 'QF', played: false }; ed.fixtures.push(cf);
    const n = nextMatchInfo(s)!; expect(n.fixtureId).toBe('CUPX1'); expect(n.comp).toBe('cup'); const w = buildWidgetData(s); expect(w.fixtureId).toBe('CUPX1'); expect(w.comp).toMatch(/QF/); expect(w.round).toBe(0); expect(nextUserMatch(s)!.fixtureId).toBe('CUPX1');
    cf.played = true; expect(nextMatchInfo(s)!.fixtureId).toBe(lf.fixtureId);
  });
  it('kayıt yoksa null', () => { expect(nextMatchInfo(null)).toBeNull(); });
});
