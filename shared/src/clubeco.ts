// Kulüp ekonomisi: taraftar, memnuniyet, itibar, defter (ledger), haber, kriz. Saf fonksiyonlar; para hareketini çağıran taraf (state.ts) işler.
import { clamp } from './rng';

export const DAYS_PER_ROUND = 7; // 1 maç haftası = 7 oyun günü

// ------------------------------------------------------------------ yapılandırma (yönetim panelinden değiştirilebilir)
export interface ClubCfg {
  satDelta: Record<string, number>;
  farmWindow: number; farmDecay: number; roundGainCap: number; eventCeiling: number; meanRevert: number;
  fanGain: number; fanLoss: number; startFansMult: number; boycottBelow: number;
  satCoef: [number, number][]; // [min memnuniyet, talep katsayısı]
  baseAttend: number; saleWindow: number; minPriceMult: number; maxPriceMult: number;
  importance: { normal: number; derby: number; race: number };
  combineMaxFrac: number; combineBase: number; combineRenew: number;
  tierPrice: number[]; tierFanCap: number[]; tierFans: number[];
  costMult: { biz: number; staff: number; maint: number; prod: number; stadium: number; event: number };
  priceMult: { shop: number; biz: number };
  sponsorMult: number; maxPerRoundBiz: number;
  ads: Record<string, number>;
  skorx: { enabled: boolean; daily: number; maxPerMatch: number; minSettled: number; points: Record<string, number>; types: Record<string, boolean> };
  xpPerTicketCap: number;
}
export const DEFAULT_CLUB_CFG: ClubCfg = {
  satDelta: {
    win: 1.5, winStrong: 3, derbyWin: 4.5, winStreak: 2, title: 10, cup: 7, promotion: 8, transferGood: 3, academy: 2, extend: 2, stadiumUp: 3, cheapTickets: 0.6, event: 0, goodDecision: 1, debtDown: 1,
    draw: -0.2, loss: -1.8, lossStreak: -3, derbyLoss: -4, lossWeak: -3, relegation: -12, sellStar: -4, noExtend: -3, highTickets: -2.5, debtUp: -1.5, unpaid: -6, noMaint: -2, unmet: -2,
  },
  farmWindow: 6, farmDecay: 0.55, roundGainCap: 7, eventCeiling: 88, meanRevert: 0.06,
  fanGain: 1, fanLoss: 1, startFansMult: 1, boycottBelow: 20,
  satCoef: [[90, 1.2], [75, 1.0], [60, 0.85], [40, 0.65], [20, 0.4], [0, 0.1]],
  baseAttend: 0.62, saleWindow: 4, minPriceMult: 0.3, maxPriceMult: 5,
  importance: { normal: 1, derby: 1.25, race: 1.1 },
  combineMaxFrac: 0.2, combineBase: 0.12, combineRenew: 0.8,
  tierPrice: [3, 2, 1.4, 1], tierFanCap: [400000, 150000, 60000, 25000], tierFans: [5.5, 3.2, 1.8, 1],
  costMult: { biz: 1, staff: 1, maint: 1, prod: 1, stadium: 1, event: 1 },
  priceMult: { shop: 1, biz: 1 },
  sponsorMult: 1, maxPerRoundBiz: 1,
  ads: { speedup: 3, eventHelp: 2, sponsorOffer: 2, kitSpeed: 2, shopPromo: 1, promoMatch: 1 },
  skorx: {
    enabled: true, daily: 10, maxPerMatch: 3, minSettled: 20,
    points: { result: 10, score: 35, halftime: 15, btts: 10, firstTeam: 20, totalGoals: 20, scorer: 25, motm: 50, corners: 15, cards: 15 },
    types: { result: true, score: true, halftime: true, btts: true, firstTeam: true, totalGoals: true, scorer: true, motm: true, corners: true, cards: true },
  },
  xpPerTicketCap: 0,
};
export function mergeCfg(base: ClubCfg, over: any): ClubCfg {
  const walk = (b: any, o: any): any => {
    if (Array.isArray(b)) return Array.isArray(o) && o.length === b.length && o.every((x: any, i: number) => typeof x === typeof b[i] || (Array.isArray(b[i]) && Array.isArray(x))) ? o : b;
    if (b && typeof b === 'object') { const r: any = {}; for (const k of Object.keys(b)) r[k] = walk(b[k], o && typeof o === 'object' ? o[k] : undefined); return r; }
    if (typeof b === 'number') return typeof o === 'number' && isFinite(o) ? o : b;
    if (typeof b === 'boolean') return typeof o === 'boolean' ? o : b;
    return b;
  };
  return walk(base, over);
}
let _cfg = DEFAULT_CLUB_CFG;
export const clubCfg = () => _cfg;
export const setClubCfg = (over: any) => { _cfg = mergeCfg(DEFAULT_CLUB_CFG, over); };

// ------------------------------------------------------------------ durum
export type SatKind = keyof typeof DEFAULT_CLUB_CFG.satDelta;
export const SAT_LEVELS = ['adore', 'happy', 'normal', 'unhappy', 'upset', 'protest'] as const;
export type SatLevel = typeof SAT_LEVELS[number];
export const satLevel = (v: number): SatLevel => (v >= 90 ? 'adore' : v >= 75 ? 'happy' : v >= 60 ? 'normal' : v >= 40 ? 'unhappy' : v >= 20 ? 'upset' : 'protest');
export const SAT_COLORS: Record<SatLevel, string> = { adore: '#ffd24a', happy: '#34d27a', normal: '#4aa3ff', unhappy: '#f0b323', upset: '#ff7a3d', protest: '#ff3b3b' };
export const SAT_ICONS: Record<SatLevel, string> = { adore: 'crown', happy: 'heartFill', normal: 'friends', unhappy: 'warn', upset: 'redcard', protest: 'megaphone' };
export function satCoef(v: number, cfg = clubCfg()): number { for (const [min, c] of cfg.satCoef) if (v >= min) return c; return cfg.satCoef[cfg.satCoef.length - 1][1]; }

export type CatId = 'normal' | 'behind' | 'marathon' | 'family' | 'premium' | 'vip' | 'box';
export type BizId = 'jersey' | 'scarf' | 'food' | 'drink' | 'restaurant' | 'cafe' | 'vipbox' | 'parking' | 'museum' | 'tour' | 'fanzone' | 'digital' | 'hotel' | 'fun';
export type ProdId = 'home' | 'away' | 'third' | 'gk' | 'special' | 'star' | 'scarf' | 'flag' | 'cap' | 'collect' | 'champ';
export type SlotId = 'main' | 'sleeve' | 'sleeveL' | 'shorts' | 'socks' | 'boots' | 'back' | 'stadium' | 'training' | 'digital' | 'transport' | 'equipment' | 'store' | 'tribune' | 'broadcast' | 'champion';

export interface SaleRec { sold: Partial<Record<CatId, number>>; rev: number; svc: number; prices: Partial<Record<CatId, number>>; progress: number; closed: boolean; settled: boolean; att: number; cap: number; combine: number; importance: number; promo: boolean; sat: number }
export interface SponsorCond { kind: 'top' | 'wins' | 'occupancy' | 'promote' | 'fans' | 'rep' | 'goals'; target: number; bonus: number }
export interface Sponsor { id: string; slot: SlotId; brand: string; pay: number; seasons: number; seasonsLeft: number; signBonus: number; conds: SponsorCond[]; penalty: number; minRep: number; minFans: number; penaltyMult: number; since: number; condDone?: boolean[] }
export interface Job { id: string; kind: 'build' | 'maint' | 'kit' | 'event' | 'campaign'; ref: string; doneRound: number; label: string }
export interface LedgerEntry { id: number; season: number; round: number; cat: string; amt: number; note?: string; /** V4.3.128: işlem referansı (tekrar tahsilatı önleyen anahtar); eski kayıtlarda yoktur. */ key?: string }
export type NewsCat = 'club' | 'league' | 'transfer' | 'fans' | 'cups' | 'clan' | 'world';
/** 30/64: haber = salt GÖSTERİM kaydı. Ekonomik/sportif etki ilgili gerçek olayda bir kez uygulanır; haber ikinci etki yaratmaz. */
export interface NewsItem { id: number; season: number; round: number; tone: 'pos' | 'neg' | 'neu'; icon: string; key: string; p?: Record<string, string | number>; cat?: NewsCat; go?: string; day?: number; ev?: string; read?: 1; img?: string }
const NEWS_CAT: [RegExp, NewsCat][] = [[/transfer|starSold|loan/i, 'transfer'], [/cup|trophy/i, 'cups'], [/fan|sellout|emptyStands|boycott|combine|shirts|crowd/i, 'fans'], [/rival|leader|roundBig|worldGoal|derby/i, 'league'], [/clan/i, 'clan'], [/world/i, 'world']];
export const newsCatOf = (n: { key: string; cat?: NewsCat }): NewsCat => n.cat || NEWS_CAT.find(([re]) => re.test(n.key))?.[1] || 'club';
export interface SkxState {
  tp: number; seasonTp: number; day: string; used: number; preds: SkxPred[]; best: number; streak: number; settled: number; correct: number; owned: string[]; equipped: Record<string, string>; weekTp: number; weekKey: number; nextId: number;
  coupons?: Coupon[]; migrated?: boolean; fav?: string[];
}
/** Ücretsiz tahmin kuponu: bahis tutarı, katsayı veya kazanç yoktur; yalnızca sabit TP ve rozet. */
export interface CouponLeg { match: string; home: string; away: string; pick: '1' | 'X' | '2'; status: 'pending' | 'correct' | 'wrong' | 'void'; score?: string; coef?: number }
export interface Coupon { id: number; at: number; legs: CouponLeg[]; status: 'pending' | 'success' | 'fail' | 'void'; correct: number; season: number }
export interface SkxPred { id: number; match: string; type: string; pick: string; label: string; at: number; status: 'pending' | 'correct' | 'wrong' | 'void'; tp: number; actual?: string; home: string; away: string; round: number; season: number; bot: boolean }

export interface Eco {
  v: 1;
  fans: number; intl: number; hist: number[]; sat: number; trust: { coach: number; board: number; transfer: number; ticket: number; service: number; loyalty: number };
  satLog: { k: string; r: number }[]; roundGain: { r: number; g: number };
  rep: number; repParts: Record<string, number>;
  tickets: Record<string, SaleRec>; prices: Partial<Record<CatId, number>>;
  combine: { season: number; sold: number; price: number; prevSold: number; booked: boolean; renewalUsed: boolean; target?: number; startedAt?: number };
  biz: Partial<Record<BizId, number>>;
  shop: { prices: Partial<Record<ProdId, number>>; stock: Partial<Record<ProdId, number>>; hype: number; hypeLeft: number; hypeSeen: Record<string, number>; prod: { prod: ProdId; qty: number; doneRound: number }[]; champRounds: number; lastSold: Partial<Record<ProdId, number>>; lastRev: number };
  sponsors: { active: Sponsor[]; offers: Record<string, Sponsor[]>; seed: number; boostOffers: number; seeded?: boolean };
  crisis?: number; fanSeen?: string[]; fanLog?: { season: number; round: number; d: number; fans: number; ev: string[] }[];
  maint: number; austerity: boolean; optimized: number; bailoutSeason: number; debt: { left: number; per: number } | null;
  jobs: Job[]; events: { cd: Record<string, number>; uses: Record<string, number> };
  ledger: LedgerEntry[]; keys: Record<string, number>; nextLedger: number;
  news: NewsItem[]; newsKeys: Record<string, number>; nextNews: number;
  ads: { day: string; counts: Record<string, number> }; promoMatch: number; clockMax: number;
  notifOff: Record<string, boolean>; notifSeen: Record<string, number>;
  seasonStart: { money: number; fans: number; rep: number };
  skx: SkxState;
}

export interface EcoInit { tier: number; teams: number; baseOvr: number; money: number; sponsorPot: number; stage: number; season: number }
export function newSkx(): SkxState { return { tp: 0, seasonTp: 0, day: '', used: 0, preds: [], best: 0, streak: 0, settled: 0, correct: 0, owned: [], equipped: {}, weekTp: 0, weekKey: 0, nextId: 1 }; }
export function newEco(i: EcoInit, cfg = clubCfg()): Eco {
  const tier = clamp(i.tier, 1, 4);
  const fans = Math.round(i.teams * 120 * cfg.tierFans[tier - 1] * cfg.startFansMult);
  const rep = [42, 32, 22, 12][tier - 1];
  return {
    v: 1, fans, intl: Math.round(fans * 0.01 * (5 - tier)), hist: [fans], sat: 68, trust: { coach: 62, board: 60, transfer: 55, ticket: 60, service: 55, loyalty: 60 },
    satLog: [], roundGain: { r: 0, g: 0 }, rep, repParts: { success: rep, finance: 50, fans: rep, stadium: 30, staff: 20, intl: rep, transfer: 40, dev: 40, discipline: 70 },
    tickets: {}, prices: {}, combine: { season: 0, sold: 0, price: 0, prevSold: 0, booked: false, renewalUsed: false }, biz: {},
    shop: { prices: {}, stock: { home: 60, scarf: 60 }, hype: 1, hypeLeft: 0, hypeSeen: {}, prod: [], champRounds: 0, lastSold: {}, lastRev: 0 },
    sponsors: { active: [], offers: {}, seed: 1, boostOffers: 0 }, maint: 80, austerity: false, optimized: 0, bailoutSeason: 0, debt: null,
    jobs: [], events: { cd: {}, uses: {} }, ledger: [], keys: {}, nextLedger: 1, news: [], newsKeys: {}, nextNews: 1,
    ads: { day: '', counts: {} }, promoMatch: 0, clockMax: 0, notifOff: {}, notifSeen: {},
    seasonStart: { money: i.money, fans, rep }, skx: newSkx(),
  };
}

// ------------------------------------------------------------------ memnuniyet
/** Olay etkisini uygular; aynı olayın sürekli tekrarı azalan getiri verir, tur başına artış sınırlıdır. */
export function applySat(e: Eco, kind: SatKind, round: number, mult = 1, cfg = clubCfg()): number {
  const base = (cfg.satDelta[kind] ?? 0) * mult; if (!base) return 0;
  e.satLog = e.satLog.filter((x) => round - x.r < cfg.farmWindow && round - x.r >= 0);
  const n = e.satLog.filter((x) => x.k === kind).length;
  let d = base * Math.pow(base > 0 ? cfg.farmDecay : 0.8, n);
  if (base > 0) {
    d *= 1 - Math.pow(e.sat / 100, 3) * 0.6;
    const big = kind === 'title' || kind === 'promotion' || kind === 'cup';
    if (e.roundGain.r !== round) e.roundGain = { r: round, g: 0 };
    if (!big) { const room = Math.max(0, cfg.roundGainCap - e.roundGain.g); d = Math.min(d, room); }
    e.roundGain.g += Math.max(0, d);
  }
  const before = e.sat; e.sat = clamp(e.sat + d, 0, 100); e.satLog.push({ k: kind, r: round });
  return e.sat - before;
}
/** Etkinlik gibi kampanyaların doğrudan yükselteceği tavan (anında %100 yapılamaz). */
export function raiseSat(e: Eco, amount: number, cfg = clubCfg()) { const cap = Math.max(e.sat, cfg.eventCeiling); e.sat = clamp(Math.min(cap, e.sat + amount * Math.max(0.15, 1 - e.sat / 110)), 0, 100); }

export const FAN_GROUPS = ['fanatic', 'loyal', 'family', 'success', 'youth', 'vip', 'intl', 'season'] as const;
export type FanGroup = typeof FAN_GROUPS[number];
export interface GroupInfo { id: FanGroup; count: number; sat: number }
export function fanGroups(e: Eco, perf = 50): GroupInfo[] {
  const t = e.fans, vipShare = 0.012 + e.rep * 0.0003;
  const base: Record<string, number> = { fanatic: 0.12, loyal: 0.24, family: 0.14, success: 0.16, youth: 0.12, vip: vipShare };
  const intl = Math.min(e.intl, Math.round(t * 0.3)), season = Math.min(e.combine.sold, Math.round(t * 0.25));
  const rest = Math.max(0, t - intl - season), sum = Object.values(base).reduce((a, b) => a + b, 0);
  const sat = e.sat, tr = e.trust;
  const gs: Record<FanGroup, number> = {
    fanatic: sat + (perf - 50) * 0.25, loyal: sat * 0.5 + tr.loyalty * 0.5, family: sat + (tr.ticket - 50) * 0.35 + (tr.service - 50) * 0.2, success: sat + (perf - 50) * 0.4,
    youth: sat + (e.repParts.dev - 50) * 0.3, vip: sat + (tr.service - 50) * 0.45, intl: sat + (e.repParts.intl - 50) * 0.2, season: sat * 0.6 + tr.ticket * 0.2 + tr.service * 0.2,
  };
  return FAN_GROUPS.map((id) => ({ id, count: id === 'intl' ? intl : id === 'season' ? season : Math.round(rest * (base[id] / sum)), sat: Math.round(clamp(gs[id], 0, 100)) }));
}
export const activeFans = (e: Eco) => Math.round(e.fans * (0.3 + 0.65 * (e.sat / 100)));
export const loyalFans = (e: Eco) => Math.round(e.fans * (0.15 + 0.25 * (e.trust.loyalty / 100)));
export const fansDelta30 = (e: Eco) => e.fans - (e.hist.length > 4 ? e.hist[e.hist.length - 5] : e.hist[0]);
export const fanCap = (tier: number, rep: number, cfg = clubCfg()) => Math.round(cfg.tierFanCap[clamp(tier, 1, 4) - 1] * (0.45 + rep / 100));

/** Maç sonrası taraftar sayısı değişimi. */
export function fansTick(e: Eco, o: { res: 'W' | 'D' | 'L'; tier: number }, cfg = clubCfg()) {
  const cap = fanCap(o.tier, e.rep, cfg), room = clamp(1 - e.fans / cap, 0, 1), repF = 0.85 + e.rep / 300;
  const loyalShare = loyalFans(e) / Math.max(1, e.fans);
  let rate = 0;
  if (o.res === 'W') rate = 0.0065 * cfg.fanGain * (0.4 + e.sat / 100) * room * repF;
  else if (o.res === 'D') rate = 0.0006 * cfg.fanGain * room;
  else rate = -0.0045 * cfg.fanLoss * (1 + Math.max(0, 60 - e.sat) / 60) * (1 - loyalShare * 0.5);
  if (e.sat < 40) rate -= 0.0015 * cfg.fanLoss; // küskün taraftar yeni taraftar kazanmayı yavaşlatır
  const lv = satLevel(e.sat); if (lv === 'upset' || lv === 'protest') rate = Math.min(rate, rate * 0.4);
  e.fans = Math.max(100, Math.round(e.fans * (1 + clamp(rate, -0.03, 0.03))));
  e.intl = Math.round(clamp(e.intl * (1 + (o.res === 'W' ? 0.004 : 0)) + (e.rep > 50 ? 0 : 0), 0, e.fans * 0.3));
  e.hist.push(e.fans); if (e.hist.length > 40) e.hist.shift();
}
export function fansBump(e: Eco, pct: number, tier: number, cfg = clubCfg()) {
  const cap = fanCap(tier, e.rep, cfg); const room = pct > 0 ? clamp(1 - e.fans / cap, 0, 1) : 1;
  e.fans = Math.max(100, Math.round(e.fans * (1 + pct * room)));
}

// ------------------------------------------------------------------ itibar
export const REP_CLASSES = ['local', 'rising', 'known', 'respected', 'elite', 'legend', 'world'] as const;
export const REP_MIN = [0, 20, 40, 60, 75, 90, 100];
export const repClass = (v: number) => REP_CLASSES[REP_MIN.filter((m) => v >= m).length - 1];
/** Camia unvanı (taraftar sayısına göre, §17). */
export const CAMIA_MIN = [0, 1000, 5000, 25000, 100000, 250000, 500000, 1000000, 5000000, 10000000];
export const CAMIA = ['local', 'rising', 'city', 'regional', 'national', 'big', 'giant', 'worldGiant', 'global', 'legend'] as const;
export const camiaTitle = (fans: number) => CAMIA[CAMIA_MIN.filter((m) => fans >= m).length - 1];
const REP_W: Record<string, number> = { success: 0.22, finance: 0.12, fans: 0.14, stadium: 0.1, staff: 0.08, intl: 0.08, transfer: 0.08, dev: 0.1, discipline: 0.08 };
export function repUpdate(e: Eco, t: Record<string, number>, tier: number, cfg = clubCfg()) {
  for (const k of Object.keys(REP_W)) { const target = clamp(t[k] ?? e.repParts[k], 0, 100); e.repParts[k] = clamp(e.repParts[k] + (target - e.repParts[k]) * 0.12, 0, 100); }
  e.repParts.fans = clamp((e.fans / fanCap(tier, 60, cfg)) * 120, 0, 100) * 0.2 + e.repParts.fans * 0.8;
  const v = Object.entries(REP_W).reduce((a, [k, w]) => a + e.repParts[k] * w, 0);
  // yavaş hareket: tek turda ±1.2
  e.rep = clamp(e.rep + clamp(v - e.rep, -1.2, 1.2), 0, 100);
}
export const repMult = (rep: number) => 0.55 + rep / 100;

// ------------------------------------------------------------------ defter (ledger) ve haber
export const INCOME_CATS = ['tickets', 'combine', 'jerseys', 'merch', 'food', 'parking', 'vip', 'museum', 'sponsor', 'tv', 'broadcast', 'sales', 'loanIn', 'prizes', 'adminGift', 'other'] as const;
export const EXPENSE_CATS = ['wages', 'staff', 'transfers', 'loans', 'contracts', 'training', 'maint', 'stadiumStaff', 'biz', 'events', 'production', 'upgrades', 'other'] as const;
export interface Flow { cat: string; amt: number; key?: string; note?: string }
export function ledgerAdd(e: Eco, f: Flow, season: number, round: number): boolean {
  if (f.key) { if (e.keys[f.key]) return false; e.keys[f.key] = round; const ks = Object.keys(e.keys); if (ks.length > 1500) for (const k of ks.slice(0, ks.length - 1000)) delete e.keys[k]; }
  e.ledger.push({ id: e.nextLedger++, season, round, cat: f.cat, amt: Math.round(f.amt), note: f.note, ...(f.key ? { key: String(f.key).slice(0, 60) } : {}) }); if (e.ledger.length > 1800) { const older = e.ledger.filter(x => x.season < season); const keep = e.ledger.filter(x => x.season >= season); e.ledger = [...older.slice(-Math.max(1, 1500 - keep.length)), ...keep]; }
  return true;
}
export function ledgerSum(e: Eco, filter: (x: LedgerEntry) => boolean) { let inc = 0, exp = 0; for (const x of e.ledger) if (filter(x)) { if (x.amt >= 0) inc += x.amt; else exp -= x.amt; } return { inc, exp, net: inc - exp }; }
export function roundSeries(e: Eco, season: number, round: number, n = 12) {
  const out: { r: number; inc: number; exp: number }[] = [];
  for (let r = Math.max(1, round - n + 1); r <= round; r++) { const s = ledgerSum(e, (x) => x.season === season && x.round === r); out.push({ r, inc: s.inc, exp: s.exp }); }
  return out;
}
export const NEWS_MAX = 1000;
export const newsUnread = (e: Eco) => e.news.filter((n) => !n.read).length;
/** Okundu işareti yalnız gösterim durumudur (ekonomik etki yok, tekrar uygulanmaz); kayıtla birlikte cihazlar arası taşınır. */
export function markNewsRead(e: Eco, ids?: number[]) { let c = 0; for (const n of e.news) if (!n.read && (!ids || ids.includes(n.id))) { n.read = 1; c++; } return c; }
export function pushNews(e: Eco, n: Omit<NewsItem, 'id' | 'season' | 'round'>, season: number, round: number, dedup = true): boolean {
  const key = n.ev ? `${n.key}:${n.ev}` : `${n.key}:${season}:${round}`; if ((dedup || n.ev) && e.newsKeys[key]) return false; e.newsKeys[key] = 1;
  e.news.unshift({ ...n, id: e.nextNews++, season, round }); if (e.news.length > NEWS_MAX) e.news.length = NEWS_MAX; // kalıcı arşiv: 1000 haber (eski sınır 150 haberleri kaybettiriyordu)
  const ks = Object.keys(e.newsKeys); if (ks.length > NEWS_MAX * 3) for (const k of ks.slice(0, NEWS_MAX)) delete e.newsKeys[k];
  return true;
}

// ------------------------------------------------------------------ kriz
export const CRISIS_STAGES = ['none', 'warn', 'fans', 'sponsor', 'cash', 'wages', 'board'] as const;
export function crisisStage(o: { money: number; weeklyCost: number; sat: number; debt: boolean }): number {
  const runway = o.weeklyCost > 0 ? o.money / o.weeklyCost : 99;
  if (o.money < -25000 && o.sat < 30) return 6;
  if (o.money < 0) return 5;
  if (runway < 1) return 4;
  if (runway < 2 && o.sat < 55) return 3;
  if (runway < 3 && o.sat < 45) return 2;
  if (runway < 4 || o.debt) return 1;
  return 0;
}
