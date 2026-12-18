import { clamp } from './rng';

export interface EconomyConfig {
  xpFormulaBase: number; xpFormulaScale: number; xpFormulaExp: number;
  xpMatch: number; xpWin: number; xpDraw: number;
  transferTax: number; maxProfitRatio: number;
  friendlyXpDailyCap: number; adXpDailyCap: number;
  startBudget: number; startDiamonds: number;
}
export const DEFAULT_ECONOMY: EconomyConfig = {
  xpFormulaBase: 100, xpFormulaScale: 25, xpFormulaExp: 1.4,
  xpMatch: 10, xpWin: 10, xpDraw: 5,
  transferTax: 0.05, maxProfitRatio: 0.5,
  friendlyXpDailyCap: 3, adXpDailyCap: 0,
  startBudget: 150_000, startDiamonds: 50,
};

/** Bir sonraki seviye için gerekli XP = 100 + 25 × seviye^1.4 */
export function xpForNextLevel(level: number, cfg = DEFAULT_ECONOMY): number {
  return Math.round(cfg.xpFormulaBase + cfg.xpFormulaScale * Math.pow(level, cfg.xpFormulaExp));
}
export function totalXpToReach(level: number, cfg = DEFAULT_ECONOMY): number {
  let t = 0;
  for (let l = 1; l < level; l++) t += xpForNextLevel(l, cfg);
  return t;
}
export function applyXp(level: number, xp: number, gain: number, cfg = DEFAULT_ECONOMY) {
  let lv = level, x = xp + gain, levelsGained = 0;
  while (x >= xpForNextLevel(lv, cfg)) {
    x -= xpForNextLevel(lv, cfg);
    lv++;
    levelsGained++;
  }
  return { level: lv, xp: x, levelsGained };
}

// ---- Piyasa değeri ----
const ANCHORS: [number, number][] = [[35, 400], [40, 600], [50, 2000], [60, 10000], [70, 50000], [80, 250000], [85, 1_000_000], [90, 5_000_000], [95, 25_000_000], [99, 150_000_000]];
import { BALANCE, annualCostByOvr } from './ecoBalance';
export function baseValueForOvr(ovr: number): number {
  const o = clamp(ovr, 35, 99);
  for (let i = 0; i < ANCHORS.length - 1; i++) {
    const [a, va] = ANCHORS[i], [b, vb] = ANCHORS[i + 1];
    if (o >= a && o <= b) return Math.exp(Math.log(va) + ((Math.log(vb) - Math.log(va)) * (o - a)) / (b - a));
  }
  return ANCHORS[ANCHORS.length - 1][1];
}
export function marketValue(ovr: number, age: number, potential: number, contractSeasons = 2, form = 50): number {
  let v = baseValueForOvr(ovr);
  const gap = Math.max(0, potential - ovr);
  if (age <= 23) v *= 1 + gap * 0.035;
  if (age >= 30) v *= Math.max(0.3, 1 - 0.08 * (age - 29));
  v *= 0.9 + Math.min(contractSeasons, 4) * 0.035;
  v *= 0.96 + (form / 100) * 0.08;
  return roundNice(v);
}
export function roundNice(v: number): number {
  if (v < 1000) return Math.round(v / 10) * 10;
  if (v < 100_000) return Math.round(v / 100) * 100;
  if (v < 1_000_000) return Math.round(v / 1000) * 1000;
  return Math.round(v / 10_000) * 10_000;
}
/** Eski (V4.3.115 ve öncesi) haftalık maaş: değerin %0,4'ü. Yalnızca imzalı eski sözleşmelerle karşılaştırma için. */
export const weeklySalaryLegacy = (value: number) => Math.max(40, Math.round((value * 0.004) / 10) * 10);
/** Piyasa değerinin (yaş/potansiyel/form dahil) eşdeğer GEN'ini bulur. */
function ovrEqOfValue(value: number): number { let lo = 35, hi = 99; const v = Math.max(1, value); for (let i = 0; i < 28; i++) { const m = (lo + hi) / 2; if (baseValueForOvr(m) < v) lo = m; else hi = m; } return (lo + hi) / 2; }
/** V4.3.116: haftalık maaş = (GEN eğrisine göre sezonluk maliyet) / 23 (2 sezonluk sözleşme = 46 haftalık bedel). Doğrulanmış piyasa değeri üzerinden hesaplanır; bakiye/yönetici seviyesinden bağımsızdır. */
export const weeklySalary = (value: number) => Math.max(40, Math.round(annualCostByOvr(ovrEqOfValue(value)) / (BALANCE.contract.feeWeeks[2] / 2) / 10) * 10);

/**
 * Satış üst sınırı: doğrulanmış alım maliyetinin en fazla %50 üstü; özellikler gerçekten değişmişse
 * bağımsız piyasa değerlemesi de dikkate alınır (ama hiçbir zaman değerlemenin %125'ini aşamaz).
 */
export function maxSalePrice(buyCost: number, valueNow: number, valueAtPurchase: number, cfg = DEFAULT_ECONOMY): number {
  const base = buyCost * (1 + cfg.maxProfitRatio);
  const improved = valueNow > valueAtPurchase * 1.05;
  const allowed = improved ? Math.max(base, Math.min(valueNow * 1.1, buyCost * 3)) : base;
  return Math.max(0, Math.round(Math.min(allowed, valueNow * 1.25)));
}
export const transferTax = (price: number, cfg = DEFAULT_ECONOMY) => Math.round(price * cfg.transferTax);

// ---- Kiralama ----
export type LoanTerm = 1 | 3 | 5 | 10 | 'halfSeason' | 'fullSeason';
export const LOAN_MATCHES: Record<string, number> = { '1': 1, '3': 3, '5': 5, '10': 10, halfSeason: 11, fullSeason: 22 };
export function loanFee(value: number, term: LoanTerm): number {
  const m = LOAN_MATCHES[String(term)];
  return roundNice(value * 0.012 * m);
}

// ---- Stadyum ----
export const STADIUM_STAGES = [2000, 5000, 10000, 20000, 35000, 50000, 75000, 90000, 100000];
export const STAGE_MAX = STADIUM_STAGES.length - 1;
/** Son aşamadan sonra sınırsız "seviye" geliştirmesi: seviye = stage - STAGE_MAX. Kapasite fiziksel tavana (250.000) doğru azalan getiriyle yaklaşır, asla aşmaz. */
export const EXT_BASE = STADIUM_STAGES[STAGE_MAX], EXT_ROOM = 150_000, EXT_GAIN = 2500;
export const extLevel = (stage: number) => Math.max(0, Math.floor(Number.isFinite(stage) ? stage : 0) - STAGE_MAX);
/** 19/64: etkin takımın seçili stadyum modeline göre kapasite — yalnız etkin kayıt için, istemci tarafından senkronlanır (yoksa klasik eğri). */
let capOv: { stage: number; cap: number } | null = null;
export const setCapOverride = (o: { stage: number; cap: number } | null) => { capOv = o; };
export function stadiumCapacityAt(stage: number): number {
  if (capOv && Math.floor(stage) === capOv.stage) return capOv.cap; return classicCapacityAt(stage);
}
/** Model öncesi klasik eğri (geçiş ve karşılaştırma için). */
export function classicCapacityAt(stage: number): number {
  const st = Math.max(0, Math.floor(Number.isFinite(stage) ? stage : 0)); if (st <= STAGE_MAX) return STADIUM_STAGES[st];
  return Math.round(EXT_BASE + EXT_ROOM * (1 - Math.exp(-(EXT_GAIN * extLevel(st)) / EXT_ROOM)));
}
/** Aşama 0–8: eski maliyet. Sonrası: %6 bileşik (ilk 50 seviye), sonra kare büyüme; sonlu ve taşmasız. */
export function stadiumUpgradeCost(stage: number): number {
  const st = Math.max(0, Math.floor(Number.isFinite(stage) ? stage : 0)); if (st < STAGE_MAX) return Math.round(40_000 * Math.pow(2.1, st));
  const L = st - STAGE_MAX, b = 3_000_000, c = L <= 50 ? b * Math.pow(1.06, L) : b * Math.pow(1.06, 50) * Math.pow(L / 50, 2);
  return Math.min(Number.MAX_SAFE_INTEGER, Math.round(c));
}
/** Seviye başına bakım verimliliği: giderler azalır (en fazla %40). */
export const extEfficiency = (stage: number) => 1 - 0.4 * (1 - Math.exp(-extLevel(stage) / 120));
export function attendance(capacity: number, fans: number, opponentPower: number, myPower: number, price: number, basePrice: number, form: number, rng: () => number): number {
  const demand = fans * (0.55 + (opponentPower / Math.max(40, myPower)) * 0.25 + form / 400) * Math.pow(basePrice / Math.max(1, price), 0.8);
  return Math.round(clamp(demand * (0.92 + rng() * 0.16), capacity * 0.12, capacity));
}
