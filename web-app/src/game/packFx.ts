// Sinematik paket açılışı: efekt kademesi GERÇEK GEN'e göre seçilir (paket türüne değil). Yalnız görseldir; sonuç animasyondan ÖNCE belirlenir.
import { ECO } from './ecoCfg';
export type TierIdx = 0 | 1 | 2 | 3 | 4 | 5;
/** Kademe adı = kartın GERÇEK kalite sınıfına uyumlu etiket. Renk kartın kendi sınıfından (cardClass.glow) alınır: efekt kartla çelişmez. */
export const TIER_NAMES: [string, string][] = [['Bronz ışık', 'Bronze light'], ['Gümüş parlama', 'Silver shine'], ['Altın patlama', 'Gold burst'], ['Epik enerji', 'Epic energy'], ['Elit dalgalar', 'Elite waves'], ['Efsanevi', 'Legendary']];
export const tierOf = (gen: number): TierIdx => { const t = ECO.packFx.tiers; let k = 0; for (let i = 0; i < t.length; i++) if (gen >= t[i].min) k = i; return k as TierIdx; };
export interface FxPlan { tier: TierIdx; secs: number; light: number; particles: number; sound: boolean; stadium: boolean; fireworks: boolean; lightning: boolean; zoom: boolean; confetti: boolean; legendText: boolean; post: boolean; mode: 'full' | 'reduced' | 'none'; fps: 60 | 30; }
export interface FxEnv { reduceMotion?: boolean; lowQuality?: boolean; soundOn?: boolean; lowPerf?: boolean }
/** Aydınlık-karanlık yanıp sönme yok: ışık yalnız yumuşak geçişlerle (CSS), saniyede 3'ten fazla parlak değişim üretilmez. */
export function planFor(gen: number, env: FxEnv = {}): FxPlan {
  const c = ECO.packFx, tier = tierOf(gen), t = c.tiers[tier]; const reduced = !!env.reduceMotion || !!env.lowQuality;
  if (!c.enabled) return { tier, secs: 1, light: 0, particles: 0, sound: false, stadium: false, fireworks: false, lightning: false, zoom: false, confetti: false, legendText: false, post: false, mode: 'none', fps: 30 };
  const lo = reduced ? 0.35 : 1;
  return { tier, secs: reduced ? Math.min(t.secs, 2) : t.secs, light: Math.round(t.light * (reduced ? 0.5 : 1)), particles: Math.round(t.particles * lo * (env.lowPerf ? 0.5 : 1)), sound: c.sound && env.soundOn !== false, stadium: c.stadium && tier >= 2 && !reduced, fireworks: c.fireworks && tier === 5 && !reduced, lightning: tier >= 3 && !reduced, zoom: tier >= 3 && !reduced, confetti: tier === 5 && !reduced, legendText: tier === 5, post: c.postFx, mode: reduced ? 'reduced' : 'full', fps: env.lowPerf || reduced ? 30 : 60 };
}
/** Parçacık sayısı üst sınırı: tavan 48 (tam), 14 (azaltılmış) → düşük cihazda da akıcı. */
export const particleCount = (p: FxPlan) => Math.round((p.mode === 'reduced' ? 14 : 48) * (p.particles / 100));
/** Zaman çizelgesi (ms, toplam = secs): aşamalar sıralı ve süreyi aşmaz. */
export function timeline(p: FxPlan) { const T = p.secs * 1000; return { rise: Math.round(T * 0.18), tear: Math.round(T * 0.34), cardUp: Math.round(T * 0.5), reveal: Math.round(T * 0.68), flip: Math.round(T * 0.84), end: T }; }
/** V4.3.214 sahne akışı (ms, açma hareketinden SONRA): yırtılma → ülke → mevki → GEN → kart → bitiş. Normal 4–5 sn, 80+ GEN en fazla 7 sn; azaltılmış harekette ≤2 sn. */
export interface Cine { flag: number; pos: number; gen: number; card: number; end: number }
export function cine(p: FxPlan): Cine {
  const end = p.mode === 'full' ? Math.round(Math.min(p.tier <= 2 ? 5 : 7, Math.max(4, p.secs)) * 1000) : Math.round(Math.min(2, p.secs) * 1000);
  const tear = Math.min(1100, Math.round(end * 0.25)), r = end - tear; return { flag: tear, pos: tear + Math.round(r * 0.16), gen: tear + Math.round(r * 0.35), card: tear + Math.round(r * 0.64), end };
}
/** Kartın GERÇEK kalite sırası (cardClass.index 0–6) → ses/efekt kademesi. Paket türü kullanılmaz. */
export const qualityTier = (classIndex: number): TierIdx => Math.max(0, Math.min(5, classIndex)) as TierIdx;
