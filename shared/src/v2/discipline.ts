// Disiplin Merkezi kuralları (saf fonksiyonlar; istemci ve sunucu aynı kodu kullanır).
import { hashString } from '../rng';

export type PenaltyKind = 'yellowAcc' | 'secondYellow' | 'redNormal' | 'redSevere' | 'board';
export type ProductId = 'yellowPardon' | 'redReduce' | 'defenseFile' | 'disciplinePack';
export type AppealResult = 'accepted' | 'partial' | 'rejected';
export interface Penalty {
  id: string; kind: PenaltyKind; total: number; matchId: string; opponent: string; comp: 'league' | 'cup' | 'clan'; round: number; season: number; minute: number;
  severity: 1 | 2 | 3; ads: number; adDay: number; reducedDay: number; appeal?: AppealResult; defense?: boolean; reason: string;
}
export interface DiscCfg {
  adsEnabled: boolean; catAdsPerDay: number; totalAdsPerDay: number; playersPerDay: number; perPenaltyPerDay: number;
  limits: Record<'health' | 'fitness' | 'morale' | 'training' | 'stadium' | 'scout' | 'clan', number>; reward: { healthPct: number; fitness: number; morale: number; speedTraining: number; speedStadium: number; speedScout: number };
  adsRequired: Record<PenaltyKind, number>; prices: Record<ProductId, number>; enabled: Record<ProductId, boolean>;
}
/** Reklam gereksinimi 0 = reklamla kaldırılamaz. Reklam sağlayıcı uygunluğu doğrulanana kadar adsEnabled KAPALI başlar. */
export const DEFAULT_DISC_CFG: DiscCfg = {
  adsEnabled: false, catAdsPerDay: 5, totalAdsPerDay: 10, playersPerDay: 2, perPenaltyPerDay: 1,
  limits: { health: 2, fitness: 3, morale: 2, training: 2, stadium: 2, scout: 2, clan: 1 }, reward: { healthPct: 20, fitness: 10, morale: 5, speedTraining: 25, speedStadium: 10, speedScout: 25 },
  adsRequired: { yellowAcc: 1, secondYellow: 2, redNormal: 3, redSevere: 0, board: 0 },
  prices: { yellowPardon: 10, redReduce: 20, defenseFile: 15, disciplinePack: 45 },
  enabled: { yellowPardon: true, redReduce: true, defenseFile: true, disciplinePack: true },
};
export function mergeDiscCfg(o: any): DiscCfg {
  const c: DiscCfg = JSON.parse(JSON.stringify(DEFAULT_DISC_CFG)); if (!o || typeof o !== 'object') return c;
  const n = (v: any, d: number) => (typeof v === 'number' && isFinite(v) && v >= 0 ? Math.floor(v) : d);
  c.adsEnabled = typeof o.adsEnabled === 'boolean' ? o.adsEnabled : c.adsEnabled; for (const k of ['catAdsPerDay', 'totalAdsPerDay', 'playersPerDay', 'perPenaltyPerDay'] as const) c[k] = n(o[k], c[k]);
  for (const k of Object.keys(c.limits) as (keyof DiscCfg['limits'])[]) c.limits[k] = n(o.limits?.[k], c.limits[k]); for (const k of Object.keys(c.reward) as (keyof DiscCfg['reward'])[]) c.reward[k] = n(o.reward?.[k], c.reward[k]);
  for (const k of Object.keys(c.adsRequired) as PenaltyKind[]) c.adsRequired[k] = n(o.adsRequired?.[k], c.adsRequired[k]);
  for (const k of Object.keys(c.prices) as ProductId[]) { c.prices[k] = n(o.prices?.[k], c.prices[k]); if (typeof o.enabled?.[k] === 'boolean') c.enabled[k] = o.enabled[k]; }
  return c;
}
export const KIND_COLOR: Record<PenaltyKind, 'yellow' | 'red'> = { yellowAcc: 'yellow', secondYellow: 'red', redNormal: 'red', redSevere: 'red', board: 'red' };
/** Ceza sınıfı: motor sonucu (eşleşmiş oyuncu kartları ve ceza maçı) → tür. */
export function classify(opts: { secondYellow: boolean; red: boolean; matches: number }): PenaltyKind { return opts.secondYellow ? 'secondYellow' : opts.red ? (opts.matches >= 3 ? 'redSevere' : 'redNormal') : 'yellowAcc'; }
export const severityOf = (kind: PenaltyKind, total: number): 1 | 2 | 3 => (kind === 'redSevere' || kind === 'board' || total >= 3 ? 3 : kind === 'yellowAcc' ? 1 : 2);
export const adsNeeded = (kind: PenaltyKind, cfg: DiscCfg = DEFAULT_DISC_CFG) => cfg.adsRequired[kind] ?? 0;

// ---- günlük kullanım (sunucu sayaçları ile aynı mantık)
export interface DayUse { day: number; total: number; cat: number; players: string[]; }
export function adAllowed(use: DayUse, playerId: string, kind: PenaltyKind, cfg: DiscCfg = DEFAULT_DISC_CFG): { ok: true; need: number } | { ok: false; reason: string } {
  const need = adsNeeded(kind, cfg); if (need <= 0) return { ok: false, reason: 'not_removable_by_ad' }; if (!cfg.adsEnabled) return { ok: false, reason: 'ads_disabled' };
  if (use.total >= cfg.totalAdsPerDay) return { ok: false, reason: 'total_limit' }; if (use.cat >= cfg.catAdsPerDay) return { ok: false, reason: 'category_limit' };
  const isNew = !use.players.includes(playerId); if (isNew && use.players.length >= cfg.playersPerDay) return { ok: false, reason: 'player_limit' };
  return { ok: true, need };
}
/** Bir cezayı tamamlamak için (kalan ilerleme dahil) bugünkü hak yetiyor mu? Yetmiyorsa işlem baştan reddedilir ve ekranda gösterilir. */
export function canComplete(use: DayUse, playerId: string, kind: PenaltyKind, watched: number, cfg: DiscCfg = DEFAULT_DISC_CFG): { ok: boolean; reason?: string; remainingAds: number } {
  const need = adsNeeded(kind, cfg); if (need <= 0) return { ok: false, reason: 'not_removable_by_ad', remainingAds: 0 }; const rem = Math.max(0, need - watched);
  if (!cfg.adsEnabled) return { ok: false, reason: 'ads_disabled', remainingAds: rem }; const isNew = !use.players.includes(playerId);
  if (isNew && use.players.length >= cfg.playersPerDay) return { ok: false, reason: 'player_limit', remainingAds: rem };
  if (use.total + rem > cfg.totalAdsPerDay || use.cat + rem > cfg.catAdsPerDay) return { ok: false, reason: 'not_enough_daily_ads', remainingAds: rem }; return { ok: true, remainingAds: rem };
}

// ---- mağaza ürünü kullanımı
export function productUse(product: ProductId, p: { kind: PenaltyKind; left: number }, official = false): { ok: boolean; reason?: string; after: number } {
  if (official) return { ok: false, reason: 'official_clan', after: p.left }; if (p.left <= 0) return { ok: false, reason: 'no_penalty', after: 0 };
  if (product === 'defenseFile') return { ok: false, reason: 'use_in_appeal', after: p.left };
  if (p.kind === 'redSevere' || p.kind === 'board') return { ok: false, reason: 'severe', after: p.left };
  if (product === 'disciplinePack') return { ok: false, reason: 'open_pack', after: p.left };
  if (product === 'yellowPardon') return p.kind === 'yellowAcc' ? { ok: true, after: Math.max(0, p.left - 1) } : { ok: false, reason: 'wrong_kind', after: p.left };
  return p.kind === 'secondYellow' || p.kind === 'redNormal' ? { ok: true, after: Math.max(0, p.left - 1) } : { ok: false, reason: 'wrong_kind', after: p.left };
}
export const PACK_CONTENT: Partial<Record<ProductId, number>> = { yellowPardon: 3, redReduce: 1 };

// ---- ücretsiz disiplin itirazı: deterministik, paraya/şansa bağlı değil (ceza kaydındaki olgulardan)
const BASE: Record<PenaltyKind, number> = { yellowAcc: 62, secondYellow: 56, redNormal: 54, redSevere: 36, board: 24 };
export function appealScore(p: Pick<Penalty, 'id' | 'kind' | 'severity' | 'minute' | 'total' | 'defense'>, history: { yellow: number; red: number }): number {
  const offset = ((hashString(p.id) >>> 0) % 25) - 12; // kayda sabit: aynı kayıt hep aynı sonuç, tekrar deneme yok
  return BASE[p.kind] - 8 * (p.severity - 1) - 3 * Math.min(5, history.yellow) - 6 * Math.min(3, history.red) + (p.minute < 20 ? 3 : 0) + (p.defense ? 6 : 0) + offset;
}
export function evaluateAppeal(p: Pick<Penalty, 'id' | 'kind' | 'severity' | 'minute' | 'total' | 'defense'>, history: { yellow: number; red: number }): AppealResult {
  const s = appealScore(p, history); let r: AppealResult = s >= 70 ? 'accepted' : s >= 45 ? 'partial' : 'rejected';
  if ((p.kind === 'redSevere' || p.kind === 'board') && r === 'accepted') r = 'partial'; // ağır cezalar tamamen kaldırılamaz
  return r;
}
/** Sonuç ceza süresine uygulanır: kabul → 0, kısmen → -1, red → aynı. */
export const appealLeft = (r: AppealResult, left: number) => (r === 'accepted' ? 0 : r === 'partial' ? Math.max(0, left - 1) : left);
export const resetInMs = (now: number) => { const day = Math.floor((now + 3 * 3600_000) / 86_400_000); return (day + 1) * 86_400_000 - 3 * 3600_000 - now; };
