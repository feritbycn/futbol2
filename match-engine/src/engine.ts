import {
  AttrKey, Position, Tactics, Player, createRng, Rng, clamp, positionFit, ovrAt, canPlayAt, getRole, roleEffect, skillBonus,
  FORMATIONS, getFormation, fullMatchInjury, hazardFor, pickInjury, injuryStrengthK, recoveryAgeK, DEFAULT_TACTICS, RoleId, posGroup,
} from '@fi/shared';
import { TUNING } from './tuning';
import { REF as RF, RULE_VERSION, makeReferee, Referee, Incident } from './rules';
import {
  Command, CommandResult, Frame, FramePlayer, HEAT_COLS, HEAT_ROWS, LoggedCommand, MatchConfig, MatchEvent, MatchResult, MatchRules,
  PlayerMatchStat, Side, TeamSetup, TeamStats, EventType, other, AutoRules, DEFAULT_AUTO_RULES,
} from './types';

interface Live {
  p: Player; slot: number; pos: Position; lat: number; dep: number; role: RoleId;
  cx: number; cy: number; fit: number; active: boolean; sentOff: boolean; injured: boolean; started: boolean; yellows: number;
  onTick: number; offTick: number;
  atk0: number; cre0: number; def0: number; gk0: number;
  g: number; a: number; sh: number; ot: number; ps: number; pok: number; tk: number; sv: number; yc: number; rc: number; fl: number; xg: number;
  heat: Uint16Array; num: number;
}
interface Agg { A: number; M: number; D: number; K: number; ctrl: number; press: number; cohesion: number; sumWA: number }
interface SideState {
  side: Side; setup: TeamSetup; tactics: Tactics; formationId: string; live: Live[]; subsUsed: number;
  lastTacticTick: number; disruption: number; encUntil: number; calmUntil: number; mgrUses: number;
  auto: boolean; lastManual: number; changes: number; lastAutoTick: number; rules: AutoRules;
  stats: TeamStats; score: number; takers: TeamSetup['setPieces']; agg: Agg;
}

const emptyTS = (): TeamStats => ({ possessionTicks: 0, shots: 0, onTarget: 0, offTarget: 0, blocked: 0, xg: 0, passes: 0, passesOk: 0, corners: 0, offsides: 0, fouls: 0, yellow: 0, red: 0, tackles: 0, saves: 0, dangerous: 0, attacks: 0, bigChances: 0, goalsFromSetPieces: 0 });
const MENT = { veryDefensive: -2, defensive: -1, balanced: 0, attacking: 1, veryAttacking: 2 } as const;
const LANE_X = [0.18, 0.5, 0.82];
const wA = (y: number) => clamp((y - 0.2) / 0.6, 0.04, 1);
const wD = (y: number) => clamp((0.78 - y) / 0.55, 0.04, 1);
const wM = (y: number) => clamp(1.2 - Math.abs(y - 0.5) * 2.2, 0.15, 1);
const avgAttr = (a: Player['attrs'], keys: [AttrKey, number][]) => { let s = 0, w = 0; for (const [k, x] of keys) { s += a[k] * x; w += x; } return s / w; };

function refWeights() {
  const f = getFormation('4-4-2');
  let a = 0, d = 0, m = 0;
  for (const s of f.slots) if (s.pos !== 'GK') { a += wA(s.y); d += wD(s.y); m += wM(s.y); }
  return { a, d, m };
}
const REF = refWeights();

export class MatchEngine {
  readonly cfg: MatchConfig;
  readonly rules: MatchRules;
  private rng: Rng; private vrng: Rng;
  sides: Record<Side, SideState>;
  tick = 0; half = 1; tickInHalf = 0; extraTicks = 0; phase: 'play' | 'ended' = 'play';
  poss: Side; depth = 0.5; lane = 1; carrier: Live | null = null; prevCarrier: Live | null = null;
  ball = { x: 0.5, y: 0.5 }; events: MatchEvent[] = []; tickEvents: MatchEvent[] = []; private cmdEv: MatchEvent[] = []; private inStep = false; private inCmd = false;
  commandLog: LoggedCommand[] = [];
  private shotsLog: MatchResult['shots'] = [];
  private ballHeat: Record<Side, Uint16Array> = { home: new Uint16Array(HEAT_COLS * HEAT_ROWS), away: new Uint16Array(HEAT_COLS * HEAT_ROWS) };
  private links: Record<Side, Record<string, number>> = { home: {}, away: {} };
  private injuries: MatchResult['injuries'] = [];
  private suspensions: MatchResult['suspensions'] = [];
  private shootout: [number, number] | null = null;
  private arng: Rng; private ref: Referee; private ruleVersion: string; private incidents: Incident[] = []; private soKicks: NonNullable<MatchResult['shootoutKicks']> = [];
  private penCtx: { viol: 'gkOff' | 'attEnc' | 'double' | null; result?: 'retake' | 'indirect' } | null = null; private pkSeq = 0;
  private vf(k: 'penVarGive' | 'penCheckClear' | 'redCheckClear' | 'goalQuickCheck') { return this.rules.varFreq?.[k] ?? RF[k]; }
  private get varOn() { return this.rules.var !== false; }
  private wentExtra = false; private counterBoost = 0; private pendingRestart: Side | null = null;
  private halfLen: number; private lastAttackTick = -99; private frameCache: Frame | null = null; private kickoffSide: Side;

  constructor(cfg: MatchConfig) {
    this.cfg = cfg;
    this.rules = { maxSubs: 5, extraTime: false, penalties: false, homeAdvantage: TUNING.homeAdvantage, halfTicks: 450, neutral: false, ...(cfg.rules || {}) };
    this.halfLen = this.rules.halfTicks;
    this.rng = createRng(cfg.seed);
    this.vrng = createRng(`v:${cfg.seed}`);
    this.arng = createRng(`ref:${cfg.seed}`); this.ref = makeReferee(this.arng, `ref:${cfg.id}`); this.ruleVersion = this.rules.ruleVersion || RULE_VERSION;
    const pre: { side: Side; out: Player; inn: Player }[] = [];
    this.sides = { home: this.mkSide('home', this.fixUnavailable('home', cfg.home, pre)), away: this.mkSide('away', this.fixUnavailable('away', cfg.away, pre)) };
    this.preAuto = pre;
    this.poss = this.rng.chance(0.5) ? 'home' : 'away';
    this.kickoffSide = this.poss;
    this.depth = 0.45; this.lane = 1;
    for (const s of ['home', 'away'] as Side[]) this.layout(s, true);
    this.emit('kickoff', this.poss);
    for (const x of this.preAuto) this.emit('tactic', x.side, { playerId: x.inn.id, playerName: x.inn.name, otherId: x.out.id, otherName: x.out.name, data: { kind: 'auto', rule: 'unavailableStarter' } });
    if (cfg.start) this.applyStart(cfg.start);
    this.updateBall();
  }
  /** V4.3.260: senaryo başlangıcı — dakika, skor, eksik oyuncu ve kondisyon; sonrası normal motor akışıdır. */
  private applyStart(st: NonNullable<MatchConfig['start']>) {
    const m = clamp(Math.round(st.minute) || 0, 0, 88); this.half = m >= 45 ? 2 : 1; this.tickInHalf = Math.round(((m - (this.half === 2 ? 45 : 0)) / 45) * this.halfLen); this.tick = (this.half === 2 ? this.halfLen : 0) + this.tickInHalf;
    if (st.score) { this.sides.home.score = st.score[0]; this.sides.away.score = st.score[1]; }
    for (const sd of ['home', 'away'] as Side[]) { const s = this.sides[sd]; if (st.fit) for (const l of s.live) if (l.active) l.fit = clamp(l.fit - st.fit * (l.pos === 'GK' ? 0.3 : 1), 20, 100);
      for (let i = 0; i < (st.red?.[sd] || 0); i++) { const out = this.active(s).filter((l) => l.pos !== 'GK').sort((a, b) => a.p.ovr - b.p.ovr)[0]; if (out) { out.active = false; out.sentOff = true; out.rc++; out.offTick = this.tick; s.stats.red++; } } }
    this.carrier = null; for (const s of ['home', 'away'] as Side[]) this.layout(s, true);
  }
  private preAuto: { side: Side; out: Player; inn: Player }[] = [];
  /** Yedek adayları: kaleye kaleci, sahaya saha oyuncusu. Kaleci yedeği hiç yoksa kale için saha oyuncuları döner (zorunlu acil durum). */
  private subPool<T>(list: T[], pos: Position, get: (t: T) => Player): T[] { const l = list.filter((x) => canPlayAt(get(x), pos)); return l.length || pos !== 'GK' ? l : [...list]; }
  /** Mevki uyum çarpanı: takım toplamında ve kişisel pay (şut/asist/top kapma seçimi) hesabında ortak kaynak. */
  private fitOf(l: Live) { return positionFit(l.p, l.pos); }
  /** Sakat/cezalı ilk 11 oyuncusu, otomatik TD açıksa en uygun uygun yedekle değiştirilir (değişiklik hakkı harcanmaz). */
  private fixUnavailable(side: Side, setup: TeamSetup, log: { side: Side; out: Player; inn: Player }[]): TeamSetup {
    const rules = { ...DEFAULT_AUTO_RULES, ...(setup.autoRules || {}) }; if (setup.mode === 'manual' || !rules.unavailableStarter) return setup;
    const bad = (p: Player) => !!p.injury || p.suspension > 0; if (!setup.lineup.some((l) => bad(l.player))) return setup;
    let bench = setup.bench.filter((p) => !bad(p)); const used = new Set<string>(); const lineup = setup.lineup.map((l) => { if (!bad(l.player)) return l; const cand = this.subPool(bench.filter((p) => !used.has(p.id)), l.pos, (p) => p).sort((x, y) => ovrAt(y, l.pos) - ovrAt(x, l.pos))[0]; if (!cand) return l; used.add(cand.id); log.push({ side, out: l.player, inn: cand }); return { ...l, player: cand }; });
    const outs = new Set(log.filter((x) => x.side === side).map((x) => x.out.id)); bench = setup.bench.filter((p) => !used.has(p.id)); const takers = { ...setup.setPieces } as any; for (const k of Object.keys(takers)) if (outs.has(takers[k])) takers[k] = lineup.filter((l) => l.pos !== 'GK').sort((x, y) => y.player.ovr - x.player.ovr)[0]?.player.id || takers[k];
    return { ...setup, lineup, bench, setPieces: takers };
  }

  // ---------- kurulum ----------
  private mkLive(p: Player, slot: number, pos: Position, lat: number, dep: number, role: RoleId, active: boolean, num: number): Live {
    const a = p.attrs;
    return {
      p, slot, pos, lat, dep, role, cx: 0.5, cy: 0.5, fit: clamp(p.fitness, 0, 100), active, sentOff: false, injured: false, started: active, yellows: 0,
      onTick: 0, offTick: -1,
      atk0: avgAttr(a, [['finishing', 0.35], ['positioning', 0.2], ['dribbling', 0.15], ['pace', 0.15], ['shotPower', 0.15]]),
      cre0: avgAttr(a, [['shortPass', 0.3], ['vision', 0.2], ['ballControl', 0.2], ['longPass', 0.15], ['crossing', 0.15]]),
      def0: avgAttr(a, [['defending', 0.3], ['tackling', 0.25], ['marking', 0.25], ['strength', 0.1], ['heading', 0.1]]),
      gk0: avgAttr(a, [['reflexes', 0.24], ['diving', 0.22], ['handling', 0.18], ['gkPositioning', 0.18], ['aerial', 0.08], ['penaltySaving', 0.04], ['distribution', 0.06]]),
      g: 0, a: 0, sh: 0, ot: 0, ps: 0, pok: 0, tk: 0, sv: 0, yc: 0, rc: 0, fl: 0, xg: 0, heat: new Uint16Array(HEAT_COLS * HEAT_ROWS), num,
    };
  }
  private mkSide(side: Side, setup: TeamSetup): SideState {
    validateSetup(setup);
    const live: Live[] = setup.lineup.map((l, i) => this.mkLive(l.player, i, l.pos, l.x, l.y, l.role, true, i + 1));
    setup.bench.forEach((p, i) => live.push(this.mkLive(p, -1, p.position, 0.5, 0.5, 'none', false, 12 + i)));
    return {
      side, setup, tactics: { ...DEFAULT_TACTICS, ...setup.tactics }, formationId: setup.formationId, live, subsUsed: 0,
      lastTacticTick: -999, disruption: 0, encUntil: -1, calmUntil: -1, mgrUses: 0, auto: setup.mode !== 'manual', lastManual: -9999, changes: 0, lastAutoTick: -999, rules: { ...DEFAULT_AUTO_RULES, ...(setup.autoRules || {}) },
      stats: emptyTS(), score: 0, takers: { ...setup.setPieces }, agg: { A: 60, M: 60, D: 60, K: 60, ctrl: 60, press: 60, cohesion: 1, sumWA: REF.a },
    };
  }
  private active(s: SideState) { return s.live.filter((l) => l.active); }
  private find(s: SideState, id: string) { return s.live.find((l) => l.p.id === id); }

  // ---------- zaman ----------
  get minute() { const off = this.half === 1 ? 0 : this.half === 2 ? 45 : this.half === 3 ? 90 : 105; return off + Math.min(Math.floor(this.tickInHalf / 10), this.half <= 2 ? 45 : 15); }
  get extra() { const len = this.half <= 2 ? this.halfLen : 150; return this.tickInHalf >= len ? Math.floor((this.tickInHalf - len) / 10) + 1 : 0; }
  get displayMinute() { return this.extra ? `${this.minute}+${this.extra}` : `${this.minute}`; }
  get score(): [number, number] { return [this.sides.home.score, this.sides.away.score]; }
  get done() { return this.phase === 'ended'; }

  private foulCtx: Record<string, number | string | boolean> | null = null;
  private emit(type: EventType, side: Side, extra: Partial<MatchEvent> = {}) {
    const ev: MatchEvent = { tick: this.tick, minute: this.minute, extra: this.extra, half: this.half, type, side, variant: this.vrng.int(0, 9999), score: this.score, ...extra };
    this.events.push(ev); this.tickEvents.push(ev); if (this.inCmd && !this.inStep) this.cmdEv.push(ev); return ev;
  }
  private nm(l?: Live | null) { return l ? { playerId: l.p.id, playerName: l.p.name } : {}; }

  // ---------- takım toplamları ----------
  private calcAgg(s: SideState, isHome: boolean) {
    let A = 0, M = 0, D = 0, K = 60, sA = 0, sM = 0, sD = 0;
    const t = s.tactics, men = MENT[t.mentality];
    let skillCreate = 0, skillDef = 0, leaderBonus = 0, fatigueMul = 0, n = 0;
    for (const l of s.live) {
      if (!l.active) continue;
      n++;
      const ff = 0.72 + 0.28 * (l.fit / 100);
      const fit = this.fitOf(l);
      const rf = l.role !== 'none' ? roleEffect(l.p, l.role) : { shot: 1, create: 1, defend: 1, press: 1, support: 1 };
      if (l.pos === 'GK') { K = l.gk0 * ff * fit * (1 + skillBonus(l.p, 'reflexMaster')); leaderBonus += skillBonus(l.p, 'leader'); continue; }
      let a = wA(l.dep), d = wD(l.dep), m = wM(l.dep);
      const g = posGroup(l.pos);
      if (t.wingBacksForward && g === 'DEF' && l.pos !== 'CB') { a += 0.25; d -= 0.2; }
      if (t.forwardDrops && g === 'ATT') { m += 0.3; a -= 0.15; }
      if (t.midfieldSupport && g === 'MID') { a += 0.15; }
      a = Math.max(0.03, a); d = Math.max(0.03, d);
      A += l.atk0 * ff * fit * rf.shot * a; sA += a;
      M += l.cre0 * ff * fit * rf.create * m; sM += m;
      D += l.def0 * ff * fit * rf.defend * d; sD += d;
      skillCreate += skillBonus(l.p, 'passGenius') + skillBonus(l.p, 'playmaker');
      skillDef += g === 'DEF' ? skillBonus(l.p, 'ironDefender') : 0;
      leaderBonus += skillBonus(l.p, 'leader');
    }
    A = sA ? A / sA : 40; M = sM ? M / sM : 40; D = sD ? D / sD : 40;
    // oyuncu sayısı ve diziliş faktörü
    const nA = Math.pow(sA / REF.a, 0.28), nM = Math.pow(sM / REF.m, 0.3), nD = Math.pow(sD / REF.d, 0.28);
    const missing = 11 - n; // kırmızı kart / sakatlık
    const manMul = 1 - missing * 0.045;
    const ha = isHome && !this.rules.neutral ? 1 + this.rules.homeAdvantage : 1;
    const setup = s.setup;
    const coh = 1 + ((setup.chemistry - 50) / 50) * 0.02 + ((setup.tactical - 50) / 50) * 0.012 + ((setup.morale - 50) / 50) * 0.012 + Math.min(0.06, setup.staffBonus) + Math.min(0.03, leaderBonus * 0.25);
    const dis = 1 - Math.min(0.06, s.disruption * 0.012);
    const enc = this.tick < s.encUntil ? 1.025 : 1; const calm = this.tick < s.calmUntil ? 0.985 : 1;
    const pr = { low: 0.955, normal: 1, high: 1.04, full: 1.075 }[t.press];
    const mAtk = 1 + 0.035 * men + (t.possession === 'high' ? 0.0 : 0), mDef = 1 - 0.03 * men;
    const base = ha * coh * dis * manMul;
    const cA = Math.min(1.1, 1 + skillCreate * 0.35);
    s.agg = {
      A: A * nA * base * mAtk * cA * enc, M: M * nM * base * (t.midfieldSupport ? 1.015 : 1) * enc * calm * cA, D: D * nD * base * mDef * (1 + Math.min(0.06, skillDef * 0.3)),
      K: K * (isHome && !this.rules.neutral ? 1 + this.rules.homeAdvantage * 0.5 : 1) * coh,
      ctrl: 0, press: pr, cohesion: base, sumWA: sA,
    };
    void fatigueMul;
  }

  // ---------- yerleşim ----------
  private layout(side: Side, init = false) {
    const s = this.sides[side];
    const isPoss = this.poss === side;
    const depthSide = isPoss ? this.depth : 1 - this.depth;
    const t = s.tactics;
    const lineAdj = { deep: -0.06, balanced: 0, high: 0.06 }[t.defLine] + MENT[t.mentality] * 0.02;
    const push = (depthSide - 0.5) * 0.34;
    const ballLat = side === 'home' ? LANE_X[this.lane] : 1 - LANE_X[this.lane];
    const poss = isPoss ? this.carrier : null;
    for (const l of s.live) {
      if (!l.active) continue;
      const gk = l.pos === 'GK';
      const sc = gk ? 0.12 : l.dep < 0.3 ? 0.9 : 1;
      const dep = clamp(l.dep + (push + (isPoss ? Math.max(0, lineAdj) : lineAdj)) * sc, 0.03, 0.97);
      const lat = clamp(l.lat + (ballLat - l.lat) * (gk ? 0.05 : 0.2), 0.04, 0.96);
      const jx = init ? 0 : this.vrng.float(-0.012, 0.012), jy = init ? 0 : this.vrng.float(-0.015, 0.015);
      let tx = side === 'home' ? dep : 1 - dep;
      let ty = side === 'home' ? lat : 1 - lat;
      if (poss === l) { tx = this.ball.x; ty = this.ball.y; }
      tx += jx; ty += jy;
      const k = init ? 1 : poss === l ? 0.8 : 0.5;
      l.cx += (tx - l.cx) * k; l.cy += (ty - l.cy) * k;
    }
  }
  private updateBall() {
    const bx = this.poss === 'home' ? this.depth : 1 - this.depth;
    const lat = LANE_X[this.lane];
    const by = this.poss === 'home' ? lat : 1 - lat;
    this.ball.x = clamp(bx + this.vrng.float(-0.02, 0.02), 0.01, 0.99);
    this.ball.y = clamp(by + this.vrng.float(-0.05, 0.05), 0.03, 0.97);
  }
  private pickCarrier(s: SideState): Live | null {
    const act = this.active(s); if (!act.length) return null;
    const lat = LANE_X[this.lane];
    const ws = act.map((l) => {
      if (l.pos === 'GK' && this.depth > 0.12) return 0;
      const dd = Math.pow(l.dep - this.depth, 2) / 0.05 + Math.pow(l.lat - lat, 2) / 0.1;
      return Math.exp(-dd) * (0.4 + (l.cre0 * this.fitOf(l)) / 100) + 0.0005;
    });
    return this.rng.weighted(act, ws);
  }

  // ---------- ana adım ----------
  /** Komutla (oyuncu değişikliği vb.) adımlar arasında üretilen olaylar bir sonraki adımın çıktısına taşınır; böylece canlı akış/bildirim eksiksiz olur. */
  step(): { events: MatchEvent[]; frame: Frame } {
    this.tickEvents = this.cmdEv; this.cmdEv = []; this.inStep = true;
    try { return this.stepInner(); } finally { this.inStep = false; }
  }
  private stepInner(): { events: MatchEvent[]; frame: Frame } {
    if (this.phase === 'ended') return { events: [], frame: this.frame() };
    const len = this.half <= 2 ? this.halfLen : 150;
    if (this.tickInHalf >= len + this.extraTicks) { this.endHalf(); return { events: this.tickEvents, frame: this.frame() }; }
    this.tick++; this.tickInHalf++;
    for (const sd of ['home', 'away'] as Side[]) { const s = this.sides[sd]; s.disruption = Math.max(0, s.disruption - 0.02); }
    this.calcAgg(this.sides.home, true); this.calcAgg(this.sides.away, false);
    this.fatigueAndInjury();
    this.autoManage();
    this.playTick();
    this.updateBall();
    this.layout(this.poss); this.layout(other(this.poss));
    this.recordHeat();
    return { events: this.tickEvents, frame: this.frame() };
  }

  private endHalf() {
    const final = this.half === 2 || this.half === 4;
    if (this.half === 1) {
      this.emit('halftime', this.poss);
      this.half = 2; this.tickInHalf = 0; this.extraTicks = 0;
      for (const s of Object.values(this.sides)) for (const l of s.live) if (l.active) l.fit = Math.min(100, l.fit + 4);
      this.poss = other(this.kickoffSide); this.depth = 0.45;
      this.carrier = null; this.emit('kickoff', this.poss);
      return;
    }
    if (this.half === 2 && this.rules.extraTime && this.sides.home.score === this.sides.away.score) {
      this.half = 3; this.tickInHalf = 0; this.extraTicks = 0; this.wentExtra = true; this.emit('extraTime', this.poss); this.depth = 0.45; return;
    }
    if (this.half === 3) { this.half = 4; this.tickInHalf = 0; this.extraTicks = 0; this.depth = 0.45; return; }
    if (final) {
      if (this.sides.home.score === this.sides.away.score && this.rules.penalties && (this.half === 4 || !this.rules.extraTime)) this.runShootout();
      this.emit('fulltime', this.poss); this.phase = 'ended';
      for (const s of Object.values(this.sides)) for (const l of s.live) if (l.active && l.offTick < 0) l.offTick = this.tick;
    }
  }

  private fatigueAndInjury() {
    for (const sd of ['home', 'away'] as Side[]) {
      const s = this.sides[sd], t = s.tactics;
      const f = TUNING.fatigueBase * (1 + { low: -0.18, normal: 0, high: 0.32, full: 0.7 }[t.press]) * (1 + { slow: -0.12, normal: 0, fast: 0.15 }[t.tempo]) * (t.defLine === 'high' ? 1.05 : 1) * (this.tick < s.encUntil ? 1.18 : 1) * (this.poss === sd ? 1.0 : 1.04);
      for (const l of s.live) {
        if (!l.active) continue;
        const act = l.pos === 'GK' ? 0.25 : ['CM', 'CDM', 'CAM', 'LM', 'RM', 'LWB', 'RWB'].includes(l.pos) ? 1.12 : 1;
        const st = l.p.attrs.stamina, endu = 1 - skillBonus(l.p, 'enduranceMaster') * 2;
        l.fit = Math.max(0, l.fit - f * act * (1.35 - st / 100) * endu);
        l.heat[0] += 0; // no-op
        const total = Math.max(1, this.halfLen * 2); const P0 = fullMatchInjury(l.p); // V3.5: tablo (90 dk) → tik başına tehlike, tik sayısından bağımsız
        const pInj = hazardFor(P0, 90 / total) * (1 + Math.max(0, l.p.fitness - l.fit) / 400) * (this.sides[other(sd)].tactics.tackling === 'aggressive' ? 1.25 : 0.92) * TUNING.injuryScale * injuryStrengthK(l.p.ovr) * (l.pos === 'GK' ? 0.4 : 1) * (l.injured ? 0 : 1);
        if (this.rng.next() < pInj) this.injure(s, l);
      }
    }
  }
  private injure(s: SideState, l: Live) {
    const pk = pickInjury(this.rng.next(), this.rng.next()); const type = pk.legacy; const rk = recoveryAgeK(l.p.age); pk.minutes = Math.round(pk.minutes * rk); const matches = Math.max(1, Math.min(36, Math.round(pk.minutes / 120)));
    l.injured = true;
    this.injuries.push({ playerId: l.p.id, side: s.side, type, matches, minutes: pk.minutes, kind: pk.kind, sev: pk.sev });
    this.emit('injury', s.side, { ...this.nm(l), data: { type, matches, minutes: pk.minutes, kind: pk.kind, sev: pk.sev } });
    this.extraTicks += 3;
    // oyuncu çıkması gerekir: otomatik asistan yoksa 10 kişi devam eder (oyuncu hâlâ sahada ama %60 etkin)
    l.fit = Math.min(l.fit, 35);
    if (s.auto && s.rules.injurySub && this.autoSub(s, l, true, 'injurySub')) return;
    // hak/yedek yok: sakat çıkar, 10/9 kişiyle devam (hak yaratılmaz); kaleciyse sahadaki uygun oyuncu kaleye geçer
    l.active = false; l.offTick = this.tick; this.afterLoss(s, l);
  }
  /** 04: oyuncu eksilince (sakat/kırmızı): kaleci kalmadıysa en uygun saha oyuncusu kaleye geçer; dizilim uyarlanır; asgari oyuncu (7) altına inilirse maç organizasyon kuralıyla sona erer. */
  private afterLoss(s: SideState, l: Live) {
    const act = this.active(s);
    if (act.length < 7 && this.phase !== 'ended') { // kurgusal organizasyon kuralı: eksik takım hükmen yenik, sonuç kaydedilir
      const o = this.sides[s.side === 'home' ? 'away' : 'home']; if (o.score - s.score < 3) o.score = s.score + 3;
      this.emit('fulltime', s.side, { data: { abandoned: true, reason: 'minPlayers', min: 7 } }); this.phase = 'ended'; return;
    }
    if (!act.some((x) => x.pos === 'GK') && act.length) {
      // yedek kaleci ve hak varsa (otomatik TD): bir saha oyuncusu çıkar, kaleci kaleye geçer
      const bk = s.auto && s.subsUsed < this.rules.maxSubs ? this.benchOf(s).filter((b) => b.p.position === 'GK').sort((a, b) => b.p.ovr - a.p.ovr)[0] : undefined;
      if (bk) {
        const out = [...act].sort((a, b) => (posGroup(b.pos) === 'ATT' ? 1 : 0) - (posGroup(a.pos) === 'ATT' ? 1 : 0) || ovrAt(a.p, a.pos) * (0.72 + 0.28 * (a.fit / 100)) - ovrAt(b.p, b.pos) * (0.72 + 0.28 * (b.fit / 100)))[0];
        this.doSub(s, out, bk, false, 'keeperSub'); bk.pos = 'GK'; bk.lat = l.lat; bk.dep = l.dep; bk.role = 'none'; if (s.auto) { this.layout(s.side); this.emit('tactic', s.side, { data: { kind: 'auto', rule: 'shapeAfterLoss', out: l.p.id, men: act.length } }); } return;
      }
      const k = act.map((x) => ({ x, sc: ovrAt(x.p, 'GK') })).sort((a, b) => b.sc - a.sc || b.x.p.ovr - a.x.p.ovr)[0].x; k.pos = 'GK'; k.lat = l.lat; k.dep = l.dep; k.role = 'none';
      this.emit('tactic', s.side, { playerId: k.p.id, playerName: k.p.name, data: { kind: 'auto', rule: 'emergencyKeeper', out: l.p.id } });
    }
    if (s.auto) { this.layout(s.side); this.emit('tactic', s.side, { data: { kind: 'auto', rule: 'shapeAfterLoss', out: l.p.id, men: act.length } }); }
  }

  // ---------- oyun mantığı ----------
  private playTick() {
    const P = this.sides[this.poss], Q = this.sides[other(this.poss)];
    P.stats.possessionTicks++;
    if (!this.carrier || !this.carrier.active || this.carrier.p.id && !P.live.includes(this.carrier)) this.carrier = this.pickCarrier(P);
    else if (this.rng.chance(0.6)) { this.prevCarrier = this.carrier; this.carrier = this.pickCarrier(P); }
    const tP = P.tactics, tQ = Q.tactics;
    const T = TUNING;
    // pas istatistikleri
    const base = { short: 3.1, mixed: 2.6, long: 2.0, direct: 1.6 }[tP.passing] * { slow: 0.85, normal: 1, fast: 1.2 }[tP.tempo];
    const nPass = Math.max(1, Math.round(base + this.rng.float(-0.8, 0.8)));
    const ctrl = P.agg.M, press = (Q.agg.M * 0.55 + Q.agg.D * 0.45) * Q.agg.press;
    const ratio = Math.pow(clamp(press / ctrl, 0.6, 1.7), T.sens);
    const style = { short: 0.88, mixed: 1, long: 1.12, direct: 1.2 }[tP.passing] * { low: 1.05, normal: 1, high: 0.95 }[tP.possession];
    const okp = clamp(0.865 - (ratio - 1) * 0.35 + { short: 0.04, mixed: 0, long: -0.09, direct: -0.12 }[tP.passing] + (this.depth > 0.7 ? -0.06 : 0) + (P.agg.M - 60) * 0.0015, 0.5, 0.95);
    let ok = 0; for (let i = 0; i < nPass; i++) if (this.rng.next() < okp) ok++;
    P.stats.passes += nPass; P.stats.passesOk += ok;
    if (this.carrier) { this.carrier.ps += nPass; this.carrier.pok += ok; if (this.prevCarrier && this.prevCarrier !== this.carrier) { const k = `${this.prevCarrier.p.id}>${this.carrier.p.id}`; this.links[P.side][k] = (this.links[P.side][k] || 0) + 1; } }

    // lane seçimi
    this.chooseLane(P);

    // faul (Q, P'ye)
    const aggr = tQ.tackling === 'aggressive' ? 1.35 : 0.82;
    const pFoul = T.foulBase * aggr * (1 + (Q.agg.press - 1) * 1.5) * (tQ.marking === 'man' ? 1.12 : 1) * (this.depth > 0.75 ? 1.15 : 1);
    if (this.rng.next() < pFoul) { this.handleFoul(P, Q); return; }

    // ofsayt (son üçüncü)
    if (this.depth >= T.finalThird) {
      const pOff = T.offsideBase * (1 + (tQ.offsideTrap ? 1.6 : 0) + (tQ.defLine === 'high' ? 0.6 : tQ.defLine === 'deep' ? -0.3 : 0)) * ({ short: 0.8, mixed: 1, long: 1.4, direct: 1.7 }[tP.passing]);
      if (this.rng.next() < pOff) {
        P.stats.offsides++; this.emit('offside', P.side, { ...this.nm(this.pickForward(P)), x: this.ball.x, y: this.ball.y, data: { line: Math.round(this.vrng.float(0.55, 0.9) * 100) / 100, margin: Math.round(this.vrng.float(0.004, 0.05) * 1000) / 1000, passer: this.carrier?.p.name || '', representational: true, flag: true } });
        this.turnover(Q, 0.05 + this.rng.float(0, 0.05), false); return;
      }
    }

    // top kaybı
    const pr = this.depth < 0.4 && tQ.press !== 'low' ? { normal: 1.05, high: 1.18, full: 1.32 }[tQ.press as 'normal' | 'high' | 'full'] ?? 1 : 1;
    let pTurn = T.baseTurn * Math.pow(ratio, T.turnExp) * style * pr * (this.depth >= T.finalThird ? 1.12 : 1);
    if (this.carrier) pTurn *= 1 - skillBonus(this.carrier.p, 'calmUnderPressure') * 0.8 - skillBonus(this.carrier.p, 'dribbleMaster') * 0.5;
    if (this.tick < Q.encUntil) pTurn *= 0.98;
    pTurn = clamp(pTurn, 0.05, 0.55);

    if (this.depth >= T.finalThird) {
      // şut / pozisyon yaratma
      const r = (P.agg.A * (tP.attackSide === 'both' ? 1.0 : 1)) / (Q.agg.D * (0.9 + 0.1 * this.defGkMix(Q)));
      let pCh = T.chanceBase * Math.pow(Math.pow(clamp(r, 0.5, 1.8), T.sens), T.chanceExp) * (1 + (this.depth - 0.72) * 0.9) * ({ short: 0.95, mixed: 1, long: 0.97, direct: 1.02 }[tP.passing]) * (this.counterBoost > 0 ? 1 + this.counterBoost : 1);
      pCh *= tP.timeWasting ? 0.6 : 1;
      if (this.counterBoost > 0) this.counterBoost = Math.max(0, this.counterBoost - 0.15);
      if (this.rng.next() < pCh) { this.takeShot(P, Q); return; }
      if (this.rng.next() < pTurn) { this.turnover(Q, clamp(1 - this.depth + this.rng.float(-0.05, 0.12), 0.05, 0.6), true); return; }
      this.depth = Math.min(0.97, this.depth + this.rng.float(0.0, 0.05));
      return;
    }
    if (this.rng.next() < pTurn) { this.turnover(Q, clamp(1 - this.depth + this.rng.float(-0.05, 0.05), 0.04, 0.9), true); return; }
    // ilerleme
    const adv = T.advance[tP.passing] * { slow: 0.78, normal: 1, fast: 1.25 }[tP.tempo] * (0.8 + 0.4 * this.rng.next()) * (0.9 + 0.2 * (P.agg.M / Math.max(40, Q.agg.D)) / 1.0);
    const prev = this.depth;
    this.depth = Math.min(0.99, this.depth + adv);
    if (prev < T.finalThird && this.depth >= T.finalThird) {
      P.stats.attacks++;
      if (this.tick - this.lastAttackTick > 12) { this.emit('attack', P.side, { ...this.nm(this.carrier), x: this.ball.x, y: this.ball.y, data: { lane: this.lane } }); this.lastAttackTick = this.tick; }
      if (this.depth > 0.85 || this.rng.chance(0.4)) P.stats.dangerous++;
    }
  }
  private defGkMix(Q: SideState) { return Q.agg.K / Math.max(30, Q.agg.D); }

  private chooseLane(P: SideState) {
    const t = P.tactics.attackSide;
    let w = [1, 1.3, 1];
    if (t === 'left') w = [3, 1, 0.3]; else if (t === 'right') w = [0.3, 1, 3]; else if (t === 'center') w = [0.6, 3, 0.6]; else if (t === 'both') w = [2, 0.8, 2];
    else {
      // serbest: kanat oyuncularının gücü
      let l = 0, r = 0, c = 0;
      for (const x of P.live) if (x.active) { const q = (x.cre0 * 0.5 + x.atk0 * 0.5) * this.fitOf(x); if (x.lat < 0.35) l += q; else if (x.lat > 0.65) r += q; else c += q; }
      w = [l || 1, (c || 1) * 0.9, r || 1].map((v) => Math.pow(v / 60, 2));
    }
    if (this.rng.chance(0.55)) this.lane = this.rng.weighted([0, 1, 2], w);
    else if (this.rng.chance(0.3)) this.lane = 1;
  }
  private pickForward(s: SideState): Live | null {
    const act = this.active(s).filter((l) => l.pos !== 'GK');
    return act.length ? this.rng.weighted(act, act.map((l) => Math.pow((l.atk0 * this.fitOf(l)) / 50, 3) * wA(l.dep) + 0.01)) : null;
  }

  private turnover(to: SideState, newDepth: number, tackled: boolean) {
    const from = this.sides[other(to.side)];
    const lostAt = this.depth;
    if (tackled && lostAt > 0.2) {
      const tk = this.rng.weighted(this.active(to).filter((l) => l.pos !== 'GK'), this.active(to).filter((l) => l.pos !== 'GK').map((l) => l.def0 * this.fitOf(l) * wD(l.dep) + 5));
      if (tk) { tk.tk++; to.stats.tackles++; }
    }
    // kontra atak
    const t = to.tactics;
    if (tackled && lostAt > 0.5) {
      const threat = 0.18 + (MENT[from.tactics.mentality] * 0.05) + (from.tactics.defLine === 'high' ? 0.08 : 0) + (t.counter ? 0.22 : 0);
      const fast = this.active(to).filter((l) => l.dep > 0.4).reduce((s, l) => s + l.p.attrs.pace + skillBonus(l.p, 'counterExpert') * 150 + skillBonus(l.p, 'paceBurst') * 150, 0) / Math.max(1, this.active(to).filter((l) => l.dep > 0.4).length);
      if (this.rng.next() < threat * (fast / 70)) {
        const jump = this.rng.float(0.18, 0.4);
        newDepth = clamp(newDepth + jump, 0, 0.85);
        this.counterBoost = 0.6;
        this.emit('counter', to.side, { x: this.ball.x, y: this.ball.y });
      }
    }
    this.poss = to.side; this.depth = newDepth; this.carrier = null; this.prevCarrier = null;
  }

  private takeShot(P: SideState, Q: SideState, kind: 'open' | 'corner' | 'fk' | 'pen' = 'open', takerOverride?: Live) {
    const T = TUNING;
    const act = this.active(P).filter((l) => l.pos !== 'GK');
    const w = act.map((l) => {
      const rf = l.role !== 'none' ? roleEffect(l.p, l.role).shot : 1;
      return Math.pow((l.atk0 * this.fitOf(l)) / 55, 3) * Math.pow(wA(l.dep), 1.4) * rf + 0.01;
    });
    let shooter = takerOverride || this.rng.weighted(act, w);
    if (kind === 'corner') { const hw = act.map((l) => (l.p.attrs.heading * 0.5 + l.p.attrs.strength * 0.2 + l.p.attrs.positioning * 0.3) / 55 * (l.dep > 0.4 || l.pos === 'CB' ? 1 : 0.15) + 0.01); shooter = this.rng.weighted(act, hw); }
    const assisterPool = act.filter((l) => l !== shooter);
    const assister = kind === 'open' && assisterPool.length && this.rng.chance(0.78) ? this.rng.weighted(assisterPool, assisterPool.map((l) => Math.pow((l.cre0 * this.fitOf(l)) / 55, 2) * wM(l.dep) + 0.01)) : null;
    // kalite (xG)
    const d = clamp((this.depth - 0.72) / 0.28, 0, 1);
    const laneMul = this.lane === 1 ? 1 : 0.72;
    let xg = kind === 'pen' ? 0.76 : kind === 'fk' ? 0.065 : kind === 'corner' ? 0.062 : (0.034 + 0.2 * Math.pow(d, 1.25)) * laneMul;
    const q = Math.exp(this.rng.normal(0, 0.55));
    if (kind === 'open') xg *= q * 1.1;
    const a = shooter.p.attrs;
    const fin = (a.finishing * 0.55 + a.positioning * 0.25 + a.shotPower * 0.2);
    if (kind === 'open') {
      xg *= 0.85 + 0.3 * (fin / 100);
      if (this.depth < 0.8 || this.rng.chance(0.15)) xg *= 1 + skillBonus(shooter.p, 'longRange') * 2.2;
      xg *= 1 + skillBonus(shooter.p, 'sniper') * 1.3;
      if (this.minute >= 80) xg *= 1 + skillBonus(shooter.p, 'lastMinuteHero') * 1.4;
      if (this.counterBoost > 0) xg *= 1.12;
    }
    if (kind === 'fk') xg *= (0.55 + a.freeKick / 70) * (1 + skillBonus(shooter.p, 'freeKickMaster') * 3);
    if (kind === 'corner') xg *= (0.6 + a.heading / 80) * (1 + skillBonus(shooter.p, 'aerialKing') * 2.5) * (Q.tactics.marking === 'man' ? 0.88 : 1);
    if (kind === 'pen') xg = clamp(0.62 + (a.penalties - 60) * 0.0032 + skillBonus(shooter.p, 'penaltyExpert') * 1.2, 0.5, 0.93);
    const gk = this.active(Q).find((l) => l.pos === 'GK');
    const gkQ = gk ? Q.agg.K / 70 : 0.3;
    const skillRatio = Math.pow(clamp((kind === 'pen' ? 60 : fin) / Math.max(30, Q.agg.K), 0.6, 1.6), 0.8 * T.sens);
    void gkQ;
    let pGoal = xg * (kind === 'open' ? skillRatio : Math.pow(clamp(60 / Math.max(30, Q.agg.K), 0.7, 1.4), 0.8)) * T.goalScale;
    if (kind === 'pen' && gk) pGoal = clamp(pGoal - (gk.p.attrs.penaltySaving - 55) * 0.0018 - skillBonus(gk.p, 'penaltySaver') * 0.9, 0.35, 0.93);
    pGoal = clamp(pGoal, 0.004, 0.95);
    P.stats.shots++; shooter.sh++; P.stats.xg += xg; shooter.xg += xg;
    const big = xg >= 0.28 && kind === 'open';
    if (big) { P.stats.bigChances++; }
    const sx = P.side === 'home' ? 1 : 0;
    const ex: Partial<MatchEvent> = { ...this.nm(shooter), x: sx === 1 ? 0.88 : 0.12, y: clamp(0.5 + (this.lane - 1) * 0.18 + this.vrng.float(-0.1, 0.1), 0.2, 0.8), xg: Math.round(xg * 100) / 100 };
    if (assister) { ex.assistId = assister.p.id; ex.assistName = assister.p.name; }
    const logShot = (result: string) => this.shotsLog.push({ side: P.side, x: ex.x as number, y: ex.y as number, xg, result, playerId: shooter.p.id, minute: this.minute });
    const r = this.rng.next();
    if (r < pGoal && kind === 'pen' && this.penCtx && this.penCtx.viol && this.penCtx.viol !== 'gkOff') {
      // ihlal nedeniyle vuruş geçersiz: skor/golcü işlenmez (attEnc → tekrar, çift temas → endirekt serbest vuruş)
      P.stats.onTarget++; shooter.ot++; logShot('annulled'); this.penCtx.result = this.penCtx.viol === 'attEnc' ? 'retake' : 'indirect';
      this.emit('penaltyMissed', P.side, { ...ex, data: { annulled: this.penCtx.viol } }); this.restart(Q.side); return;
    }
    if (r < pGoal && kind !== 'pen' && this.goalReview(P, Q, kind, shooter, ex)) { P.stats.onTarget++; shooter.ot++; logShot('disallowed'); this.restart(Q.side); return; }
    if (r < pGoal) {
      P.score++; shooter.g++; shooter.ot++; P.stats.onTarget++;
      if (assister) assister.a++;
      if (kind !== 'open') P.stats.goalsFromSetPieces++;
      if (gk) gk.sv += 0;
      this.extraTicks += 2;
      logShot('goal');
      this.emit('goal', P.side, { ...ex, data: { kind } });
      this.restart(Q.side);
      return;
    }
    // golsüz sonuçlar
    const rest = (r - pGoal) / (1 - pGoal);
    const wBlock = kind === 'open' ? 0.25 : kind === 'pen' ? 0 : 0.3, wMiss = kind === 'pen' ? 0.25 : 0.55 - xg * 0.3, wSave = 0.42 + xg * 0.5, wPost = 0.06;
    const tot = wBlock + wMiss + wSave + wPost;
    const x = rest * tot;
    if (big) this.emit('bigChance', P.side, ex);
    if (x < wBlock) {
      P.stats.blocked++; logShot('block'); this.emit('block', P.side, ex);
      if (this.rng.chance(0.62)) { this.corner(P, Q); } else this.turnover(Q, this.rng.float(0.12, 0.3), false);
    } else if (x < wBlock + wMiss) {
      P.stats.offTarget++; logShot('miss'); this.emit('miss', P.side, ex); if (kind !== 'pen') this.turnover(Q, 0.05, false);
      if (kind === 'pen') this.restart(Q.side);
    } else if (x < wBlock + wMiss + wSave) {
      P.stats.onTarget++; shooter.ot++; Q.stats.saves++; if (gk) gk.sv++; logShot('save');
      this.emit('save', Q.side, { ...ex, otherId: shooter.p.id, otherName: shooter.p.name, playerId: gk?.p.id, playerName: gk?.p.name });
      if (kind === 'pen') { this.restart(Q.side); return; }
      if (this.rng.chance(0.6)) this.corner(P, Q); else this.turnover(Q, this.rng.float(0.05, 0.2), false);
    } else {
      P.stats.offTarget++; logShot('post'); this.emit('post', P.side, ex);
      if (this.rng.chance(0.35) && kind === 'open') { this.depth = 0.9; } else this.turnover(Q, this.rng.float(0.05, 0.2), false);
    }
  }

  private restart(side: Side) { this.poss = side; this.depth = 0.45; this.carrier = null; this.prevCarrier = null; this.lane = 1; this.counterBoost = 0; }

  private corner(P: SideState, Q: SideState) {
    P.stats.corners++;
    const left = this.lane === 0;
    const taker = this.find(P, left ? P.takers.cornerLeft : P.takers.cornerRight);
    this.emit('corner', P.side, { ...this.nm(taker?.active ? taker : this.pickCarrier(P)), x: P.side === 'home' ? 1 : 0, y: left ? 0.02 : 0.98 });
    // korner: kafa vuruşu fırsatı
    const pDel = clamp(0.5 + ((taker?.p.attrs.crossing ?? 60) - 60) * 0.004, 0.3, 0.7);
    if (this.rng.next() < pDel) this.takeShot(P, Q, 'corner'); else this.turnover(Q, this.rng.float(0.1, 0.3), false);
  }

  private handleFoul(P: SideState, Q: SideState) {
    const act = this.active(Q).filter((l) => l.pos !== 'GK');
    const fouler = this.rng.weighted(act, act.map((l) => ((100 - l.p.attrs.decisions * 0.5) * (l.dep < 0.7 ? 1 : 0.6) + 25) * (l.yellows ? 0.6 : 1)));
    fouler.fl++; Q.stats.fouls++;
    const victim = this.carrier;
    const inBox = this.depth > 0.9;
    this.emit('foul', Q.side, { ...this.nm(fouler), otherId: victim?.p.id, otherName: victim?.p.name, x: this.ball.x, y: this.ball.y });
    // kart
    const cardMul = this.ref.strictness * (Q.tactics.tackling === 'aggressive' ? TUNING.cardAggr : TUNING.cardCareful) * (this.tick < Q.calmUntil ? 0.8 : 1) * (Q.tactics.timeWasting ? 1.1 : 1) * (1 - skillBonus(fouler.p, 'calmUnderPressure') * 1.2);
    const rr = this.rng.next();
    // kart gerekçesi (itiraz için kayıt): rastgelelik TÜKETMEZ; eşiğe göre ağırlık, bölge, taktik ve mağdur bilgisi
    const redT = TUNING.redPerFoul * cardMul; this.foulCtx = { reason: inBox ? 'box' : this.depth > 0.7 ? 'attack' : 'midfield', severity: rr < redT * 0.35 ? 3 : rr < redT * 0.7 ? 2 : 1, aggressive: Q.tactics.tackling === 'aggressive', victim: victim?.p.name || '', inBox, dangerous: fouler.dep < 0.5 };
    const hand = inBox && this.arng.chance(RF.handballShare);
    if (hand) this.emit('handball', Q.side, { ...this.nm(fouler), x: this.ball.x, y: this.ball.y });
    if (rr < TUNING.redPerFoul * cardMul && !hand) this.dispenseCard(Q, fouler, 'red');
    else if (rr < (TUNING.redPerFoul + TUNING.yellowPerFoul * (fouler.yellows ? 0.55 : 1)) * cardMul) this.dispenseCard(Q, fouler, 'yellow');
    // penaltı
    const penRoll = inBox && this.rng.chance(TUNING.penaltyShare * 3.2);
    const varPen = !penRoll && inBox && this.varOn && this.arng.chance(this.vf('penVarGive'));
    if (!penRoll && !varPen && inBox && this.varOn && this.arng.chance(this.vf('penCheckClear'))) this.reviewIncident('penalty', P.side, 'noPenalty', 'noPenalty', 'clean', fouler, true);
    if (penRoll || varPen) {
      if (varPen) this.reviewIncident('penalty', P.side, 'noPenalty', 'penalty', 'foul_in_box', fouler, false);
      const kickId = `${this.cfg.id}:pk${++this.pkSeq}`;
      this.emit('penaltyAwarded', P.side, { ...this.nm(victim), x: this.ball.x, y: this.ball.y, data: { kickId, handball: hand } });
      if (!varPen && this.arng.chance(RF.penOutside)) {
        // temas aslında ceza alanı dışında: VAR varsa düzeltir (penaltı iptal → serbest vuruş), yoksa hakem kararı geçerli
        if (this.varOn && this.arng.chance(RF.penFixVar)) {
          this.reviewIncident('penalty', P.side, 'penalty', 'freeKick', 'foul_outside_box', fouler, false);
          this.emit('penaltyCancelled', P.side, { ...this.nm(victim), data: { kickId, reason: 'foul_outside_box' } });
          this.emit('freeKick', P.side, { ...this.nm(this.find(P, P.takers.freeKick) ?? this.pickCarrier(P)), x: this.ball.x, y: this.ball.y, data: { afterVar: true } });
          this.depth = Math.min(0.88, this.depth); return;
        }
      }
      const taker = this.find(P, P.takers.penalty);
      const tk = taker && taker.active ? taker : this.rng.weighted(this.active(P).filter((l) => l.pos !== 'GK'), this.active(P).filter((l) => l.pos !== 'GK').map((l) => l.p.attrs.penalties + 1));
      this.extraTicks += 2;
      this.penaltyKick(P, Q, tk, kickId);
      return;
    }
    if (this.depth > 0.55 && !inBox && this.arng.chance(RF.advantage * this.ref.flow) && victim) { this.emit('advantage', P.side, { ...this.nm(victim), data: { by: this.ref.id } }); return; }
    if (this.depth > 0.62) {
      const taker = this.find(P, P.takers.freeKick);
      const tk = taker && taker.active ? taker : this.pickCarrier(P);
      this.emit('freeKick', P.side, { ...this.nm(tk), x: this.ball.x, y: this.ball.y });
      if (this.depth > 0.68 && this.rng.chance(0.55) && tk) { this.takeShot(P, Q, 'fk', tk); return; }
    }
    this.depth = Math.min(0.97, this.depth + 0.02);
  }

  private incId() { return `${this.cfg.id}:i${this.incidents.length + 1}`; }
  /** VAR incelemesi: olaylar (varReview → varDecision) + sürümlü kayıt; oyun duraklaması uzatmaya eklenir. Tek otorite motor; istemci karar vermez. */
  private reviewIncident(kind: Incident['kind'], side: Side, initial: string, final: string, reason: string, who: Live | null, quick: boolean) {
    const incidentId = this.incId(), reviewId = `${incidentId}:rv1`; const overturned = initial !== final;
    this.emit('varReview', side, { ...this.nm(who), data: { incidentId, reviewId, subject: kind, initial, status: 'reviewing', ruleVersion: this.ruleVersion } });
    this.extraTicks += quick ? RF.quickTicks : RF.reviewTicks;
    this.emit('varDecision', side, { ...this.nm(who), data: { incidentId, reviewId, subject: kind, initial, final, status: overturned ? 'overturned' : 'confirmed', reason, decisionVersion: 1 } });
    this.incidents.push({ incidentId, kind, minute: this.minute, extra: this.extra, half: this.half, side, initial, final, status: overturned ? 'overturned' : 'confirmed', reason, reviewId, decisionVersion: 1, ruleVersion: this.ruleVersion, playerId: who?.p.id, playerName: who?.p.name, var: true });
  }
  /** Golden önce kontrol: gerçek bir ihlal varsa VAR (yoksa hakem) fark eder; true → gol iptal. */
  private goalReview(P: SideState, Q: SideState, kind: string, shooter: Live, ex: Partial<MatchEvent>): boolean {
    const infringe = this.arng.chance(RF.goalInfringe * (kind === 'open' ? 1 : 0.5) * (Q.tactics.offsideTrap ? 1.4 : 1));
    if (infringe) {
      const reason = kind === 'open' ? this.arng.weighted(['offside', 'foul', 'handball'], [60, 30, 10]) : this.arng.weighted(['foul', 'handball'], [75, 25]);
      if (this.arng.chance(this.varOn ? RF.goalSeenVar : RF.goalSeenNoVar)) {
        if (this.varOn) this.reviewIncident('goal', P.side, 'goal', 'noGoal', reason, shooter, false);
        else this.incidents.push({ incidentId: this.incId(), kind: 'goal', minute: this.minute, extra: this.extra, half: this.half, side: P.side, initial: 'goal', final: 'noGoal', status: 'overturned', reason, reviewId: '', decisionVersion: 1, ruleVersion: this.ruleVersion, playerId: shooter.p.id, playerName: shooter.p.name, var: false });
        const snap: Record<string, number | boolean> = reason === 'offside' ? { line: Math.round(this.vrng.float(0.55, 0.9) * 100) / 100, margin: Math.round(this.vrng.float(0.004, 0.04) * 1000) / 1000, representational: true } : {};
        this.emit('goalDisallowed', P.side, { ...ex, data: { reason, var: this.varOn, ...snap } });
        if (reason === 'offside') P.stats.offsides++;
        return true;
      }
    } else if (this.varOn && this.arng.chance(this.vf('goalQuickCheck'))) this.reviewIncident('goal', P.side, 'goal', 'goal', 'clean', shooter, true);
    return false;
  }
  /** Kart verme: yanlış oyuncu ve haksız kırmızı olasılığı; VAR varsa düzeltir, yoksa saha kararı geçer. */
  private dispenseCard(Q: SideState, fouler: Live, card: 'red' | 'yellow') {
    let target = fouler;
    if (this.arng.chance(RF.wrongPlayer)) {
      const others = this.active(Q).filter((l) => l.pos !== 'GK' && l !== fouler);
      if (others.length) { const wrong = others[this.arng.int(0, others.length - 1)]; if (this.varOn && this.arng.chance(RF.wrongPlayerFixVar)) this.reviewIncident('wrongPlayer', Q.side, `card:${wrong.p.id}`, `card:${fouler.p.id}`, 'wrong_player', fouler, false); else target = wrong; }
    }
    if (card === 'red' && this.arng.chance(RF.redWrong) && this.varOn && this.arng.chance(RF.redFixVar)) { this.reviewIncident('red', Q.side, 'red', 'yellow', 'not_serious_enough', target, false); card = 'yellow'; }
    else if (card === 'red' && this.varOn && this.arng.chance(this.vf('redCheckClear'))) this.reviewIncident('red', Q.side, 'red', 'red', 'clean', target, true);
    if (card === 'red') this.redCard(Q, target, false); else this.yellowCard(Q, target);
  }

  private penaltyKick(P: SideState, Q: SideState, tk: Live, kickId: string) {
    const gk = this.active(Q).find((l) => l.pos === 'GK');
    for (let attemptNo = 1; attemptNo <= 2; attemptNo++) {
      const rv = this.arng.next();
      const viol = attemptNo === 1 ? (rv < RF.penGkOff ? 'gkOff' : rv < RF.penGkOff + RF.penEnc ? 'attEnc' : rv < RF.penGkOff + RF.penEnc + RF.penDouble ? 'double' : null) : null;
      this.penCtx = { viol };
      const snapP = { ...P.stats }, snapQ = { ...Q.stats }, snapSh = { sh: tk.sh, ot: tk.ot, xg: tk.xg }, snapGk = gk ? { sv: gk.sv } : null, nShots = this.shotsLog.length, nExtra = this.extraTicks;
      const ex = this.events.length;
      this.takeShot(P, Q, 'pen', tk);
      let last: EventType | '' = '';
      for (let i = ex; i < this.events.length; i++) {
        const e = this.events[i]; const orig = e.type;
        if (e.type === 'goal') { e.type = 'penaltyScored'; }
        else if (e.type === 'save') e.type = 'penaltySaved';
        else if (e.type === 'miss' || e.type === 'post') e.type = 'penaltyMissed';
        if (['penaltyScored', 'penaltySaved', 'penaltyMissed'].includes(e.type)) { e.data = { ...(e.data || {}), kickId, attemptNo, outcome: orig === 'goal' ? 'goal' : orig === 'save' ? 'saved' : orig, ...(viol ? { violation: viol } : {}) }; last = e.type; }
      }
      const res = this.penCtx.result; this.penCtx = null;
      const retake = res === 'retake' || (viol === 'gkOff' && last !== 'penaltyScored');
      if (retake && attemptNo === 1) {
        // önceki vuruşun sportif sonucu kesinleşmez: sayaçlar geri alınır, aynı kickId ile yeni attemptNo
        for (let i = ex; i < this.events.length; i++) if (this.events[i].data) (this.events[i].data as any).void = true;
        Object.assign(P.stats, snapP); Object.assign(Q.stats, snapQ); tk.sh = snapSh.sh; tk.ot = snapSh.ot; tk.xg = snapSh.xg; if (gk && snapGk) gk.sv = snapGk.sv; this.shotsLog.length = nShots; this.extraTicks = nExtra + 1;
        this.emit('penaltyRetake', P.side, { ...this.nm(tk), data: { kickId, attemptNo: 2, reason: viol === 'gkOff' ? 'keeper_off_line' : 'attacker_encroachment' } });
        continue;
      }
      break;
    }
  }

  private yellowCard(s: SideState, l: Live) {
    l.yellows++; l.yc++; s.stats.yellow++; this.extraTicks += 1;
    if (l.yellows >= 2) { this.emit('secondYellow', s.side, { ...this.nm(l), data: { ...(this.foulCtx || {}) } }); this.sendOff(s, l, 1, 'secondYellow'); }
    else this.emit('yellow', s.side, { ...this.nm(l), data: { ...(this.foulCtx || {}) } });
  }
  private redCard(s: SideState, l: Live, second: boolean) {
    // V3.5: gerçek kırmızı kart gerekçesi + gerekçeye bağlı ceza aralığı (ayrı rastgelelik akışı: maç gidişatını değiştirmez)
    const c: any = this.foulCtx || {}; const R = this.arng; const rg = (a: number, b: number) => R.int(a, b);
    const rs = c.dangerous && !c.inBox ? { r: 'dangerous', m: rg(1, 2) } : c.inBox || c.reason === 'attack' ? (R.chance(0.65) ? { r: 'dogso', m: 1 } : { r: 'serious', m: rg(2, 3) })
      : c.severity === 3 ? (() => { const x = R.next(); return x < 0.5 ? { r: 'serious', m: rg(2, 3) } : x < 0.7 ? { r: 'violent', m: rg(3, 5) } : x < 0.82 ? { r: 'unsporting', m: rg(2, 4) } : x < 0.92 ? { r: 'abuse', m: rg(2, 4) } : { r: 'fight', m: rg(3, 5) }; })() : { r: 'serious', m: rg(2, 3) };
    this.emit('red', s.side, { ...this.nm(l), data: { ...(this.foulCtx || {}), redReason: rs.r, matches: rs.m } });
    this.sendOff(s, l, rs.m, rs.r);
  }
  private sendOff(s: SideState, l: Live, matches: number, reason = 'secondYellow') {
    l.sentOff = true; l.active = false; l.rc++; l.offTick = this.tick; s.stats.red++; this.extraTicks += 1;
    this.suspensions.push({ playerId: l.p.id, side: s.side, matches, reason });
    if (s.auto && l.pos === 'GK' && s.subsUsed < this.rules.maxSubs) {
      // kaleci kırmızı: yedek kaleci gir, bir saha oyuncusu çık
      const gk = s.live.find((x) => !x.active && !x.sentOff && x.p.position === 'GK');
      const out = this.active(s).filter((x) => x.pos !== 'GK').sort((a, b) => a.p.ovr - b.p.ovr)[0];
      if (gk && out) { this.doSub(s, out, gk, true, 'redCardReshape'); gk.pos = 'GK'; }
    }
    if (s.auto && s.rules.takerFix) for (const k of ['captain', 'penalty', 'freeKick', 'cornerLeft', 'cornerRight'] as const) if (s.takers[k] === l.p.id) { s.takers[k] = this.bestTaker(s, k); this.emit('tactic', s.side, { data: { kind: 'auto', rule: 'takerFix', taker: k, playerId: s.takers[k] } }); }
    if (s.auto && s.rules.redCardReshape && l.pos !== 'GK') { this.layout(s.side); this.emit('tactic', s.side, { data: { kind: 'auto', rule: 'redCardReshape', out: l.p.id } }); }
    { const act = this.active(s); if (act.length < 7 || !act.some((x) => x.pos === 'GK')) this.afterLoss(s, l); }
  }

  // ---------- oyuncu değişikliği / komutlar ----------
  private doSub(s: SideState, out: Live, inn: Live, silent = false, rule?: string, reason?: string) {
    out.active = false; out.offTick = this.tick; inn.active = true; inn.onTick = this.tick; inn.slot = out.slot; inn.pos = out.pos; inn.lat = out.lat; inn.dep = out.dep; inn.role = out.role;
    inn.cx = out.cx; inn.cy = out.cy; inn.fit = Math.max(inn.fit, inn.p.fitness);
    s.subsUsed++; this.extraTicks += 1;
    for (const k of ['captain', 'penalty', 'freeKick', 'cornerLeft', 'cornerRight'] as const) if (s.takers[k] === out.p.id) s.takers[k] = this.bestTaker(s, k);
    if (this.carrier === out) this.carrier = null;
    this.emit('sub', s.side, { ...this.nm(inn), otherId: out.p.id, otherName: out.p.name, data: { silent, subNo: s.subsUsed, max: this.rules.maxSubs, ...(rule ? { auto: true, rule } : {}), ...(reason ? { reason } : {}) } });
  }
  private bestTaker(s: SideState, k: keyof TeamSetup['setPieces']): string {
    const act = this.active(s).filter((l) => l.pos !== 'GK');
    const key: AttrKey = k === 'penalty' ? 'penalties' : k === 'freeKick' ? 'freeKick' : k === 'captain' ? 'leadership' : 'crossing';
    return act.sort((a, b) => b.p.attrs[key] - a.p.attrs[key])[0]?.p.id || '';
  }
  private benchOf(s: SideState) { return s.live.filter((l) => !l.active && !l.sentOff && !l.injured && !l.p.injury && !(l.p.suspension > 0) && l.offTick < 0 && !l.started); }
  private autoSub(s: SideState, out: Live, injured = false, rule = 'lowFitnessSub'): boolean {
    if (s.subsUsed >= this.rules.maxSubs) return false;
    const pos = out.pos; const bench = this.subPool(this.benchOf(s), pos, (l) => l.p); if (!bench.length) return false;
    const best = bench.map((b) => ({ b, sc: ovrAt(b.p, pos) * (0.9 + b.p.fitness / 1000) })).sort((x, y) => y.sc - x.sc)[0].b;
    return this.doSubOk(s, out, best, rule);
  }
  private doSubOk(s: SideState, out: Live, inn: Live, rule?: string) { this.doSub(s, out, inn, false, rule); return true; }

  command(side: Side, cmd: Command): CommandResult { this.inCmd = true; try { return this.commandInner(side, cmd); } finally { this.inCmd = false; } }
  private commandInner(side: Side, cmd: Command): CommandResult {
    const s = this.sides[side];
    if (this.phase === 'ended') return { ok: false, error: 'ended' };
    const log = () => { this.commandLog.push({ tick: this.tick, side, cmd }); };
    const stable = () => this.tick - s.lastTacticTick >= 20;
    switch (cmd.type) {
      case 'auto': s.auto = cmd.value; log(); return { ok: true };
      case 'tactics': {
        if (!stable()) return { ok: false, error: 'cooldown' };
        s.tactics = { ...s.tactics, ...cmd.patch }; s.lastTacticTick = this.tick; s.disruption += 0.8; s.changes++; s.lastManual = this.tick; log();
        this.emit('tactic', side, { data: { kind: 'tactics' } }); return { ok: true };
      }
      case 'formation': {
        if (!stable()) return { ok: false, error: 'cooldown' };
        const f = getFormation(cmd.id); if (f.id !== cmd.id && !cmd.id.startsWith('custom')) return { ok: false, error: 'unknown' };
        this.applyFormation(s, f.slots); s.formationId = cmd.id; s.lastTacticTick = this.tick; s.disruption += 2; s.changes++; s.lastManual = this.tick; log();
        this.emit('tactic', side, { data: { kind: 'formation', id: cmd.id } }); return { ok: true };
      }
      case 'plan': { /* V4.3.262 (yalnız arena sunucusu üretir): diziliş + taktik tek komut. free: maç saati dururken (hazırlık / taktik molası) bekleme süresi yok; bozulma bedeli aynı anda bir kez yazılır */
        const same = s.lastTacticTick === this.tick; if (!cmd.free && !stable()) return { ok: false, error: 'cooldown' }; if (cmd.id) { const f = getFormation(cmd.id); if (f.id !== cmd.id) return { ok: false, error: 'unknown' }; if (s.formationId !== cmd.id) { this.applyFormation(s, f.slots); s.formationId = cmd.id; if (this.tick > 0) s.disruption += same ? 1.2 : 2; } }
        if (cmd.patch && Object.keys(cmd.patch).length) { s.tactics = { ...s.tactics, ...cmd.patch }; if (this.tick > 0 && !same) s.disruption += 0.8; } s.lastTacticTick = this.tick; s.changes++; s.lastManual = this.tick; log(); this.emit('tactic', side, { data: { kind: cmd.id ? 'formation' : 'tactics', ...(cmd.id ? { id: cmd.id } : {}) } }); return { ok: true };
      }
      case 'sub': {
        const out = this.find(s, cmd.outId), inn = this.find(s, cmd.inId);
        if (!out || !inn) return { ok: false, error: 'unknown' };
        if (!out.active) return { ok: false, error: 'notOnPitch' };
        if (inn.active || inn.sentOff || inn.offTick >= 0 || inn.started) return { ok: false, error: 'unavailable' };
        if (inn.injured || inn.p.injury) return { ok: false, error: 'injured' };
        if (s.subsUsed >= this.rules.maxSubs) return { ok: false, error: 'noSubsLeft' };
        const kp = this.active(s).find((l) => l.pos === 'GK'); const emergency = !!kp && kp.p.position !== 'GK'; // kalede zorunlu olarak saha oyuncusu var
        if (!canPlayAt(inn.p, out.pos) && !(emergency && (out === kp || inn.p.position === 'GK'))) return { ok: false, error: out.pos === 'GK' ? 'gk' : 'gkField' };
        this.doSub(s, out, inn, false, undefined, typeof cmd.reason === 'string' ? cmd.reason.slice(0, 24) : undefined); 
        if (emergency && kp && inn !== kp && inn.p.position === 'GK' && inn.pos !== 'GK') this.swapPos(inn, kp); // giren kaleci kaleye, kaledeki saha oyuncusu boşalan mevkiye
        s.lastManual = this.tick; log(); return { ok: true };
      }
      case 'swap': {
        const a = this.find(s, cmd.aId), b = this.find(s, cmd.bId);
        if (!a || !b || !a.active || !b.active) return { ok: false, error: 'notOnPitch' };
        const keeperOn = this.active(s).some((l) => l.p.position === 'GK'); const okAt = (p: Player, pos: Position) => canPlayAt(p, pos) || (!keeperOn && pos === 'GK');
        if (!okAt(a.p, b.pos) || !okAt(b.p, a.pos)) return { ok: false, error: a.pos === 'GK' || b.pos === 'GK' ? 'gk' : 'gkField' };
        this.swapPos(a, b);
        s.disruption += 0.6; s.lastManual = this.tick; log(); return { ok: true };
      }
      case 'role': {
        const l = this.find(s, cmd.playerId); if (!l || !l.active) return { ok: false, error: 'notOnPitch' };
        if (!stable()) return { ok: false, error: 'cooldown' };
        l.role = cmd.role; s.lastTacticTick = this.tick; s.disruption += 0.4; s.lastManual = this.tick; log(); return { ok: true };
      }
      case 'captain': case 'penalty': case 'freeKick': case 'cornerLeft': case 'cornerRight': {
        const l = this.find(s, cmd.playerId); if (!l || !l.active) return { ok: false, error: 'notOnPitch' };
        s.takers[cmd.type] = l.p.id; s.lastManual = this.tick; log(); return { ok: true };
      }
      case 'calm': case 'encourage': {
        if (s.mgrUses >= 4) return { ok: false, error: 'noUses' };
        s.mgrUses++;
        if (cmd.type === 'encourage') s.encUntil = this.tick + 80; else s.calmUntil = this.tick + 80;
        s.lastManual = this.tick; log(); return { ok: true };
      }
    }
  }
  private swapPos(a: Live, b: Live) { [a.pos, b.pos] = [b.pos, a.pos]; [a.lat, b.lat] = [b.lat, a.lat]; [a.dep, b.dep] = [b.dep, a.dep]; [a.role, b.role] = [b.role, a.role]; }
  private applyFormation(s: SideState, slots: { pos: Position; x: number; y: number }[]) {
    const act = this.active(s);
    const gk = act.find((l) => l.pos === 'GK') || act[0];
    const used = new Set<Live>();
    const order = slots.map((sl, i) => ({ sl, i })).sort((a, b) => (a.sl.pos === 'GK' ? -1 : b.sl.pos === 'GK' ? 1 : 0));
    for (const { sl } of order) {
      let cand = act.filter((l) => !used.has(l));
      if (sl.pos === 'GK') cand = [gk];
      if (!cand.length) break;
      const best = cand.sort((a, b) => ovrAt(b.p, sl.pos) - ovrAt(a.p, sl.pos))[0];
      used.add(best); best.pos = sl.pos; best.lat = sl.x; best.dep = sl.y;
    }
  }

  // ---------- Yardımcı antrenör ----------
  private autoManage() {
    for (const sd of ['home', 'away'] as Side[]) {
      const s = this.sides[sd];
      if (!s.auto) continue;
      if (s.setup.mode === 'mixed' && this.tick - s.lastManual < 300 && this.minute < 85) { /* oyuncu yakın zamanda müdahale etti */ }
      if (this.tick % 10 !== 0 || this.tick - s.lastAutoTick < 10) continue;
      const mixedBusy = s.setup.mode === 'mixed' && this.tick - s.lastManual < 300;
      s.lastAutoTick = this.tick;
      // yorgun / sakat değişiklik
      if (s.rules.lowFitnessSub && this.minute >= 55 && s.subsUsed < this.rules.maxSubs && !mixedBusy) {
        const tired = this.active(s).filter((l) => l.pos !== 'GK' && l.fit < 42).sort((a, b) => a.fit - b.fit)[0];
        if (tired && (this.minute >= 70 || s.subsUsed < this.rules.maxSubs - 1)) this.autoSub(s, tired, false, 'lowFitnessSub');
      }
      // gol yedikten sonra / öndeyken
      const diff = s.score - this.sides[other(sd)].score;
      if (!mixedBusy && this.tick - s.lastTacticTick > 80 && this.minute >= 60) {
        if (s.rules.trailingAttack && diff < 0 && this.minute >= 70 && s.tactics.mentality !== 'veryAttacking') {
          const ment = diff <= -2 && this.minute >= 78 ? 'veryAttacking' : 'attacking';
          if (s.tactics.mentality !== ment) { s.tactics = { ...s.tactics, mentality: ment, press: s.tactics.press === 'low' ? 'normal' : s.tactics.press }; s.lastTacticTick = this.tick; s.changes++; this.emit('tactic', sd, { data: { kind: 'auto', rule: 'trailingAttack', to: ment } }); }
        } else if (s.rules.leadingDefend && diff > 0 && this.minute >= 78 && !['defensive', 'veryDefensive'].includes(s.tactics.mentality)) {
          s.tactics = { ...s.tactics, mentality: 'defensive', timeWasting: this.minute >= 85 }; s.lastTacticTick = this.tick; s.changes++; this.emit('tactic', sd, { data: { kind: 'auto', rule: 'leadingDefend' } });
        }
      }
    }
  }

  // ---------- penaltı atışları ----------
  private runShootout() {
    const score: [number, number] = [0, 0];
    const order: Record<Side, Live[]> = { home: [], away: [] };
    for (const sd of ['home', 'away'] as Side[]) {
      const s = this.sides[sd]; const el = this.active(s).filter((l) => l.pos !== 'GK'); const first = this.find(s, s.takers.penalty);
      order[sd] = el.sort((a, b) => (b === first ? 1e3 : 0) + b.p.attrs.penalties - ((a === first ? 1e3 : 0) + a.p.attrs.penalties));
      if (!order[sd].length) order[sd] = this.active(s); // son çare: kaleci dahil (sahada başka kimse yoksa)
    }
    let side: Side = this.rng.chance(0.5) ? 'home' : 'away';
    const taken = { home: 0, away: 0 }; const kickId = `${this.cfg.id}:so`;
    const kick = (sd: Side) => {
      const s = this.sides[sd], q = this.sides[other(sd)];
      const list = order[sd]; const tk = list[taken[sd] % Math.max(1, list.length)];
      const gk = this.active(q).find((l) => l.pos === 'GK');
      const p = clamp(0.77 + (tk.p.attrs.penalties - 65) * 0.0038 + skillBonus(tk.p, 'penaltyExpert') * 0.8 - ((gk?.p.attrs.penaltySaving ?? 50) - 55) * 0.0022 - skillBonus(gk?.p ?? { skills: [] }, 'penaltySaver') * 0.7, 0.5, 0.93);
      const ok = this.rng.next() < p;
      const outcome: 'goal' | 'saved' | 'miss' | 'post' = ok ? 'goal' : this.arng.weighted(['saved', 'miss', 'post'] as const, [55, 33, 12]);
      taken[sd]++; if (ok) score[sd === 'home' ? 0 : 1]++; void s;
      const attemptNo = taken[sd], round = Math.max(taken.home, taken.away);
      this.soKicks.push({ kickId: `${kickId}:${sd}${attemptNo}`, attemptNo, round, side: sd, playerId: tk.p.id, playerName: tk.p.name, keeper: gk?.p.name || '', outcome, score: [score[0], score[1]] });
      this.emit('shootoutKick', sd, { ...this.nm(tk), data: { scored: ok, h: score[0], a: score[1], outcome, attemptNo, round, kickId: `${kickId}:${sd}${attemptNo}`, suddenDeath: round > 5 } });
    };
    const decided = () => {
      const th = taken.home, ta = taken.away;
      const remH = Math.max(0, 5 - th), remA = Math.max(0, 5 - ta);
      if (th <= 5 || ta <= 5) { if (score[0] > score[1] + remA) return true; if (score[1] > score[0] + remH) return true; return false; }
      return th === ta && score[0] !== score[1];
    };
    let guard = 0;
    while (!decided() && guard++ < 60) { kick(side); side = other(side); }
    this.shootout = score;
  }

  // ---------- kayıt ----------
  private recordHeat() {
    const bi = Math.min(HEAT_COLS - 1, Math.floor(this.ball.x * HEAT_COLS)) + Math.min(HEAT_ROWS - 1, Math.floor(this.ball.y * HEAT_ROWS)) * HEAT_COLS;
    this.ballHeat[this.poss][bi]++;
    for (const sd of ['home', 'away'] as Side[]) for (const l of this.sides[sd].live) if (l.active) {
      const i = Math.min(HEAT_COLS - 1, Math.floor(l.cx * HEAT_COLS)) + Math.min(HEAT_ROWS - 1, Math.floor(l.cy * HEAT_ROWS)) * HEAT_COLS;
      l.heat[i]++;
    }
  }
  frame(): Frame {
    const players: FramePlayer[] = [];
    for (const sd of ['home', 'away'] as Side[]) for (const l of this.sides[sd].live) if (l.active) players.push({ id: l.p.id, side: sd, num: l.num, x: l.cx, y: l.cy, fit: Math.round(l.fit), hasBall: this.carrier === l && this.poss === sd });
    return { ball: { ...this.ball }, players, possession: this.poss };
  }

  runToEnd(maxSteps = 5000): MatchResult {
    let g = 0;
    while (!this.done && g++ < maxSteps) this.step();
    return this.result();
  }

  /** Canlı durum özeti (yeniden bağlanma için) */
  snapshot() {
    return {
      tick: this.tick, minute: this.minute, extra: this.extra, half: this.half, score: this.score, possession: this.poss, frame: this.frame(),
      stats: { home: this.sides.home.stats, away: this.sides.away.stats },
      lineups: (['home', 'away'] as Side[]).map((sd) => this.sides[sd].live.map((l) => ({ id: l.p.id, side: sd, active: l.active, pos: l.pos, fit: Math.round(l.fit), sentOff: l.sentOff, yc: l.yellows }))).flat(),
      tactics: { home: this.sides.home.tactics, away: this.sides.away.tactics },
      subsLeft: { home: this.rules.maxSubs - this.sides.home.subsUsed, away: this.rules.maxSubs - this.sides.away.subsUsed },
      phase: this.phase,
    };
  }

  result(): MatchResult {
    const sc = this.score;
    const pen: [number, number] | undefined = this.shootout ?? undefined;
    const winner: Side | 'draw' = sc[0] > sc[1] ? 'home' : sc[0] < sc[1] ? 'away' : pen ? (pen[0] > pen[1] ? 'home' : 'away') : 'draw';
    const players: PlayerMatchStat[] = [];
    const heatPlayers: Record<string, number[]> = {};
    const endTick = this.tick;
    for (const sd of ['home', 'away'] as Side[]) {
      const s = this.sides[sd], conceded = this.sides[other(sd)].score;
      const won = winner === sd;
      for (const l of s.live) {
        if (!l.started && l.onTick === 0 && !l.active && l.offTick < 0) continue;
        const played = l.started || l.onTick > 0 || l.active;
        if (!played) continue;
        const off = l.offTick >= 0 ? l.offTick : endTick;
        const minutes = Math.max(0, Math.round(((off - l.onTick) / 10) * 1)) ;
        const grp = posGroup(l.pos);
        let rt = 6.2 + l.g * 0.9 + l.a * 0.55 + l.sv * 0.14 + l.ot * 0.06 + l.tk * 0.07 + (l.ps >= 8 ? (l.pok / l.ps - 0.8) * 1.6 : 0) - l.yc * 0.2 - l.rc * 1.4 + (won ? 0.3 : winner === 'draw' ? 0 : -0.25);
        if (grp === 'GK' || grp === 'DEF') rt += conceded === 0 ? 0.45 : -0.2 * Math.min(conceded, 4);
        if (grp === 'ATT' && l.g === 0 && l.sh >= 3) rt -= 0.2;
        rt = clamp(Math.round(rt * 10) / 10, 3, 10);
        players.push({ id: l.p.id, name: l.p.name, side: sd, pos: l.pos, minutes, goals: l.g, assists: l.a, shots: l.sh, onTarget: l.ot, passes: l.ps, passesOk: l.pok, tackles: l.tk, saves: l.sv, yellow: l.yc, red: l.rc, fouls: l.fl, rating: rt, fitnessEnd: Math.round(l.fit), started: l.started, injured: l.injured, xg: Math.round(l.xg * 100) / 100 });
        heatPlayers[l.p.id] = Array.from(l.heat);
      }
    }
    const motm = [...players].sort((a, b) => b.rating - a.rating || b.goals - a.goals)[0]?.id || '';
    return {
      id: this.cfg.id, seed: this.cfg.seed, referee: this.ref, ruleVersion: this.ruleVersion, incidents: this.incidents, shootoutKicks: this.soKicks, score: sc, penalties: pen, winner, extraTime: this.wentExtra, events: this.events,
      stats: { home: this.sides.home.stats, away: this.sides.away.stats }, players,
      heat: { ball: { home: Array.from(this.ballHeat.home), away: Array.from(this.ballHeat.away) }, players: heatPlayers },
      shots: this.shotsLog, passLinks: this.links, motm, ticks: this.tick, injuries: this.injuries, suspensions: this.suspensions,
      commands: this.commandLog, subsUsed: { home: this.sides.home.subsUsed, away: this.sides.away.subsUsed }, tacticChanges: { home: this.sides.home.changes, away: this.sides.away.changes },
    };
  }
}

export function validateSetup(t: TeamSetup) {
  if (t.lineup.length !== 11) throw new Error(`${t.name}: 11 oyuncu gerekli`);
  const ids = new Set<string>();
  for (const l of t.lineup) { if (ids.has(l.player.id)) throw new Error(`${t.name}: aynı oyuncu iki kez kullanılamaz (${l.player.id})`); ids.add(l.player.id); }
  for (const b of t.bench) { if (ids.has(b.id)) throw new Error(`${t.name}: yedek oyuncu ilk 11'de`); ids.add(b.id); }
  if (t.lineup.filter((l) => l.pos === 'GK').length !== 1) throw new Error(`${t.name}: tam 1 kaleci olmalı`);
}
export { FORMATIONS };
