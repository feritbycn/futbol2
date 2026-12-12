// Kart görsel sistemi: genel güce göre 7 kalite sınıfı (erkek ve kadın için ayrı paletler).
// Yalnızca görünümü belirler; maç gücüne hiçbir etkisi yoktur.
import { Gender, Player } from './types';
import { clamp } from './rng';

export type CardClassId = 'bronze' | 'silver' | 'gold' | 'diamond' | 'elite' | 'legend' | 'icon';
export interface CardClass {
  id: CardClassId; index: number; min: number; max: number; nameKey: string;
  /** çerçeve metalik gradient durakları (açıktan koyuya) */
  frame: [string, string, string]; /** iç arka plan gradient (üst, alt) */ bg: [string, string]; glow: string; text: string; accent: string; pattern: CardClassId;
}
const M: CardClass[] = [
  { id: 'bronze', index: 0, min: 40, max: 49, nameKey: 'ctier.bronze', frame: ['#f0b27a', '#b87333', '#5a3a1e'], bg: ['#3a2416', '#1d120b'], glow: '#c98a52', text: '#fff1e0', accent: '#f0b27a', pattern: 'bronze' },
  { id: 'silver', index: 1, min: 50, max: 59, nameKey: 'ctier.silver', frame: ['#f4f7fa', '#a9b4c0', '#4a525c'], bg: ['#39414b', '#161a20'], glow: '#c9d1da', text: '#ffffff', accent: '#e6edf4', pattern: 'silver' },
  { id: 'gold', index: 2, min: 60, max: 69, nameKey: 'ctier.gold', frame: ['#fff3a8', '#e8b923', '#7a5a08'], bg: ['#17130a', '#050504'], glow: '#ffd24a', text: '#fff6d0', accent: '#ffd24a', pattern: 'gold' },
  { id: 'diamond', index: 3, min: 70, max: 79, nameKey: 'ctier.diamond', frame: ['#c8f1ff', '#29b6ff', '#0a4f9c'], bg: ['#0a3a73', '#04142e'], glow: '#37c8ff', text: '#eaf8ff', accent: '#8fe3ff', pattern: 'diamond' },
  { id: 'elite', index: 4, min: 80, max: 89, nameKey: 'ctier.elite', frame: ['#d8b8ff', '#9b4dff', '#2a1170'], bg: ['#3a1280', '#0f0630'], glow: '#7a5cff', text: '#f3e8ff', accent: '#22d3ff', pattern: 'elite' },
  { id: 'legend', index: 5, min: 90, max: 94, nameKey: 'ctier.legend', frame: ['#fff0a0', '#ffc61a', '#8a5c00'], bg: ['#16120a', '#030303'], glow: '#ffcb2f', text: '#fff2b8', accent: '#ffe27a', pattern: 'legend' },
  { id: 'icon', index: 6, min: 95, max: 99, nameKey: 'ctier.icon', frame: ['#ffffff', '#8be9ff', '#c58bff'], bg: ['#101a44', '#07091f'], glow: '#9fdcff', text: '#ffffff', accent: '#ffe27a', pattern: 'icon' },
];
const F: CardClass[] = [
  { id: 'bronze', index: 0, min: 40, max: 49, nameKey: 'ctier.bronze', frame: ['#ffd9d4', '#d99a8a', '#8a5a3c'], bg: ['#4a2a2c', '#22110f'], glow: '#f4b6ac', text: '#fff0ee', accent: '#ffd0c8', pattern: 'bronze' },
  { id: 'silver', index: 1, min: 50, max: 59, nameKey: 'ctier.silver', frame: ['#ffffff', '#e5bfd3', '#7b6d78'], bg: ['#4a3a45', '#1c1519'], glow: '#f2d4e3', text: '#fff7fb', accent: '#ffe0ee', pattern: 'silver' },
  { id: 'gold', index: 2, min: 60, max: 69, nameKey: 'ctier.gold', frame: ['#ffd7c9', '#e8a090', '#8b4a46'], bg: ['#5a2f3a', '#1c0d12'], glow: '#ff9fb0', text: '#fff1ec', accent: '#ffc2b5', pattern: 'gold' },
  { id: 'diamond', index: 3, min: 70, max: 79, nameKey: 'ctier.diamond', frame: ['#ffd6f0', '#ff6fc0', '#a0185f'], bg: ['#6a1450', '#240620'], glow: '#ff7ccb', text: '#fff0f9', accent: '#ffc2e6', pattern: 'diamond' },
  { id: 'elite', index: 4, min: 80, max: 89, nameKey: 'ctier.elite', frame: ['#ffb3f0', '#d12bd6', '#4a0f7a'], bg: ['#4b0f78', '#16052e'], glow: '#ff3fb4', text: '#ffe9fb', accent: '#ff6ec7', pattern: 'elite' },
  { id: 'legend', index: 5, min: 90, max: 94, nameKey: 'ctier.legend', frame: ['#ffe6a0', '#e8b923', '#7a1450'], bg: ['#2a0a1c', '#050105'], glow: '#ff2d8a', text: '#ffe3f1', accent: '#ffcb2f', pattern: 'legend' },
  { id: 'icon', index: 6, min: 95, max: 99, nameKey: 'ctier.icon', frame: ['#fff0f6', '#ff9ccc', '#f2c0a0'], bg: ['#4a1457', '#120622'], glow: '#ffb3e0', text: '#fff4fa', accent: '#ffe0b8', pattern: 'icon' },
];
export const CARD_CLASSES = { M, F };
export function cardClass(ovr: number, gender: Gender): CardClass {
  const list = gender === 'F' ? F : M; const v = clamp(Math.round(ovr), 40, 99);
  return list.find((c) => v >= c.min && v <= c.max) || list[0];
}
/** 6 yüz değeri (kart ve profil): hız, şut, pas, top sürme, defans, fizik. Kaleciler için 6 kaleci değeri. */
export function faceStats(p: Player): { key: string; v: number }[] {
  const a = p.attrs, avg = (...x: number[]) => Math.round(x.reduce((s, v) => s + v, 0) / x.length);
  if (p.position === 'GK') return [
    { key: 'gk.div', v: a.diving }, { key: 'gk.han', v: a.handling }, { key: 'gk.kic', v: a.distribution }, { key: 'gk.ref', v: a.reflexes }, { key: 'gk.spd', v: avg(a.pace, a.acceleration) }, { key: 'gk.pos', v: a.gkPositioning },
  ];
  return [
    { key: 'pace', v: avg(a.pace, a.acceleration) }, { key: 'shoot', v: avg(a.finishing, a.shotPower, a.longShots) }, { key: 'pass', v: avg(a.shortPass, a.longPass, a.vision) },
    { key: 'dribble', v: avg(a.dribbling, a.ballControl, a.agility) }, { key: 'defend', v: avg(a.defending, a.marking, a.tackling) }, { key: 'physical', v: avg(a.strength, a.stamina, a.balance, a.heading) },
  ];
}

/** V3.10: 90–99 GEN premium kademeleri. Yalnız GÖRÜNÜM; maç gücüne etkisi yoktur. Aynı kart ailesinin üst üste gelişmiş sürümleri: çerçeve rengi, arka plan, köşe süsü, ışık şeridi, taç/defne/kanat farklı. */
export interface EliteTier {
  lvl: number; band: 'e90' | 'e92' | 'e94' | 'e96' | 'e98' | 'e99'; nameTr: string; nameEn: string;
  frame: string[]; bg: [string, string]; aura: string; aura2: string;
  corners: 0 | 1 | 2 | 3; strip: boolean; sweep: boolean; facets: boolean; laurel: boolean; crown: boolean; wings: boolean; doubleFrame: boolean; band2: string; plate: 'none' | 'gold' | 'neon' | 'crimson';
}
const T = (lvl: number, band: EliteTier['band'], nameTr: string, nameEn: string, frame: string[], bg: [string, string], aura: string, aura2: string, o: Partial<EliteTier>): EliteTier => ({ lvl, band, nameTr, nameEn, frame, bg, aura, aura2, corners: 0, strip: false, sweep: false, facets: false, laurel: false, crown: false, wings: false, doubleFrame: false, band2: aura, plate: 'none', ...o });
export const ELITE_TIERS: EliteTier[] = [
  T(90, 'e90', 'Elit Başlangıç', 'Elite Start', ['#fff3b0', '#e8b923', '#7a5a08'], ['#0c1b3d', '#050b1f'], '#ffcb2f', '#ffe27a', { doubleFrame: true }),
  T(91, 'e90', 'Elit Başlangıç', 'Elite Start', ['#fff6c0', '#f0c030', '#8a6a10'], ['#0d1f48', '#050b22'], '#ffd24a', '#ffe9a0', { doubleFrame: true, corners: 1 }),
  T(92, 'e92', 'Gelişmiş Elit', 'Advanced Elite', ['#fffbd0', '#ffd24a', '#a87a10'], ['#101c4a', '#060b24'], '#ffd24a', '#b9a0ff', { doubleFrame: true, corners: 2, sweep: true }),
  T(93, 'e92', 'Gelişmiş Elit', 'Advanced Elite', ['#ffffff', '#ffd24a', '#b8861a'], ['#12204f', '#070c28'], '#ffdc5e', '#c5a8ff', { doubleFrame: true, corners: 2, sweep: true, band2: '#c5a8ff' }),
  T(94, 'e94', 'Yıldız Oyuncu', 'Star Player', ['#ffe27a', '#b36bff', '#4a1a9a'], ['#2b0f5c', '#0b0522'], '#b36bff', '#ffd24a', { doubleFrame: true, corners: 2, sweep: true, facets: true, plate: 'gold' }),
  T(95, 'e94', 'Yıldız Oyuncu', 'Star Player', ['#ffe27a', '#5cc8ff', '#7a3cff'], ['#2a1070', '#080625'], '#8a6cff', '#5cc8ff', { doubleFrame: true, corners: 3, sweep: true, facets: true, plate: 'gold' }),
  T(96, 'e96', 'Dünya Klası', 'World Class', ['#ffe9a0', '#ffb02e', '#c8501a'], ['#34140a', '#0d0504'], '#ffb02e', '#ff7a3c', { doubleFrame: true, corners: 3, sweep: true, strip: true, plate: 'gold' }),
  T(97, 'e96', 'Dünya Klası', 'World Class', ['#fff4c0', '#ff7a3c', '#a02060'], ['#3a1020', '#0e0410'], '#ff7a3c', '#c8379a', { doubleFrame: true, corners: 3, sweep: true, strip: true, facets: true, plate: 'gold' }),
  T(98, 'e98', 'Özel Seviye', 'Special Tier', ['#ffffff', '#5ce1ff', '#ffd24a'], ['#06265a', '#030a22'], '#5ce1ff', '#ffffff', { doubleFrame: true, corners: 3, sweep: true, strip: true, facets: true, laurel: true, plate: 'neon', band2: '#5ce1ff' }),
  T(99, 'e99', 'Efsane Seviye', 'Legendary', ['#fff6c0', '#ff4d4d', '#ffd24a', '#7a0a0a'], ['#4a0a12', '#120206'], '#ff5a3c', '#ffd24a', { doubleFrame: true, corners: 3, sweep: true, strip: true, facets: true, laurel: true, crown: true, wings: true, plate: 'crimson', band2: '#ffd24a' }),
];
/** 90 altı → null (normal kart). */
export const eliteTier = (ovr: number): EliteTier | null => { const v = clamp(Math.round(ovr), 0, 99); return v >= 90 ? ELITE_TIERS[v - 90] : null; };
