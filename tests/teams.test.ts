import { describe, it, expect } from 'vitest';
import { shortOf } from '@fi/shared';
import { newSave, world } from '../web-app/src/game/state';
import { ensureTeams, createTeam, switchTeam, canCreate, teamsOf, activeTeamId, NEW_TEAM, TEAM_FEE_DIAMONDS } from '../web-app/src/game/teams';
import { LIVE } from '../web-app/src/game/live';

const base = () => { const lg = world().leagues.find((l: any) => l.gender === 'M')!; return newSave({ lang: 'tr', username: 'Coklu1', guest: false, club: { name: 'Erkek FK', short: shortOf('Erkek FK'), country: lg.country, leagueId: lg.id, gender: 'M', colors: ['#111', '#fff'], emblem: { shape: 0, icon: 0, pattern: 0 }, stadiumName: 'E Arena', slogan: '' } as any }) as any; };
const opts = (g: 'M' | 'F', country: string) => ({ name: 'Kadın FK', country, gender: g, colors: ['#a00', '#fff'] as [string, string], emblem: { shape: 1, icon: 1, pattern: 1 } });
describe('9/64 takımlarım', () => {
  it('ikinci takım: 50 elmas, 150.000 TL, 22 oyuncu, 500 taraftar, prestij 10, memnuniyet 70, moral 75; ilk takıma dönünce bütçe ve futbolcular aynı; hesap alanları ortak', () => {
    const s = base(); s.money = 777_000; s.diamonds = 120; s.xp = 40; s.players[0].ovr = 77; const ids = s.players.map((p: any) => p.id).join(','); const n1 = s.players.length; const club1 = s.club.name; ensureTeams(s);
    const r = createTeam(s, opts('F', s.club.country)); expect(r.ok).toBe(true); expect(s.club.gender).toBe('F'); expect(s.club.name).toBe('Kadın FK'); expect(s.diamonds).toBe(120 - TEAM_FEE_DIAMONDS);
    expect(s.money).toBe(NEW_TEAM.money); expect(s.players.length).toBe(NEW_TEAM.players); expect(s.fans).toBe(NEW_TEAM.fans); expect(s.morale).toBe(NEW_TEAM.morale); expect(s.eco.sat).toBe(NEW_TEAM.sat); expect(s.eco.rep).toBe(NEW_TEAM.rep); expect(s.seasonStarted).toBe(false); expect(s.xp).toBe(40);
    s.money -= 50_000; // ikinci takımda harcama
    expect(teamsOf(s).map((t) => t.gender).sort()).toEqual(['F', 'M']); const t2 = activeTeamId(s);
    expect(switchTeam(s, 'T1')).toEqual({ ok: true }); expect(s.club.name).toBe(club1); expect(s.money).toBe(777_000); expect(s.players.length).toBe(n1); expect(s.players.map((p: any) => p.id).join(',')).toBe(ids); expect(s.players[0].ovr).toBe(77); expect(s.diamonds).toBe(70); expect(s.xp).toBe(40);
    expect(switchTeam(s, t2)).toEqual({ ok: true }); expect(s.money).toBe(NEW_TEAM.money - 50_000); expect(s.club.gender).toBe('F');
  });
  it('sınırlar: en fazla 2 takım, aynı cinsiyet ikinci kez olmaz, yetersiz elmas, canlı maçta değişim/kurma yok, ücret yalnızca bir kez', () => {
    const s = base(); s.diamonds = 10; expect(canCreate(s, 'F')).toEqual({ ok: false, err: 'need_diamonds' }); expect(createTeam(s, opts('F', s.club.country))).toEqual({ ok: false, err: 'need_diamonds' }); expect(s.diamonds).toBe(10); expect(teamsOf(s).length).toBe(1);
    s.diamonds = 100; expect(createTeam(s, opts('M', s.club.country))).toEqual({ ok: false, err: 'gender_taken' }); expect(createTeam(s, { ...opts('F', s.club.country), name: 'x' })).toEqual({ ok: false, err: 'invalid' });
    LIVE.id = 'm1'; expect(createTeam(s, opts('F', s.club.country))).toEqual({ ok: false, err: 'live_match' }); LIVE.id = '';
    expect(createTeam(s, opts('F', s.club.country)).ok).toBe(true); expect((s as any).teams.feePaid).toBe(true); expect(createTeam(s, opts('F', s.club.country))).toEqual({ ok: false, err: 'limit' });
    LIVE.id = 'm1'; expect(switchTeam(s, 'T1')).toEqual({ ok: false, err: 'live_match' }); LIVE.id = ''; expect(switchTeam(s, 'T9')).toEqual({ ok: false, err: 'unknown_team' }); expect(switchTeam(s, activeTeamId(s))).toEqual({ ok: false, err: 'already_active' });
    expect(s.diamonds).toBe(50); const p: any = base(); p.pendingClub = true; expect(createTeam(p, opts('F', 'TR'))).toEqual({ ok: false, err: 'pending' });
  });
  it('kayıt döngüsü: JSON serileştirme sonrası takımlar ve saklı takım verisi korunur', () => {
    const s = base(); s.diamonds = 100; createTeam(s, opts('F', s.club.country)); const copy = JSON.parse(JSON.stringify(s)); expect(switchTeam(copy, 'T1')).toEqual({ ok: true }); expect(copy.club.name).toBe('Erkek FK'); expect(copy.players.length).toBe(s.teams.stash.T1.players.length);
  });
});
