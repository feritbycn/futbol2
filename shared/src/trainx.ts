// Süreli antrenman + yorgunluk + maç içi sakatlık riski (saf fonksiyonlar; istemci, motor ve testler aynı kuralları kullanır).
import { AttrKey, Player } from './types';
import { clamp } from './rng';
import { refreshOvr, normalizedWeights } from './ratings';
import { creditXf } from './trainxfer';

export type Intensity = 'light' | 'normal' | 'intense';
export type TArea = 'shoot' | 'speed' | 'pass' | 'dribble' | 'defend' | 'physical' | 'keeper';
export const T_AREAS: TArea[] = ['shoot', 'speed', 'pass', 'dribble', 'defend', 'physical', 'keeper'];
export const AREA_ATTRS: Record<TArea, AttrKey[]> = {
  shoot: ['finishing', 'shotPower', 'longShots'], speed: ['pace', 'acceleration', 'agility'], pass: ['shortPass', 'longPass', 'vision'],
  dribble: ['ballControl', 'dribbling', 'decisions'], defend: ['tackling', 'marking', 'positioning'], physical: ['strength', 'stamina', 'balance'],
  keeper: ['reflexes', 'gkPositioning', 'handling', 'diving'],
};
export const INTENSITIES: Intensity[] = ['light', 'normal', 'intense'];

/** Yönetim panelinden değiştirilebilir denge değerleri (kaynak koda dokunmadan). */
export interface TrainCfg {
  mins: Record<Intensity, number>; restMin: number; matchPauseMin: number;
  gain: Record<Intensity, number>; fitLoss: Record<Intensity, number>; fatigueUp: Record<Intensity, number>;
  ageK: [number, number][]; // [azami yaş, katsayı]
  ovrHard: number; // 60 üstü GEN başına zorlaşma
  restFit: number; restFatigue: number; // dinlenme kazancı
  matchRecovery: number; // oynamayan oyuncunun maç başı yorgunluk düşüşü
  inj: [number, number][]; // [yorgunluk, tam maç sakatlık ihtimali]
  autoMaxPerDay: number; coachStar: number; facility: number; staff: number;
  capBase: number; capPerLevel: number; // eşzamanlı antrenman kapasitesi = capBase + capPerLevel × tesis seviyesi (capBase 0 ise sınırsız)
}
export const TC_DEFAULT: TrainCfg = {
  mins: { light: 60, normal: 120, intense: 240 }, restMin: 30, matchPauseMin: 5,
  gain: { light: 0.6, normal: 1, intense: 1.55 }, fitLoss: { light: 3, normal: 6, intense: 12 }, fatigueUp: { light: 3, normal: 6, intense: 12 },
  ageK: [[19, 1.0], [23, 0.85], [27, 0.6], [31, 0.35], [35, 0.2], [99, 0.12]],
  ovrHard: 1.0, restFit: 32, restFatigue: 28, matchRecovery: 12,
  inj: [[0, 0.0025], [10, 0.0035], [30, 0.007], [50, 0.015], [70, 0.03], [90, 0.06], [100, 0.1]],
  autoMaxPerDay: 6, coachStar: 0.03, facility: 0.03, staff: 0.02, capBase: 0, capPerLevel: 2,
};
export function mergeTrainCfg(o: any): TrainCfg {
  const d = TC_DEFAULT; if (!o || typeof o !== 'object') return structuredClone(d);
  const n = (v: any, lo: number, hi: number, def: number) => (typeof v === 'number' && Number.isFinite(v) ? clamp(v, lo, hi) : def);
  const rec = (src: any, def: Record<Intensity, number>, lo: number, hi: number) => Object.fromEntries(INTENSITIES.map((k) => [k, n(src?.[k], lo, hi, def[k])])) as Record<Intensity, number>;
  const pairs = (src: any, def: [number, number][], lo: number, hi: number) => (Array.isArray(src) && src.length >= 2 && src.every((x: any) => Array.isArray(x) && Number.isFinite(x[0]) && Number.isFinite(x[1])) ? src.map((x: any) => [x[0], clamp(x[1], lo, hi)] as [number, number]).sort((a, b) => a[0] - b[0]) : def);
  return { mins: rec(o.mins, d.mins, 1, 1440), restMin: n(o.restMin, 1, 1440, d.restMin), matchPauseMin: n(o.matchPauseMin, 0, 120, d.matchPauseMin), gain: rec(o.gain, d.gain, 0.05, 5), fitLoss: rec(o.fitLoss, d.fitLoss, 0, 60), fatigueUp: rec(o.fatigueUp, d.fatigueUp, 0, 80),
    ageK: pairs(o.ageK, d.ageK, 0.01, 3), ovrHard: n(o.ovrHard, 0, 3, d.ovrHard), restFit: n(o.restFit, 0, 100, d.restFit), restFatigue: n(o.restFatigue, 0, 100, d.restFatigue), matchRecovery: n(o.matchRecovery, 0, 60, d.matchRecovery),
    inj: pairs(o.inj, d.inj, 0, 0.5), autoMaxPerDay: n(o.autoMaxPerDay, 0, 50, d.autoMaxPerDay), coachStar: n(o.coachStar, 0, 0.2, d.coachStar), facility: n(o.facility, 0, 0.2, d.facility), staff: n(o.staff, 0, 0.2, d.staff), capBase: Math.round(n(o.capBase, 0, 200, d.capBase)), capPerLevel: Math.round(n(o.capPerLevel, 0, 50, d.capPerLevel)) };
}
export const TC = { cfg: structuredClone(TC_DEFAULT) as TrainCfg };

// ---- yorgunluk seviyeleri (basit renk/durum) ----
export type FatLevel = 'rested' | 'slight' | 'tired' | 'very' | 'exhausted';
export const fatLevel = (f: number): FatLevel => (f < 20 ? 'rested' : f < 40 ? 'slight' : f < 60 ? 'tired' : f < 80 ? 'very' : 'exhausted');
export const FAT_COLOR: Record<FatLevel, string> = { rested: '#2fbf71', slight: '#9ad14b', tired: '#e6b84a', very: '#f08a3c', exhausted: '#ef4444' };
/** Etkin yorgunluk: kayıtlı birikmiş yorgunluk yoksa (yapay zekâ takımları/eski kayıtlar) kondisyondan türetilir. */
export const effFatigue = (p: Pick<Player, 'fitness'> & { fatigue?: number }) => clamp(Math.max(p.fatigue ?? 0, (100 - p.fitness) * 0.5), 0, 100);
const lerpTbl = (t: [number, number][], x: number) => { if (x <= t[0][0]) return t[0][1]; for (let i = 1; i < t.length; i++) if (x <= t[i][0]) { const [x0, y0] = t[i - 1], [x1, y1] = t[i]; return y0 + ((y1 - y0) * (x - x0)) / Math.max(1e-9, x1 - x0); } return t[t.length - 1][1]; };
/** Tam maç (90 dk) boyunca bir oyuncunun sakatlanma ihtimali (yaş/dayanıklılık çarpanı dahil). Motor bunu dakikalara/tiklere dağıtır. */
export function fullMatchInjury(p: Pick<Player, 'fitness' | 'age'> & { fatigue?: number; attrs?: { stamina?: number } }, cfg: TrainCfg = TC.cfg): number {
  const base = lerpTbl(cfg.inj, effFatigue(p)); const age = p.age > 30 ? Math.min(1.45, 1 + 0.035 * (p.age - 30)) : p.age < 21 ? 0.92 : 1; const st = p.attrs?.stamina ?? 60; const endu = clamp(1.12 - st / 400, 0.9, 1.1);
  return clamp(base * age * endu, 0, 0.95);
}

// ---- gelişim ----
export const ageK = (age: number, cfg: TrainCfg = TC.cfg) => (cfg.ageK.find(([a]) => age <= a) || cfg.ageK[cfg.ageK.length - 1])[1];
/** Özellik +1 için gereken ilerleme: yüksek seviyede zorlaşır. */
export const needFor = (v: number) => 1 + Math.max(0, v - 50) / 25;
/** GEN yükseldikçe gelişim zorlaşır; 90+ kontrollü. Potansiyele yaklaşınca yavaşlar. */
export function ovrHardness(p: Pick<Player, 'ovr' | 'potential'>, cfg: TrainCfg = TC.cfg) {
  const h = p.ovr <= 60 ? 1 : p.ovr <= 80 ? 1 - ((p.ovr - 60) / 20) * 0.45 * cfg.ovrHard : p.ovr <= 90 ? 0.55 - ((p.ovr - 80) / 10) * 0.25 * cfg.ovrHard : 0.3 - Math.min(0.2, (p.ovr - 90) * 0.03) * cfg.ovrHard;
  const room = p.potential - p.ovr; const pot = room >= 8 ? 1 : room <= 0 ? 0 : 0.35 + 0.65 * (room / 8);
  return clamp(h, 0.05, 1) * pot;
}
export interface TrainCtx { coachStars?: number; facility?: number; staff?: number; cfg?: TrainCfg }
export function efficiency(p: Pick<Player, 'fitness' | 'morale'> & { fatigue?: number }, x: TrainCtx = {}): number {
  const cfg = x.cfg || TC.cfg; const lv = fatLevel(effFatigue(p)); const fe = { rested: 1, slight: 0.95, tired: 0.85, very: 0.7, exhausted: 0.5 }[lv];
  const fit = p.fitness >= 50 ? 1 : 0.6 + p.fitness / 125; const mor = 0.85 + (clamp(p.morale, 0, 100) / 100) * 0.3;
  const up = 1 + (x.coachStars || 0) * cfg.coachStar + (x.facility || 0) * cfg.facility + (x.staff || 0) * cfg.staff;
  return fe * fit * mor * up;
}
/** Bir antrenmanın verdiği toplam ilerleme puanı (seçilen özellik 1.0, alandaki diğerleri 0.55). */
export function sessionPower(p: Player, intensity: Intensity, x: TrainCtx = {}): number {
  const cfg = x.cfg || TC.cfg; return cfg.gain[intensity] * ageK(p.age, cfg) * ovrHardness(p, cfg) * efficiency(p, x);
}
/** Sürekli (yuvarlanmamış) GEN: ilerleme özelliklere kesirli yansır; "% gelişim" gerçek hesaptan alınır. */
export function contOvr(p: Player): number {
  const w = normalizedWeights(p.position); let v = 0;
  for (const k in w) { const a = (p.attrs as any)[k] ?? 0; v += (a + Math.min(0.999, ((p.tp as any)?.[k] || 0) / needFor(a))) * w[k]; }
  return clamp(v, 1, 99);
}
/** Sonraki GEN'e % ilerleme: sürekli GEN'in yuvarlama eşiğine olan uzaklığı. */
export function genProgress(p: Player): { pct: number; next: number } {
  const c = contOvr(p); const base = p.ovr; const pct = clamp(Math.round(((c - (base - 0.5)) / 1) * 100), 0, 99); return { pct, next: Math.min(99, base + 1) };
}
export interface SessionResult { gains: { attr: AttrKey; from: number; to: number }[]; ovrFrom: number; ovrTo: number; points: number; /** Gelişim görünmüyorsa GERÇEK neden: potansiyel sınırı, özellik 99, ya da puan birikti (henüz +1 değil). */ reason?: 'potential_cap' | 'attr_max' | 'accumulating'; main?: AttrKey; progress?: number }
/** Antrenman tamamlanınca bir kez uygulanır: ilerleme birikir, eşik aşılınca özellik +1; GEN, kart tavanı (potansiyel) korunur. */
export function applySession(p: Player, area: TArea, attr: AttrKey | undefined, intensity: Intensity, x: TrainCtx = {}): SessionResult {
  const cfg = x.cfg || TC.cfg; const pts = sessionPower(p, intensity, x); const keys = AREA_ATTRS[area].filter((k) => p.attrs[k] != null); const main = attr && keys.includes(attr) ? attr : keys[0];
  const ovrFrom = p.ovr; const gains: SessionResult['gains'] = []; p.tp ||= {}; let capped = false;
  for (const k of keys) {
    const w = k === main ? 1 : 0.55; p.tp[k] = (p.tp[k] || 0) + pts * w; let drop = 0;
    while ((p.tp[k] || 0) >= needFor(p.attrs[k]) && p.attrs[k] < 99) {
      const need = needFor(p.attrs[k]); const from = p.attrs[k]; p.attrs[k] = from + 1; const before = p.ovr; refreshOvr(p);
      if (p.ovr > p.potential && p.ovr > before) { p.attrs[k] = from; refreshOvr(p); const old = p.tp[k] || 0; p.tp[k] = Math.min(old, need * 0.99); drop = old - p.tp[k]; if (k === main) capped = true; break; }
      p.tp[k] = (p.tp[k] || 0) - need; const g = gains.find((q) => q.attr === k); if (g) g.to = p.attrs[k]; else gains.push({ attr: k, from, to: p.attrs[k] });
    }
    creditXf(p, k, pts * w - drop); // V4.3.22: antrenmanla GERÇEKTEN işlenen ilerleme kayıt defterine yazılır (aktarılabilir havuz)
  }
  p.fitness = clamp(p.fitness - cfg.fitLoss[intensity], 0, 100); p.fatigue = clamp((p.fatigue ?? 0) + cfg.fatigueUp[intensity], 0, 100); p.xp += Math.round(6 * cfg.gain[intensity]);
  void cfg; const mainGain = gains.some((g) => g.attr === main); const reason: SessionResult['reason'] = mainGain ? undefined : capped ? 'potential_cap' : p.attrs[main] >= 99 ? 'attr_max' : 'accumulating';
  return { gains, ovrFrom, ovrTo: p.ovr, points: pts, reason, main, progress: Math.round(Math.min(1, (p.tp[main] || 0) / needFor(p.attrs[main])) * 100) };
}
/** Dinlenme tamamlanınca: kondisyon ve yorgunluk toparlanır (yaş/tesis etkisi). */
export function applyRest(p: Player, x: TrainCtx = {}): { fitGain: number; fatGain: number } {
  const cfg = x.cfg || TC.cfg; const ag = p.age >= 31 ? 0.85 : p.age <= 23 ? 1.1 : 1; const up = 1 + (x.facility || 0) * cfg.facility + (x.staff || 0) * cfg.staff;
  const f0 = p.fitness, t0 = effFatigue(p); p.fitness = clamp(p.fitness + cfg.restFit * ag * up, 0, 100); p.fatigue = clamp((p.fatigue ?? 0) - cfg.restFatigue * ag * up, 0, 100);
  return { fitGain: Math.round(p.fitness - f0), fatGain: Math.round(t0 - effFatigue(p)) };
}
export const restEtaMin = (p: Pick<Player, 'fitness'> & { fatigue?: number }, cfg: TrainCfg = TC.cfg) => { const need = Math.max((100 - p.fitness) / cfg.restFit, (p.fatigue ?? 0) / cfg.restFatigue); return Math.ceil(need) * cfg.restMin; };

// ---- V3.5: gerçek zamanlı sakatlık türleri ----
export type InjSeverity = 'light' | 'medium' | 'serious' | 'veryserious';
export interface InjKind { id: string; sev: InjSeverity; min: number; max: number; legacy: 'muscle' | 'fatigue' | 'ankle' | 'knee' | 'contact' | 'long'; w: number }
export const INJ_KINDS: InjKind[] = [
  { id: 'precaution', sev: 'light', min: 15, max: 30, legacy: 'fatigue', w: 20 }, { id: 'knock', sev: 'light', min: 30, max: 30, legacy: 'contact', w: 25 }, { id: 'cramp', sev: 'light', min: 15, max: 30, legacy: 'fatigue', w: 15 }, { id: 'spasm', sev: 'light', min: 60, max: 120, legacy: 'muscle', w: 15 },
  { id: 'strain', sev: 'medium', min: 120, max: 240, legacy: 'muscle', w: 8 }, { id: 'ankle', sev: 'medium', min: 180, max: 360, legacy: 'ankle', w: 7 }, { id: 'shoulder', sev: 'medium', min: 240, max: 480, legacy: 'contact', w: 5 },
  { id: 'tear', sev: 'serious', min: 360, max: 720, legacy: 'muscle', w: 2.4 }, { id: 'meniscus', sev: 'serious', min: 720, max: 1440, legacy: 'knee', w: 1.6 },
  { id: 'ligament', sev: 'veryserious', min: 1440, max: 2160, legacy: 'knee', w: 0.4 }, { id: 'fracture', sev: 'veryserious', min: 1440, max: 2880, legacy: 'long', w: 0.4 }, { id: 'acl', sev: 'veryserious', min: 2880, max: 4320, legacy: 'long', w: 0.2 },
];
/** Dağılım: hafif %75, orta %20, ciddi %4, çok ciddi %1 (ağırlıklar toplamı 100). r1: tür seçimi, r2: süre içinde konum (0–1). */
export function pickInjury(r1: number, r2: number): { kind: string; sev: InjSeverity; minutes: number; legacy: InjKind['legacy'] } {
  let x = r1 * INJ_KINDS.reduce((a, k) => a + k.w, 0); let k = INJ_KINDS[INJ_KINDS.length - 1]; for (const c of INJ_KINDS) { if (x < c.w) { k = c; break; } x -= c.w; }
  return { kind: k.id, sev: k.sev, minutes: Math.round(k.min + (k.max - k.min) * r2), legacy: k.legacy };
}
/** Maç dakikalarına dağıtılan sakatlık olasılığı: 90 dk'lık risk P için d dakikalık parça 1-(1-P)^(d/90) (tik sayısından bağımsız). */
export const hazardFor = (P: number, minutes: number) => 1 - Math.pow(1 - Math.min(0.99, Math.max(0, P)), minutes / 90);

/** V4.3.65: güçlü (yüksek GEN) oyuncunun maçta sakatlanma riski düşer: GEN 50→x1.10, 70→x0.925, 90→x0.75 (sınır 0.70–1.15). */
export const injuryStrengthK = (ovr: number) => clamp(1.1 - (ovr - 50) * 0.00875, 0.7, 1.15);
/** V4.3.65: yaşa göre iyileşme süresi çarpanı: genç (≤24) hızlı, 30+ belirgin uzun (en fazla x1.8). */
export const recoveryAgeK = (age: number) => (age <= 24 ? 0.9 : age <= 29 ? 1 : Math.min(1.8, 1 + 0.06 * (age - 29)));
