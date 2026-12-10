import { describe, it, expect } from 'vitest';
import * as G from '../web-app/src/game/state';
import * as C from '../web-app/src/game/club';
import { simulateMatch } from '@fi/match-engine';
import { mkSave } from './simlib';

describe('güçlü takım yenilmemeli (denge)', () => {
  it('+30 özellikli kadro 22 haftada ≥14 galibiyet, ≤3 yenilgi; kondisyon çökmez', () => {
    const s = mkSave('M-TR-4'); for (const p of s.players) { for (const k of Object.keys(p.attrs)) (p.attrs as any)[k] = Math.min(99, (p.attrs as any)[k] + 30); p.ovr = Math.min(99, p.ovr + 30); }
    G.autoPick(s); let w = 0, l = 0;
    for (let r = 0; r < 22; r++) { const f = G.myFixture(s); if (!f) break; G.autoPick(s); C.beginMatch(s, f); const res = simulateMatch(G.matchConfig(s, f)); const home = f.home === G.MY_ID; const a = res.score[home ? 0 : 1], b = res.score[home ? 1 : 0]; if (a > b) w++; else if (a < b) l++; G.finishMyMatch(s, f, res); }
    expect(w).toBeGreaterThanOrEqual(14); expect(l).toBeLessThanOrEqual(3); expect(s.players.reduce((x, p) => x + p.fitness, 0) / s.players.length).toBeGreaterThan(60);
  }, 60_000);
});
