import { describe, it, expect } from 'vitest';
import * as G from '../web-app/src/game/state';
import * as P from '../web-app/src/game/prizes';
const mk = (lid: string) => G.newSave({ lang: 'tr', username: 'p96' + lid, guest: true, club: { name: 'T', short: 'TFK', country: 'TR', leagueId: lid, gender: lid[0], colors: ['#111111', '#ffffff'], emblem: { shape: 0, icon: 0, pattern: 0 }, stadiumName: 'A', slogan: '' } } as any) as G.Save;
describe('V4.3.96 lig ödülü', () => {
  it('1. sıra 100k-200k, son sıra tam 50k, sıra düştükçe azalır', () => {
    for (const id of ['M-TR-1', 'M-TR-2', 'M-TR-3', 'M-TR-4', 'F-TR-3']) { const s = mk(id); const n = G.leagueOf(id).teams; const f = P.leaguePrize(s, 1, n); expect(f).toBeGreaterThanOrEqual(100000); expect(f).toBeLessThanOrEqual(200000); expect(P.leaguePrize(s, n, n)).toBe(50000); for (let r = 2; r <= n; r++) expect(P.leaguePrize(s, r, n)).toBeLessThanOrEqual(P.leaguePrize(s, r - 1, n)); }
    expect(P.leaguePrize(mk('M-TR-1'), 1, 20)).toBe(200000);
  });
});
