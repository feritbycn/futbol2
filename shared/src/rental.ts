// V4.0.7 Aşama 28: maç hazırlığında geçici oyuncu kiralama (3/2/1 maç). Saf kurallar — sunucu ve istemci aynı kodu kullanır.
import { hashString } from './rng';
export interface RentalOpt { matches: number; minBoost: number; maxBoost: number }
export interface RentalCfg { enabled: boolean; options: RentalOpt[]; cap: number; dailyAdMax: number; firstFree: boolean; offerTtlMin: number; maxActiveDays: number; version: number; updatedAt: number; by: string }
export const RENTAL_DEFAULTS: RentalCfg = { enabled: true, options: [{ matches: 3, minBoost: 3, maxBoost: 5 }, { matches: 2, minBoost: 6, maxBoost: 9 }, { matches: 1, minBoost: 10, maxBoost: 14 }], cap: 95, dailyAdMax: 3, firstFree: true, offerTtlMin: 30, maxActiveDays: 14, version: 1, updatedAt: 0, by: '' };
export function validateRental(c: Partial<RentalCfg>): string[] {
  const e: string[] = []; if (c.options !== undefined) { const o = c.options; if (!Array.isArray(o) || o.length < 1 || o.length > 5 || o.some((x) => !x || !Number.isInteger(x.matches) || x.matches < 1 || x.matches > 10 || !(x.minBoost >= 0) || x.maxBoost < x.minBoost || x.maxBoost > 40) || new Set(o.map((x) => x.matches)).size !== o.length) e.push('options'); }
  if (c.cap !== undefined && !(Number.isInteger(c.cap) && c.cap >= 60 && c.cap <= 99)) e.push('cap'); if (c.dailyAdMax !== undefined && !(Number.isInteger(c.dailyAdMax) && c.dailyAdMax >= 0 && c.dailyAdMax <= 10)) e.push('dailyAdMax');
  if (c.offerTtlMin !== undefined && !(Number.isInteger(c.offerTtlMin) && c.offerTtlMin >= 5 && c.offerTtlMin <= 720)) e.push('offerTtlMin'); if (c.maxActiveDays !== undefined && !(Number.isInteger(c.maxActiveDays) && c.maxActiveDays >= 1 && c.maxActiveDays <= 60)) e.push('maxActiveDays');
  for (const k of ['enabled', 'firstFree'] as const) if (c[k] !== undefined && typeof c[k] !== 'boolean') e.push(k); return e;
}
export interface RentalOffer { id: string; matches: number; boost: number; expiresAt: number; window: number }
/** Teklifler (hesap, zaman penceresi) için belirlidir: aynı pencerede aynı kimlik/değer; pencere bitince süresi dolar. */
export function rentalOffers(uid: number, now: number, cfg: RentalCfg): RentalOffer[] {
  const ttl = cfg.offerTtlMin * 60_000, w = Math.floor(now / ttl);
  return cfg.options.map((o) => { const h = hashString(`rent:${uid}:${w}:${o.matches}`); const span = o.maxBoost - o.minBoost; const boost = o.minBoost + (span > 0 ? h % (span + 1) : 0); return { id: `ro${w.toString(36)}-${o.matches}-${(h % 46656).toString(36)}`, matches: o.matches, boost, expiresAt: (w + 1) * ttl, window: w }; });
}
/** Kiralık oyuncunun GEN'i: asıl oyuncu + boost, tavan cap. */
export const rentalOvr = (base: number, boost: number, cap: number) => Math.min(cap, base + boost);
