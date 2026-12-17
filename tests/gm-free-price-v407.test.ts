import './gmcardpatch';
import { describe, it, expect } from 'vitest';
import { GlobalMarket } from '../server/src/gmarket';
import { MemoryStore } from '../server/src/store';
import { isValidPrice, priceStep, nearestValid, poolFor, GM, refValue } from '@fi/shared';
const snap = { name: 'X', ovr: 75, age: 24, potential: 80, seasonsLeft: 2, position: 'ST', nationality: 'TR', gender: 'M' as const };
function mk() { let t = 1_700_000_000_000; const st = new MemoryStore() as any; const g = new GlobalMarket(st, () => t, () => 0.5); return { g, st, adv: (ms: number) => { t += ms; } }; }
const buyerIn = (pool: string, not: string[] = []) => { for (let i = 0; i < 500; i++) { const u = `b${i}`; if (poolFor(u) !== poolFor('s1') && !not.includes(u)) return u; /* V4.3.44: satıcının havuzu dışındaki herkes görür */ void pool; } throw new Error('x'); };
describe('Aşama 36: serbest fiyat basamakları', () => {
  it('basamak tablosu: 11.000 ve 12.000 geçerli; 11.000,10 ve 11.007 geçersiz; sınırlar', () => {
    for (const p of [100, 150, 950, 1000, 1500, 9500, 10_000, 11_000, 12_000, 95_000, 100_000, 105_000, 995_000, 1_000_000, 1_025_000, 9_975_000, 10_000_000, 10_100_000]) expect(isValidPrice(p), String(p)).toBe(true);
    for (const p of [11_000.1, 11_007, 1_200, 9_999, 10_500, 99_999, 102_000, 1_010_000, 10_050_000, 99, 0, -5, NaN, Infinity, '11000' as any]) expect(isValidPrice(p), String(p)).toBe(false);
    expect([priceStep(500), priceStep(5_000), priceStep(50_000), priceStep(500_000), priceStep(5_000_000), priceStep(50_000_000)]).toEqual([50, 500, 1_000, 5_000, 25_000, 100_000]); expect(nearestValid(11_007)).toEqual({ down: 11_000, up: 12_000 });
  });
  it('sunucu: geçersiz basamak reddedilir; alış fiyatına bağlı kâr sınırı yok (ref ×3 de olur); bant varsayılan KAPALI, açılınca ayarlı yüzdelerle çalışır', async () => {
    const { g } = mk(); const ref = refValue(snap); expect((await g.list('s', { assetId: 'a', source: 'academy', snap, price: 11_007 })).err).toBe('price_step'); expect((await g.list('s', { assetId: 'a', source: 'academy', snap, price: 11_000.1 })).err).toBe('price_step');
    expect((await g.list('s', { assetId: 'a', source: 'academy', snap, price: nearestValid(ref * 3).down })).ok).toBe(true); expect((await g.list('s', { assetId: 'b', source: 'academy', snap, price: 100 })).ok).toBe(true);
    expect(await g.setCfg({ bandEnabled: true }, 'a')).toMatchObject({ err: 'reason_required' }); expect(await g.setCfg({ bandEnabled: true, bandMinPct: 70, bandMaxPct: 130, reason: 'deneme' }, 'a')).toMatchObject({ ok: true });
    expect((await g.list('s', { assetId: 'c', source: 'academy', snap, price: nearestValid(ref * 1.4).up })).err).toBe('price_out_of_band'); expect((await g.list('s', { assetId: 'd', source: 'academy', snap, price: nearestValid(ref * 1.2).down })).ok).toBe(true); expect(await g.setCfg({ commissionPct: 50, reason: 'x1x' }, 'a')).toMatchObject({ err: 'invalid:commissionPct' });
  });
  it('komisyon %5 (ayarlanabilir) ve 24 sa bekletme: kapalıyken anında, açıkken süre dolunca bakiyeye geçer', async () => {
    const { g, adv } = mk(); await g.earn('buyer', 5_000_000, 'k1'); const r = await g.list('s1', { assetId: 'a1', source: 'academy', snap, price: 100_000 }); adv(GM.delayMaxMs + GM.refreshMs + 60_000); const by = buyerIn(r.listing!.pool, ['s1']); await g.earn(by, 1_000_000, 'k2'); expect((await g.buy(by, r.listing!.id)).ok).toBe(true); expect(await g.balance('s1')).toBe(95_000);
    await g.setCfg({ hold24h: true, holdHours: 24, commissionPct: 10, reason: 'bekletme' }, 'a'); const r2 = await g.list('s1', { assetId: 'a2', source: 'academy', snap, price: 100_000 }); adv(GM.delayMaxMs + GM.refreshMs + 60_000); const by2 = buyerIn(r2.listing!.pool, ['s1']); await g.earn(by2, 1_000_000, 'k3'); expect((await g.buy(by2, r2.listing!.id)).ok).toBe(true); expect(await g.balance('s1')).toBe(95_000); expect((await g.pending('s1'))[0].amount).toBe(90_000);
    adv(23 * 3600_000); expect(await g.balance('s1')).toBe(95_000); adv(2 * 3600_000); expect(await g.balance('s1')).toBe(185_000); expect(await g.balance('s1')).toBe(185_000); expect((await g.pending('s1')).length).toBe(0);
  });
});
describe('Aşama 37: ilişki engeli ve benzer oyuncu değeri', () => {
  it('engelli çift birbirinin ilanını göremez ve satın alamaz; engelsiz kullanıcı görür/alır; yanıtta satıcı kimliği yok', async () => {
    const { g, adv } = mk(); const r = await g.list('s1', { assetId: 'a1', source: 'academy', snap, price: 100_000 }); adv(GM.delayMaxMs + GM.refreshMs + 60_000); const pool = r.listing!.pool; const friend = buyerIn(pool, ['s1']); const stranger = buyerIn(pool, ['s1', friend]);
    g.blocked = async (a, b) => [a, b].includes(friend) && [a, b].includes('s1'); expect((await g.browse(friend, {})).total).toBe(0); expect((await g.browse(stranger, {})).total).toBe(1); await g.earn(friend, 1_000_000, 'f'); await g.earn(stranger, 1_000_000, 's');
    expect((await g.buy(friend, r.listing!.id)).err).toBe('relation_block'); expect(JSON.stringify(await g.browse(stranger, {}))).not.toMatch(/s1|sellerId/); expect((await g.buy(stranger, r.listing!.id)).ok).toBe(true);
  });
  it('değer analizi: satılan benzer oyunculardan, aykırı çıkarılmış ağırlıklı medyan; az veride değer yok; 30 dk önbellek', async () => {
    const { g, st, adv } = mk(); const t0 = 1_700_000_000_000; const empty = await g.valueAnalysis({ pos: 'ST', ovr: 75, age: 24 }); expect(empty.enough).toBe(false); expect(empty.note).toMatch(/yeterli piyasa verisi yok/); expect(empty.value).toBeUndefined();
    adv(10 * 86400_000); const now = t0 + 10 * 86400_000; const prices = [100_000, 105_000, 95_000, 110_000, 100_000, 102_000, 5_000_000]; let i = 0; for (const p of prices) await st.kvPut(`gm:hist:${now - (i + 1) * 3600_000}:${i++}`, { pos: 'ST', ovr: 75, age: 24, price: p, at: now - i * 3600_000, flagged: false });
    await st.kvPut(`gm:hist:old`, { pos: 'ST', ovr: 75, age: 24, price: 999, at: now - 20 * 86400_000, flagged: false }); const v = await g.valueAnalysis({ pos: 'ST', ovr: 76, age: 25 }); expect(v.enough).toBe(true); expect(v.value!).toBeGreaterThan(95_000); expect(v.value!).toBeLessThan(112_000); expect(v.series.length).toBe(7);
    await st.kvPut(`gm:hist:${now}:z`, { pos: 'ST', ovr: 76, age: 25, price: 1_000_000, at: now, flagged: false }); const again = await g.valueAnalysis({ pos: 'ST', ovr: 76, age: 25 }); expect(again.refreshedAt).toBe(v.refreshedAt); adv(31 * 60_000); expect((await g.valueAnalysis({ pos: 'ST', ovr: 76, age: 25 })).refreshedAt).toBeGreaterThan(v.refreshedAt);
  });
});
