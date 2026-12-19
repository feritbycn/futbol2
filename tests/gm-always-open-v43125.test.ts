import { seedMarketCard } from './verifiedMarketFixture';
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import * as S from '@fi/shared';
import { GlobalMarket } from '../server/src/gmarket';
import { MemoryStore } from '../server/src/store';
const rd = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const rngp = (ovr: number, i = 0) => S.generatePlayer(S.createRng('t' + i), { gender: 'M', ovr, index: i } as any) as any;
const snapOf = (p: any) => ({ name: p.name, ovr: p.ovr, age: p.age, potential: p.potential, seasonsLeft: p.contract.seasonsLeft, position: p.position, nationality: p.nationality, gender: p.gender, stars: p.stars });
const buyer = () => { for (let i = 0; i < 500; i++) { const u = `b${i}`; if (S.poolFor(u) !== S.poolFor('s1')) return u; } return 'b0'; };
describe('V4.3.125 Global Pazar 7/24 açık', () => {
  it('yıl boyunca her ay (eski kapalı dönemler dahil) ilan verme ve satın alma çalışır; pencere kaynağı yok', async () => {
    for (let m = 0; m < 12; m++) {
      let t = Date.UTC(2026, m, 15, 3, 0, 0); const g = new GlobalMarket(new MemoryStore() as any, () => t, () => 0.5); g.strictCards = true; const b = buyer(); const p = rngp(70, m); await seedMarketCard(g,'s1',p);
      const lr: any = await g.list('s1', { assetId: p.id, source: 'paid_pack', snap: snapOf(p), price: 100_000, card: p, kind: 'fixed', hours: 24 } as any); expect(lr.err).not.toBe('window_closed'); expect(lr.ok).toBe(true);
      t += 310_000; await g.earn(b, 1_000_000, 'f' + m); const it: any = ((await g.browse(b, { tab: 'fixed' } as any)) as any).items[0]; const r: any = await g.buy(b, it.id, it.price); expect(r.err).not.toBe('window_closed'); expect(r.ok).toBe(true);
    }
  });
  it('kaynak: pencere parametresi/denetimi kalmadı; yönetim/istemci geri dönüşü yok; seviye 5 ve hesap denetimleri duruyor', () => {
    const g = rd('server/src/gmarket.ts'); expect(g).not.toContain('windowOpen'); expect(g).not.toMatch(/err: 'window_closed'/); expect(g).toContain('levelGate'); expect(rd('server/src/app.ts')).toMatch(/new GlobalMarket\(store, cfg\.now \|\| Date\.now, Math\.random, async \(\) => !!\(await flags\.all\(\)\)\.globalMarket, central\);/);
    expect(rd('web-app/src/screens/gmarket.tsx')).not.toMatch(/TransferWindow|TW\./);
  });
  it('seviye 5 şartı korunur: düşük seviyede ilan/satın alma reddedilir', async () => {
    const g = new GlobalMarket(new MemoryStore() as any, () => 1_700_000_040_000, () => 0.5); (g as any).levelGate = async () => ({ ok: false, minLevel: 5 }); const p = rngp(70, 40);
    expect(((await g.list('s1', { assetId: p.id, source: 'paid_pack', snap: snapOf(p), price: 100_000, card: p, kind: 'fixed', hours: 24 } as any)) as any).err).toBe('level_locked');
  });
});
