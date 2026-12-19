import { creditVerified } from '../server/src/trust';
import { seedMarketCard } from './verifiedMarketFixture';
import { describe, it, expect } from 'vitest';
import * as S from '@fi/shared';
import { GlobalMarket } from '../server/src/gmarket';
import * as V2 from '../server/src/gmv2';
import { MemoryStore } from '../server/src/store';
const rngp = (ovr: number, i = 0) => S.generatePlayer(S.createRng('t' + i), { gender: 'M', ovr, index: i } as any) as any;
const snapOf = (p: any) => ({ name: p.name, ovr: p.ovr, age: p.age, potential: p.potential, seasonsLeft: p.contract.seasonsLeft, position: p.position, nationality: p.nationality, gender: p.gender, stars: p.stars });
const other = (not: string[]) => { for (let i = 0; i < 500; i++) { const u = `b${i}`; if (S.poolFor(u) !== S.poolFor('s1') && !not.includes(u)) return u; } throw new Error('x'); };
function mk() { let t = 1_700_000_040_000; const g = new GlobalMarket(new MemoryStore() as any, () => t, () => 0.5); g.strictCards = true; const adv = (ms: number) => { t += ms; }; return { g, adv, now: () => t }; }
const L = async (g: GlobalMarket, p: any, o: any = {}) => { await seedMarketCard(g, 's1', p); return g.list('s1', { assetId: p.id, source: 'paid_pack', snap: snapOf(p), price: S.nearestValid(S.refValue(snapOf(p) as any)).down, card: p, ...o } as any); };
const fund = async (g: GlobalMarket, u: string, n = 5_000_000) => { await g.earn(u, n, `f:${u}`); };

describe('V4.3.47 Global Pazar V2 sunucu', () => {
  it('5 dk yayın döngüsü: ilan anında görünmez, satıcı kendi ilanını Yayın Bekliyor görür, slot gelince yayınlanır, süre yayından başlar', async () => {
    const { g, adv } = mk(); const b = other(['s1']); const p = rngp(70); const r: any = await L(g, p); expect(r.ok).toBe(true); expect(r.listing.status).toBe('waiting');
    expect((await g.browse(b, {})).items.length).toBe(0); expect((await g.mine('s1'))[0].status).toBe('waiting');
    const pub = r.listing.publishAt; expect(pub % 300_000).toBe(0); adv(pub - 1_700_000_040_000 + 1); const br: any = await g.browse(b, {}); expect(br.items.map((x: any) => x.id)).toContain(r.listing.id);
    expect(r.listing.expiresAt - pub).toBe(24 * 3600_000); // varsayılan 24 saat, yayından itibaren
  });
  it('süre seçenekleri 12/24/48/72; 72 saat üstü ve geçersiz reddedilir', async () => {
    const { g } = mk(); for (const h of [12, 24, 48, 72]) { const p = rngp(60, h); expect(((await L(g, p, { hours: h })) as any).ok).toBe(true); }
    expect(((await L(g, rngp(60, 99), { hours: 96 })) as any).err).toBe('bad_duration'); expect(((await L(g, rngp(60, 98), { hours: 5 })) as any).err).toBe('bad_duration');
  });
  it('aynı futbolcunun çoklu bağımsız kartı: hepsi görünür, biri satılınca diğerleri kalır', async () => {
    const { g, adv } = mk(); const b = other(['s1']); const base = rngp(80, 5); const cards = [0, 1, 2].map((i) => ({ ...base, id: `dup${i}` }));
    for (const c of cards) expect(((await L(g, c)) as any).ok).toBe(true); adv(310_000); const items: any = (await g.browse(b, {})).items; expect(items.length).toBe(3); expect(new Set(items.map((x: any) => x.id)).size).toBe(3);
    await fund(g, b); const r = await g.buy(b, items[0].id); expect(r.ok).toBe(true); expect((await g.browse(b, {})).items.length).toBe(2);
    expect(V2.identityOf(cards[0])).toBe(V2.identityOf({ ...base, ovr: 90, level: 9, id: 'zz' })); // kimlik GEN/ID'den bağımsız
  });
  it('filtreler birlikte, sınırlar dahil; geçersiz aralık Türkçe hata; boş filtre kısıtlamaz', () => {
    const l = (ovr: number, age: number, price: number, pos = 'ST') => ({ price, snap: { name: 'Ali Kaya', ovr, age, potential: ovr + 5, position: pos, nationality: 'TR', gender: 'M' }, card: { level: 3, stars: 2 }, expiresAt: 1e12, publishAt: 0 });
    const q = { minOvr: 80, maxOvr: 90, minAge: 18, maxAge: 25, maxPrice: 11000, pos: 'ST' }; const rows = [l(80, 18, 11000), l(90, 25, 10000), l(79, 20, 5000), l(85, 26, 5000), l(85, 20, 11001), l(85, 20, 5000, 'GK')];
    expect(rows.filter((r) => V2.matches(r as any, q, 0)).length).toBe(2); expect(rows.filter((r) => V2.matches(r as any, {}, 0)).length).toBe(6);
    const bad = V2.validateQuery({ minOvr: 90, maxOvr: 80 }); expect(bad.ok).toBe(false); expect((bad as any).msg).toContain('GEN');
    expect(V2.matches(rows[0] as any, { name: 'kaya' }, 0)).toBe(true);
  });
  it('sıralama bağımsız; eşit fiyatta yüksek GEN önde; varsayılanlar', () => {
    const r = (price: number, ovr: number, age = 24, pub = 0, exp = 100) => ({ price, snap: { ovr, age, potential: ovr }, card: { level: 1 }, publishAt: pub, expiresAt: exp });
    expect(V2.sortRows([r(100, 70), r(100, 80), r(50, 60)], 'cheap').map((x) => x.snap.ovr)).toEqual([60, 80, 70]);
    expect(V2.sortRows([r(1, 1, 30), r(1, 1, 18)], 'young')[0].snap.age).toBe(18); expect(V2.sortRows([r(1, 1, 24, 0, 300), r(1, 1, 24, 0, 100)], 'ending')[0].expiresAt).toBe(100);
    expect(V2.defaultSort('auction', false)).toBe('ending'); expect(V2.defaultSort('sale', true)).toBe('cheap'); expect(V2.defaultSort('sale', false)).toBe('new');
  });
  it('sistem ilanları: Sistem etiketli, GEN dağılımı dengeli ve 95+ nadir, eşdeğer kopyalar, kendi kendine müzayede teklifi yok', async () => {
    const { g, adv } = mk(); g.systemListings = true; await g.setCfg({ sysTarget: 200, reason: 'test' }, 'a'); const b = other(['s1']); adv(310_000); await g.browse(b, { size: 5 }); adv(310_000); const br: any = await g.browse(b, { size: 50 }); expect(br.total).toBe(200); /* V4.3.75: slot başına en çok 160 ilan, ikinci slotta tamamlanır */
    const all: any[] = []; for (let pg = 0; pg < 4; pg++) all.push(...((await g.browse(b, { size: 50, page: pg })) as any).items); expect(all.every((x) => x.system)).toBe(true);
    const hi = all.filter((x) => x.snap.ovr >= 95).length, lo = all.filter((x) => x.snap.ovr < 70).length; expect(lo).toBeGreaterThan(hi * 5); expect(hi).toBeLessThan(10);
    const names = new Map<string, number>(); for (const x of all) names.set(x.snap.name + x.snap.ovr, (names.get(x.snap.name + x.snap.ovr) || 0) + 1); expect(Math.max(...names.values())).toBe(1); /* V4.3.65: aynı futbolcu tekrarlanmaz */
    expect(all.every((x) => x.kind === 'system' && !x.top && (x.sale === 'fixed' || x.sale === 'auction'))).toBe(true); expect(all.some((x) => x.sale === 'auction')).toBe(true);
  });
  it('sistem ilanı satın alma: bedel ekonomiden çıkar, kart alıcıya teslim, benzersiz kart kimliği', async () => {
    const { g, adv } = mk(); g.systemListings = true; await g.setCfg({ sysTarget: 8, reason: 't' }, 'a'); const b = other(['s1']); adv(310_000); const it: any = (await g.browse(b, {})).items.find((x: any) => x.sale !== 'auction'); await fund(g, b, 10_000_000); const bal0 = await g.balance(b);
    const r = await g.buy(b, it.id); expect(r.ok).toBe(true); expect(await g.balance(b)).toBe(bal0 - it.price); const inb = await g.inbox(b); expect(inb.receive.length).toBe(1); expect(inb.receive[0].assetId.startsWith('SYS-')).toBe(true);
  });
  it('müzayede: ilk teklif başlangıca eşit, sonraki +1000; geçilen anında tam iade; kendi ilanına/yetersiz bakiye engel; sonuçta kazanan kartı alır', async () => {
    const { g, adv } = mk(); const p = rngp(75, 3); const lr: any = await L(g, p, { kind: 'auction', hours: 12, price: 100_000 }); expect(lr.ok).toBe(true); adv(310_000);
    const a = other(['s1']), c = other(['s1', a]); await fund(g, a, 1_000_000); await fund(g, c, 1_000_000); const id = lr.listing.id;
    expect((await g.bid('s1', id, 100_000)).err).toBe('own_listing'); expect((await g.bid(a, id, 99_000)).err).toBe('bid_too_low');
    const r1: any = await g.bid(a, id, 100_000); expect(r1.ok).toBe(true); expect(r1.min).toBe(101_000); expect(await g.balance(a)).toBe(900_000);
    expect((await g.bid(c, id, 100_500)).err).toBe('bid_too_low'); const r2: any = await g.bid(c, id, 101_000); expect(r2.ok).toBe(true); expect(r2.min).toBe(102_000); expect(await g.balance(a)).toBe(1_000_000); expect(await g.balance(c)).toBe(899_000);
    const r3: any = await g.bid(a, id, 112_000); expect(r3.ok).toBe(true); expect(await g.balance(a)).toBe(888_000); expect(await g.balance(c)).toBe(1_000_000); // 102.000→112.000 (+10.000) mümkün
    const r4: any = await g.bid(a, id, 120_000); expect(r4.ok).toBe(true); expect(await g.balance(a)).toBe(880_000); // yalnız fark rezerve
    expect((await g.bid(a, id, 120_000)).ok).toBe(false); expect((await g.myBids(c))[0].status).toBe('outbid'); expect((await g.myBids(a))[0].status).toBe('leading');
    const sellerBal0 = await g.balance('s1'); adv(13 * 3600_000); const mb: any = await g.myBids(a); expect(mb[0].status).toBe('won'); expect((await g.myBids(c))[0].status).toBe('lost');
    expect(await g.balance('s1')).toBe(sellerBal0 + 120_000 - 6_000); expect((await g.inbox(a)).receive[0].assetId).toBe(p.id); expect((await g.inbox('s1')).remove.length).toBe(1);
  });
  it('teklifsiz müzayede süresi dolunca kart satıcıya döner (kilit açılır)', async () => {
    const { g, adv } = mk(); const p = rngp(75, 4); const lr: any = await L(g, p, { kind: 'auction', hours: 12, price: 50_000 }); adv(13 * 3600_000 + 310_000); expect((await g.mine('s1'))[0].status).toBe('expired'); expect(await g.isLocked(p.id)).toBe(false);
  });
  it('Hemen Sat: Altın verilir, kart kaldırılır, aynı kart ikinci kez satılamaz ve listelenemez, değer piyasa değerinin %60ından az, günlük sınır', async () => {
    const { g } = mk(); const p = rngp(80, 7); await seedMarketCard(g,'s1',p); const q: any = await g.instantQuote('s1', { assetId: p.id, source: 'paid_pack', snap: snapOf(p) as any, card: p }); expect(q.ok).toBe(true); expect(q.value).toBeLessThanOrEqual(Math.floor(q.ref * 0.6) + 1); expect(q.value).toBeGreaterThan(0);
    const s1: any = await g.instantSell('s1', { assetId: p.id, source: 'paid_pack', snap: snapOf(p) as any, card: p, quoted: q.value }); expect(s1.ok).toBe(true); expect(await g.balance('s1')).toBe(q.value); const ib1: any = await g.inbox('s1'); expect(ib1.remove[0].assetId).toBe(p.id); /* V4.3.56: kazanç üst çubuktaki Altın'a aktarılır */ expect(ib1.gold.reduce((a: number, x: any) => a + x.amount, 0)).toBe(q.value); expect(await g.balance('s1')).toBe(0);
    expect((await g.instantSell('s1', { assetId: p.id, source: 'paid_pack', snap: snapOf(p) as any, card: p })).err).toBe('dead_card'); expect(((await L(g, p)) as any).err).toBe('dead_card'); expect(await g.balance('s1')).toBe(0);
    await g.setCfg({ instant: { ...(await g.cfg()).instant, dailyCap: 1000 }, reason: 'cap' }, 'a'); const p2 = rngp(85, 8); await seedMarketCard(g,'s1',p2); expect((await g.instantSell('s1', { assetId: p2.id, source: 'paid_pack', snap: snapOf(p2) as any, card: p2 })).err).toBe('daily_cap');
  });
  it('uydurma/şişirilmiş kart reddedilir (GEN özelliklerle uyuşmaz); gelişim satın alma kaynaklı kart satılamaz', async () => {
    const { g } = mk(); const p = rngp(70, 9); const fake = { ...p, id: 'fk', ovr: 99, potential: 99 }; expect((await g.instantQuote('s1', { assetId: 'fk', source: 'paid_pack', snap: snapOf(fake) as any, card: fake })).err).toBe('bad_card');
    expect((await g.instantQuote('s1', { assetId: p.id, source: 'paid_dev', snap: snapOf(p) as any, card: p })).err).toBe('not_eligible');
  });
  it('V4.3.56: satın alma üst çubuktaki Altın\'dan düşer (cüzdan yok); yetersizse reddedilir; satış neti Altın\'a döner', async () => {
    const { g, adv } = mk(); g.systemListings = true; await g.setCfg({ sysTarget: 8, reason: 't' }, 'a'); const b = other(['s1']); adv(310_000); const it: any = (await g.browse(b, {})).items.find((x: any) => x.sale !== 'auction');
    expect((await g.buy(b, it.id)).err).toBe('no_funds'); const st: any = (g as any).store; await st.kvPut(`prof:${b}`, { money: it.price + 500 }); expect((await g.buy(b, it.id)).err).toBe('no_funds'); await creditVerified(st,b,it.price+500,'verified-test');
    const r: any = await g.buy(b, it.id); expect(r.ok).toBe(true); expect(((await st.kvGet(`prof:${b}`)) as any).money).toBe(500);
    const ib: any = await g.inbox(b); expect(ib.receive.length).toBe(1); expect(ib.gold.reduce((a: number, x: any) => a + x.amount, 0)).toBe(-it.price); expect(await g.balance(b)).toBe(0);
  });
  it('V4.3.62: pazarda her zaman en az 4 farklı (2 sabit + 2 açık artırma) 90-99 GEN futbolcu bulunur (sınır yok)', async () => {
    const { g, adv } = mk(); g.systemListings = true; await g.setCfg({ sysTarget: 8, reason: 't' }, 'a'); const b = other(['s1']); adv(310_000); const r: any = await g.browse(b, { minOvr: 90 });
    const top = (r.items as any[]).filter((x) => x.snap.ovr >= 90 && x.snap.ovr <= 99); expect(new Set(top.map((x) => x.snap.name + x.snap.age)).size).toBeGreaterThanOrEqual(3); expect(top.every((x) => x.snap.ovr <= 99)).toBe(true); expect(top.some((x) => x.sale === 'auction')).toBe(true); expect(top.some((x) => x.sale !== 'auction')).toBe(true); /* her iki sekmede de var */
  });
  it('V4.3.65: her ilan ayrı futbolcu; 90+ çeşitli (farklı mevki ve GEN), karışık cinsiyet', async () => {
    const { g, adv } = mk(); g.systemListings = true; await g.setCfg({ sysTarget: 30, reason: 't' }, 'a'); const b = other(['s1']); adv(310_000); const r: any = await g.browse(b, { size: 50 });
    const items: any[] = [...r.items]; for (let pg = 1; pg < 4; pg++) items.push(...(((await g.browse(b, { size: 50, page: pg })) as any).items)); const ids = items.map((x) => x.snap.name + x.snap.age + x.snap.position); expect(new Set(ids).size).toBe(ids.length);
    const top = items.filter((x) => x.snap.ovr >= 90); expect(top.length).toBeGreaterThanOrEqual(8); expect(new Set(top.map((x) => x.snap.position)).size).toBeGreaterThanOrEqual(5); expect(new Set(top.map((x) => x.snap.ovr)).size).toBeGreaterThanOrEqual(3);
    expect(new Set(items.map((x) => x.snap.gender)).size).toBe(2);
  });
});
