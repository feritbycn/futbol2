export type Gender = 'M' | 'F';

export const POSITIONS = ['GK', 'CB', 'LB', 'RB', 'LWB', 'RWB', 'CDM', 'CM', 'CAM', 'LM', 'RM', 'LW', 'RW', 'CF', 'ST'] as const;
export type Position = (typeof POSITIONS)[number];
export type PosGroup = 'GK' | 'DEF' | 'MID' | 'ATT';

export const OUTFIELD_ATTRS = [
  'pace', 'acceleration', 'shotPower', 'finishing', 'longShots', 'shortPass', 'longPass', 'crossing',
  'dribbling', 'ballControl', 'agility', 'balance', 'defending', 'marking', 'tackling', 'strength',
  'stamina', 'heading', 'positioning', 'penalties', 'freeKick', 'vision', 'leadership', 'decisions',
] as const;
export const GK_ATTRS = ['reflexes', 'diving', 'handling', 'gkPositioning', 'aerial', 'penaltySaving', 'distribution'] as const;
export const ALL_ATTRS = [...OUTFIELD_ATTRS, ...GK_ATTRS] as const;
export type AttrKey = (typeof ALL_ATTRS)[number];
export type Attrs = Record<AttrKey, number>;

export type SkillId =
  | 'sniper' | 'longRange' | 'penaltyExpert' | 'freeKickMaster' | 'aerialKing' | 'paceBurst' | 'passGenius'
  | 'playmaker' | 'ironDefender' | 'lastMinuteHero' | 'leader' | 'counterExpert' | 'twoFooted' | 'reflexMaster'
  | 'penaltySaver' | 'enduranceMaster' | 'calmUnderPressure' | 'dribbleMaster';
export type SkillTier = 1 | 2 | 3 | 4; // Bronz, Gümüş, Altın, Elit
export interface PlayerSkill { id: SkillId; tier: SkillTier }

export type RoleId =
  | 'none' | 'poacher' | 'targetMan' | 'falseNine' | 'insideForward' | 'winger' | 'playmaker' | 'boxToBox'
  | 'anchor' | 'attackingFB' | 'defensiveFB' | 'ballPlayingCB' | 'stopperCB' | 'sweeperKeeper';

export type InjuryType = 'muscle' | 'fatigue' | 'ankle' | 'knee' | 'contact' | 'long';
export interface Injury { type: InjuryType; matchesLeft: number; /** V3.5 gerçek zamanlı tedavi: bitiş (ms), toplam dakika, tür adı */ endAt?: number; startAt?: number; minutes?: number; kind?: string }

export interface Contract { salary: number; seasonsLeft: number; releaseClause?: number | null }

export interface PlayerStats {
  apps: number; starts: number; goals: number; assists: number; shots: number; shotsOnTarget: number;
  passes: number; passesOk: number; tackles: number; saves: number; yellow: number; red: number;
  ratingSum: number; trophies: number; cleanSheets: number;
}

export interface Player {
  id: string;
  name: string;
  gender: Gender;
  age: number;
  nationality: string; // ISO-3166 alpha-2 ("GB" = İngiltere)
  heightCm: number;
  weightKg: number;
  foot: 'L' | 'R';
  weakFoot: number; // 1-5
  position: Position;
  altPositions: Position[];
  attrs: Attrs;
  ovr: number; // genel güç (mevkiye göre ağırlıklı, önbellek)
  potential: number;
  stars: number; // 1-7 (genel güçten bağımsız)
  level: number; // 1-100 futbolcu deneyim seviyesi
  xp: number;
  devPoints: number;
  form: number; // 0-100
  fitness: number; // 0-100 kondisyon
  fatigue?: number; // 0-100 birikmiş yorgunluk (maç + antrenman yükü; maçta sakatlık riskini artırır)
  tp?: Partial<Record<AttrKey, number>>; // özellik başına kesirli antrenman ilerlemesi (gerçek gelişim hesabı)
  morale: number; // 0-100
  injury: Injury | null;
  suspension: number; // kalan ceza maçı
  yAcc?: number; // birikmiş sarı kart (3'te 1 maç ceza)
  contract: Contract;
  skills: PlayerSkill[];
  portrait: string; // assets/player-portraits/<portrait>.webp
  marketValue: number;
  upg?: { xp: number; pts: Partial<Record<string, number>>; total: number }; // kart geliştirme durumu
  /** V4.3.22 antrenman kayıt defteri: özellik başına AKTARILABİLİR antrenman ilerlemesi (birim). Normal XP, kart geliştirme (upg) ve doğal özelliklerden ayrıdır. */
  xf?: { g: Partial<Record<string, number>>; sent: number; recv: number; lost: number };
  locked?: boolean; // kullanıcı kilidi: geliştirme malzemesi olamaz
  style: string;
  stats: PlayerStats;
}

export interface Tactics {
  mentality: 'veryDefensive' | 'defensive' | 'balanced' | 'attacking' | 'veryAttacking';
  passing: 'short' | 'mixed' | 'long' | 'direct';
  attackSide: 'left' | 'right' | 'center' | 'both' | 'free';
  press: 'low' | 'normal' | 'high' | 'full';
  defLine: 'deep' | 'balanced' | 'high';
  tempo: 'slow' | 'normal' | 'fast';
  possession: 'low' | 'normal' | 'high';
  counter: boolean;
  offsideTrap: boolean;
  marking: 'zonal' | 'man';
  tackling: 'aggressive' | 'careful';
  timeWasting: boolean;
  wingBacksForward: boolean;
  forwardDrops: boolean;
  midfieldSupport: boolean;
  gkDistribution: 'short' | 'long';
}

export const DEFAULT_TACTICS: Tactics = {
  mentality: 'balanced', passing: 'mixed', attackSide: 'free', press: 'normal', defLine: 'balanced', tempo: 'normal',
  possession: 'normal', counter: false, offsideTrap: false, marking: 'zonal', tackling: 'careful', timeWasting: false,
  wingBacksForward: false, forwardDrops: false, midfieldSupport: false, gkDistribution: 'short',
};

export const emptyStats = (): PlayerStats => ({
  apps: 0, starts: 0, goals: 0, assists: 0, shots: 0, shotsOnTarget: 0, passes: 0, passesOk: 0, tackles: 0, saves: 0,
  yellow: 0, red: 0, ratingSum: 0, trophies: 0, cleanSheets: 0,
});
