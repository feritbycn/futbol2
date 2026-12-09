import { describe, it, expect } from 'vitest';
import { stadiumCapacityAt, stadiumUpgradeCost, extEfficiency, extLevel, STADIUM_STAGES, stadiumRunCosts, newEco } from '@fi/shared';
import * as G from '../web-app/src/game/state';
import * as C from '../web-app/src/game/club';
import { mkSave } from './simlib';

describe('sınırsız stadyum geliştirme', () => {
  it('seviye 100/500/1000/100000: kapasite artar ama tavanı aşmaz, maliyet sonlu ve artan, taşma/negatif yok', () => {
    const top = STADIUM_STAGES.length - 1; let prevCap = 0, prevCost = 0;
    for (const L of [0, 1, 10, 100, 500, 1000, 100000]) {
      const st = top + L, cap = stadiumCapacityAt(st), cost = stadiumUpgradeCost(st);
      expect(Number.isFinite(cap) && cap >= prevCap && cap <= 250000).toBe(true); expect(Number.isSafeInteger(cost) && cost > prevCost).toBe(true); prevCap = cap; prevCost = cost;
    }
    expect(stadiumCapacityAt(top + 1) - stadiumCapacityAt(top)).toBeGreaterThan(stadiumCapacityAt(top + 1001) - stadiumCapacityAt(top + 1000)); // azalan getiri
    expect(stadiumCapacityAt(top + 1000)).toBeGreaterThan(240000); expect(extEfficiency(top + 100000)).toBeGreaterThan(0.59); expect(extEfficiency(top)).toBe(1);
    expect(stadiumCapacityAt(NaN)).toBe(STADIUM_STAGES[0]); expect(stadiumCapacityAt(-5)).toBe(STADIUM_STAGES[0]); expect(extLevel(top + 7)).toBe(7);
  });
  it('oyunda: en üst aşamadan sonra da geliştirme düğmesi çalışır, para düşer, kapasite ve verimlilik artar; XP yalnızca ilk 9 aşamada', () => {
    const s = mkSave('M-TR-4'); s.stadiumStage = STADIUM_STAGES.length - 1; s.money = 50_000_000; const xp0 = s.xp, lv0 = s.managerLevel, m0 = s.money, c0 = stadiumCapacityAt(s.stadiumStage), cost = G.stadiumUpgradeCostOf(s);
    expect(G.upgradeStadium(s).ok).toBe(true); expect(s.money).toBe(m0 - cost); expect(stadiumCapacityAt(s.stadiumStage)).toBeGreaterThan(c0); expect(s.xp + s.managerLevel * 1e6).toBe(xp0 + lv0 * 1e6);
    for (let i = 0; i < 300; i++) { s.money = 1e12; expect(G.upgradeStadium(s).ok).toBe(true); }
    expect(s.stadiumStage).toBe(STADIUM_STAGES.length - 1 + 301); const e = C.ensureEco(s); const run = stadiumRunCosts(e, s.stadiumStage, 1, true).total; expect(run).toBeGreaterThan(0); expect(Number.isFinite(run)).toBe(true);
    s.money = 10; expect(G.upgradeStadium(s).ok).toBe(false);
    void newEco;
  });
});
