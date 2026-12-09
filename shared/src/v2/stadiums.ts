// Şartname 34–38: stadyum modelleri, sınırsız geliştirme, kalite yıldızı, takas.
export interface StadiumModel { id: string; name: string; capacity: number; stars: number; price: number; levelGain: number }
const GAINS = [100, 200, 350, 500, 750, 1000, 1250, 1500, 2000, 2500];
const M: [string, string, number, number, number][] = [
  ['neighborhood', 'Mahalle', 1000, 1, 0], ['district', 'İlçe', 5000, 1, 100_000], ['city', 'Şehir', 10000, 2, 250_000], ['regional', 'Bölgesel', 18000, 2, 500_000], ['professional', 'Profesyonel', 28000, 3, 1_000_000],
  ['national', 'Ulusal', 40000, 3, 2_000_000], ['europe', 'Avrupa', 55000, 4, 4_000_000], ['elite', 'Elit', 70000, 4, 7_500_000], ['champions', 'Şampiyonlar', 95000, 5, 15_000_000], ['empire', 'İmparatorluk', 120000, 5, 30_000_000],
];
export const STADIUM_MODELS: StadiumModel[] = M.map(([id, name, capacity, stars, price], i) => ({ id, name, capacity, stars, price, levelGain: GAINS[i] }));
export const modelById = (id: string) => STADIUM_MODELS.find((m) => m.id === id);
/** Fiziksel kapasite tavanı modele bağlıdır (taban×2,5). Genel seviyenin kendisinde üst sınır YOKTUR. */
export const physicalCap = (m: StadiumModel) => Math.round(m.capacity * 2.5);
/** Seviye L'deki kapasite: tavana yaklaştıkça azalan getiri (doygunluk eğrisi). */
export function capacityAt(m: StadiumModel, level: number): number {
  const L = Math.max(0, Math.floor(level)); const room = physicalCap(m) - m.capacity; if (L === 0) return m.capacity;
  return Math.round(m.capacity + room * (1 - Math.exp(-(m.levelGain * L) / room)));
}
/** Seviye başına verimlilik/konfor çarpanı: kapasite doyunca gelişim buraya yönelir; üst model aynı seviyede daha verimli. */
export function efficiencyAt(m: StadiumModel, level: number): number {
  const i = STADIUM_MODELS.findIndex((x) => x.id === m.id); return Math.round((1 + Math.log10(1 + Math.max(0, level)) * 0.12 + i * 0.04) * 1000) / 1000;
}
/** Maliyet: ilk 50 seviyede %6 bileşik, sonrasında kare büyüme (sürdürülebilir); taşma yok. */
export function upgradeCost(m: StadiumModel, level: number): number {
  const L = Math.max(0, Math.floor(level)); const b = Math.max(10_000, Math.round(m.price * 0.01));
  const c = L <= 50 ? b * Math.pow(1.06, L) : b * Math.pow(1.06, 50) * Math.pow(L / 50, 2);
  return Math.min(Number.MAX_SAFE_INTEGER, Math.round(c));
}
export const upgradeDays = (level: number) => Math.min(30, 1 + Math.floor(Math.log2(1 + Math.max(0, level))));
// Kalite 0–100 (37)
export interface QualityParts { capacity: number; tech: number; comfort: number; security: number; pitch: number; broadcast: number; facilities: number; maintenance: number }
export const QUALITY_WEIGHTS: QualityParts = { capacity: 0.15, tech: 0.15, comfort: 0.15, security: 0.1, pitch: 0.1, broadcast: 0.1, facilities: 0.1, maintenance: 0.15 };
export function stadiumQuality(p: QualityParts): number { let s = 0; for (const k of Object.keys(QUALITY_WEIGHTS) as (keyof QualityParts)[]) s += QUALITY_WEIGHTS[k] * Math.max(0, Math.min(100, p[k])); return Math.round(Math.max(0, Math.min(100, s)) * 10) / 10; }
export function qualityStars(q: number): number { return q >= 90 ? 5 : q >= 70 ? 4 : q >= 50 ? 3 : q >= 30 ? 2 : 1; }
/** Bakımsızlık: her bakımsız gün kaliteyi düşürür; onarım geri kazandırır. */
export const decayQuality = (q: number, unmaintainedDays: number) => Math.max(0, q - 0.4 * Math.max(0, unmaintainedDays));
export const repairQuality = (q: number, target: number, spendRatio: number) => Math.min(target, q + (target - q) * Math.max(0, Math.min(1, spendRatio)));
// Takas (38)
export const TRADE_RATE = 0.7;
export interface TradePreview { ok: boolean; reason?: string; newPrice: number; credit: number; pay: number; carryOver: string[] }
export function tradePreview(oldInvested: number, newModelId: string, opts: { matchActive?: boolean; alreadyTraded?: boolean } = {}): TradePreview {
  const m = modelById(newModelId); if (!m) return { ok: false, reason: 'unknown_model', newPrice: 0, credit: 0, pay: 0, carryOver: [] };
  if (opts.matchActive) return { ok: false, reason: 'match_active', newPrice: m.price, credit: 0, pay: m.price, carryOver: [] };
  if (opts.alreadyTraded) return { ok: false, reason: 'already_traded', newPrice: m.price, credit: 0, pay: m.price, carryOver: [] };
  const credit = Math.min(m.price, Math.floor(Math.max(0, oldInvested) * TRADE_RATE)); return { ok: true, newPrice: m.price, credit, pay: m.price - credit, carryOver: ['camera', 'broadcast', 'scoreboard', 'lighting'] };
}

/** 19/64: seviye = mevcut sınırsız genel seviye (stadiumStage). Kapasite modele ve seviyeye bağlı; sonlu fiziksel tavan. */
export const modelIndex = (id: string) => Math.max(0, STADIUM_MODELS.findIndex((m) => m.id === id));
export const capacityOfModel = (id: string, level: number) => capacityAt(modelById(id) || STADIUM_MODELS[0], level);
/** Eski kayıt geçişi: mevcut kapasiteyi (kayıpsız) karşılayan en küçük model; hiçbiri yoksa en büyük model. */
export function migrateModel(oldCapacity: number, level: number): string {
  for (const m of STADIUM_MODELS) if (capacityAt(m, level) >= oldCapacity) return m.id; return STADIUM_MODELS[STADIUM_MODELS.length - 1].id;
}
