// V4.0.7 Aşama 30: yeni menajer 7 günlük ödül takvimi + küçük günlük ücretsiz hediye. Saf kurallar (sunucu + istemci).
export type StarterKind = 'money' | 'diamonds' | 'pack' | 'player';
export interface StarterDay { kind: StarterKind; amount?: number; pack?: 'bronze' | 'silver' | 'gold'; minOvr?: number; maxOvr?: number }
export interface StarterCfg { enabled: boolean; days: StarterDay[]; gift: { enabled: boolean; money: number }; version: number; updatedAt: number; by: string }
export const STARTER_DEFAULTS: StarterCfg = { enabled: true, days: [{ kind: 'money', amount: 25_000 }, { kind: 'diamonds', amount: 10 }, { kind: 'pack', pack: 'silver' }, { kind: 'money', amount: 50_000 }, { kind: 'diamonds', amount: 20 }, { kind: 'pack', pack: 'gold' }, { kind: 'player', minOvr: 70, maxOvr: 75 }], gift: { enabled: true, money: 3_000 }, version: 1, updatedAt: 0, by: '' };
export function validateStarter(c: Partial<StarterCfg>): string[] {
  const e: string[] = []; if (c.days !== undefined) { const d = c.days; if (!Array.isArray(d) || d.length !== 7) e.push('days'); else d.forEach((x, i) => { const ok = x && (x.kind === 'money' ? Number.isInteger(x.amount) && x.amount! > 0 && x.amount! <= 1_000_000 : x.kind === 'diamonds' ? Number.isInteger(x.amount) && x.amount! > 0 && x.amount! <= 500 : x.kind === 'pack' ? ['bronze', 'silver', 'gold'].includes(x.pack as string) : x.kind === 'player' ? Number.isInteger(x.minOvr) && Number.isInteger(x.maxOvr) && x.minOvr! >= 50 && x.maxOvr! >= x.minOvr! && x.maxOvr! <= 85 : false); if (!ok) e.push(`day${i + 1}`); }); }
  if (c.gift !== undefined && (!c.gift || typeof c.gift.enabled !== 'boolean' || !Number.isInteger(c.gift.money) || c.gift.money < 0 || c.gift.money > 50_000)) e.push('gift'); if (c.enabled !== undefined && typeof c.enabled !== 'boolean') e.push('enabled'); return e;
}

// V4.3.250 — 7 günlük hediye takvimi: sürekli döngü, günde tek ödül. Eski "yeni menajer takvimi" kayıtları (yukarıdaki türler) yalnız geçmiş mutabakatı ve bekleyen teslimler için okunur.
import { PACK_TYPES, type PackType } from './packs';
import type { ProductId } from './v2/discipline';
export type BundleId = 'condition' | 'training' | 'health' | 'morale' | 'discipline';
/** Hediye paketleri yeni bir ürün değildir: mevcut takviyelerden oluşur ve mevcut takviye envanterine girer. */
export const GIFT_BUNDLES: Record<BundleId, { tr: string; en: string; items: Partial<Record<ProductId, number>> }> = {
  condition: { tr: 'Kondisyon Paketi', en: 'Fitness Pack', items: { energySmall: 2, energyMid: 1 } },
  training: { tr: 'Antrenman Paketi', en: 'Training Pack', items: { trainFocus: 2 } },
  health: { tr: 'Sağlık Paketi', en: 'Health Pack', items: { treatBasic: 2 } },
  morale: { tr: 'Moral Paketi', en: 'Morale Pack', items: { moraleIndiv: 3 } },
  discipline: { tr: 'Disiplin Paketi', en: 'Discipline Pack', items: { yellowPardon: 1, defenseFile: 1 } },
};
export type DailyReward = { kind: 'money'; amount: number } | { kind: 'diamonds'; amount: number } | { kind: 'bundle'; bundle: BundleId; qty: number } | { kind: 'pack'; pack: PackType };
export interface DailyCfg { enabled: boolean; days: DailyReward[]; version: number; updatedAt: number; by: string }
export const DAILY_SOURCE = 'Günlük Giriş Hediyesi';
export const DAILY_DEFAULTS: DailyCfg = { enabled: true, days: [{ kind: 'money', amount: 2_500 }, { kind: 'diamonds', amount: 5 }, { kind: 'bundle', bundle: 'condition', qty: 1 }, { kind: 'money', amount: 5_000 }, { kind: 'diamonds', amount: 10 }, { kind: 'bundle', bundle: 'training', qty: 1 }, { kind: 'pack', pack: 'gold' }], version: 1, updatedAt: 0, by: '' };
/** Yalnız bilinen alanlar alınır; geçersizse null. */
export function normDaily(x: any): DailyReward | null {
  const int = (v: any, a: number, z: number) => Number.isInteger(v) && v >= a && v <= z;
  if (x?.kind === 'money') return int(x.amount, 1, 1_000_000) ? { kind: 'money', amount: x.amount } : null; if (x?.kind === 'diamonds') return int(x.amount, 1, 500) ? { kind: 'diamonds', amount: x.amount } : null;
  if (x?.kind === 'bundle') return Object.prototype.hasOwnProperty.call(GIFT_BUNDLES, x.bundle) && int(x.qty, 1, 10) ? { kind: 'bundle', bundle: x.bundle, qty: x.qty } : null; if (x?.kind === 'pack') return (PACK_TYPES as readonly string[]).includes(x.pack) ? { kind: 'pack', pack: x.pack } : null; return null;
}
export const bundleItems = (b: BundleId, qty = 1): Partial<Record<ProductId, number>> => Object.fromEntries(Object.entries(GIFT_BUNDLES[b].items).map(([k, n]) => [k, (n as number) * qty]));
export const PACK_NAME: Record<PackType, [string, string]> = { bronze: ['Bronz', 'Bronze'], silver: ['Gümüş', 'Silver'], gold: ['Altın', 'Gold'], premium: ['Premium', 'Premium'], gk: ['Kaleci', 'Goalkeeper'], def: ['Defans', 'Defender'], mid: ['Orta Saha', 'Midfielder'], fwd: ['Forvet', 'Forward'], wing: ['Kanat', 'Winger'], youth: ['Genç', 'Youth'], veteran: ['Tecrübeli', 'Veteran'] };
export function dailyName(r: DailyReward, day = 0, tr = true): string {
  if (r.kind === 'money') return `${r.amount.toLocaleString(tr ? 'tr-TR' : 'en-US')} ${tr ? 'Altın' : 'Gold'}`; if (r.kind === 'diamonds') return `${r.amount.toLocaleString(tr ? 'tr-TR' : 'en-US')} ${tr ? 'Elmas' : 'Diamonds'}`;
  if (r.kind === 'bundle') return `${r.qty > 1 ? `${r.qty} × ` : ''}${GIFT_BUNDLES[r.bundle][tr ? 'tr' : 'en']}`; return day === 7 ? (tr ? 'Özel Futbolcu Paketi' : 'Special Player Pack') : tr ? `${PACK_NAME[r.pack][0]} Futbolcu Paketi` : `${PACK_NAME[r.pack][1]} Player Pack`;
}
