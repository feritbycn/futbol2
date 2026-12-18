import { marketValue } from './economy';
/** 17–20: Anonim global transfer pazarı — saf kurallar (istemci önizleme + sunucu doğrulama aynı fonksiyonu kullanır). */
export const GM = { poolCount: 5, minPct: 0.8, maxPct: 1.2, commission: 0.05, delayMinMs: 5 * 60_000, delayMaxMs: 15 * 60_000, refreshMs: 5 * 60_000, listingMs: 24 * 3600_000, maxActivePerUser: 5, newAccountMs: 24 * 3600_000, newAccountMaxPrice: 250_000, hourlyListLimit: 10 } as const;
export const POOLS = ['A', 'B', 'C', 'D', 'E'] as const; export type Pool = (typeof POOLS)[number];
/** Varlık kaynağı: yalnız ücretsiz/kazanılmış kaynaklar global pazara uygun. Bilinmeyen kaynak → incelemeye alınır. */
export type AssetSource = 'normal_transfer' | 'academy' | 'sports_reward' | 'free_pack' | 'paid_pack' | 'paid_guaranteed' | 'paid_dev' | 'unknown';
export const ELIGIBLE_SOURCES: AssetSource[] = ['normal_transfer', 'academy', 'sports_reward', 'free_pack', 'paid_pack', 'paid_guaranteed']; // V4.3.44: paketten çıkan geçerli kartlar (bronz/gümüş/altın/özel/diğer) paket kökenli diye dışlanmaz; ücretli GELİŞTİRME (paid_dev) bağlı kalır
export type Eligibility = 'eligible' | 'career_bound' | 'review';
export const eligibility = (src: AssetSource | string | undefined): Eligibility => (ELIGIBLE_SOURCES.includes(src as AssetSource) ? 'eligible' : src === 'paid_dev' ? 'career_bound' : 'review');
export interface Snap { ovr: number; age: number; potential: number; seasonsLeft: number; position: string; nationality: string; gender: 'M' | 'F'; stars?: number; upg?: { total: number; pts: Record<string, number> } }
/** Fiyat referansı (sunucu hesaplar; istemci değerine güvenilmez). */
export const refValue = (p: Snap) => Math.max(1000, Math.round(marketValue(p.ovr, p.age, p.potential, Math.max(1, p.seasonsLeft), 50)));
export const priceBand = (ref: number) => ({ min: Math.ceil(ref * GM.minPct), max: Math.floor(ref * GM.maxPct) });
export const commissionOf = (price: number) => Math.round(price * GM.commission);
export const netOf = (price: number) => price - commissionOf(price);
/** İlan yayın gecikmesi 5–15 dk (u∈[0,1) sunucu rastgelesi). */
export const publishDelay = (u: number) => GM.delayMinMs + Math.floor(Math.min(0.999999, Math.max(0, u)) * (GM.delayMaxMs - GM.delayMinMs));
/** Alıcıya havuz: sunucu atar (kimlikten deterministik), elle değiştirilemez. */
export function poolFor(userIdRaw: string | number): Pool { const userId = String(userIdRaw); /* V4.3.83: sunucuda kullanıcı ID'si sayıdır; metne çevrilmezse herkes aynı havuza düşüyordu */ let h = 2166136261; for (let i = 0; i < userId.length; i++) { h ^= userId.charCodeAt(i); h = Math.imul(h, 16777619); } return POOLS[(h >>> 0) % POOLS.length]; }
/** Satıcıya görünmeyen/gösterilmeyen havuz: ilan, satıcının havuzundan farklı bir havuza yerleşir. */
export function listingPool(sellerId: string, listingId: string): Pool { const sp = poolFor(sellerId); let h = 2166136261; for (let i = 0; i < listingId.length; i++) { h ^= listingId.charCodeAt(i); h = Math.imul(h, 16777619); } const others = POOLS.filter((p) => p !== sp); return others[(h >>> 0) % others.length]; }
export const refreshSlot = (now: number) => Math.floor(now / GM.refreshMs);
