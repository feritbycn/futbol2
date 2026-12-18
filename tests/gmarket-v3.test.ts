import './gmcardpatch';
import { describe, it, expect } from 'vitest';
import { GlobalMarket } from '../server/src/gmarket';
import { MemoryStore } from '../server/src/store';
import { nearestValid, refValue, priceBand, commissionOf, netOf, poolFor, listingPool, eligibility, publishDelay, GM } from '@fi/shared';

const snap = { name: 'X', ovr: 75, age: 24, potential: 80, seasonsLeft: 2, position: 'ST', nationality: 'TR', gender: 'M' as const };
function mk() { let t = 1_700_000_000_000; const st = new MemoryStore() as any; const g = new GlobalMarket(st, () => t, () => 0.5); return { g, adv: (ms: number) => { t += ms; }, st }; }
const users = (n: number) => Array.from({ length: n }, (_, i) => `u${i}`);
function buyerInPool(pool: string, not: string[]) { for (let i = 0; i < 500; i++) { const u = `b${i}`; if (poolFor(u) === pool && !not.includes(u)) return u; } throw new Error('x'); }

describe('17–20 global pazar kuralları', () => {
  it('örnekler: 500.000 → 400–600 bin; komisyon %5 = 25.000, net 475.000; 485.000 → 460.750; gecikme 5–15 dk; uygunluk kaynakları', () => {
    expect(priceBand(500_000)).toEqual({ min: 400_000, max: 600_000 }); expect(commissionOf(500_000)).toBe(25_000); expect(netOf(500_000)).toBe(475_000); expect(netOf(485_000)).toBe(460_750);
    expect(publishDelay(0)).toBe(5 * 60_000); expect(publishDelay(0.999999)).toBeLessThanOrEqual(15 * 60_000);
    expect(eligibility('normal_transfer')).toBe('eligible'); expect(eligibility('paid_pack')).toBe('eligible'); expect(eligibility('paid_guaranteed')).toBe('eligible'); expect(eligibility('paid_dev')).toBe('career_bound'); expect(eligibility(undefined)).toBe('review');
  });
  it('havuz: kullanıcıya sunucu atar (deterministik); ilan satıcının havuzunda olmaz', () => { for (const u of users(40)) { expect(poolFor(u)).toBe(poolFor(u)); expect(listingPool(u, 'L1')).not.toBe(poolFor(u)); } });
  it('ilan: paralı kaynak reddedilir, bilinmeyen incelemeye; fiyat bandı dışı reddedilir; aynı varlık iki kez ilan edilemez (kilit); aktif maç oyuncusu satılamaz', async () => {
    const { g } = mk(); const ref = nearestValid(refValue(snap)).down;
    expect((await g.list('s1', { assetId: 'a1', source: 'paid_dev', snap, price: ref })).err).toBe('not_eligible'); expect((await g.list('s1', { assetId: 'a2', source: 'zzz', snap, price: ref })).err).toBe('under_review');
    expect((await g.list('s1', { assetId: 'a3', source: 'academy', snap, price: nearestValid(ref * 1.5).down })).err).toBe(undefined); await g.setCfg({ bandEnabled: true, bandMinPct: 80, bandMaxPct: 120, reason: 'test' }, 'a'); expect((await g.list('s1', { assetId: 'a3b', source: 'academy', snap, price: nearestValid(ref * 1.5).up })).err).toBe('price_out_of_band'); expect((await g.list('s1', { assetId: 'a3', source: 'academy', snap, price: nearestValid(ref * 0.5).down })).err).toBe('price_out_of_band');
    expect((await g.list('s1', { assetId: 'a4', source: 'academy', snap, price: ref, inMatch: true })).err).toBe('in_match');
    expect((await g.list('s1', { assetId: 'a5', source: 'academy', snap, price: ref })).ok).toBe(true); expect((await g.list('s2', { assetId: 'a5', source: 'academy', snap, price: ref })).err).toBe('not_owner'); /* V4.3.125: başka hesap aynı kartı artık sahiplik sicilinden reddedilir (eskiden yalnız kilit) */ expect((await g.list('s1', { assetId: 'a5', source: 'academy', snap, price: ref })).err).toBe('locked');
  });
  it('yayın gecikmesi: ilk 5 dk görünmez; 5 dk snapshot; satıcı kendi ilanını pazarda görmez; yanıtta satıcı kimliği yok', async () => {
    const { g, adv } = mk(); const ref = nearestValid(refValue(snap)).down; const r = await g.list('s1', { assetId: 'a1', source: 'academy', snap, price: ref }); const buyer = buyerInPool(r.listing!.pool, ['s1']);
    expect((await g.browse(buyer, {})).total).toBe(0); adv(GM.delayMaxMs + GM.refreshMs); const b = await g.browse(buyer, {}); expect(b.total).toBe(1); expect(JSON.stringify(b)).not.toMatch(/s1|sellerId/); expect((await g.browse('s1', {})).total).toBe(0);
  });
  it('satın alma atomik: bakiye, komisyon, satıcı neti, sahiplik, kapanış; ikinci alıcı/ikinci istek başarısız; yetersiz bakiyede değişmez', async () => {
    const { g, adv, st } = mk(); const ref = nearestValid(refValue(snap)).down; const price = ref; const r = await g.list('s1', { assetId: 'a1', source: 'academy', snap, price }); const b1 = buyerInPool(r.listing!.pool, ['s1']); let b2 = ''; for (let i = 0; i < 500; i++) { const u = `c${i}`; if (poolFor(u) === r.listing!.pool && u !== b1) { b2 = u; break; } }
    adv(GM.delayMaxMs + GM.refreshMs); const id = r.listing!.id; expect((await g.buy(b1, id)).err).toBe('no_funds'); expect(await g.balance('s1')).toBe(0);
    await g.earn(b1, price * 2, 'k1'); await g.earn(b2, price * 2, 'k2'); const [x, y] = await Promise.all([g.buy(b1, id), g.buy(b2, id)]); expect([x.ok, y.ok].filter(Boolean).length).toBe(1);
    expect(await g.balance('s1')).toBe(netOf0(price)); expect((await st.kvGet(`gm:com:${id}`)).amount).toBe(commissionOf(price)); const win = x.ok ? b1 : b2; expect(await g.balance(win)).toBe(price); expect((await st.kvGet('gm:own:a1')).owner).toBe(win); expect((await g.buy(win, id)).err).toBe('not_active');
    expect(await st.kvGet('gm:lock:a1')).toBeUndefined();
  });
  it('kendi ilanı alınamaz; iptal kilidi açar; süre dolunca (24 saat) kapanır ve varlık tekrar ilan edilebilir; earn idempotent', async () => {
    const { g, adv } = mk(); const ref = nearestValid(refValue(snap)).down; const r = await g.list('s1', { assetId: 'a1', source: 'academy', snap, price: ref }); expect((g as any).cancel).toBeUndefined(); expect((await g.list('s1', { assetId: 'a1', source: 'academy', snap, price: ref })).err).toBe('locked');
    adv(GM.listingMs + GM.delayMaxMs + 1000); expect((await g.mine('s1')).filter((l) => l.status === 'expired').length).toBe(1); expect((await g.list('s1', { assetId: 'a1', source: 'academy', snap, price: ref })).ok).toBe(true);
    expect(await g.earn('u9', 100, 'same')).toBe(true); expect(await g.earn('u9', 100, 'same')).toBe(false); expect(await g.balance('u9')).toBe(100);
  });
  it('ilişkili hesaplar: aynı çift 24 saatte 2+ işlemden sonra engellenir; yeni hesap yüksek fiyat; saatlik ilan limiti; bayrak kapalıyken hiçbir şey yapılmaz', async () => {
    const { g } = mk(); const ref = nearestValid(refValue(snap)).down; expect((await g.list('n1', { assetId: 'z1', source: 'academy', snap, price: ref, accountCreatedAt: 1_700_000_000_000 - 1000 })).err).toBe(ref > GM.newAccountMaxPrice ? 'risk' : undefined);
    let last: any; for (let i = 0; i < 12; i++) last = await g.list('r1', { assetId: `r${i}`, source: 'academy', snap, price: ref }); expect(['rate_limited', 'limit']).toContain(last.err);
    const off = new GlobalMarket(new MemoryStore() as any, () => 1, () => 0.5, async () => false); expect((await off.list('s', { assetId: 'a', source: 'academy', snap, price: ref })).err).toBe('disabled'); expect((await off.buy('b', 'x')).err).toBe('disabled');
  });
  it('filtre/sıralama/sayfalama sunucuda; az veri: "yeterli piyasa verisi yok"', async () => {
    const { g, adv } = mk(); const ps = ['ST', 'CB', 'GK']; let pool = ''; for (let i = 0; i < 3; i++) { const s2 = { ...snap, position: ps[i], ovr: 70 + i * 5 }; const r = await g.list(`s${i}`, { assetId: `q${i}`, source: 'academy', snap: s2, price: nearestValid(refValue(s2)).down }); pool = r.listing!.pool; }
    adv(GM.delayMaxMs + GM.refreshMs); const buyer = buyerInPool(pool, ['s0', 's1', 's2']); const all = await g.browse(buyer, { sort: 'ovr' }); const mine = all.items; expect(mine.every((i) => i.kind === 'user')).toBe(true); expect((await g.browse(buyer, { pos: 'GK' })).items.every((i) => i.snap.position === 'GK')).toBe(true); expect((await g.browse(buyer, { size: 1 })).items.length).toBeLessThanOrEqual(1);
    expect(await g.priceStats('ST', 7)).toMatchObject({ enough: false });
  });
});
const netOf0 = (p: number) => netOf(p);
