import { seedMarketCard } from './verifiedMarketFixture';
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import * as S from '@fi/shared';
import { GlobalMarket } from '../server/src/gmarket';
import { MemoryStore } from '../server/src/store';
const rngp = (ovr: number, i = 0) => S.generatePlayer(S.createRng('t' + i), { gender: 'M', ovr, index: i } as any) as any;
const snapOf = (p: any) => ({ name: p.name, ovr: p.ovr, age: p.age, potential: p.potential, seasonsLeft: p.contract.seasonsLeft, position: p.position, nationality: p.nationality, gender: p.gender, stars: p.stars });
describe('V4.3.84 admin: kullanıcının ilanları kart incelemesi', () => {
  it('adminListings: yalnız o kullanıcının ilanları, sayısal ID ile de; durum/fiyat/teklif alanları', async () => {
    let t = 1_700_000_040_000; const g = new GlobalMarket(new MemoryStore() as any, () => t, () => 0.5); g.strictCards = true; const a = rngp(70, 1), b = rngp(72, 2), c = rngp(74, 3); await seedMarketCard(g,'s1',a); await seedMarketCard(g,'s1',b); await seedMarketCard(g,'s2',c);
    await g.list('s1', { assetId: a.id, source: 'paid_pack', snap: snapOf(a), price: 100_000, card: a, kind: 'auction', hours: 24, buyNow: 300_000 } as any); await g.list('s1', { assetId: b.id, source: 'paid_pack', snap: snapOf(b), price: 50_000, card: b, kind: 'fixed', hours: 24 } as any); await g.list('s2', { assetId: c.id, source: 'paid_pack', snap: snapOf(c), price: 60_000, card: c, kind: 'fixed', hours: 24 } as any);
    const r: any = await g.adminListings('s1'); expect(r.total).toBe(2); expect(r.items.every((x: any) => x.snap.name)).toBe(true); expect(r.items.find((x: any) => x.kind === 'auction').buyNow).toBe(300_000); expect(r.items.find((x: any) => x.kind === 'auction').startPrice).toBe(100_000);
    expect(((await g.adminListings('nobody')) as any).total).toBe(0); expect(((await g.adminListings(('s1') as any)) as any).items.length).toBe(2);
  });
  it('admin paneli ve rota', () => { const h = readFileSync('admin-panel/index.html', 'utf8'); expect(h).toContain('Kullanıcının ilanları (kart incelemesi)'); expect(h).toContain('/admin/gm/user-listings'); expect(h).not.toMatch(/<textarea/); expect(readFileSync('server/src/app.ts', 'utf8')).toContain("'/admin/gm/user-listings'"); });
});
