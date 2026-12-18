// V4.0.7 Aşama 39: Market katalog sabitleri. GERÇEK ödeme fiyatı burada DEĞİLDİR: Google Play kataloğundan yerelleştirilmiş gelir (sabit TL ödeme fiyatı gösterilmez).
// Aşağıdaki `refTL` yalnız ilk test kataloğu önerisidir (yönetim/ekonomi testiyle değişir); arayüzde ödeme fiyatı olarak GÖSTERİLMEZ.
export interface IapProduct { id: string; amount: number; bonus: number; refTL: number }
/** Miktarlar bonus DAHİL toplamdır (iki kez eklenmez). */
export const GOLD_IAP: IapProduct[] = [
  { id: 'gold_100', amount: 100, bonus: 0, refTL: 29.99 }, { id: 'gold_220', amount: 220, bonus: 20, refTL: 59.99 }, { id: 'gold_600', amount: 600, bonus: 100, refTL: 149.99 },
  { id: 'gold_1250', amount: 1250, bonus: 250, refTL: 299.99 }, { id: 'gold_2700', amount: 2700, bonus: 700, refTL: 599.99 }, { id: 'gold_6000', amount: 6000, bonus: 2000, refTL: 1199.99 }];
export const DIAMOND_IAP: IapProduct[] = [
  { id: 'dia_25', amount: 25, bonus: 0, refTL: 19.99 }, { id: 'dia_55', amount: 55, bonus: 0, refTL: 39.99 }, { id: 'dia_150', amount: 150, bonus: 0, refTL: 99.99 },
  { id: 'dia_320', amount: 320, bonus: 0, refTL: 199.99 }, { id: 'dia_700', amount: 700, bonus: 0, refTL: 399.99 }, { id: 'dia_1500', amount: 1500, bonus: 0, refTL: 749.99 }];
/** Kulüp Parası: gerçek para değil, ALTIN harcaması. Menajer seviyesine göre açılır; haftalık alım limiti yönetilebilir (varsayılanlar test değeridir). */
export interface ClubMoneyOpt { money: number; gold: number; minLevel: number }
export const CLUB_MONEY: ClubMoneyOpt[] = [{ money: 10_000, gold: 25, minLevel: 1 }, { money: 50_000, gold: 100, minLevel: 1 }, { money: 100_000, gold: 180, minLevel: 3 }, { money: 250_000, gold: 400, minLevel: 6 }, { money: 500_000, gold: 750, minLevel: 10 }, { money: 1_000_000, gold: 1400, minLevel: 15 }];
export const CLUB_MONEY_WEEKLY_CAP = 2_000_000;
/** Kulüp parası alım penceresi: haftalık (Pazartesi 00:00 İstanbul) anahtar. */
export const weekKeyIst = (t: number) => { const d = Math.floor((t + 3 * 3600_000) / 86_400_000); return Math.floor((d + 3) / 7); };
/** Paket avantajı: en küçük paketin Elmas başına GERÇEK (yerelleştirilmiş) fiyatına göre yüzde. Fiyatlar yoksa null (uydurma yüzde gösterilmez). 25'lik paket: rozet yok. */
export function diamondAdvantage(prices: Record<string, number> | null | undefined): Record<string, number | null> {
  const out: Record<string, number | null> = {}; const base = DIAMOND_IAP[0]; const bp = prices?.[base.id] ?? 0;
  for (const p of DIAMOND_IAP) { const pr = prices?.[p.id] ?? 0; out[p.id] = p.id === base.id || !(bp > 0) || !(pr > 0) ? null : Math.max(0, Math.round((1 - pr / p.amount / (bp / base.amount)) * 100)); }
  return out;
}
export const DIAMOND_BADGE: Record<string, 'recommended' | 'best'> = { dia_320: 'recommended', dia_1500: 'best' };
