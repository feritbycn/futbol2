import { describe, it, expect } from 'vitest';
import * as G from '../web-app/src/game/state';
import { mkSave } from './simlib';

describe('toplu antrenman', () => {
  it('toplam ücret = oyuncu sayısı × birim ücret ve gerçekten düşer', () => {
    const s = mkSave('M-TR-4'); s.money = 50_000_000; const id = 'shooting' as any;
    const tid = (['shooting', 'passing', 'physical'] as any[]).find((x) => { try { return G.squadTrainTargets(s, x).length > 0; } catch { return false; } }) || id;
    const n = G.squadTrainTargets(s, tid).length, cost = G.squadTrainCost(s, tid); expect(n).toBeGreaterThan(5); expect(cost).toBeGreaterThan(0);
    const m0 = s.money; const r = G.trainSquad(s, tid); expect(r.ok).toBe(true); expect(r.n).toBe(n); expect(m0 - s.money).toBe(cost); expect(r.paid).toBe(cost);
  });
  it('yetersiz altında hiçbir şey düşmez', () => { const s = mkSave('M-TR-4'); s.money = 1; const m = s.money; const r = G.trainSquad(s, 'shooting' as any); expect(r.ok).toBe(false); expect(s.money).toBe(m); });
});
describe('sezon başlatma ve otomatik maç', () => {
  it('yeni kayıtta sezon başlamamış; otomatik maç oynanmaz', () => {
    const s = mkSave('M-TR-4'); s.seasonStarted = false; expect(G.autoPlayDue(s, Date.now() + 99 * 3600_000)).toBe(0); expect(s.round).toBe(1);
  });
  it('başlayınca zamanı gelen maçlar oynanır (telafi en çok 8), erken çağrı oynatmaz', () => {
    const s = mkSave('M-TR-4'); s.seasonStarted = true; const t0 = 1_800_000_000_000; s.nextMatchAt = t0 + G.MATCH_INTERVAL_MS;
    expect(G.autoPlayDue(s, t0)).toBe(0); expect(s.round).toBe(1);
    const n = G.autoPlayDue(s, t0 + 2.5 * G.MATCH_INTERVAL_MS); expect(n).toBe(2); expect(s.round).toBe(3);
    expect(s.history.length).toBeGreaterThanOrEqual(2);
  });
});
