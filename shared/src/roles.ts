import { AttrKey, Player, Position, RoleId, SkillId, SkillTier } from './types';

export interface RoleDef {
  id: RoleId;
  positions: Position[]; // uygun mevkiler
  keyAttrs: AttrKey[]; // rol uygunluğu için
  // maç motorundaki etkiler (1 = nötr)
  fx: { shot: number; create: number; defend: number; press: number; support: number };
}
export const ROLES: RoleDef[] = [
  { id: 'none', positions: [], keyAttrs: [], fx: { shot: 1, create: 1, defend: 1, press: 1, support: 1 } },
  { id: 'poacher', positions: ['ST', 'CF'], keyAttrs: ['finishing', 'positioning', 'pace'], fx: { shot: 1.12, create: 0.9, defend: 0.9, press: 0.95, support: 0.9 } },
  { id: 'targetMan', positions: ['ST', 'CF'], keyAttrs: ['strength', 'heading', 'balance'], fx: { shot: 1.0, create: 1.05, defend: 1.0, press: 1.0, support: 1.12 } },
  { id: 'falseNine', positions: ['CF', 'ST'], keyAttrs: ['vision', 'shortPass', 'ballControl'], fx: { shot: 0.92, create: 1.14, defend: 0.95, press: 1.0, support: 1.1 } },
  { id: 'insideForward', positions: ['LW', 'RW', 'LM', 'RM'], keyAttrs: ['finishing', 'dribbling', 'pace'], fx: { shot: 1.1, create: 1.0, defend: 0.9, press: 0.95, support: 0.95 } },
  { id: 'winger', positions: ['LW', 'RW', 'LM', 'RM', 'LWB', 'RWB'], keyAttrs: ['crossing', 'pace', 'dribbling'], fx: { shot: 0.95, create: 1.12, defend: 0.92, press: 1.0, support: 1.0 } },
  { id: 'playmaker', positions: ['CAM', 'CM', 'CDM'], keyAttrs: ['vision', 'shortPass', 'longPass'], fx: { shot: 0.95, create: 1.15, defend: 0.92, press: 0.95, support: 1.05 } },
  { id: 'boxToBox', positions: ['CM'], keyAttrs: ['stamina', 'tackling', 'shortPass'], fx: { shot: 1.0, create: 1.04, defend: 1.05, press: 1.08, support: 1.08 } },
  { id: 'anchor', positions: ['CDM'], keyAttrs: ['tackling', 'marking', 'positioning'], fx: { shot: 0.8, create: 0.95, defend: 1.14, press: 1.0, support: 1.0 } },
  { id: 'attackingFB', positions: ['LB', 'RB', 'LWB', 'RWB'], keyAttrs: ['pace', 'crossing', 'stamina'], fx: { shot: 1.0, create: 1.1, defend: 0.92, press: 1.0, support: 1.0 } },
  { id: 'defensiveFB', positions: ['LB', 'RB', 'LWB', 'RWB'], keyAttrs: ['defending', 'tackling', 'marking'], fx: { shot: 0.9, create: 0.92, defend: 1.1, press: 1.0, support: 1.0 } },
  { id: 'ballPlayingCB', positions: ['CB'], keyAttrs: ['shortPass', 'longPass', 'vision'], fx: { shot: 0.9, create: 1.1, defend: 0.97, press: 0.95, support: 1.0 } },
  { id: 'stopperCB', positions: ['CB'], keyAttrs: ['tackling', 'strength', 'heading'], fx: { shot: 0.9, create: 0.92, defend: 1.1, press: 1.06, support: 1.0 } },
  { id: 'sweeperKeeper', positions: ['GK'], keyAttrs: ['distribution'], fx: { shot: 1, create: 1.05, defend: 1.02, press: 1.0, support: 1.0 } },
];
export const getRole = (id: RoleId) => ROLES.find((r) => r.id === id) || ROLES[0];

/** Rol uygunluğu 0..1 — yetenekler uygunsa avantaj, değilse dezavantaj sağlar. */
export function roleFit(p: Player, id: RoleId): number {
  const r = getRole(id);
  if (!r.keyAttrs.length) return 0.7;
  const avg = r.keyAttrs.reduce((s, k) => s + p.attrs[k], 0) / r.keyAttrs.length;
  return Math.max(0, Math.min(1, (avg - 40) / 50));
}
/** Rol etkisi: uygunluk yüksekse avantaj (fx), düşükse dezavantaj. */
export function roleEffect(p: Player, id: RoleId) {
  const r = getRole(id);
  const fit = roleFit(p, id);
  const t = (fit - 0.5) * 2; // -1..1
  const mix = (v: number) => 1 + (v - 1) * (0.5 + 0.5 * t) + Math.min(0, t) * 0.04;
  return { shot: mix(r.fx.shot), create: mix(r.fx.create), defend: mix(r.fx.defend), press: mix(r.fx.press), support: mix(r.fx.support) };
}

// ---- Özel yetenekler ----
export const SKILL_IDS: SkillId[] = [
  'sniper', 'longRange', 'penaltyExpert', 'freeKickMaster', 'aerialKing', 'paceBurst', 'passGenius', 'playmaker', 'ironDefender',
  'lastMinuteHero', 'leader', 'counterExpert', 'twoFooted', 'reflexMaster', 'penaltySaver', 'enduranceMaster', 'calmUnderPressure', 'dribbleMaster',
];
export const SKILL_TIER_BONUS: Record<SkillTier, number> = { 1: 0.03, 2: 0.055, 3: 0.085, 4: 0.12 };
export function skillBonus(p: Pick<Player, 'skills'>, id: SkillId): number {
  const s = p.skills.find((x) => x.id === id);
  return s ? SKILL_TIER_BONUS[s.tier] : 0;
}
// Hangi mevkiler hangi yeteneği öğrenebilir (GK/oyuncu ayrımı)
export const SKILL_FOR_GK: SkillId[] = ['reflexMaster', 'penaltySaver', 'calmUnderPressure', 'leader', 'enduranceMaster'];
export const SKILL_FOR_FIELD: SkillId[] = SKILL_IDS.filter((s) => !['reflexMaster', 'penaltySaver'].includes(s));
export const SKILL_TIER_KEYS = ['', 'skillTier.bronze', 'skillTier.silver', 'skillTier.gold', 'skillTier.elite'];
