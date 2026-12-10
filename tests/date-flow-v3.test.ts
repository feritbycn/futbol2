import { describe, it, expect } from 'vitest';
import { CT } from '../web-app/src/game/careerTime';
import * as G from '../web-app/src/game/state';
import { LIVE } from '../web-app/src/game/live';
import { calOf } from '../web-app/src/game/calendar';
import * as S from '@fi/shared';
import { mkSave } from './simlib';

describe('tarih akışı: canlı maç/uzun ekran sonrası hız kalıcı yavaşlamaz', () => {
  it('canlı maç sürerken birikmez; maç bittikten sonra görünür hızla (10 dk = 1 oyun günü) akar', () => {
    const s = mkSave('M-TR-4'); s.seasonStarted = true; const t0 = 1_800_000_000_000; G.autoCalendarTick(s, t0, 8, false); const d0 = calOf(s).day;
    LIVE.id = 'x'; for (let k = 1; k <= 20; k++) G.autoCalendarTick(s, t0 + k * 30_000, 8, false); LIVE.id = undefined; expect(calOf(s).day).toBe(d0); // 10 dk canlı maç: gün atlamaz
    const t1 = t0 + 20 * 30_000; const dayMs = CT.dayOpenMin * 60_000; G.autoCalendarTick(s, t1 + 10_000, 8, false); const d1 = calOf(s).day; for (let k = 1; k <= 60; k++) G.autoCalendarTick(s, t1 + 10_000 + k * 30_000, 8, false);
    expect(calOf(s).day - d1).toBeGreaterThanOrEqual(Math.min(S.matchDay(1) - d1, Math.floor(1_800_000 / dayMs) - 1)); // 30 dakikada ~3 gün (10 dk = 1 oyun günü)
  });
});
