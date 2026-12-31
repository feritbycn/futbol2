import type { Gender, Player, Position, RoleId, Tactics } from '@fi/shared';

export type Side = 'home' | 'away';
export const other = (s: Side): Side => (s === 'home' ? 'away' : 'home');

export interface LineupEntry { player: Player; pos: Position; x: number; y: number; role: RoleId }
export interface SetPieceTakers { captain: string; penalty: string; freeKick: string; cornerLeft: string; cornerRight: string }
export type ManageMode = 'auto' | 'manual' | 'mixed';
/** Otomatik teknik direktör kuralları (11/64): her biri ayrı açılıp kapanır; varsayılan hepsi açık. Her müdahale olay günlüğüne `data.rule` ile yazılır. */
export const AUTO_RULE_KEYS = ['unavailableStarter', 'injurySub', 'lowFitnessSub', 'redCardReshape', 'trailingAttack', 'leadingDefend', 'takerFix'] as const;
export type AutoRuleKey = (typeof AUTO_RULE_KEYS)[number];
export type AutoRules = Record<AutoRuleKey, boolean>;
export const DEFAULT_AUTO_RULES: AutoRules = { unavailableStarter: true, injurySub: true, lowFitnessSub: true, redCardReshape: true, trailingAttack: true, leadingDefend: true, takerFix: true };

export interface TeamSetup {
  clubId: string; name: string; short: string; color: string; gender: Gender;
  formationId: string;
  lineup: LineupEntry[]; // 11 kişi (kaleci dahil)
  bench: Player[];
  tactics: Tactics;
  setPieces: SetPieceTakers;
  chemistry: number; morale: number; tactical: number; // 0-100
  staffBonus: number; // 0..0.04 teknik ekip katkısı (toplam)
  isBot?: boolean;
  mode: ManageMode;
  autoRules?: Partial<AutoRules>;
}
export interface MatchRules {
  maxSubs: number; extraTime: boolean; penalties: boolean; homeAdvantage: number; halfTicks: number;
  neutral: boolean;
  /** VAR var mı (organizasyon seçeneği). Varsayılan true. */ var?: boolean; varFreq?: Partial<Record<'penVarGive' | 'penCheckClear' | 'redCheckClear' | 'goalQuickCheck', number>>; ruleVersion?: string;
}
/** V4.3.260: maçın ortasından başlayan senaryo (Taktik Savaşları). Verilmezse maç her zamanki gibi 0. dakikadan başlar. */
export interface MatchStart { minute: number; score?: [number, number]; red?: Partial<Record<Side, number>>; /** başlangıçta düşülecek kondisyon */ fit?: number }
export interface MatchConfig { id: string; seed: number | string; home: TeamSetup; away: TeamSetup; rules?: Partial<MatchRules>; start?: MatchStart }

export type EventType =
  | 'kickoff' | 'goal' | 'shot' | 'save' | 'post' | 'block' | 'miss' | 'bigChance' | 'corner' | 'throwIn' | 'offside' | 'foul'
  | 'freeKick' | 'penaltyAwarded' | 'penaltyScored' | 'penaltyMissed' | 'penaltySaved' | 'yellow' | 'secondYellow' | 'red'
  | 'injury' | 'sub' | 'tactic' | 'halftime' | 'fulltime' | 'extraTime' | 'shootoutKick' | 'tired' | 'counter' | 'attack'
  | 'varReview' | 'varDecision' | 'goalDisallowed' | 'penaltyCancelled' | 'penaltyRetake' | 'handball' | 'advantage';

export interface MatchEvent {
  tick: number; minute: number; extra: number; half: number;
  type: EventType; side: Side;
  playerId?: string; playerName?: string; assistId?: string; assistName?: string; otherId?: string; otherName?: string;
  x?: number; y?: number; xg?: number; variant: number;
  data?: Record<string, number | string | boolean>;
  score: [number, number];
}

export interface FramePlayer { id: string; side: Side; num: number; x: number; y: number; fit: number; hasBall: boolean }
export interface Frame { ball: { x: number; y: number }; players: FramePlayer[]; possession: Side }

export type Command =
  | { type: 'tactics'; patch: Partial<Tactics> }
  | { type: 'formation'; id: string }
  | { type: 'plan'; id?: string; patch?: Partial<Tactics>; free?: boolean }
  | { type: 'sub'; outId: string; inId: string; reason?: string }
  | { type: 'swap'; aId: string; bId: string }
  | { type: 'role'; playerId: string; role: RoleId }
  | { type: 'captain' | 'penalty' | 'freeKick' | 'cornerLeft' | 'cornerRight'; playerId: string }
  | { type: 'calm' | 'encourage' }
  | { type: 'auto'; value: boolean };
export interface CommandResult { ok: boolean; error?: string }
export interface LoggedCommand { tick: number; side: Side; cmd: Command }

export interface TeamStats {
  possessionTicks: number; shots: number; onTarget: number; offTarget: number; blocked: number; xg: number; passes: number; passesOk: number;
  corners: number; offsides: number; fouls: number; yellow: number; red: number; tackles: number; saves: number; dangerous: number; attacks: number;
  bigChances: number; goalsFromSetPieces: number;
}
export interface PlayerMatchStat {
  id: string; name: string; side: Side; pos: Position; minutes: number; goals: number; assists: number; shots: number; onTarget: number;
  passes: number; passesOk: number; tackles: number; saves: number; yellow: number; red: number; fouls: number; rating: number;
  fitnessEnd: number; started: boolean; injured: boolean; xg: number;
}
export interface MatchResult {
  id: string; seed: number | string;
  referee?: import('./rules').Referee; ruleVersion?: string; incidents?: import('./rules').Incident[]; shootoutKicks?: { kickId: string; attemptNo: number; round: number; side: Side; playerId: string; playerName: string; keeper: string; outcome: 'goal' | 'saved' | 'miss' | 'post'; score: [number, number] }[];
  score: [number, number]; penalties?: [number, number]; winner: Side | 'draw'; extraTime: boolean;
  events: MatchEvent[]; stats: Record<Side, TeamStats>; players: PlayerMatchStat[];
  heat: { ball: Record<Side, number[]>; players: Record<string, number[]> };
  shots: { side: Side; x: number; y: number; xg: number; result: string; playerId: string; minute: number }[];
  passLinks: Record<Side, Record<string, number>>;
  motm: string; ticks: number;
  injuries: { playerId: string; side: Side; type: string; matches: number; minutes?: number; kind?: string; sev?: string }[];
  suspensions: { playerId: string; side: Side; matches: number; reason?: string }[];
  commands: LoggedCommand[];
  subsUsed: Record<Side, number>; tacticChanges: Record<Side, number>;
}
export const HEAT_COLS = 12, HEAT_ROWS = 8;
