import { describe, it, expect } from 'vitest';
import { minuteText, groupGoals } from '../web-app/src/game/liveBubble';

describe('V4.0.4.1 kapsül metinleri', () => {
  it('dakika: uzatma 45+2′/90+5′, DA/MS, ertelendi/iptal/kesildi; kaynaktan dakika yoksa —', () => {
    expect(minuteText({ status: 'live', minute: 67, extra: null })).toBe('67′'); expect(minuteText({ status: 'live', minute: 45, extra: 2 })).toBe('45+2′'); expect(minuteText({ status: 'live', minute: 90, extra: 5 })).toBe('90+5′');
    expect(minuteText({ status: 'ht', minute: 45, extra: null })).toBe('DA'); expect(minuteText({ status: 'ft', minute: 90, extra: null })).toBe('MS'); expect(minuteText({ status: 'postponed', minute: null, extra: null })).toBe('Ertelendi'); expect(minuteText({ status: 'cancelled', minute: null, extra: null })).toBe('İptal'); expect(minuteText({ status: 'abandoned', minute: null, extra: null })).toBe('Kesildi');
    expect(minuteText({ status: 'live', minute: null, extra: null })).toBe('—');
  });
  it('gol listesi: oyuncu ID ile gruplanır (⚽×2 · 24′, 60′); iptal edilen gol toplamdan düşer; kendi kalesine gol karşı tarafa yazılır; aynı isimli farklı oyuncular ayrılır', () => {
    const g = [{ id: '1', side: 'home', minute: 24, kind: 'normal', cancelled: false, player: 'A', playerId: 'p1' }, { id: '2', side: 'home', minute: 60, kind: 'penalty', cancelled: false, player: 'A', playerId: 'p1' }, { id: '3', side: 'home', minute: 70, kind: 'normal', cancelled: true, player: 'A', playerId: 'p1' }, { id: '4', side: 'away', minute: 42, kind: 'normal', cancelled: false, player: 'B', playerId: 'p9' }, { id: '5', side: 'away', minute: 80, kind: 'own', cancelled: false, player: 'C', playerId: 'p7' }, { id: '6', side: 'home', minute: 10, kind: 'normal', cancelled: false, player: 'A', playerId: 'p2' }] as any;
    const h = groupGoals(g, 'home'); expect(h.find((x) => x.key === 'p1')).toMatchObject({ n: 2, minutes: ['24′', '60′'], pen: true }); expect(h.find((x) => x.key === 'p2')!.n).toBe(1); expect(h.find((x) => x.key === 'p7')).toMatchObject({ n: 1, own: true }); expect(groupGoals(g, 'away').map((x) => x.key)).toEqual(['p9']);
    expect(groupGoals([{ id: 'x', side: 'home', minute: 5, kind: 'normal', cancelled: false }] as any, 'home')[0].player).toBeUndefined(); // oyuncu adı yoksa uydurulmaz
  });
});
