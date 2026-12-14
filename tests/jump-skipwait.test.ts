import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import * as G from '../web-app/src/game/state';
import * as MD from '../web-app/src/game/matchday';
const mk = () => { const s = G.newSave({ lang: 'tr', username: 'md' + Math.random().toString(36).slice(2, 6), guest: true, club: { name: 'Yeni FK', short: 'YFK', country: 'TR', leagueId: 'M-TR-4', gender: 'M', colors: ['#123456', '#ffffff'] } } as any); (s as any).seasonStarted = true; return s; };
const T0 = 1_800_000_000_000, MIN = 60_000;
describe('Maç Tarihine Git hakkı kickoff beklemesini atlar', () => {
  it('skipWait: 60 dk beklemeyi atlar, maç hemen başlatılabilir; ikinci çağrı etkisiz', () => {
    const s = mk(); s.nextMatchAt = T0 + 60 * MIN; MD.tick(s, T0); expect(MD.gate(s, T0).ok).toBe(false);
    expect(MD.skipWait(s, T0 + 1000)).toBe(true); expect(MD.gate(s, T0 + 1000).ok).toBe(true); expect(MD.view(s, T0 + 1000).canStart).toBe(true); expect(MD.skipWait(s, T0 + 2000)).toBe(false);
  });
  it('günlüğe yansır: atlama ve engellenen erken başlatma Loglar\'a yazılır (dakikada bir)', () => {
    const s = mk(); s.nextMatchAt = T0 + 60 * MIN; MD.tick(s, T0); MD.logBlocked(s, 30 * MIN, T0); MD.logBlocked(s, 30 * MIN, T0 + 1000); const L = () => (s as any).nlog as any[];
    expect(L().filter((x) => x.key === 'match.blocked').length).toBe(1); MD.skipWait(s, T0 + 5000); expect(L().filter((x) => x.key === 'match.skip').length).toBe(1);
  });
  it('kaynak: jumpToMatch skipWait kullanır; maç gününde bekleme varken buton açık', () => {
    const c = readFileSync('web-app/src/screens/matchTimeCard.tsx', 'utf8'); expect(c).toContain('MD.skipWait(x)'); expect(c).toContain('MD.view(s).canStart');
  });
});
