import { describe, it, expect } from 'vitest';
import * as S from '@fi/shared';
import { GlobalMarket } from '../server/src/gmarket';
import { MemoryStore } from '../server/src/store';
describe('V4.3.47 Aşama 1: dönem yok + seviye 5 kilidi', () => {
  it('online/klan/kariyer dönemi her zaman açık, geri sayım ve kapanış yok', () => {
    for (const t of [0, 1.7e12, 1.76e12 + 3 * 86400_000 + 1]) { const w = S.weeklyStatus('online', t); expect(w.open).toBe(true); expect(w.closeAt).toBeNull(); expect(w.lastDay).toBe(false); expect(S.weeklyStatus('clan', t).open).toBe(true); }
    for (const d of [0, 60, 150, 299]) { expect(S.careerStatus(1, d).open).toBe(true); expect(S.windowOpen(d)).toBe(true); }
  });
  it('seviye 1-4 pazara giremez (gezinme + ilan + satın alma sunucuda reddedilir), seviye 5 otomatik açılır', async () => {
    const store = new MemoryStore(); let lv = 4; const gm = new GlobalMarket(store as any, () => 1_000_000_000, () => 0.5); gm.levelOf = async () => lv;
    const b: any = await gm.browse('u1', {}); expect(b.locked).toBe(true); expect(b.minLevel).toBe(5);
    expect((await gm.list('u1', { assetId: 'a', source: 'paid_pack', snap: { name: 'A', position: 'ST', ovr: 70, age: 20, potential: 80, nationality: 'TR', gender: 'M' } as any, price: 10000, card: {} })).err).toBe('level_locked');
    expect((await gm.buy('u1', 'x')).err).toBe('level_locked');
    lv = 5; const b2: any = await gm.browse('u1', {}); expect(b2.locked).toBeUndefined();
    expect((await gm.cfg()).minLevel).toBe(5);
  });
});
