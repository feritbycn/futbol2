import { AttrKey, Player } from './types';
import { clamp } from './rng';
import { refreshOvr } from './ratings';

export type TrainingId =
  | 'shooting' | 'passing' | 'pace' | 'defending' | 'physical' | 'fitness' | 'stamina' | 'penalty' | 'freeKick' | 'gkReflex'
  | 'ballControl' | 'chemistry' | 'tacticalUnderstanding' | 'teamDefense' | 'counter' | 'attackOrg' | 'recovery';

export interface TrainingDef {
  id: TrainingId; durationMin: number; cost: number; fitnessCost: number; xp: number;
  permanent: Partial<Record<AttrKey, number>>; // 0..1 ağırlık (toplam kalıcı artış havuzu için)
  temp?: { kind: TempBonusKind; matches: number };
  team?: boolean; recovery?: boolean; chemistry?: number; tactical?: number;
}
export type TempBonusKind = 'shot' | 'pass' | 'fitness' | 'morale' | 'chemistry';

export const TRAININGS: TrainingDef[] = [
  { id: 'shooting', durationMin: 20, cost: 400, fitnessCost: 9, xp: 18, permanent: { finishing: 1, shotPower: 0.6, longShots: 0.4 }, temp: { kind: 'shot', matches: 1 } },
  { id: 'passing', durationMin: 20, cost: 400, fitnessCost: 8, xp: 18, permanent: { shortPass: 1, longPass: 0.5, vision: 0.4 }, temp: { kind: 'pass', matches: 2 } },
  { id: 'pace', durationMin: 25, cost: 500, fitnessCost: 12, xp: 20, permanent: { pace: 1, acceleration: 0.8, agility: 0.3 } },
  { id: 'defending', durationMin: 20, cost: 400, fitnessCost: 9, xp: 18, permanent: { defending: 1, marking: 0.7, tackling: 0.7 } },
  { id: 'physical', durationMin: 25, cost: 450, fitnessCost: 13, xp: 18, permanent: { strength: 1, balance: 0.5, heading: 0.3 } },
  { id: 'fitness', durationMin: 15, cost: 300, fitnessCost: 6, xp: 10, permanent: { stamina: 0.4 }, temp: { kind: 'fitness', matches: 1 } },
  { id: 'stamina', durationMin: 25, cost: 450, fitnessCost: 12, xp: 16, permanent: { stamina: 1 } },
  { id: 'penalty', durationMin: 15, cost: 250, fitnessCost: 3, xp: 12, permanent: { penalties: 1, decisions: 0.2 } },
  { id: 'freeKick', durationMin: 15, cost: 250, fitnessCost: 3, xp: 12, permanent: { freeKick: 1, longShots: 0.3 } },
  { id: 'gkReflex', durationMin: 20, cost: 400, fitnessCost: 8, xp: 18, permanent: { reflexes: 1, diving: 0.7, handling: 0.5 } },
  { id: 'ballControl', durationMin: 20, cost: 400, fitnessCost: 8, xp: 18, permanent: { ballControl: 1, dribbling: 0.7, agility: 0.3 } },
  { id: 'chemistry', durationMin: 30, cost: 800, fitnessCost: 7, xp: 8, permanent: {}, team: true, chemistry: 3 },
  { id: 'tacticalUnderstanding', durationMin: 30, cost: 800, fitnessCost: 6, xp: 8, permanent: {}, team: true, tactical: 3 },
  { id: 'teamDefense', durationMin: 30, cost: 900, fitnessCost: 9, xp: 10, permanent: { defending: 0.5, marking: 0.5 }, team: true, tactical: 1 },
  { id: 'counter', durationMin: 30, cost: 900, fitnessCost: 9, xp: 10, permanent: { pace: 0.4, decisions: 0.4 }, team: true, tactical: 1 },
  { id: 'attackOrg', durationMin: 30, cost: 900, fitnessCost: 9, xp: 10, permanent: { positioning: 0.5, vision: 0.5 }, team: true, tactical: 1 },
  { id: 'recovery', durationMin: 15, cost: 200, fitnessCost: -22, xp: 2, permanent: {}, recovery: true },
];
export const getTraining = (id: TrainingId) => TRAININGS.find((t) => t.id === id)!;

export interface TrainResult { gained: Partial<Record<AttrKey, number>>; fitnessAfter: number; injured: boolean; xp: number; blockedByPotential: boolean }

/**
 * Kalıcı gelişim: potansiyel sınırı ve yaş dikkate alınır; küçük (kesirli) artışlar devPoints havuzunda birikir.
 * qualityMult: antrenör/tesis kalitesi (1.0–1.6).
 */
export function applyTraining(p: Player, t: TrainingDef, qualityMult: number, roll: () => number): TrainResult {
  const gained: Partial<Record<AttrKey, number>> = {};
  let blocked = false;
  p.fitness = clamp(p.fitness - t.fitnessCost, 0, 100);
  const overtrained = p.fitness < 35;
  roll(); const injured = false; // antrenmanda doğrudan sakatlık YOK: yük yorgunluğa yazılır, risk maçta ortaya çıkar
  p.xp += t.xp;
  const keys = Object.keys(t.permanent) as AttrKey[];
  if (keys.length) {
    const room = p.potential - p.ovr;
    if (room <= 0) blocked = true;
    else {
      const ageF = p.age <= 21 ? 1.25 : p.age <= 26 ? 1 : p.age <= 30 ? 0.6 : 0.3;
      const chance = clamp(0.5 * qualityMult * ageF * (overtrained ? 0.4 : 1), 0, 0.95);
      if (roll() < chance) {
        const key = keys.sort((a, b) => (t.permanent[b] || 0) - (t.permanent[a] || 0))[roll() < 0.7 ? 0 : Math.min(1, keys.length - 1)];
        const before = p.ovr;
        p.attrs[key] = clamp(p.attrs[key] + 1, 1, 99);
        refreshOvr(p);
        if (p.ovr > p.potential) { p.attrs[key] -= 1; refreshOvr(p); }
        else if (p.ovr > before || true) gained[key] = 1;
      }
    }
  }
  return { gained, fitnessAfter: p.fitness, injured, xp: t.xp, blockedByPotential: blocked };
}

/** Yıldız artırma koşulları: seviye, antrenman (xp), performans, gelişim puanı ve potansiyel. */
export function starUpRequirements(p: Player) {
  const next = p.stars + 1;
  return {
    next,
    minLevel: 8 + next * 9,
    minDevPoints: next - 1,
    minPotential: 40 + next * 8,
    minAvgRating: 5.8 + next * 0.12,
  };
}
export function canStarUp(p: Player): { ok: boolean; missing: string[] } {
  if (p.stars >= 7) return { ok: false, missing: ['max'] };
  const r = starUpRequirements(p);
  const missing: string[] = [];
  const avg = p.stats.apps ? p.stats.ratingSum / p.stats.apps : 0;
  if (p.level < r.minLevel) missing.push('level');
  if (p.devPoints < r.minDevPoints) missing.push('devPoints');
  if (p.potential < r.minPotential) missing.push('potential');
  if (p.stats.apps < r.next * 3 || avg < r.minAvgRating) missing.push('performance');
  return { ok: missing.length === 0, missing };
}
