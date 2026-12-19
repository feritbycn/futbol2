import { seedMarketCard } from './verifiedMarketFixture';
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import * as S from '@fi/shared';
import { GlobalMarket } from '../server/src/gmarket';
import { MemoryStore } from '../server/src/store';
const rngp = (ovr: number, i = 0) => S.generatePlayer(S.createRng('t' + i), { gender: 'M', ovr, index: i } as any) as any;
const snapOf = (p: any) => ({ name: p.name, ovr: p.ovr, age: p.age, potential: p.potential, seasonsLeft: p.contract.seasonsLeft, position: p.position, nationality: p.nationality, gender: p.gender, stars: p.stars });
const others = () => { const out: string[] = []; for (let i = 0; i < 500 && out.length < 2; i++) { const u = `b${i}`; if (S.poolFor(u) !== S.poolFor('s1')) out.push(u); } return out; };
describe('V4.3.79 satıcı teklif ayrıntılarını görür', () => {
  it('mine(): teklif sayısı, farklı teklif veren, geçmiş (kimliksiz) ve asgari sonraki teklif', async () => {
    let t = 1_700_000_040_000; const g = new GlobalMarket(new MemoryStore() as any, () => t, () => 0.5); g.strictCards = true; const [b1, b2] = others(); const p = rngp(75, 5); await seedMarketCard(g,'s1',p);
    expect(((await g.list('s1', { assetId: p.id, source: 'paid_pack', snap: snapOf(p), price: 100_000, card: p, kind: 'auction', hours: 24 } as any)) as any).ok).toBe(true); t += 310_000;
    await g.earn(b1, 5_000_000, 'f1'); await g.earn(b2, 5_000_000, 'f2'); const id = (((await g.browse(b1, { tab: 'auction' })) as any).items[0] as any).id;
    expect((await g.bid(b1, id, 120_000)).ok).toBe(true); t += 1000; expect((await g.bid(b2, id, 130_000)).ok).toBe(true); t += 1000; expect((await g.bid(b1, id, 150_000)).ok).toBe(true);
    const m: any = ((await g.mine('s1')) as any)[0]; expect(m.bids).toBe(3); expect(m.bidders).toBe(2); expect(m.top.amount).toBe(150_000); expect(m.bidList.map((x: any) => x.amount)).toEqual([150_000, 130_000, 120_000]); expect(JSON.stringify(m.bidList)).not.toContain(b1); expect(m.minBid).toBeGreaterThan(150_000);
  });
  it('arayüz: İlanlarım kartında teklif ayrıntıları', () => { const s = readFileSync('web-app/src/screens/gmV2.tsx', 'utf8'); expect(s).toContain('Toplam teklif'); expect(s).toContain('Teklif geçmişi'); expect(s).toContain('Teklif veren'); });
});
