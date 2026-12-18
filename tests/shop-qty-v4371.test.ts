import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { MemoryStore } from '../server/src/store';
import { ShopService } from '../server/src/shop';
import { DiscService } from '../server/src/disc';
import * as D from '../web-app/src/game/discipline';
import { mkSave } from './simlib';

describe('V4.3.71 takviye satın alma: adet + onay', () => {
  it('sunucu: adet kadar envanter, birim×adet harcama, aynı tx tekrar uygulanmaz, 99 üstü kırpılır', async () => {
    const st = new MemoryStore(); const disc = new DiscService(st); const sh = new ShopService(st, () => disc.cfg(), () => 1); const unit = (await disc.cfg()).prices.treatBasic;
    const r: any = await sh.buy(1, 'tx-qty-0001', 'treatBasic', unit, 5); expect(r.ok).toBe(true); expect(r.price).toBe(unit * 5); expect(r.inv.treatBasic).toBe(5);
    const again: any = await sh.buy(1, 'tx-qty-0001', 'treatBasic', unit, 5); expect(again.replay).toBe(true); expect((await sh.me(1)).inv.treatBasic).toBe(5);
    const big: any = await sh.buy(1, 'tx-qty-0002', 'treatBasic', unit, 500); expect(big.inv.treatBasic).toBe(5 + 99); expect((await sh.buy(1, 'tx-qty-0003', 'treatBasic', unit + 1, 2) as any).error).toBe('price_mismatch');
  });
  it('istemci: adetli alımda Elmas birim×adet düşer; yetersizse hiçbir şey eklenmez', () => {
    const s = mkSave('M-TR-1'); s.diamonds = 1000; const p = D.cfgOf(s).prices.treatBasic; expect(D.buyProduct(s, 'treatBasic', 'Q1', 4)).toMatchObject({ ok: true }); expect(s.diamonds).toBe(1000 - 4 * p); expect(D.disc(s).inv.treatBasic).toBe(4);
    s.diamonds = p * 2; expect(D.buyProduct(s, 'treatBasic', 'Q2', 3)).toEqual({ ok: false, err: 'common.insufficient' }); expect(D.disc(s).inv.treatBasic).toBe(4); expect(D.buyProduct(s, 'treatBasic', 'Q3')).toMatchObject({ ok: true }); expect(D.disc(s).inv.treatBasic).toBe(5);
  });
  it('arayüz: onay penceresi, adet +/−/+5/+10/Maks, toplam ve sonrası görünür; window.confirm yok', () => {
    const s = readFileSync('web-app/src/screens/productPanel.tsx', 'utf8'); for (const k of ["Satın alma onayı", "Onayla ve Satın Al", "Maks", "Satın alma sonrası", "setBq({ k, n: 1 })"]) expect(s).toContain(k); expect(s).not.toMatch(/window\.confirm|[^a-zA-Z.]confirm\(/);
  });
});
