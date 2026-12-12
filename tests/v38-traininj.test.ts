import { describe, it, expect } from 'vitest';
import { TRAIN_INJ_RATE, trainInjuryRoll } from '../web-app/src/game/train';
describe('V3.8 antrenman sakatlığı nadirliği', () => {
  it('oranlar 0.10/0.25/0.50 %', () => { expect(TRAIN_INJ_RATE).toEqual({ light: 0.001, normal: 0.0025, intense: 0.005 }); });
  it('100.000 seans simülasyonu: gözlenen oran tolerans içinde; deterministik', () => {
    for (const [k, r] of Object.entries(TRAIN_INJ_RATE)) { let n = 0; for (let i = 0; i < 100000; i++) if (trainInjuryRoll('j' + i, 'p' + (i % 40), k)) n++; const o = n / 100000; expect(Math.abs(o - r)).toBeLessThan(r * 0.35); expect(trainInjuryRoll('j1', 'p1', k)).toBe(trainInjuryRoll('j1', 'p1', k)); }
  });
});
