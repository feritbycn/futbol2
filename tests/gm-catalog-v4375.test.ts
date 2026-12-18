import { describe, it, expect } from 'vitest';
import { GlobalMarket, SYS_POS_MIN, SYS_TOP_FIXED, SYS_TOP_AUCTION } from '../server/src/gmarket';
import { MemoryStore } from '../server/src/store';
function mk() { let t = 1_700_000_040_000; const g = new GlobalMarket(new MemoryStore() as any, () => t, () => 0.5); g.strictCards = true; return { g, adv: (ms: number) => { t += ms; } }; }
const all = async (g: GlobalMarket, tab: string) => { const out: any[] = []; for (let p = 0; p < 12; p++) { const r: any = await g.browse('zz1', { tab, size: 50, page: p } as any); if (!r.items?.length) break; out.push(...r.items); if (r.items.length < 50) break; } return out; };
describe('V4.3.75 pazar kataloğu geniş', () => {
  it('varsayılan ayarla çok sayıda ilan; Satılık ve Açık Artırmada 90+ çeşitli; her mevkide yeterli oyuncu', async () => {
    const { g, adv } = mk(); g.systemListings = true; adv(310_000); await g.browse('zz1', { tab: 'sale', size: 5 } as any); adv(310_000); await g.browse('zz1', { tab: 'sale', size: 5 } as any);
    const sale = await all(g, 'sale'), auc = await all(g, 'auction');
    expect(sale.length + auc.length).toBeGreaterThanOrEqual(150); expect(auc.length).toBeGreaterThanOrEqual(40);
    const top = (a: any[]) => new Set(a.filter((x) => x.snap?.ovr >= 90 || x.ovr >= 90).map((x) => x.snap?.name || x.name)).size;
    expect(top(sale)).toBeGreaterThanOrEqual(SYS_TOP_FIXED - 2); expect(top(auc)).toBeGreaterThanOrEqual(SYS_TOP_AUCTION - 2);
    const pos = (x: any) => x.snap?.position || x.position; for (const p of ['GK', 'CB', 'LB', 'RB', 'CDM', 'CM', 'CAM', 'LM', 'RM', 'LW', 'RW', 'ST', 'CF']) expect(new Set([...sale, ...auc].filter((x) => pos(x) === p).map((x) => x.snap?.name || x.name)).size, p).toBeGreaterThanOrEqual(SYS_POS_MIN);
  });
});
