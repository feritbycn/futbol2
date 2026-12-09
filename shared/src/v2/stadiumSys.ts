// 20/64: stadyumun 22 teknik sistemi. Her sistem sonlu maliyetli seviyelere sahiptir; GENEL seviye (stadiumStage) ayrıca sınırsızdır.
import { STADIUM_MODELS, modelById, physicalCap } from './stadiums';
export type SysGroup = 'cap' | 'comfort' | 'tech' | 'safety' | 'pitch' | 'cast' | 'fac';
export interface SysDef { id: string; group: SysGroup; max: number; mult: number }
export const STADIUM_SYSTEMS: SysDef[] = [
  { id: 'capacity', group: 'cap', max: 10, mult: 1.0 }, { id: 'seat', group: 'comfort', max: 10, mult: 0.9 }, { id: 'camera', group: 'cast', max: 3, mult: 1.4 }, { id: 'broadcast', group: 'cast', max: 2, mult: 1.8 },
  { id: 'var', group: 'tech', max: 1, mult: 2.5 }, { id: 'pitch', group: 'pitch', max: 10, mult: 1.0 }, { id: 'lighting', group: 'pitch', max: 10, mult: 0.8 }, { id: 'security', group: 'safety', max: 10, mult: 1.1 },
  { id: 'vip', group: 'fac', max: 10, mult: 1.3 }, { id: 'screen', group: 'comfort', max: 10, mult: 0.9 }, { id: 'roof', group: 'comfort', max: 10, mult: 1.6 }, { id: 'sound', group: 'comfort', max: 10, mult: 0.7 },
  { id: 'heating', group: 'comfort', max: 10, mult: 0.8 }, { id: 'drainage', group: 'pitch', max: 10, mult: 0.7 }, { id: 'turnstile', group: 'safety', max: 10, mult: 0.6 }, { id: 'internet', group: 'tech', max: 10, mult: 0.6 },
  { id: 'press', group: 'cast', max: 10, mult: 0.7 }, { id: 'locker', group: 'fac', max: 10, mult: 0.8 }, { id: 'access', group: 'comfort', max: 10, mult: 0.7 }, { id: 'health', group: 'safety', max: 10, mult: 0.9 },
  { id: 'parking', group: 'fac', max: 10, mult: 0.8 }, { id: 'emergency', group: 'safety', max: 10, mult: 0.9 },
];
/** Yeni stadyuma taşınabilen ekipman: takas değerine ikinci kez eklenmez (yatırım hesabına hiç girmez). */
export const PORTABLE_SYSTEMS = ['camera', 'broadcast', 'screen', 'lighting'];
export const isPortable = (id: string) => PORTABLE_SYSTEMS.includes(id);
export const sysById = (id: string) => STADIUM_SYSTEMS.find((x) => x.id === id);
export const CAMERAS = [2, 8, 16, 32]; export const RESOLUTIONS = ['720p', '1080p', '4K'];
const base = (modelId: string) => Math.max(20_000, Math.round((modelById(modelId)?.price || 0) * 0.012));
/** Bir sonraki seviyenin bedeli (lvl → lvl+1): sonlu, taşmaz. */
export function sysCost(modelId: string, def: SysDef, lvl: number): number { const L = Math.max(0, Math.floor(lvl)); return Math.min(Number.MAX_SAFE_INTEGER, Math.round(base(modelId) * def.mult * Math.pow(1.55, L))); }
export const sysHours = (lvl: number) => 48 + 36 * Math.max(0, Math.floor(lvl));
/** Tur başına bakım gideri: kurulu seviyelerin toplam yatırımının binde 4'ü. */
export function sysUpkeep(modelId: string, sys: Record<string, number>): number { let t = 0; for (const d of STADIUM_SYSTEMS) { const l = Math.min(d.max, sys[d.id] || 0); for (let i = 0; i < l; i++) t += sysCost(modelId, d, i); } return Math.round(t * 0.004); }
export interface StadFx { capacityMul: number; demandMul: number; vipMul: number; broadcastMul: number; decayMul: number; safety: number; cameras: number; resolution: string; var: boolean }
export function stadFx(sys: Record<string, number>): StadFx {
  const L = (id: string) => Math.max(0, Math.min(sysById(id)?.max ?? 0, Math.floor(sys[id] || 0)));
  return {
    capacityMul: 1 + 0.012 * L('capacity') + 0.004 * L('turnstile'), demandMul: 1 + Math.min(0.2, 0.0025 * (L('seat') + L('screen') + L('roof') + L('sound') + L('heating') + L('access') + L('parking') + L('locker'))),
    vipMul: 1 + 0.06 * L('vip'), broadcastMul: 1 + 0.03 * L('camera') + 0.04 * L('broadcast') + 0.01 * L('internet') + 0.01 * L('press') + 0.03 * L('var'), decayMul: Math.max(0.4, 1 - 0.02 * (L('pitch') + L('drainage') + L('lighting'))),
    safety: Math.min(0.85, (L('security') + L('turnstile') + L('emergency') + L('health') + L('access')) / 50), cameras: CAMERAS[L('camera')], resolution: RESOLUTIONS[L('broadcast')], var: L('var') >= 1,
  };
}
/** Kalite parçaları (0–100) → shared stadiumQuality ağırlıkları; model yıldızı tabanı yükseltir. */
export function qualityParts(modelId: string, sys: Record<string, number>, maint: number, capacity: number) {
  const m = modelById(modelId); const bonus = ((m?.stars || 1) - 1) * 6; const pct = (ids: string[]) => Math.min(100, bonus + (100 * ids.reduce((a, id) => a + (sysById(id) ? Math.min(1, (sys[id] || 0) / (sysById(id) as SysDef).max) : 0), 0)) / ids.length);
  const idx = STADIUM_MODELS.findIndex((x) => x.id === modelId); void physicalCap;
  return { capacity: Math.min(100, 12 + idx * 7 + (sys.capacity || 0) * 4 + (capacity > 0 ? 0 : 0)), tech: pct(['camera', 'var', 'screen', 'internet', 'turnstile']), comfort: pct(['seat', 'roof', 'heating', 'sound', 'access']), security: pct(['security', 'emergency', 'health', 'turnstile']), pitch: pct(['pitch', 'drainage', 'lighting']), broadcast: pct(['broadcast', 'camera', 'press', 'internet']), facilities: pct(['vip', 'locker', 'parking']), maintenance: Math.max(0, Math.min(100, maint)) };
}
