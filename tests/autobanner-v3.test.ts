import { describe, it, expect, vi } from 'vitest';
import * as AB from '../web-app/src/game/autoBanner';
import { mkSave } from './simlib';

describe('otomatik maç skor şeridi', () => {
  it('goller dakika sırasıyla girer, sonunda BİTTİ ve final skor; yeni maç eski skoru siler', () => {
    vi.useFakeTimers(); const s = mkSave('M-TR-4'); s.history.unshift({ season: 1, round: 1, opp: s.clubsInLeague.find((i) => i !== 'ME')!, home: true, gf: 2, ga: 1, xp: 0, money: 0, motm: '', sc: [2, 1], ev: [{ m: 70, ty: 'goal', side: 'away', n: 'x' }, { m: 10, ty: 'goal', side: 'home', n: 'y' }, { m: 80, ty: 'goal', side: 'home', n: 'z' }] } as any);
    AB.play(s, { stepMs: 100, holdMs: 1000 }); expect(AB.get()).toMatchObject({ phase: 'live', sc: [0, 0] }); vi.advanceTimersByTime(100); expect(AB.get()!.sc).toEqual([1, 0]); vi.advanceTimersByTime(100); expect(AB.get()!.sc).toEqual([1, 1]); vi.advanceTimersByTime(100); expect(AB.get()!.sc).toEqual([2, 1]);
    vi.advanceTimersByTime(100); expect(AB.get()).toMatchObject({ phase: 'final', sc: [2, 1] });
    s.history.unshift({ season: 1, round: 2, opp: s.history[0].opp, home: false, gf: 0, ga: 0, xp: 0, money: 0, motm: '', sc: [0, 0], ev: [] } as any); AB.play(s, { stepMs: 100, holdMs: 1000 }); expect(AB.get()).toMatchObject({ phase: 'live', sc: [0, 0], round: 2 });
    vi.advanceTimersByTime(5000); expect(AB.get()).toBeNull(); vi.useRealTimers();
  });
  it('olay listesi skorla uyuşmazsa final skordan türetilir', () => { expect(AB.goalSteps([{ m: 5, ty: 'goal', side: 'home' }], [0, 2])).toEqual(['away', 'away']); });
});
