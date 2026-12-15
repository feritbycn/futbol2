// V4.0.7 Aşama 36: serbest satış fiyatı, geçerli basamaklarda. Satıcı fiyatı kendi belirler; alış fiyatına bağlı kâr sınırı / zorunlu satış fiyatı YOKTUR.
export const PRICE_LADDER: [number, number, number][] = [[100, 1_000, 50], [1_000, 10_000, 500], [10_000, 100_000, 1_000], [100_000, 1_000_000, 5_000], [1_000_000, 10_000_000, 25_000], [10_000_000, Infinity, 100_000]];
export const MIN_LIST_PRICE = 100;
/** Fiyatın bulunduğu aralığın basamağı (aralığın altı → null). */
export function priceStep(price: number): number | null { for (const [lo, hi, st] of PRICE_LADDER) if (price >= lo && price < hi) return st; return null; }
/** Tam sayı, en az MIN_LIST_PRICE ve ilgili basamağın katı olmalı: 11.000 ve 12.000 geçerli; 11.000,10 ve 11.007 geçersiz. */
export function isValidPrice(price: unknown): price is number { if (typeof price !== 'number' || !Number.isSafeInteger(price) || price < MIN_LIST_PRICE) return false; const st = priceStep(price); return st != null && price % st === 0; }
/** Verilen değere en yakın geçerli fiyatlar (alt/üst). */
export function nearestValid(price: number): { down: number; up: number } { let p = Math.max(MIN_LIST_PRICE, Math.floor(price)); while (!isValidPrice(p)) p--; let u = Math.max(MIN_LIST_PRICE, Math.ceil(price)); while (!isValidPrice(u)) u++; return { down: p, up: u }; }
