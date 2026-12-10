// Kiralama pazarı (şartname 56–60): fiyat matrisi, süre sınırları, limitler. TÜM TUTARLAR SANAL KARİYER TL'sidir (gerçek para değil).
export type LoanMatches = 1 | 3 | 5 | 10;
export const LOAN_TERMS: LoanMatches[] = [1, 3, 5, 10];
export const LOAN_PRICE_VERSION = 1;
/** GEN bandı → [1, 3, 5, 10 maç] */
export const LOAN_PRICES: { min: number; max: number; p: [number, number, number, number] }[] = [
  { min: 70, max: 74, p: [1000, 2700, 4000, 7500] },
  { min: 75, max: 79, p: [2500, 6500, 10000, 18000] },
  { min: 80, max: 84, p: [5000, 13500, 20000, 37500] },
  { min: 85, max: 89, p: [10000, 27000, 40000, 75000] },
  { min: 90, max: 99, p: [15000, 40000, 60000, 110000] },
];
/** Azami oyun günü (hangisi önce dolarsa kiralama biter); sezon sonu da üst sınırdır. */
export const LOAN_MAX_DAYS: Record<LoanMatches, number> = { 1: 10, 3: 20, 5: 30, 10: 60 };
export const LOAN_LIMITS = { active: 3, ninety: 1, minOvr: 70, maxOvr: 90, priceMinMul: 0.9, priceMaxMul: 1.15 };
/** Kullanıcılar arası mod (varsayılan KAPALI): komisyon %10 ve gerçek-gün süreleri. */
export const USER_LOAN = { commissionPct: 10, realDays: { 1: 2, 3: 4, 5: 7, 10: 14 } as Record<LoanMatches, number>, priceBand: [0.8, 1.2] as [number, number], listingTtlH: 24 };
export const bandOf = (ovr: number) => LOAN_PRICES.find((b) => ovr >= b.min && ovr <= b.max) ?? null;
/** Baz matris fiyatı; yaş/potansiyele göre ±%10 sınırlı ayar. Sunucu/istemci aynı fonksiyonla yeniden hesaplar (istemci fiyatına güvenilmez). */
export function loanPrice(ovr: number, term: LoanMatches, age = 26, potential = ovr): number | null {
  const b = bandOf(ovr); if (!b) return null; const i = LOAN_TERMS.indexOf(term); if (i < 0) return null; const base = b.p[i];
  const adj = 1 + Math.max(-0.1, Math.min(0.1, (potential - ovr) * 0.01 + (26 - age) * 0.004)); return Math.round(base * adj / 50) * 50;
}
export const commission = (price: number, pct = USER_LOAN.commissionPct) => { const fee = Math.round(price * pct / 100); return { fee, net: price - fee }; };
