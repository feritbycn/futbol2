import { describe, it, expect } from 'vitest';
import * as G from '../web-app/src/game/state';
import * as Cal from '../web-app/src/game/calendar';
import { userMatches, nextUserMatch, filterMatches } from '../web-app/src/game/fixtureHub';
import * as Cups from '../web-app/src/game/cups';
const mk = () => { const s = G.newSave({ lang: 'tr', username: 'u11', guest: true, club: { name: 'Test FK', short: 'TFK', country: 'TR', leagueId: 'M-TR-4', gender: 'M', colors: ['#112233', '#ffffff'], emblem: { shape: 0, icon: 0, pattern: 0 }, stadiumName: 'S', slogan: 'x' } } as any); (s as any).seasonStarted = true; return s as G.Save; };
describe('V3 Aşama 11: birleşik fikstür', () => {
  it('lig + kupa tek tarih sıralı kuyruk; en yakın oynanmamış kullanıcı maçı seçilir', () => {
    const s = mk(); Cups.onSeasonStart(s); const all = userMatches(s); expect(all.some((m) => m.comp === 'league')).toBe(true);
    for (let i = 1; i < all.length; i++) expect(all[i].day).toBeGreaterThanOrEqual(all[i - 1].day);
    const nu = nextUserMatch(s)!; expect(nu.day).toBe(Math.min(...all.filter((m) => !m.played).map((m) => m.day)));
    expect(filterMatches(all, 'league').every((m) => m.comp === 'league')).toBe(true); expect(filterMatches(all, 'cups').every((m) => m.comp === 'cup')).toBe(true);
  });
  it('sentetik: 12 lig, 15 kupa, 19 lig, 22 kupa → sonraki 15', () => {
    const s = mk(); const c = (Cal.calOf(s) as any); c.day = 0;
    (s as any).cups = { rights: [], archive: [], eds: [{ id: 'e1', cup: 'champions', season: s.season, entrants: [], groups: [], stages: ['QF'], stageRounds: [1], done: false, mine: true, fixtures: [
      { id: 'c15', stage: 'QF', md: 1, day: 15, round: 1, home: G.MY_ID, away: s.fixtures.find((f) => f.home !== G.MY_ID && f.away !== G.MY_ID)!.home, played: false },
      { id: 'c22', stage: 'SF', md: 2, day: 22, round: 2, home: G.MY_ID, away: s.fixtures.find((f) => f.home !== G.MY_ID && f.away !== G.MY_ID)!.away, played: false }] }] };
    const mine = s.fixtures.filter((f) => f.home === G.MY_ID || f.away === G.MY_ID).sort((a, b) => a.round - b.round); mine.forEach((f) => { f.played = true; }); mine[0].played = false;
    expect(Cal.nextUserDay(s)).toBe(Math.min(15, 6)); // lig 1. tur günü 6
    mine[0].played = true; const nx = nextUserMatch(s)!; expect(nx.comp).toBe('cup'); expect(nx.fixtureId).toBe('c15');
  });
  it('tarih atlama kupa maç gününde durur ve kullanıcı kupa maçını otomatik geçmez', () => {
    const s = mk(); const c = Cal.calOf(s); c.day = 0;
    (s as any).cups = { rights: [], archive: [], eds: [{ id: 'e1', cup: 'national', season: s.season, entrants: [], groups: [], stages: ['QF'], stageRounds: [1], done: false, mine: true, fixtures: [{ id: 'c3', stage: 'QF', md: 1, day: 3, round: 1, home: G.MY_ID, away: 'X', played: false }] }] };
    const r = Cal.goToNextMatch(s); expect(r.reason).toBe('match_due'); expect(Cal.calOf(s).day).toBe(3);
    expect(((s as any).cups.eds[0].fixtures[0]).played).toBe(false);
    const again = Cal.advanceDay(s); expect(again.ok).toBe(false); expect(again.reason).toBe('match_due');
  });
});
import { SECTION_GROUPS, TAB_LABEL } from '../web-app/src/game/sectionTabs';
describe('V3/11 Maçlar 6 sekme', () => { it('Fikstür, Puan Durumu, Kupalar, Maç Geçmişi, Analiz, Kariyer Takvimi', () => { expect(SECTION_GROUPS['Maçlar'].map((r) => TAB_LABEL[r][0])).toEqual(['Fikstür', 'Puan Durumu', 'Kupalar', 'Maç Geçmişi', 'Analiz', 'Kariyer Takvimi']); }); });
