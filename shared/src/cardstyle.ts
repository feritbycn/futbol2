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
