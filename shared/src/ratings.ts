import { AttrKey, Attrs, Gender, Player, Position, PosGroup } from './types';
import { clamp } from './rng';

export const posGroup = (p: Position): PosGroup =>
  p === 'GK' ? 'GK' : ['CB', 'LB', 'RB', 'LWB', 'RWB'].includes(p) ? 'DEF' : ['CDM', 'CM', 'CAM', 'LM', 'RM'].includes(p) ? 'MID' : 'ATT';

type W = Partial<Record<AttrKey, number>>;
// Mevkiye göre genel güç ağırlıkları (toplamı otomatik normalize edilir)
const FWD: W = { finishing: 22, shotPower: 8, pace: 12, acceleration: 8, positioning: 12, dribbling: 8, ballControl: 8, heading: 5, strength: 5, shortPass: 4, longShots: 3, decisions: 5 };
const WING: W = { pace: 14, acceleration: 10, dribbling: 16, crossing: 10, ballControl: 10, finishing: 8, shortPass: 8, agility: 8, vision: 6, positioning: 6, stamina: 4 };
export const POSITION_WEIGHTS: Record<Position, W> = {
  GK: { reflexes: 24, diving: 22, handling: 18, gkPositioning: 18, aerial: 8, penaltySaving: 4, distribution: 6 },
  CB: { defending: 20, marking: 16, tackling: 16, strength: 12, heading: 12, positioning: 6, pace: 6, balance: 4, decisions: 4, shortPass: 4 },
  LB: { pace: 14, acceleration: 8, stamina: 12, defending: 12, tackling: 12, marking: 8, crossing: 12, shortPass: 8, dribbling: 6, positioning: 4, decisions: 4 },
  RB: { pace: 14, acceleration: 8, stamina: 12, defending: 12, tackling: 12, marking: 8, crossing: 12, shortPass: 8, dribbling: 6, positioning: 4, decisions: 4 },
  LWB: { pace: 14, acceleration: 8, stamina: 14, defending: 9, tackling: 9, crossing: 14, shortPass: 8, dribbling: 10, marking: 6, positioning: 4, decisions: 4 },
  RWB: { pace: 14, acceleration: 8, stamina: 14, defending: 9, tackling: 9, crossing: 14, shortPass: 8, dribbling: 10, marking: 6, positioning: 4, decisions: 4 },
  CDM: { tackling: 16, defending: 14, marking: 10, shortPass: 12, longPass: 8, strength: 10, stamina: 10, vision: 6, decisions: 8, positioning: 6 },
  CM: { shortPass: 16, longPass: 10, vision: 12, ballControl: 10, stamina: 10, decisions: 8, dribbling: 8, tackling: 8, positioning: 6, longShots: 6, defending: 4 },
  CAM: { vision: 16, shortPass: 14, dribbling: 12, ballControl: 12, finishing: 10, longShots: 8, agility: 6, decisions: 8, positioning: 6, acceleration: 8 },
  LM: WING, RM: WING, LW: WING, RW: WING,
  CF: { ...FWD, ballControl: 10, vision: 4, finishing: 18 },
  ST: FWD,
};

const NORMALIZED: Record<string, Record<string, number>> = {};
export function normalizedWeights(pos: Position) { return normalized(pos); }
function normalized(pos: Position) {
  if (!NORMALIZED[pos]) {
    const w = POSITION_WEIGHTS[pos];
    let s = 0;
    for (const k in w) s += w[k as AttrKey] || 0;
    const o: Record<string, number> = {};
    for (const k in w) o[k] = (w[k as AttrKey] || 0) / s;
    NORMALIZED[pos] = o;
  }
  return NORMALIZED[pos];
}

/** Mevkiye göre ağırlıklı genel güç. Kaleci gücü şut/hücum özelliklerinden etkilenmez. */
export function computeOvr(attrs: Attrs, pos: Position): number {
  const w = normalized(pos);
  let v = 0;
  for (const k in w) v += attrs[k as AttrKey] * w[k];
  return Math.round(clamp(v, 1, 99));
}

// Mevki uyumu: koordinat mesafesi
const COORD: Record<Position, [number, number]> = {
  GK: [0, 0], CB: [0, 1], LB: [-1, 1.3], RB: [1, 1.3], LWB: [-1, 1.8], RWB: [1, 1.8], CDM: [0, 2], CM: [0, 3],
  LM: [-1, 3.5], RM: [1, 3.5], CAM: [0, 4], LW: [-1, 4.5], RW: [1, 4.5], CF: [0, 5], ST: [0, 5.5],
};
/** Kaleci kuralı (tek kaynak): kaleye yalnız kaleci, sahaya yalnız saha oyuncusu yerleştirilir. */
export const canPlayAt = (p: Pick<Player, 'position'>, slot: Position): boolean => (p.position === 'GK') === (slot === 'GK');
const KEEPER_MISFIT = 0.45;
export function positionFit(player: Pick<Player, 'position' | 'altPositions'>, slot: Position): number {
  if (player.position === slot) return 1;
  if (!canPlayAt(player, slot)) return KEEPER_MISFIT; // yalnız zorunlu acil durumda (sahada kaleci kalmadıysa) görülür
  if (player.altPositions.includes(slot)) return 0.97;
  let best = 0.4;
  for (const p of [player.position, ...player.altPositions]) {
    const [a, b] = COORD[p];
    const [c, d] = COORD[slot];
    const dist = Math.hypot((a - c) * 0.9, b - d);
    best = Math.max(best, 1 - 0.11 * dist - (p === player.position ? 0 : 0.02));
  }
  return clamp(best, 0.55, 0.95);
}
/** Uyum seviyesi (tek kaynak): iyi = doğal/alternatif (yeşil), yakın %85–95 (sarı), orta %65–84 (turuncu), kötü %55–64 (kırmızı). */
export type FitBand = 'good' | 'near' | 'mid' | 'bad';
export function fitBand(player: Pick<Player, 'position' | 'altPositions'>, slot: Position): FitBand {
  const f = Math.round(positionFit(player, slot) * 100); return f >= 97 ? 'good' : f >= 85 ? 'near' : f >= 65 ? 'mid' : 'bad';
}

/** Oyuncunun belirli bir mevkideki etkin gücü (yanlış mevki cezası dahil). */
export function ovrAt(player: Player, slot: Position): number {
  if (slot === player.position) return player.ovr;
  const base = computeOvr(player.attrs, slot);
  return Math.round(base * positionFit(player, slot));
}

export function refreshOvr(p: Player): Player {
  p.ovr = computeOvr(p.attrs, p.position);
  return p;
}

// ---- Kart kalite sınıfları ----
export interface CardTier {
  id: string;
  min: number;
  max: number;
  symbol: string; // renk körlüğü için farklı simge
  nameKey: string;
  palette: { bg1: string; bg2: string; frame: string; text: string; accent: string };
}
const M_TIERS: CardTier[] = [
  { id: 'bronze', min: 40, max: 59, symbol: '●', nameKey: 'tier.bronze', palette: { bg1: '#4a2f1a', bg2: '#8a5a33', frame: '#c98a52', text: '#fbe8d3', accent: '#e0a672' } },
  { id: 'silver', min: 60, max: 69, symbol: '■', nameKey: 'tier.silver', palette: { bg1: '#3b434d', bg2: '#8d99a6', frame: '#d4dbe3', text: '#f4f7fa', accent: '#ffffff' } },
  { id: 'gold', min: 70, max: 79, symbol: '▲', nameKey: 'tier.gold', palette: { bg1: '#5b4410', bg2: '#c79a1e', frame: '#ffd24a', text: '#fff7da', accent: '#ffe37f' } },
  { id: 'sapphire', min: 80, max: 84, symbol: '◆', nameKey: 'tier.sapphire', palette: { bg1: '#0a2a66', bg2: '#1f6be0', frame: '#6fb2ff', text: '#eaf3ff', accent: '#9fcdff' } },
  { id: 'diamond', min: 85, max: 89, symbol: '✦', nameKey: 'tier.diamond', palette: { bg1: '#0b4a5a', bg2: '#26d4e6', frame: '#b8f5ff', text: '#f0feff', accent: '#e0fbff' } },
  { id: 'elite', min: 90, max: 94, symbol: '★', nameKey: 'tier.elite', palette: { bg1: '#07101f', bg2: '#1a2a46', frame: '#e8b923', text: '#ffe9a6', accent: '#ffcb2f' } },
  { id: 'legend', min: 95, max: 97, symbol: '✹', nameKey: 'tier.legend', palette: { bg1: '#1c0a3d', bg2: '#5b19c9', frame: '#b44bff', text: '#f1dcff', accent: '#39ffd0' } },
  { id: 'empire', min: 98, max: 99, symbol: '♛', nameKey: 'tier.empire', palette: { bg1: '#100a2e', bg2: '#8a1fff', frame: '#ffe27a', text: '#fff4c9', accent: '#ff5ee1' } },
];
const F_TIERS: CardTier[] = [
  { id: 'bronze', min: 40, max: 59, symbol: '●', nameKey: 'tier.f.bronze', palette: { bg1: '#4a2a34', bg2: '#c78c93', frame: '#f2b8bd', text: '#fff0f1', accent: '#ffd0d4' } },
  { id: 'silver', min: 60, max: 69, symbol: '■', nameKey: 'tier.f.silver', palette: { bg1: '#40363e', bg2: '#b9a5b2', frame: '#f2d9e6', text: '#fff6fb', accent: '#ffffff' } },
  { id: 'gold', min: 70, max: 79, symbol: '▲', nameKey: 'tier.f.gold', palette: { bg1: '#5e3a33', bg2: '#d99a8a', frame: '#f6c1ae', text: '#fff1ea', accent: '#ffd9c9' } },
  { id: 'sapphire', min: 80, max: 84, symbol: '◆', nameKey: 'tier.f.sapphire', palette: { bg1: '#3a1752', bg2: '#c04fa8', frame: '#ff9fdc', text: '#ffeaf8', accent: '#ffc2ea' } },
  { id: 'diamond', min: 85, max: 89, symbol: '✦', nameKey: 'tier.f.diamond', palette: { bg1: '#4d0f3c', bg2: '#ff4fb4', frame: '#ffc2e6', text: '#fff0f9', accent: '#ffe0f3' } },
  { id: 'elite', min: 90, max: 94, symbol: '★', nameKey: 'tier.f.elite', palette: { bg1: '#3a0627', bg2: '#a3195f', frame: '#e8b923', text: '#ffe3f1', accent: '#ffcb2f' } },
  { id: 'legend', min: 95, max: 97, symbol: '✹', nameKey: 'tier.f.legend', palette: { bg1: '#2b0a4a', bg2: '#d11fb3', frame: '#ff6ee0', text: '#ffe6fb', accent: '#c58bff' } },
  { id: 'empire', min: 98, max: 99, symbol: '♛', nameKey: 'tier.f.empire', palette: { bg1: '#3a0a3a', bg2: '#d8a07f', frame: '#f4c3a3', text: '#fff1e6', accent: '#ff7bd0' } },
];
export function cardTier(ovr: number, gender: Gender): CardTier {
  const list = gender === 'F' ? F_TIERS : M_TIERS;
  const v = clamp(Math.round(ovr), 40, 99);
  return list.find((t) => v >= t.min && v <= t.max) || list[0];
}
export const CARD_TIERS = { M: M_TIERS, F: F_TIERS };

export const STAR_LABEL_KEYS = ['', 'star.1', 'star.2', 'star.3', 'star.4', 'star.5', 'star.6', 'star.7'];
