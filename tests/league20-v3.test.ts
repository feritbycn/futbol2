import { describe, it, expect } from 'vitest';
import { roundRobin, buildWorld, TEAMS_PER_LEAGUE } from '@fi/shared';
import * as G from '../web-app/src/game/state';
import { mkSave } from './simlib';

describe('20 takımlı lig ve iç/dış saha dengesi', () => {
  it('her ligde 20 takım; 38 hafta; her çift iki kez (bir iç, bir dış)', () => {
    expect(TEAMS_PER_LEAGUE).toBe(20); const w = buildWorld(); for (const l of w.leagues) { expect(l.teams).toBe(20); expect(w.clubs.filter((c) => c.leagueId === l.id).length).toBe(20); }
    const ids = Array.from({ length: 20 }, (_, i) => `t${i}`); const fx = roundRobin(ids); expect(fx.length).toBe(380); expect(Math.max(...fx.map((f) => f.round))).toBe(38);
    for (const a of ids) for (const b of ids) if (a < b) { const m = fx.filter((f) => (f.home === a && f.away === b) || (f.home === b && f.away === a)); expect(m.length).toBe(2); expect(m[0].home).not.toBe(m[1].home); }
    for (let r = 1; r <= 38; r++) expect(new Set(fx.filter((f) => f.round === r).flatMap((f) => [f.home, f.away])).size).toBe(20);
  });
  it('hiçbir takım 3 maç üst üste iç saha ya da deplasman oynamaz', () => {
    const ids = Array.from({ length: 20 }, (_, i) => `t${i}`); const fx = roundRobin(ids);
    for (const id of ids) { let run = 1, prev = ''; for (let r = 1; r <= 38; r++) { const f = fx.find((x) => x.round === r && (x.home === id || x.away === id))!; const c = f.home === id ? 'H' : 'A'; run = c === prev ? run + 1 : 1; prev = c; expect(run).toBeLessThanOrEqual(2); } }
  });
  it('kayıtlı kariyerde kulüp ligde 20 takım ve oyuncunun maçları üst üste 2 iç sahayı geçmez', () => {
    const s = mkSave('M-TR-4'); expect(s.clubsInLeague.length).toBe(20); const mine = s.fixtures.filter((f) => f.home === G.MY_ID || f.away === G.MY_ID).sort((a, b) => a.round - b.round); expect(mine.length).toBe(38);
    let run = 1; for (let i = 1; i < mine.length; i++) { run = (mine[i].home === G.MY_ID) === (mine[i - 1].home === G.MY_ID) ? run + 1 : 1; expect(run).toBeLessThanOrEqual(2); }
  });
});
