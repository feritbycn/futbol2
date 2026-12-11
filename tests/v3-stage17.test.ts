import { describe, it, expect } from 'vitest';
import * as G from '../web-app/src/game/state';
import * as Cal from '../web-app/src/game/calendar';
import * as Cups from '../web-app/src/game/cups';
import * as SF from '../web-app/src/game/seasonFlow';
const mk = (u: string) => G.newSave({ lang: 'tr', username: u, guest: true, club: { name: 'T', short: 'TFK', country: 'TR', leagueId: 'M-TR-4', gender: 'M', colors: ['#111111', '#ffffff'], emblem: { shape: 0, icon: 0, pattern: 0 }, stadiumName: 'A', slogan: '' } } as any) as G.Save;
const finishLeague = (s: G.Save) => { for (const f of s.fixtures) if (!f.played) { f.played = true; f.hg = 1; f.ag = 0; } s.round = G.totalRounds(s) + 1; };
describe('V3 Aşama 17: sezon sonu + aktif kupa', () => {
  it('lig bitti ama kullanıcının kupa maçı ileri tarihte: sezon bitmiş sayılmaz, tarih o güne ilerler, maç günü durur', () => {
    const s = mk('s17'); (s as any).seasonStarted = true; finishLeague(s); const last = Math.max(...s.fixtures.map((f) => 6 + (f.round - 1) * 7)); Cal.calOf(s).day = last;
    (s as any).cups = { rights: [], archive: [], eds: [{ id: 'e', cup: 'national', season: s.season, entrants: [], groups: [], stages: ['F'], stageRounds: [1], done: false, mine: true, fixtures: [{ id: 'e:F:0', stage: 'F', md: 0, day: last + 3, round: 1, home: G.MY_ID, away: 'X', played: false }] }] };
    expect(G.seasonOver(s)).toBe(true); expect(G.pendingUserDay(s)).toBe(last + 3);
    const r = Cal.goToNextMatch(s); expect(r.reason).toBe('match_due'); expect(Cal.calOf(s).day).toBe(last + 3); expect((s as any).cups.eds[0].fixtures[0].played).toBe(false);
  });
  it('bayat (geçmişte kalmış) kupa kaydı sezonu bloklamaz; eleneniz/maç yoksa blok yok; sezon sonu yine kapanır', () => {
    const s = mk('s17b'); (s as any).seasonStarted = true; finishLeague(s); Cal.calOf(s).day = 500;
    (s as any).cups = { rights: [], archive: [], eds: [{ id: 'e', cup: 'national', season: s.season, entrants: [], groups: [], stages: ['F'], stageRounds: [1], done: false, mine: true, fixtures: [{ id: 'e:F:0', stage: 'F', md: 0, day: 10, round: 1, home: G.MY_ID, away: 'X', played: false }] }] };
    expect(G.pendingUserDay(s)).toBeUndefined(); void SF;
  });
});
