import { describe, it, expect } from 'vitest';
import * as S from '@fi/shared';
import { MemoryStore } from '../server/src/store';
import { ShopService, type PlayVerifier } from '../server/src/shop';
import { DiscService } from '../server/src/disc';
import * as D from '../web-app/src/game/discipline';
import { mkSave } from './simlib';

const mk = (verifier?: PlayVerifier) => { const st = new MemoryStore(); const disc = new DiscService(st); const sh = new ShopService(st, () => disc.cfg(), () => 1, verifier); return { st, disc, sh }; };
const okVer = (calls: string[] = []): PlayVerifier => ({ verify: async () => ({ valid: true, state: 'purchased' }), acknowledge: async (t) => { calls.push('ack:' + t); }, consume: async (t) => { calls.push('consume:' + t); } });
describe('42/64 mağaza', () => {
  it('katalog: 20 ürün (Gözlemci Paketi dahil), fiyat sunucu ayarından; yanlış fiyat/bilinmeyen/kapalı ürün reddedilir', async () => {
    const { sh, disc } = mk(); const c = await sh.catalog(); expect(c.products.length).toBe(Object.keys(S.DISC_PRODUCTS).length); expect(c.products.find((p) => p.id === 'scoutPack')).toBeTruthy();
    const price = (await disc.cfg()).prices.redReduce; expect(await sh.buy(1, 'tx-aaaaaaaa', 'redReduce', price + 1)).toEqual({ error: 'price_mismatch' }); expect(await sh.buy(1, 'tx-bbbbbbbb', 'nope')).toEqual({ error: 'unknown_product' });
    await disc.setCfg({ enabled: { redReduce: false } }); expect(await sh.buy(1, 'tx-cccccccc', 'redReduce', price)).toEqual({ error: 'disabled' }); expect((await sh.me(1)).inv.redReduce || 0).toBe(0);
  });
  it('aynı tx ID ikinci kez stok/harcama eklemez; farklı üründe aynı ID çakışır', async () => {
    const { sh } = mk(); const a = await sh.buy(1, 'tx-11111111', 'treatBasic'); expect(a).toMatchObject({ ok: true }); const b = await sh.buy(1, 'tx-11111111', 'treatBasic'); expect(b).toMatchObject({ ok: true, replay: true });
    expect((await sh.me(1)).inv.treatBasic).toBe(1); expect((await sh.me(1)).spent).toBe((a as any).price); expect(await sh.buy(1, 'tx-11111111', 'treatPro')).toEqual({ error: 'tx_conflict' });
  });
  it('kullanım: stok yoksa reddedilir; use→cancel ürünü geri verir (başarısız kullanım tüketmez); confirm sonrası iptal edilemez; tekrar tx ikinci kez düşmez', async () => {
    const { sh } = mk(); expect(await sh.use(1, 'tx-u0000001', 'treatPro')).toEqual({ error: 'none_owned' }); await sh.buy(1, 'tx-b0000001', 'treatPro');
    expect(await sh.use(1, 'tx-u0000002', 'treatPro')).toMatchObject({ ok: true }); expect((await sh.me(1)).inv.treatPro).toBe(0); expect(await sh.cancel(1, 'tx-u0000002')).toMatchObject({ ok: true }); expect((await sh.me(1)).inv.treatPro).toBe(1); await sh.cancel(1, 'tx-u0000002'); expect((await sh.me(1)).inv.treatPro).toBe(1);
    await sh.use(1, 'tx-u0000003', 'treatPro'); expect(await sh.use(1, 'tx-u0000003', 'treatPro')).toMatchObject({ replay: true }); expect((await sh.me(1)).inv.treatPro).toBe(0); await sh.confirm(1, 'tx-u0000003'); expect(await sh.cancel(1, 'tx-u0000003')).toEqual({ error: 'already_done' }); expect((await sh.me(1)).inv.treatPro).toBe(0);
  });
  it('disiplin paketi açma tek tx; içerik eklenir; ikinci açma stok yoksa reddedilir', async () => {
    const { sh } = mk(); await sh.buy(1, 'tx-p0000001', 'disciplinePack'); expect(await sh.openPack(1, 'tx-p0000002')).toMatchObject({ ok: true }); expect(await sh.openPack(1, 'tx-p0000002')).toMatchObject({ replay: true }); const inv = (await sh.me(1)).inv; expect([inv.disciplinePack, inv.yellowPardon, inv.redReduce]).toEqual([0, 3, 1]); expect(await sh.openPack(1, 'tx-p0000003')).toEqual({ error: 'none_owned' });
  });
  it('ödül/çevrimdışı stok: istemci yedeğindeki stok benimsenir; yedekte de yoksa kullanım reddedilir', async () => {
    const { sh, disc } = mk(); await disc.backupPut(7, { seq: 1, inv: { energyMid: 2 }, hist: [] }); expect(await sh.use(7, 'tx-r0000001', 'energyMid')).toMatchObject({ ok: true }); expect((await sh.me(7)).inv.energyMid).toBe(1); expect(await sh.use(7, 'tx-r0000002', 'treatPro')).toEqual({ error: 'none_owned' });
  });
  it('Google Play Billing: doğrulayıcı/anahtar yoksa KAPALI (hiçbir elmas verilmez)', async () => {
    const { sh } = mk(); await sh.setSkus({ dia_100: 100 }); expect(sh.billingReady()).toBe(false); expect(await sh.iapVerify(1, { sku: 'dia_100', token: 'tok-12345678', orderId: 'o1' })).toEqual({ error: 'billing_not_configured' }); expect(await sh.grants(1)).toEqual([]);
  });
  it('Billing akışı (sahte doğrulayıcı): doğrula→hak→claim→ack+consume; aynı token tekrar/başka hesap ödül vermez; iade negatif hak; geri yükleme', async () => {
    const calls: string[] = []; const { sh } = mk(okVer(calls)); await sh.setSkus({ dia_100: 100, 'bad sku': 5 }); expect(await sh.skus()).toEqual({ dia_100: 100 });
    expect(await sh.iapVerify(1, { sku: 'zzz_zzz', token: 'tok-12345678', orderId: 'o' })).toEqual({ error: 'unknown_sku' }); const v = await sh.iapVerify(1, { sku: 'dia_100', token: 'tok-12345678', orderId: 'o1' }); expect(v).toMatchObject({ ok: true, diamonds: 100 });
    expect(await sh.iapVerify(1, { sku: 'dia_100', token: 'tok-12345678', orderId: 'o1' })).toMatchObject({ replay: true }); expect(await sh.iapVerify(2, { sku: 'dia_100', token: 'tok-12345678', orderId: 'o1' })).toEqual({ error: 'token_owned_by_other' }); expect((await sh.grants(1)).length).toBe(1);
    expect((await sh.restore(1)).pending.length).toBe(1); expect(await sh.claim(1, (v as any).grantId)).toMatchObject({ ok: true, diamonds: 100 }); expect(await sh.claim(1, (v as any).grantId)).toMatchObject({ replay: true }); expect(calls).toEqual(['ack:tok-12345678', 'consume:tok-12345678']); expect((await sh.restore(1)).pending).toEqual([]);
    expect(await sh.iapRefund('tok-12345678')).toEqual({ ok: true, revoked: 100 }); expect(await sh.iapRefund('tok-12345678')).toEqual({ ok: true, revoked: 0 }); const g = await sh.grants(1); expect(g.find((x) => x.diamonds === -100)).toBeTruthy();
    const v2 = await sh.iapVerify(1, { sku: 'dia_100', token: 'tok-87654321', orderId: 'o2' }); expect(await sh.iapRefund('tok-87654321')).toMatchObject({ ok: true }); expect((await sh.grants(1)).find((x) => x.id === (v2 as any).grantId)).toMatchObject({ claimed: true, diamonds: 0 }); // alınmadan iade: hak iptal
  });
  it('bekleyen/geçersiz satın alma elmas vermez', async () => {
    const { sh } = mk({ verify: async () => ({ valid: true, state: 'pending' }), acknowledge: async () => {}, consume: async () => {} }); await sh.setSkus({ dia_100: 100 }); expect(await sh.iapVerify(1, { sku: 'dia_100', token: 'tok-pend0001', orderId: 'o' })).toEqual({ error: 'pending' }); expect(await sh.grants(1)).toEqual([]);
  });
  it('istemci: aynı tx ID yerelde de tek kez uygulanır; elmas ve stok doğru; yetersiz elmas düşmez', () => {
    const s = mkSave('M-TR-1'); s.diamonds = 100; const p = D.cfgOf(s).prices.treatBasic; expect(D.buyProduct(s, 'treatBasic', 'T1').ok).toBe(true); expect(D.buyProduct(s, 'treatBasic', 'T1')).toMatchObject({ ok: true, info: { replay: true } }); expect(s.diamonds).toBe(100 - p); expect(D.disc(s).inv.treatBasic).toBe(1);
    s.diamonds = 0; expect(D.buyProduct(s, 'treatPro', 'T2')).toEqual({ ok: false, err: 'common.insufficient' }); expect(D.disc(s).inv.treatPro).toBe(0); expect(D.buyProduct(s, 'treatPro', 'T2').ok).toBe(false); // başarısız işlem tx'i tüketmez
    D.disc(s).inv.energySmall = 1; const pl = s.players[0]; pl.fitness = 50; expect(D.applyProduct(s, 'energySmall', pl.id, 'U1').ok).toBe(true); expect(D.applyProduct(s, 'energySmall', pl.id, 'U1')).toMatchObject({ info: { replay: true } }); expect(pl.fitness).toBe(60); expect(D.disc(s).inv.energySmall).toBe(0);
    D.disc(s).inv.energySmall = 1; pl.fitness = 100; expect(D.applyProduct(s, 'energySmall', pl.id, 'U2')).toEqual({ ok: false, err: 'already_full' }); expect(D.disc(s).inv.energySmall).toBe(1); // başarısız kullanım ürünü tüketmez
  });
});
import { createApp } from '../server/src/app';
describe('42/64 mağaza HTTP', () => {
  it('katalog herkese açık (billing kapalı bildirilir); satın alma/envanter oturum ister; billing doğrulaması 401', async () => {
    const { app, server, stop } = createApp(new MemoryStore(), { jwtSecret: 't', adminToken: 'adm' }) as any; await new Promise<void>((r) => server.listen(0, r)); const base = `http://127.0.0.1:${server.address().port}`;
    const c: any = await (await fetch(base + '/api/shop/catalog')).json(); expect(c.billing).toBe(false); expect(c.products.length).toBe(Object.keys(S.DISC_PRODUCTS).length);
    expect((await fetch(base + '/api/shop/me')).status).toBe(401); expect((await fetch(base + '/api/shop/buy', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })).status).toBe(401);
    expect((await fetch(base + '/admin/shop-skus')).status).toBeGreaterThanOrEqual(401); stop(); server.close();
  });
});
