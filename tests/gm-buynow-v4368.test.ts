import { seedMarketCard } from './verifiedMarketFixture';
import { describe, it, expect } from 'vitest';
import * as S from '@fi/shared';
import { GlobalMarket } from '../server/src/gmarket';
import { MemoryStore } from '../server/src/store';
const rngp = (ovr: number, i = 0) => S.generatePlayer(S.createRng('t' + i), { gender: 'M', ovr, index: i } as any) as any;
const snapOf = (p: any) => ({ name: p.name, ovr: p.ovr, age: p.age, potential: p.potential, seasonsLeft: p.contract.seasonsLeft, position: p.position, nationality: p.nationality, gender: p.gender, stars: p.stars });
const others = () => { const out: string[] = []; for (let i = 0; i < 500 && out.length < 2; i++) { const u = `b${i}`; if (S.poolFor(u) !== S.poolFor('s1')) out.push(u); } return out; };
function mk() { let t = 1_700_000_040_000; const g = new GlobalMarket(new MemoryStore() as any, () => t, () => 0.5); g.strictCards = true; return { g, adv: (ms: number) => { t += ms; } }; }
const L = async (g: GlobalMarket, p: any, o: any = {}) => { await seedMarketCard(g, 's1', p); return g.list('s1', { assetId: p.id, source: 'paid_pack', snap: snapOf(p), price: 100_000, card: p, kind: 'auction', hours: 24, ...o } as any); };

describe('V4.3.68 açık artırmada Hemen Al', () => {
  it('geçersiz Hemen Al (başlangıçtan düşük/basamak dışı) reddedilir; boş olabilir', async () => {
    const { g } = mk(); expect(((await L(g, rngp(70, 1), { buyNow: 50_000 })) as any).err).toBe('bad_buynow'); expect(((await L(g, rngp(70, 2), { buyNow: 100_000 })) as any).err).toBe('bad_buynow'); expect(((await L(g, rngp(70, 3), { buyNow: 150_001 })) as any).err).toBe('bad_buynow');
    const ok: any = await L(g, rngp(70, 4)); expect(ok.ok).toBe(true); expect(ok.listing.buyNow).toBeUndefined();
  });
  it('alıcı Hemen Al ile alır: ödeme buyNow, eski teklif sahibine tam iade, satıcıya net, ilan satıldı', async () => {
    const { g, adv } = mk(); const [b1, b2] = others(); const p = rngp(75, 5); const lr: any = await L(g, p, { buyNow: 300_000 }); expect(lr.ok).toBe(true); expect(lr.listing.buyNow).toBe(300_000); adv(310_000);
    await g.earn(b1, 1_000_000, 'f1'); await g.earn(b2, 1_000_000, 'f2');
    const it: any = ((await g.browse(b1, { tab: 'auction' })) as any).items[0]; expect(it.buyNow).toBe(300_000);
    expect((await g.bid(b1, it.id, 120_000)).ok).toBe(true); const bal1 = await g.balance(b1); expect(bal1).toBe(1_000_000 - 120_000);
    const r: any = await g.buy(b2, it.id, 300_000); expect(r.ok).toBe(true); expect(r.paid).toBe(300_000);
    expect(await g.balance(b2)).toBe(700_000); expect(await g.balance(b1)).toBe(1_000_000); /* teklif emaneti iade */
    expect(await g.balance('s1')).toBe(300_000 - Math.round(300_000 * 0.05)); expect(((await g.mine('s1')) as any)[0].status).toBe('sold');
    expect(((await g.bid(b1, it.id, 400_000)) as any).ok).toBe(false);
  });
  it('en yüksek teklif sahibi kendisi Hemen Al yaparsa emaneti düşülerek yalnız fark çekilir; teklif buyNow\'a ulaştıysa Hemen Al kapanır', async () => {
    const { g, adv } = mk(); const [b1, b2] = others(); const p = rngp(75, 6); const lr: any = await L(g, p, { buyNow: 300_000 }); adv(310_000); await g.earn(b1, 400_000, 'f1'); await g.earn(b2, 1_000_000, 'f2');
    const id = (((await g.browse(b1, { tab: 'auction' })) as any).items[0] as any).id; expect((await g.bid(b1, id, 200_000)).ok).toBe(true);
    const r: any = await g.buy(b1, id, 300_000); expect(r.ok).toBe(true); expect(await g.balance(b1)).toBe(400_000 - 300_000);
    const q = mk(); const [c1, c2] = others(); const lr2: any = await L(q.g, rngp(75, 7), { buyNow: 300_000 }); q.adv(310_000); await q.g.earn(c1, 1_000_000, 'f'); const id2 = (((await q.g.browse(c1, { tab: 'auction' })) as any).items[0] as any).id;
    expect((await q.g.bid(c1, id2, 300_000)).ok).toBe(true); const it2: any = (((await q.g.browse(c2, { tab: 'auction' })) as any).items[0]); expect(it2.buyNow).toBeUndefined(); expect(((await q.g.buy(c2, id2)) as any).err).toBe('is_auction'); void lr; void lr2;
  });
  it('yetersiz bakiye: no_funds; sistem açık artırmaları da Hemen Al sunar', async () => {
    const { g, adv } = mk(); const [b1] = others(); await L(g, rngp(75, 8), { buyNow: 300_000 }); adv(310_000); const id = (((await g.browse(b1, { tab: 'auction' })) as any).items[0] as any).id; expect(((await g.buy(b1, id, 300_000)) as any).err).toBe('no_funds');
    const s = mk(); s.g.systemListings = true; await s.g.setCfg({ sysTarget: 20, reason: 't' }, 'a'); s.adv(310_000); const its: any[] = ((await s.g.browse(b1, { tab: 'auction', size: 50 })) as any).items; expect(its.length).toBeGreaterThan(0); expect(its.some((x) => x.buyNow)).toBe(true); expect(its.every((x) => !x.buyNow || x.buyNow > x.price)).toBe(true);
  });
});

import { readFileSync } from 'node:fs';
describe('V4.3.68 arayüz ve logo', () => {
  it('ilan formunda Hemen Al alanı, kartta Hemen Al butonu; bilinmeyen logo kimliği 404 üretmez', () => {
    const s = readFileSync('web-app/src/screens/gmV2.tsx', 'utf8'); expect(s).toContain('Hemen Al fiyatı (Altın, isteğe bağlı)'); expect(s).toContain("L('Hemen Al', 'Buy now')"); expect(s).toContain('buyNow: bn');
    expect(S.isKnownLogo('sl')).toBe(false); expect(S.isKnownLogo('07')).toBe(true); expect(S.isKnownLogo(S.SL_CRESTS[0].id)).toBe(true);
  });
});

describe('V4.3.70 eski sistem açık artırmalarına türetilmiş Hemen Al', () => {
  it('kayıtlı buyNow olmayan sistem açık artırması Hemen Al sunar ve satın alınabilir', async () => {
    const { g, adv } = mk(); const [b1] = others(); g.systemListings = true; await g.setCfg({ sysTarget: 20, reason: 't' }, 'a'); adv(310_000);
    const st: any = (g as any).store; for (const r of await st.kvList('gm:l:')) { const l: any = r.value; if (l.kind === 'auction') { delete l.buyNow; await st.kvPut(`gm:l:${l.id}`, l); } }
    const it: any = (((await g.browse(b1, { tab: 'auction', size: 50 })) as any).items as any[]).find((x) => x.buyNow); expect(it).toBeTruthy(); expect(it.buyNow).toBeGreaterThan(it.price);
    await g.earn(b1, 900_000_000, 'f'); const r: any = await g.buy(b1, it.id, it.buyNow); expect(r.ok).toBe(true); expect(r.paid).toBe(it.buyNow);
  });
});

describe('V4.3.72 Tekliflerim Hemen Al + paket Sat seçenekleri', () => {
  it('myBids aktif açık artırmada buyNow döner; satıldıktan sonra dönmez', async () => {
    const { g, adv } = mk(); const [b1, b2] = others(); await L(g, rngp(75, 21), { buyNow: 300_000 }); adv(310_000); await g.earn(b1, 1_000_000, 'f1'); await g.earn(b2, 1_000_000, 'f2');
    const id = (((await g.browse(b1, { tab: 'auction' })) as any).items[0] as any).id; await g.bid(b1, id, 120_000);
    const m1: any = (await g.myBids(b1))[0]; expect(m1.buyNow).toBe(300_000); expect(m1.status).toBe('leading');
    await g.bid(b2, id, 130_000); const m2: any = (await g.myBids(b1))[0]; expect(m2.status).toBe('outbid'); expect(m2.buyNow).toBe(300_000);
    expect(((await g.buy(b1, id, 300_000)) as any).ok).toBe(true); const m3: any = (await g.myBids(b1))[0]; expect(m3.status).toBe('won'); expect(m3.buyNow).toBeUndefined();
  });
  it('arayüz: Tekliflerim kartında Hemen Al; paket sonucunda Sat seçenek penceresi (hemen sat / pazara koy); satış sekmesi açılır', () => {
    const g = readFileSync('web-app/src/screens/gmV2.tsx', 'utf8'); const p = readFileSync('web-app/src/screens/packs.tsx', 'utf8');
    expect(g).toContain("onBuyNow={(x: any) => void buy(x)}"); expect(g).toContain("params?.tab === 'sell' ? 'mine' : 'sale'");
    expect(p).toContain('Nasıl satmak istersin?'); expect(p).toContain('<OnlineSellBtn'); expect(p).toContain('Sisteme Hemen Sat');
  });
});

describe('V4.3.73 mevki kapsamı', () => {
  it('her mevki filtresinde en az 3 farklı sistem futbolcusu bulunur (ST dahil)', async () => {
    const { g, adv } = mk(); const [b1] = others(); g.systemListings = true; await g.setCfg({ sysTarget: 60, reason: 't' }, 'a'); adv(310_000);
    for (const pos of ['ST', 'GK', 'CB', 'CM', 'LW', 'RB', 'CAM']) { const r: any = await g.browse(b1, { pos, size: 50 } as any); const ids = new Set((r.items as any[]).map((x) => x.snap.name + x.snap.age)); expect(r.items.every((x: any) => x.snap.position === pos)).toBe(true); expect(ids.size, pos).toBeGreaterThanOrEqual(3); }
  });
});
