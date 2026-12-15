import { describe, it, expect } from 'vitest';
import { convertAccount, diamondsFromGold, priceToDiamond, dryRun, CLUB_MONEY } from '../shared/src';
describe('Aşama 70: iki para birimli ekonomi dönüşümü (saf kurallar)', () => {
  it('onaylı örnek: 10.000 dolar + 101 premium altın + 50 elmas → 10.000 Altın + 76 Elmas; premium sıfırlanır; arşiv kaydı', () => {
    const r = convertAccount({ money: 10_000, gold: 101, diamonds: 50 }, 4, 123); expect([r.money, r.diamonds, r.gold]).toEqual([10_000, 76, 0]); expect(r.eco2.before).toEqual({ money: 10_000, gold: 101, diamonds: 50 }); expect(r.eco2.addedDiamonds).toBe(26); expect(r.changed).toBe(true);
  });
  it('iki kez çalıştırma sonucu değiştirmez; büyük/sıfır/negatif/ondalık bakiyeler güvenli', () => {
    const a: any = { money: 22_484_130_466, gold: 0, diamonds: 11_100_000_000 }; const r1 = convertAccount(a, 4, 1); const r2 = convertAccount({ ...a, ...r1 }, 4, 2); expect(r2.changed).toBe(false); expect([r2.money, r2.diamonds]).toEqual([r1.money, r1.diamonds]); expect(r1.money).toBe(22_484_130_466);
    expect(convertAccount({}, 4).diamonds).toBe(0); expect(convertAccount({ money: -5, gold: -9, diamonds: 2.7 }, 4).diamonds).toBe(2); expect(() => convertAccount({ money: 1, gold: 9e15 * 8, diamonds: 9_007_199_254_740_000 }, 4)).toThrow();
  });
  it('fiyat dönüşümü: aşağı yuvarla, ücretli ≥1, ücretsiz 0; Market tarifesi örnek tarife ile birebir', () => {
    expect([150, 25, 100, 180, 400, 750, 1400, 3, 0].map((g) => priceToDiamond(g, 4))).toEqual([37, 6, 25, 45, 100, 187, 350, 1, 0]); expect([101, 100, 1, 0].map((g) => diamondsFromGold(g, 4))).toEqual([26, 25, 1, 0]);
    expect(CLUB_MONEY.map((o) => priceToDiamond(o.gold, 4))).toEqual([6, 25, 45, 100, 187, 350]);
  });
  it('dry-run raporu: toplamlar önce/sonra, anormal kayıtlar listelenir', () => {
    const d = dryRun([{ id: 1, money: 10_000, gold: 101, diamonds: 50 }, { id: 2, money: -1, gold: 4, diamonds: 0 }, { id: 3, money: 5, migrated: true }]); expect(d.totals.diamondsAfter).toBe(76 + 1); expect(d.totals.moneyBefore).toBe(10_005); expect(d.anomalies.map((x) => x.id)).toEqual([2]);
  });
});
