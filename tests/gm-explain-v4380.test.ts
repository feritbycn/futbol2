import { seedMarketCard } from './verifiedMarketFixture';
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import * as S from '@fi/shared';
import { GlobalMarket } from '../server/src/gmarket';
import { MemoryStore } from '../server/src/store';
const rngp = (ovr: number, i = 0) => S.generatePlayer(S.createRng('t' + i), { gender: 'M', ovr, index: i } as any) as any;
const snapOf = (p: any) => ({ name: p.name, ovr: p.ovr, age: p.age, potential: p.potential, seasonsLeft: p.contract.seasonsLeft, position: p.position, nationality: p.nationality, gender: p.gender, stars: p.stars });
describe('V4.3.80 görünürlük teşhisi (admin)', () => {
  it('aynı havuz / bağlı hesap / görünür durumları doğru açıklanır', async () => {
    let t = 1_700_000_040_000; const g = new GlobalMarket(new MemoryStore() as any, () => t, () => 0.5); g.strictCards = true; const p = rngp(75, 5); await seedMarketCard(g,'s1',p);
    expect(((await g.list('s1', { assetId: p.id, source: 'paid_pack', snap: snapOf(p), price: 100_000, card: p, kind: 'auction', hours: 24 } as any)) as any).ok).toBe(true);
    const ex0: any = await g.explain('x1', p.name); expect(ex0.matches[0].reasons.join()).toContain('status=waiting'); t += 310_000;
    const same = (() => { for (let i = 0; i < 500; i++) { const u = `v${i}`; if (S.poolFor(u) === S.poolFor('s1')) return u; } return ''; })(); const diff = (() => { for (let i = 0; i < 500; i++) { const u = `w${i}`; if (S.poolFor(u) !== S.poolFor('s1')) return u; } return ''; })();
    expect(((await g.explain(same, p.name)) as any).matches[0].reasons.join()).toContain('same_pool'); const ok: any = await g.explain(diff, p.name); expect(ok.matches[0].reasons).toEqual([]);
    g.blockedWhy = async () => 'same_device'; const bl: any = await g.explain(diff, p.name); expect(bl.matches[0].visible).toBe(false); expect(bl.matches[0].reasons).toContain('same_device');
    expect(((await g.explain(diff, 'zzzz-yok')) as any).matches.length).toBe(0);
  });
  it('admin paneli ve rota', () => { expect(readFileSync('admin-panel/index.html', 'utf8')).toContain('Görünürlük teşhisi'); expect(readFileSync('server/src/app.ts', 'utf8')).toContain("'/admin/gm/why'"); expect(readFileSync('admin-panel/index.html', 'utf8')).not.toMatch(/<textarea/); });
});
