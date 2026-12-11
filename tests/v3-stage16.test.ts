import { describe, it, expect } from 'vitest';
import * as G from '../web-app/src/game/state';
import { teamProfile, compRate, pctText, pct, compareProfiles } from '../web-app/src/game/achProfile';
const mk = (u: string) => G.newSave({ lang: 'tr', username: u, guest: false, club: { name: 'T', short: 'TFK', country: 'TR', leagueId: 'M-TR-1', gender: 'M', colors: ['#111111', '#ffffff'], emblem: { shape: 0, icon: 0, pattern: 0 }, stadiumName: 'A', slogan: '' } } as any) as G.Save;
describe('V3 Aşama 16: başarı profili', () => {
  it('oranlar arşivden hesaplanır (hardcode değil): 18 lig sezonu 10 şampiyon %55,6; 12 champions 5 kupa %41,7', () => {
    const s = mk('a16'); const ach: any[] = []; for (let i = 1; i <= 18; i++) ach.push({ id: `a${i}`, season: i, kind: i <= 10 ? 'champion' : 'mid', rank: i <= 10 ? 1 : 8, clubName: 'T', leagueName: { tr: 'x', en: 'x' }, prize: 0, prizeType: 'x' });
    (s as any).achv = ach; const arch: any[] = []; for (let i = 1; i <= 10; i++) arch.push({ id: `league:${i}`, cup: 'league', season: i, place: 'champion', day: 0, tier: i <= 6 ? 1 : 2 });
    for (let i = 1; i <= 12; i++) arch.push({ id: `ucl${i}`, cup: 'champions', season: i, place: i <= 5 ? 'champion' : i <= 8 ? 'final' : 'group', tier: 1 }); (s as any).cups = { rights: [], eds: [], archive: arch };
    const p = teamProfile(s); expect(p.participations.league).toBe(18); expect(p.participations.champions).toBe(12); expect(compRate(p, 'league')).toBe(55.6); expect(compRate(p, 'champions')).toBe(41.7); expect(pctText(55.6)).toBe('%55,6');
    expect(p.leagueTitlesByTier).toEqual([{ tier: 1, n: 6 }, { tier: 2, n: 4 }]); expect(p.records.longestTitleStreak).toBe(10); expect(p.records.finalsPlayed).toBe(8); expect(p.rates.finalWin).toBe(62.5);
  });
  it('iki takım farklı; hiç katılmayan: Henüz yok (sıfır payda), tahmin yok; eksik seviye kayıt eksik', () => {
    const a = mk('x1'), b = mk('x2'); (b as any).cups = { rights: [], eds: [], archive: [{ id: 'l', cup: 'league', season: 1, place: 'champion', day: 0 }, { id: 'n', cup: 'national', season: 1, place: 'champion', day: 0 }] };
    const pa = teamProfile(a), pb = teamProfile(b); expect(pa.trophyTotal).toBe(0); expect(compRate(pa, 'world')).toBeNull(); expect(pctText(compRate(pa, 'world'))).toBe('Henüz yok'); expect(pb.trophyTotal).toBe(2); expect(pb.leagueTitlesByTier[0].tier).toBeNull();
    expect(compareProfiles(pa, pb).find((r) => r.comp === 'national')).toMatchObject({ a: 0, b: 1 }); expect(pct(0, 0)).toBeNull();
  });
  it('public profile gizli alan içermez', () => { const j = JSON.stringify(teamProfile(mk('s16'))); for (const bad of ['money', 'risk', 'device', '"ip"', 'message', 'balance']) expect(j.toLowerCase()).not.toContain(bad); });
});
