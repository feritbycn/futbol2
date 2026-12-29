// Disiplin Merkezi kuralları (saf fonksiyonlar; istemci ve sunucu aynı kodu kullanır).
import { hashString } from '../rng';

export type PenaltyKind = 'yellowAcc' | 'secondYellow' | 'redNormal' | 'redSevere' | 'board' | 'fdkLight';
export type ProductId = 'yellowPardon' | 'redReduce' | 'defenseFile' | 'disciplinePack' | 'treatBasic' | 'treatAdv' | 'treatPro' | 'energySmall' | 'energyMid' | 'energyTeam' | 'moraleIndiv' | 'moraleTeam' | 'moraleMeeting' | 'speed1' | 'speed3' | 'speed6' | 'speed12' | 'speed24' | 'trainFocus' | 'scoutPack';
export type ProdCat = 'discipline' | 'health' | 'energy' | 'morale' | 'speed' | 'training' | 'scout';
/** Ürün kataloğu: hedef türü ve kategori. Etki değerleri ve fiyatlar yönetim panelinden değiştirilebilir (DiscCfg). */
export const DISC_PRODUCTS: Record<ProductId, { cat: ProdCat; target: 'player' | 'team' | 'none' }> = {
  yellowPardon: { cat: 'discipline', target: 'player' }, redReduce: { cat: 'discipline', target: 'player' }, defenseFile: { cat: 'discipline', target: 'player' }, disciplinePack: { cat: 'discipline', target: 'none' },
  treatBasic: { cat: 'health', target: 'player' }, treatAdv: { cat: 'health', target: 'player' }, treatPro: { cat: 'health', target: 'player' },
  energySmall: { cat: 'energy', target: 'player' }, energyMid: { cat: 'energy', target: 'player' }, energyTeam: { cat: 'energy', target: 'team' },
  moraleIndiv: { cat: 'morale', target: 'player' }, moraleTeam: { cat: 'morale', target: 'team' }, moraleMeeting: { cat: 'morale', target: 'team' },
  trainFocus: { cat: 'training', target: 'none' }, scoutPack: { cat: 'scout', target: 'none' },
  speed1: { cat: 'speed', target: 'none' }, speed3: { cat: 'speed', target: 'none' }, speed6: { cat: 'speed', target: 'none' }, speed12: { cat: 'speed', target: 'none' }, speed24: { cat: 'speed', target: 'none' },
};
export type AppealResult = 'accepted' | 'partial' | 'rejected';
export interface Penalty {
  id: string; kind: PenaltyKind; total: number; matchId: string; opponent: string; comp: 'league' | 'cup' | 'clan'; round: number; season: number; minute: number;
  severity: 1 | 2 | 3; ctx?: Record<string, number | string | boolean>; ads: number; adDay: number; reducedDay: number; appeal?: AppealResult; defense?: boolean; reason: string;
}
export interface DiscCfg {
  adsEnabled: boolean; catAdsPerDay: number; totalAdsPerDay: number; playersPerDay: number; perPenaltyPerDay: number;
  limits: Record<'health' | 'fitness' | 'morale' | 'training' | 'stadium' | 'scout' | 'clan' | 'analysis' | 'time' | 'rental' | 'daily' | 'lowpack' | 'gold' | 'diamond', number>; effects: Record<ProductId, number>; moraleProdCap: number; reward: { healthPct: number; fitness: number; morale: number; speedTraining: number; speedStadium: number; speedScout: number; gold: number; diamond: number };
  adsRequired: Record<PenaltyKind, number>; prices: Record<ProductId, number>; enabled: Record<ProductId, boolean>;
}
/** Reklam gereksinimi 0 = reklamla kaldırılamaz. Reklam sağlayıcı uygunluğu doğrulanana kadar adsEnabled KAPALI başlar. */
export const DEFAULT_DISC_CFG: DiscCfg = {
  adsEnabled: false, catAdsPerDay: 5, totalAdsPerDay: 10, playersPerDay: 2, perPenaltyPerDay: 1,
  effects: { yellowPardon: 1, redReduce: 1, defenseFile: 6, disciplinePack: 0, treatBasic: 1, treatAdv: 2, treatPro: 3, energySmall: 10, energyMid: 20, energyTeam: 10, moraleIndiv: 10, moraleTeam: 5, moraleMeeting: 8, speed1: 1, speed3: 3, speed6: 6, speed12: 12, speed24: 24, trainFocus: 25, scoutPack: 12 }, moraleProdCap: 85,
  limits: { health: 2, fitness: 3, morale: 2, training: 2, stadium: 2, scout: 2, clan: 1, analysis: 3, time: 2, rental: 3, daily: 1, lowpack: 1, gold: 3, diamond: 5 }, reward: { gold: 5000, diamond: 5, healthPct: 20, fitness: 10, morale: 5, speedTraining: 25, speedStadium: 10, speedScout: 25 },
  adsRequired: { yellowAcc: 1, secondYellow: 2, redNormal: 3, redSevere: 0, board: 0, fdkLight: 2 },
  prices: { yellowPardon: 10, redReduce: 20, defenseFile: 15, disciplinePack: 45, treatBasic: 10, treatAdv: 25, treatPro: 50, energySmall: 5, energyMid: 10, energyTeam: 35, moraleIndiv: 5, moraleTeam: 25, moraleMeeting: 40, speed1: 5, speed3: 12, speed6: 22, speed12: 40, speed24: 70, trainFocus: 12, scoutPack: 15 },
  enabled: { yellowPardon: true, redReduce: true, defenseFile: true, disciplinePack: true, treatBasic: true, treatAdv: true, treatPro: true, energySmall: true, energyMid: true, energyTeam: true, moraleIndiv: true, moraleTeam: true, moraleMeeting: true, speed1: true, speed3: true, speed6: true, speed12: true, speed24: true, trainFocus: true, scoutPack: true },
};
export function mergeDiscCfg(o: any): DiscCfg {
  const c: DiscCfg = JSON.parse(JSON.stringify(DEFAULT_DISC_CFG)); if (!o || typeof o !== 'object') return c;
  const n = (v: any, d: number) => (typeof v === 'number' && isFinite(v) && v >= 0 ? Math.floor(v) : d);
  c.adsEnabled = typeof o.adsEnabled === 'boolean' ? o.adsEnabled : c.adsEnabled; for (const k of ['catAdsPerDay', 'totalAdsPerDay', 'playersPerDay', 'perPenaltyPerDay'] as const) c[k] = n(o[k], c[k]);
  for (const k of Object.keys(c.limits) as (keyof DiscCfg['limits'])[]) c.limits[k] = n(o.limits?.[k], c.limits[k]); for (const k of Object.keys(c.reward) as (keyof DiscCfg['reward'])[]) c.reward[k] = n(o.reward?.[k], c.reward[k]);
  for (const k of Object.keys(c.adsRequired) as PenaltyKind[]) c.adsRequired[k] = n(o.adsRequired?.[k], c.adsRequired[k]);
  c.moraleProdCap = Math.min(100, n(o.moraleProdCap, c.moraleProdCap)); for (const k of Object.keys(c.effects) as ProductId[]) c.effects[k] = n(o.effects?.[k], c.effects[k]);
  for (const k of Object.keys(c.prices) as ProductId[]) { c.prices[k] = n(o.prices?.[k], c.prices[k]); if (typeof o.enabled?.[k] === 'boolean') c.enabled[k] = o.enabled[k]; }
  return c;
}
export const KIND_COLOR: Record<PenaltyKind, 'yellow' | 'red'> = { yellowAcc: 'yellow', secondYellow: 'red', redNormal: 'red', redSevere: 'red', board: 'red', fdkLight: 'red' };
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
const BASE: Record<PenaltyKind, number> = { yellowAcc: 62, secondYellow: 56, redNormal: 54, redSevere: 36, board: 24, fdkLight: 48 };
export interface Factor { key: 'base' | 'severity' | 'foul' | 'referee' | 'history' | 'timing' | 'evidence' | 'random'; delta: number }
type AP = Pick<Penalty, 'id' | 'kind' | 'severity' | 'minute' | 'total' | 'defense'> & { ctx?: Penalty['ctx']; matchId?: string };
/** İtiraz etkenleri: kart türü, olayın ağırlığı, faul bağlamı (maç olay kaydı), hakem eğilimi, disiplin geçmişi, dakika, kanıt. Para/şans satın alınmaz. */
export function appealFactors(p: AP, history: { yellow: number; red: number }): Factor[] {
  const c = p.ctx || {}; const sev = typeof c.severity === 'number' ? c.severity : p.severity;
  const f: Factor[] = [{ key: 'base', delta: BASE[p.kind] }, { key: 'severity', delta: -8 * (sev - 1) }];
  f.push({ key: 'foul', delta: (c.dangerous ? -8 : 0) + (c.aggressive ? -4 : 0) + (c.inBox === false ? 2 : 0) });
  f.push({ key: 'referee', delta: ((hashString(p.matchId || p.id) >>> 0) % 9) - 4 }); // hakemin o maçtaki sertlik eğilimi (kayda sabit)
  f.push({ key: 'history', delta: -3 * Math.min(5, history.yellow) - 6 * Math.min(3, history.red) });
  f.push({ key: 'timing', delta: p.minute < 20 ? 3 : 0 }); f.push({ key: 'evidence', delta: p.defense ? 6 : 0 });
  f.push({ key: 'random', delta: ((hashString(p.id) >>> 0) % 13) - 6 }); // olay yorum farkı: kayda sabit, tekrar denemeyle değişmez
  return f;
}
export const appealScore = (p: AP, history: { yellow: number; red: number }): number => appealFactors(p, history).reduce((a, x) => a + x.delta, 0);
export function evaluateAppeal(p: AP, history: { yellow: number; red: number }): AppealResult {
  const s = appealScore(p, history); let r: AppealResult = s >= 70 ? 'accepted' : s >= 45 ? 'partial' : 'rejected';
  if ((p.kind === 'redSevere' || p.kind === 'board') && r === 'accepted') r = 'partial'; // ağır cezalar tamamen kaldırılamaz
  return r;
}
/** Sonuç ceza süresine uygulanır: kabul → 0, kısmen → -1, red → aynı. */
export const appealLeft = (r: AppealResult, left: number) => (r === 'accepted' ? 0 : r === 'partial' ? Math.max(0, left - 1) : left);
export const resetInMs = (now: number) => { const day = Math.floor((now + 3 * 3600_000) / 86_400_000); return (day + 1) * 86_400_000 - 3 * 3600_000 - now; };

/** Tedavi sonrası kalan: 1 maçlık sakatlık tamamen kapanabilir; daha uzun sakatlık en az 1 maç kalır (tek üründe tam iyileşme yok). */
export const treatAfter = (left: number, n: number) => (left <= 1 ? 0 : Math.max(1, left - Math.max(0, n)));
