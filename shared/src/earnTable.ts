// V4.3.247: kazanç doğrulamasının kullandığı ödül tabloları. İstemci ödemeyi, sunucu beklenen tutarı AYNI kaynaktan hesaplar; değerler V4.3.246 ile aynıdır.
import type { CupKind } from './v2/cupSeason';
export type PrizeComp = 'league' | CupKind;
export interface PrizeCfg { version: number; table: Record<PrizeComp, [number, number, number]>; champExtra: { entry: number; win: number; draw: number; R16: number; QF: number; SF: number; F: number } }
export const DEFAULT_PRIZE_CFG: PrizeCfg = {
  version: 1,
  table: { league: [60000, 40000, 25000], national: [100000, 65000, 35000], continents: [150000, 90000, 50000], europe: [200000, 125000, 70000], champions: [300000, 180000, 90000], world: [500000, 300000, 150000] },
  champExtra: { entry: 15000, win: 5000, draw: 2000, R16: 15000, QF: 25000, SF: 40000, F: 60000 },
};
/** Görev ödülü (Altın) = XP × 100. */
export const MISSION_XP: Record<string, number> = { play3: 30, win: 25, train: 15, goals20: 80, win10: 150 };
export const missionGold = (id: string) => (MISSION_XP[id] || 0) * 100;
export const GUIDE_REWARD = 500, GUIDE_BONUS = 1500;
/** Sezon bileti Altın ödülü (seviye × katsayı). */
export const passGold = (level: number, premium: boolean) => (premium ? 8000 : 5000) * level;
/** Yayın havuzu: kulüp başına sezonluk ortalama (lig seviyesi 1…5) ve dağıtım. */
export const BC_AVG = [65_000, 36_000, 20_000, 11_000, 6_000]; export const BC_SPLIT = { entry: 0.4, perf: 0.4, pop: 0.2 };
