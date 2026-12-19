import { seedMarketCard } from './verifiedMarketFixture';
import { describe, it, expect } from 'vitest';
import * as S from '@fi/shared';
import { GlobalMarket } from '../server/src/gmarket';
import { MemoryStore } from '../server/src/store';
const rngp = (ovr: number, i = 0) => S.generatePlayer(S.createRng('t' + i), { gender: 'M', ovr, index: i } as any) as any;
const snapOf = (p: any) => ({ name: p.name, ovr: p.ovr, age: p.age, potential: p.potential, seasonsLeft: p.contract.seasonsLeft, position: p.position, nationality: p.nationality, gender: p.gender, stars: p.stars });
describe('V4.3.87 Hemen Sat değeri: yalnız benzer oyuncuların satışları etkiler', () => {
  it('aynı mevkideki 90+ yüksek fiyatlı satışlar 79 GEN oyuncunun Hemen Sat değerini şişirmez; benzer satışlar etkiler', async () => {
    const st: any = new MemoryStore(); let t = 1_700_000_040_000; const g = new GlobalMarket(st, () => t, () => 0.5); g.strictCards = true; const p = rngp(79, 3); await seedMarketCard(g,'s1',p);
    const before: any = await g.instantQuote('s1', { assetId: p.id, source: 'paid_pack', snap: snapOf(p) as any, card: p }); expect(before.ok).toBe(true);
    for (let i = 0; i < 8; i++) await st.kvPut(`gm:hist:${t - i * 1000}:x${i}`, { pos: p.position, ovr: 92 + (i % 3), age: 25, price: 20_000_000 + i * 1_000_000, at: t - i * 1000, flagged: false });
    const after: any = await g.instantQuote('s1', { assetId: p.id, source: 'paid_pack', snap: snapOf(p) as any, card: p }); expect(after.value).toBe(before.value); expect(after.value).toBeLessThanOrEqual(Math.floor(after.ref * 0.6) + 1);
    for (let i = 0; i < 8; i++) await st.kvPut(`gm:hist:${t - i * 2000}:y${i}`, { pos: p.position, ovr: 79, age: p.age, price: before.ref * 2, at: t - i * 2000, flagged: false });
    t += 31 * 60_000; /* değer analizi 30 dk önbelleklenir */
    for (let i = 0; i < 8; i++) await st.kvPut(`gm:hist:${t - i * 3000}:z${i}`, { pos: p.position, ovr: 79, age: p.age, price: before.ref * 2, at: t - i * 3000, flagged: false });
    const sim: any = await g.instantQuote('s1', { assetId: p.id, source: 'paid_pack', snap: snapOf(p) as any, card: p }); expect(sim.value).toBeGreaterThan(before.value);
  });
});
