import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { MemoryStore } from '../server/src/store';
import { ShopService } from '../server/src/shop';
import { DiscService } from '../server/src/disc';
import { DIAMOND_IAP, DISC_PRODUCTS, diamondAdvantage } from '@fi/shared';

const mk = async (now = 1000) => { const st = new MemoryStore(); const disc = new DiscService(st); const sh = new ShopService(st, () => disc.cfg(), () => now); await sh.claimStarter(999, 0, true); /* since=now'u kilitler */ return { st, disc, sh }; };

describe('V4.3.120 Elmas fiyatları ve avantajları', () => {
  it('altı paket: kimlik/miktar korunur, TL referans fiyatları istenen değerler; en yüksek 749,99', () => {
    expect(DIAMOND_IAP.map((p) => [p.id, p.amount, p.refTL])).toEqual([['dia_25', 25, 19.99], ['dia_55', 55, 39.99], ['dia_150', 150, 99.99], ['dia_320', 320, 199.99], ['dia_700', 700, 399.99], ['dia_1500', 1500, 749.99]]);
    expect(Math.max(...DIAMOND_IAP.map((p) => p.refTL))).toBe(749.99);
  });
  it('avantaj yüzdeleri gerçek fiyatlardan hesaplanır: 9/17/22/29/37; 25\'lik rozetsiz; fiyat yoksa null', () => {
    const pr = Object.fromEntries(DIAMOND_IAP.map((p) => [p.id, Math.round(p.refTL * 1e6)])); const a = diamondAdvantage(pr);
    expect([a.dia_25, a.dia_55, a.dia_150, a.dia_320, a.dia_700, a.dia_1500]).toEqual([null, 9, 17, 22, 29, 37]);
    expect(Object.values(diamondAdvantage(null)).every((v) => v === null)).toBe(true);
    const usd = Object.fromEntries(DIAMOND_IAP.map((p) => [p.id, Math.round(p.refTL / 30 * 1e6)])); expect(diamondAdvantage(usd).dia_1500).toBe(37); // para biriminden bağımsız
  });
  it('arayüz: Önerilen (320) / En Avantajlı Paket (1500), kompakt Satın Al, billing yoksa kapalı, sahte başarı yok, sabit ödeme fiyatı yok', () => {
    const m = readFileSync('web-app/src/screens/market.tsx', 'utf8'); for (const k of ['Önerilen', 'En Avantajlı Paket', 'Satın Al', 'disabled={!can']) expect(m).toContain(k);
    const sh = readFileSync('shared/src/marketCatalog.ts', 'utf8'); expect(sh).toMatch(/dia_320: 'recommended'/); expect(sh).toMatch(/dia_1500: 'best'/);
    const pb = readFileSync('web-app/src/game/playBilling.ts', 'utf8'); expect(pb).toContain('/api/shop/iap/verify'); expect(pb.indexOf('iap/verify')).toBeLessThan(pb.indexOf('return { ok: true'));
  });
});
describe('V4.3.120 başlangıç takviye hediyesi (sunucu)', () => {
  it('yeni hesap: etkin HER takviye çeşidinden tam 7; bildirim için granted:true; envanter çeşit başına 7', async () => {
    const { sh } = await mk(); const r: any = await sh.claimStarter(5, 2000, false); expect(r.granted).toBe(true);
    const ids = Object.keys(DISC_PRODUCTS); expect(ids.length).toBe(20); for (const id of ids) expect(r.inv[id]).toBe(7); expect(Object.keys(r.items).length).toBe(20);
    expect((await sh.me(5)).inv.speed24).toBe(7);
  });
  it('tek seferlik: tekrar giriş / başka cihaz / yeni kulüp / yeni sezon aynı istek → ikinci kez verilmez', async () => {
    const { sh } = await mk(); await sh.claimStarter(5, 2000, false); for (let i = 0; i < 5; i++) { const r: any = await sh.claimStarter(5, 2000, false); expect(r.granted).toBe(false); } expect((await sh.me(5)).inv.treatBasic).toBe(7);
  });
  it('eşzamanlı 25 istek: toplam hâlâ 7', async () => {
    const { sh } = await mk(); const rs: any[] = await Promise.all(Array.from({ length: 25 }, () => sh.claimStarter(6, 2000, false)));
    expect(rs.filter((r) => r.granted).length).toBe(1); expect((await sh.me(6)).inv.energyTeam).toBe(7);
  });
  it('mevcut envanter korunur (üstüne eklenir, sıfırlanmaz); kapalı ürün verilmez; hediye kullanılmaz/harcanmaz', async () => {
    const { st, disc, sh } = await mk(); const unit = (await disc.cfg()).prices.treatBasic; await sh.buy(7, 'tx-own-00001', 'treatBasic', unit, 3);
    const c: any = await disc.cfg(); const off = { ...c, enabled: { ...c.enabled, scoutPack: false } }; const sh2 = new ShopService(st, async () => off, () => 1000);
    const r: any = await sh2.claimStarter(7, 2000, false); expect(r.inv.treatBasic).toBe(10); expect(r.inv.scoutPack).toBeUndefined(); expect(r.inv.speed1).toBe(7); expect((await sh2.me(7)).spent).toBe(unit * 3);
  });
  it('geriye dönük yok: sunucu özelliği açmadan ÖNCE açılmış hesap ve misafir hesap hak kazanmaz', async () => {
    const { sh } = await mk(5000); const old: any = await sh.claimStarter(8, 100, false); expect(old).toMatchObject({ granted: false, eligible: false }); expect(Object.keys((await sh.me(8)).inv).length).toBe(0);
    const g: any = await sh.claimStarter(9, 9000, true); expect(g.granted).toBe(false); expect(g.eligible).toBe(false);
  });
  it('varsayılan SKU eşlemesi Elmas ürünleridir; istemci: hediye penceresi metni, düğmeler ve tek seferlik anahtar', async () => {
    const { sh } = await mk(); expect(await sh.skus()).toMatchObject({ dia_25: 25, dia_1500: 1500 });
    const u = readFileSync('web-app/src/ui/StarterGift.tsx', 'utf8'); for (const k of ['Hoş Geldin Menajer!', 'Başlangıç hediyesi olarak her takviye çeşidinden 7 adet hesabına eklendi.', 'Takviyelerim', 'Devam Et', "tab: 'takviyeler'", '/api/shop/starter']) expect(u).toContain(k);
    expect(u).not.toMatch(/window\.confirm|[₺€]|\bTL\b/);
  });
});
