import { describe, it, expect, vi } from 'vitest';
import * as AB from '../web-app/src/game/autoBanner';
const r = (key: string, sc: [number, number]) => ({ key, season: 1, round: 1, home: { id: 'ME', name: 'A', short: 'AAA' }, away: { id: 'X', name: 'B', short: 'BBB' }, score: sc });
describe('otomatik maç sonu şeridi', () => {
  it('yalnız sonuç gösterir; yeni sonuç eskisinin yerine geçer ve eski zamanlayıcı yenisini kapatmaz', () => {
    vi.useFakeTimers(); AB.showFinal(r('a', [2, 1]), 1000); expect(AB.get()).toMatchObject({ key: 'a', sc: [2, 1] }); vi.advanceTimersByTime(700); AB.showFinal(r('b', [0, 0]), 1000); vi.advanceTimersByTime(500); expect(AB.get()!.key).toBe('b'); vi.advanceTimersByTime(600); expect(AB.get()).toBeNull(); vi.useRealTimers();
  });
});
