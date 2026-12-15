import { describe, it, expect } from 'vitest';
import * as P from '../web-app/src/game/packs';
import * as K from '../web-app/src/game/cards';
import * as G from '../web-app/src/game/state';
import { PACKS, PACK_TYPES, probSum, rollOvr, rarityOf, createRng } from '@fi/shared';
import { mkSave } from './simlib';
import { applyEcoCfg } from '../web-app/src/game/ecoCfg';
// Bu dosya ALTIN ile ödeme modunu sınar (yönetimden para birimi 'gold' seçilmiş); $ modu tests/packs-eco-v407.test.ts içinde.
applyEcoCfg({ packs: { bronze: 'gold', silver: 'gold', gold: 'gold' } });

describe('futbolcu paketleri', () => {
  it('her paketin olasılıkları %100; aralıklar GEN sınırları içinde; premium 90 GEN %3', () => {
    for (const t of PACK_TYPES) { const d = PACKS[t]; expect(probSum(d)).toBe(100); for (const [a, b] of d.table) { expect(a).toBeGreaterThanOrEqual(d.ovr[0]); expect(b).toBeLessThanOrEqual(d.ovr[1]); } }
    expect(PACKS.premium.table.at(-1)).toEqual([90, 90, 3]); expect(PACKS.bronze.cost).toBe(10); expect(PACKS.silver.cost).toBe(25); expect(PACKS.gold.cost).toBe(60); expect(PACKS.premium.cost).toBe(150);
  });
  it('10.000 premium açılışta 90 GEN oranı ≈ %3 (garanti/pity yok), dağılım tabloya uyar', () => {
    const r = createRng('stat'); let n90 = 0, n8 = 0, n7 = 0, n85 = 0; const N = 10000; for (let i = 0; i < N; i++) { const o = rollOvr(PACKS.premium, r.next(), r.next()); if (o === 90) n90++; else if (o >= 85) n85++; else if (o >= 80) n8++; else n7++; }
    expect(n90 / N).toBeGreaterThan(0.02); expect(n90 / N).toBeLessThan(0.04); expect(n7 / N).toBeGreaterThan(0.6); expect(n7 / N).toBeLessThan(0.7); expect(n8 / N).toBeGreaterThan(0.22); expect(n85 / N).toBeGreaterThan(0.05);
  });
  it('satın alma: altın düşer, envantere girer; yetersiz altında hiçbir şey değişmez; istemci fiyatı reddedilir', () => {
    const s = mkSave('M-TR-4'); (s as any).diamonds = 10; expect(P.buy(s, 'silver').ok).toBe(true); expect((s as any).diamonds).toBe(4); expect(P.pOf(s).inv.length).toBe(1); expect(P.pOf(s).inv[0].probVersion).toBe(1);
    expect(P.buy(s, 'premium')).toMatchObject({ ok: false, err: 'no_diamond' }); expect((s as any).diamonds).toBe(4); expect(P.buy(s, 'gold', 'store', 1)).toMatchObject({ ok: false, err: 'price_changed' });
  });
  it('açma: tek işlemde paket tüketilir ve futbolcu gelir; tekrar açma aynı sonucu verir, çoğaltmaz; sonuç önceden belirlenmiş', () => {
    const s = mkSave('M-TR-4'); (s as any).diamonds = 500; const pk = P.buy(s, 'premium').pack!; const pre = P.preview(s, pk); const n0 = s.players.length;
    const r = P.open(s, pk.id); expect(r.ok).toBe(true); expect(s.players.length).toBe(n0 + 1); expect(r.rec!.ovr0).toBeGreaterThanOrEqual(pre.ovr - 6); expect(r.player!.ovr).toBeGreaterThanOrEqual(60); expect(P.pOf(s).inv.length).toBe(0);
    const again = P.open(s, pk.id); expect(again.again).toBe(true); expect(again.rec!.playerId).toBe(r.rec!.playerId); expect(s.players.length).toBe(n0 + 1);
    const s2 = mkSave('M-TR-4'); s2.username = s.username; (s2 as any).gold = 500; const pk2 = P.buy(s2, 'premium').pack!; expect(pk2.id).toBe(pk.id); expect(P.preview(s2, pk2)).toEqual(pre); // aynı paket kimliği → aynı sonuç (cihaz/kayıt değişse de)
  });
  it('kadro dolu: açılmaz ve paket tüketilmez; mevki paketi doğru mevkide; genç/tecrübeli yaş aralığı', () => {
    const s = mkSave('M-TR-4'); (s as any).diamonds = 500; const g = P.buy(s, 'gk').pack!; const y = P.buy(s, 'youth').pack!; const v = P.buy(s, 'veteran').pack!;
    const full = s.players.length; while (s.players.length < 400) s.players.push({ ...s.players[0], id: `x${s.players.length}` }); expect(P.open(s, g.id)).toMatchObject({ ok: false, err: 'squad_full' }); expect(P.pOf(s).inv.length).toBe(3); s.players.length = full;
    expect(P.open(s, g.id).player!.position).toBe('GK'); const ya = P.open(s, y.id).player!.age; expect(ya).toBeGreaterThanOrEqual(17); expect(ya).toBeLessThanOrEqual(21); const va = P.open(s, v.id).player!.age; expect(va).toBeGreaterThanOrEqual(29);
  });
  it('geçmiş/albüm: işlem kimliği, başlangıç GEN ve nadirlik değişmez (antrenmanla artsa da); satılsa da albümde kalır', () => {
    const s = mkSave('M-TR-4'); (s as any).diamonds = 500; const r = P.open(s, P.buy(s, 'gold').pack!.id); const h = P.pOf(s).hist[0]; expect(h.txId).toBe(`open:${h.packId}`); const o0 = h.ovr0; r.player!.ovr = 99; expect(P.pOf(s).hist[0].ovr0).toBe(o0); expect(P.pOf(s).hist[0].rarity).toBe(rarityOf(o0));
    s.players = s.players.filter((p) => p.id !== r.player!.id); expect(P.album(s).total).toBe(1);
  });
  it('altın yoksa paket alınamaz; ücretsiz kaynak paketleri (görev/şampiyonluk)', () => {
    const s = mkSave('M-TR-4'); (s as any).diamonds = 0; expect(P.goldOf(s)).toBe(0); expect(P.buy(s, 'premium')).toMatchObject({ ok: false, err: 'no_diamond' });
    const pk = P.grantPack(s, 'bronze', 'goal:w_play'); expect(pk.cost).toBe(0); void G;
  });
});
