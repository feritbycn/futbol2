import { adPaused } from './adPause';
// Kulüp yönetimi entegrasyonu: taraftar, bilet, işletme, mağaza, sponsor, itibar, finans, haber, kriz, SkorX (yerel demo).
// Saf kural kodu shared paketindedir; burası Save ile köprüdür. Para değişimi yalnızca book()/note() üzerinden olur.
import { TC } from './stadiumTierCfg';
import { noteEarn } from './earnLog';
import {
  tierMatchEconomy, Eco, newEco, Flow, ledgerAdd, applySat, raiseSat, fansTick, fansBump, repUpdate, pushNews, crisisStage, clubCfg, SatKind, satLevel, ledgerSum, appealOf, crowdFactor, DAYS_PER_ROUND,
  advanceSales, closeSales, newSale, SaleCtx, SaleRec, soldTotal, capacities, combineDemand, combineRefPrice, combineLimit, BIZ, bizOf, bizMatchDay, bizWeekly, bizBuildCost, bizUnlocked, bizCat, BIZ_MAX,
  stadiumRunCosts, maintCost, shopWeek, starHype, orderProduct, prodOf, prodUnitCost, genSponsorOffers, sponsorEligible, sponsorPayment, condMet, SeasonFacts, SLOTS, FAN_EVENTS, fanEventOf, fanEventCost,
  adUse, adLeft, dayKey, jobsDone, seasonRounds, stadiumCapacity, usableFrac, forecast, recommendedPrices, CatId, BizId, ProdId, Sponsor, CouponLeg, newSkx, NewsItem, DemandIn, curPrice, CATS, catRef,
} from '@fi/shared';
import { PRED_TYPES, validPick, judge, summarize, skxLevel, MatchSummary } from '@fi/match-engine';
import { kitConflict, ticketMultOf } from '@fi/shared';
import type { Save } from './state';
import * as S from './state';
import * as Goals from './goals';
import * as SH from '@fi/shared';
import * as Bank from './bank';

export const ecoOf = (s: Save): Eco => ensureEco(s);

/** Eski kayıtlar için göç: mevcut veriler korunur, eksik alanlar eklenir. */
export function ensureEco(s: Save): Eco {
  { const a = s as any; if (!a.curMig) a.curMig = { id: 'MIG-TL-USD-1', at: Date.now(), season: s.season, round: s.round, balance: s.money, factor: 1 }; } // Aşama 14: geçiş işareti (bakiye 1:1; önceki defter satırları TL etiketli kalır)
  let e = s.eco as Eco | undefined;
  if (!e || e.v !== 1) {
    const lg = S.leagueOf(s.leagueId);
    e = newEco({ tier: lg.tier, teams: lg.teams, baseOvr: lg.baseOvr, money: s.money, sponsorPot: lg.sponsorPotential, stage: s.stadiumStage, season: s.season });
    (e as any).opens = { [s.season]: s.money }; // V4.3.116: sezon açılış bakiyesi (finans raporu)
    if (s.fans && s.stats.played > 0) { e.fans = Math.max(100, Math.round(s.fans)); e.hist = [e.fans]; e.seasonStart.fans = e.fans; }
    e.sat = 68;
    s.eco = e;
  }
  // gerekli bölümleri tamamla (yeni sürümlerde eklenen alanlar)
  e.keys ||= {}; migrateBetCoupons(e); e.notifOff ||= {}; e.notifSeen ||= {}; e.skx ||= newSkx(); e.shop.hypeSeen ||= {}; e.jobs ||= []; e.satLog ||= [];
  if (!e.sponsors.active.length && !e.sponsors.seeded) seedSponsors(s, e);
  if (!Object.keys(e.sponsors.offers).length) refreshOffers(s, false);
  if (e.combine.season !== s.season) openCombine(s, e);
  s.fans = e.fans;
  return e;
}
function seedSponsors(s: Save, e: Eco) {
  const lg = S.leagueOf(s.leagueId); e.sponsors.seeded = true;
  const base = (slot: string, w: number, brand: string): Sponsor => ({ id: `start-${slot}`, slot: slot as any, brand, pay: Math.max(8, Math.round(lg.sponsorPotential * 18 * w * 0.75)), seasons: 1, seasonsLeft: 1, signBonus: 0, conds: [], penalty: 0.15, minRep: 0, minFans: 0, penaltyMult: 1, since: s.season });
  e.sponsors.active.push(base('main', 0.35, 'Yerel Esnaf Birliği'), base('sleeve', 0.08, 'Şehir Gazetesi'), base('equipment', 0.06, 'Anadolu Spor'));
}
export function refreshOffers(s: Save, extra: boolean) {
  const e = s.eco as Eco, lg = S.leagueOf(s.leagueId); e.sponsors.seed++;
  e.sponsors.offers = genSponsorOffers(e, { sponsorPot: lg.sponsorPotential, stage: s.stadiumStage, teams: lg.teams, season: s.season, extra, ...sponsorExtra(s) });
}
function openCombine(s: Save, e: Eco) {
  const lg = S.leagueOf(s.leagueId);
  e.combine = { season: s.season, sold: 0, price: combineRefPrice(lg.tier), prevSold: e.combine.sold || e.combine.prevSold || 0, booked: false, renewalUsed: false };
}

// ------------------------------------------------------------------ para / defter
/** V4.3.116: sezon raporu mühürlendikten sonraki hareketler (sezon sonu yenilemeleri vb.) SONRAKİ sezonun defterine yazılır; rapor sonradan değişmez. */
const ledgerSeason = (s: Save, e: Eco) => ((e as any).sealed === s.season ? s.season + 1 : s.season);
export function book(s: Save, f: Flow): boolean {
  const e = ensureEco(s); if (!f.amt) return false;
  if (!ledgerAdd(e, f, ledgerSeason(s, e), s.round)) return false; s.money += f.amt; noteEarn(String(f.cat), f.amt); return true;
}
/** Para zaten değiştirilmişse yalnızca deftere işler. */
export function note(s: Save, f: Flow) { const e = ensureEco(s); if (f.amt) { ledgerAdd(e, f, ledgerSeason(s, e), s.round); noteEarn(String(f.cat), f.amt); } }
/** Maaş yükü: ilk 30 (en yüksek maaşlı) oyuncu ödenir; 30 üstü depodaki kartlar maaş yaratmaz (stok kartı biriktirmek maliyetsiz, en iyi 30 hep ödenir). */
/** V4.3.128: kulüp çekim çarpanı: en iyi 14 oyuncunun GEN ortalaması (bakiyeden bağımsız). */
export const appealMul = (s: Save) => { const t = s.players.map((p) => p.ovr).sort((a, b) => b - a).slice(0, 14); return t.length ? appealOf(t.reduce((a, b) => a + b, 0) / t.length) : 1; };
// Maç günü organizasyonu: taraftar hizmeti, güvenlik, temizlik ve işletme personeli.
 // Büyük stadyumlarda ticari gelirin büyümesi, operasyon maliyetlerini de büyütür.
export function ticketIncome(s: Save, raw: number, att: number): number {
  const tier = S.leagueOf(s.leagueId).tier;
  const capacityDiminish = att > 4000 ? 4000 / att : 1;
  return Math.max(0, Math.round(raw * ticketMultOf(tier) * Math.min(1.8, appealMul(s)) * Math.min(crowdFactor(att), capacityDiminish)));
}
export function matchServiceCost(s: Save, revenue: number, existing: number): number {
  const tier = S.leagueOf(s.leagueId).tier;
  const rate = Math.max(0.30, Math.min(0.73, 0.30 + (tier - 1) * (0.32 / 3) + Math.max(0, s.stadiumStage - 1) * 0.086));
  return Math.max(Math.round(existing), Math.round(revenue * rate));
}
export function combineIncome(s: Save, sold: number, price: number): number {
  // Kombine de maç bileti gibi sınırlı ekonomik getiriye sahip; eski satılmış kombine değiştirilmez.
  const cap = Math.max(1, stadiumCapacity(s.stadiumStage));
  return Math.round(sold * price * Math.min(1, Math.sqrt(4000 / cap)));
}
export function operatingCost(s: Save, home: boolean): number {
  const tier = S.leagueOf(s.leagueId).tier;
  // Maç başına kulüp lojistiği ve organizasyon: para bakiyesine veya lig sırasına bağlı değil.
  return Math.round((2150 + (4 - tier) * 367) * (home ? 0.85 : 1.15));
}
export const WAGE_SLOTS = 30;
export const wageBill = (s: Save) => s.players.map((p) => p.contract.salary).sort((a, b) => b - a).slice(0, WAGE_SLOTS).reduce((a, b) => a + b, 0);
export const roundCost = (s: Save) => wageBill(s) + S.crewWages(s);

// ------------------------------------------------------------------ bilet
export const myHomeFixtures = (s: Save) => s.fixtures.filter((f) => f.home === S.MY_ID && !f.played);
const oppCache = new Map<string, number>();
function oppPower(s: Save, id: string) { const k = `${s.season}:${id}`; let v = oppCache.get(k); if (v == null) { v = S.setupPower(S.botSetup(s, id)).effective; oppCache.set(k, v); } return v; }
export function rivalOf(s: Save): string | undefined {
  const ids = s.clubsInLeague.filter((i) => i !== S.MY_ID); if (!ids.length) return undefined;
  return [...ids].sort((a, b) => hash(`rv:${S.MY_ID}:${a}`) - hash(`rv:${S.MY_ID}:${b}`))[0];
}
const hash = (x: string) => { let h = 2166136261; for (let i = 0; i < x.length; i++) { h ^= x.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
export const isDerby = (s: Save, oppId: string) => oppId === rivalOf(s);
export function formIndex(s: Save) { const h = s.history.filter((x) => x.season === s.season).slice(0, 5); if (!h.length) return 50; return Math.round((h.reduce((a, x) => a + (x.gf > x.ga ? 3 : x.gf === x.ga ? 1 : 0), 0) / (h.length * 3)) * 100); }
export function importance(s: Save, oppId: string) {
  const cfg = clubCfg(); if (isDerby(s, oppId)) return cfg.importance.derby;
  const tr = S.totalRounds(s), late = s.round > tr * 0.55, rank = S.myRank(s), lg = S.leagueOf(s.leagueId);
  if (late && (rank <= 2 || rank > lg.teams - lg.downSpots - 1)) return cfg.importance.race; return cfg.importance.normal;
}
/** 20/64: kurulu stadyum sistemlerinin ekonomi etkileri (bilet talebi, VIP, yayın, bakım aşınması, güvenlik). */
export const sfx = (s: Save) => SH.stadFx((s as any).stad?.sys || {});
/** Sezon/kupa/terfi olayı: tek anahtarla bir kez; aynı fanDelta formülü. */
export function fanSeason(s: Save, ev: SH.FanEvent, key: string) {
  const e = ensureEco(s); e.fanSeen ||= []; if (e.fanSeen.includes(key)) return 0; const loyal = Math.round((SH.loyalFans(e) / Math.max(1, e.fans)) * 100); const d = SH.fanDelta(ev, { fans: e.fans, prestige: e.rep, satisfaction: e.sat, loyalty: loyal });
  e.fans = Math.max(100, SH.applyFans(e.fans, d)); e.hist.push(e.fans); if (e.hist.length > 40) e.hist.shift(); e.fanSeen.push(key); (e.fanLog ||= []).push({ season: s.season, round: s.round, d, fans: e.fans, ev: [ev] }); if (e.fanLog.length > 120) e.fanLog.shift(); return d;
}
/** Sponsor teklifleri için stadyum kalitesi/kapasitesi/yayın sistemi. */
export const sponsorExtra = (s: Save) => { const st: any = (s as any).stad; const sys = st?.sys || {}; const m = SH.modelById(st?.model || 'neighborhood') || SH.STADIUM_MODELS[0]; const cap = Math.min(SH.physicalCap(m), Math.round(SH.capacityOfModel(m.id, s.stadiumStage) * SH.stadFx(sys).capacityMul)); return { quality: SH.stadiumQuality(SH.qualityParts(m.id, sys, ((s as any).eco?.maint ?? 80), cap)), capacity: cap, broadcast: SH.stadFx(sys).broadcastMul }; };
export function saleCtx(s: Save, f: { home: string; away: string; id: string }): SaleCtx {
  const e = ensureEco(s), lg = S.leagueOf(s.leagueId), oppId = f.home === S.MY_ID ? f.away : f.home, my = S.setupPower(S.mySetup(s)).effective;
  const demand: DemandIn = {
    fans: e.fans, sat: e.sat, oppPower: oppPower(s, oppId), myPower: my, oppPop: Math.min(1, (S.clubDef(s, oppId)?.fans || 0) / Math.max(1, e.fans * 4)), form: formIndex(s), importance: importance(s, oppId),
    quality: Math.min(1.35, (0.85 + (e.maint / 100) * 0.15 + Math.min(8, s.stadiumStage) * 0.02) * sfx(s).demandMul), rep: e.rep, promo: e.promoMatch > 0, vipShare: (0.012 + e.rep * 0.0003) * sfx(s).vipMul,
  };
  return { stage: s.stadiumStage, tier: lg.tier, maint: e.maint, combineSeats: e.combine.booked ? e.combine.sold : 0, demand };
}
/** Maç yaklaştıkça kademeli satış: yalnızca satış penceresi içindeki, henüz başlamamış iç saha maçları. */
/** Maç haftası (7 oyun günü) gerçek süresi, uygulama kapalıyken: yönetim panelinden (careerTime) ayarlanır. */
export let MATCH_INTERVAL_MS = 7 * 20 * 60_000;
export const setMatchInterval = (ms: number) => { if (isFinite(ms) && ms > 0) MATCH_INTERVAL_MS = ms; };
export const COMBINE_MS = 6 * 3600_000;
/** Gerçek zamanlı sezonda bilet satışı maça kadar geçen süreye yayılır (satış penceresi = saleWindow × maç aralığı). */
const realtime = (s: Save) => s.seasonStarted === true && !!s.nextMatchAt;
export const saleProgressAt = (s: Save, round: number, now = Date.now()) => { const span = clubCfg().saleWindow * MATCH_INTERVAL_MS, kick = (s.nextMatchAt as number) + (round - s.round) * MATCH_INTERVAL_MS; return Math.max(0, Math.min(1, 1 - (kick - now) / span)); };
export function ensureSales(s: Save, now = Date.now()) {
  if (s.rt && s.seasonStarted === false) return; // sezon başlamadan bilet satışı yok
  const e = ensureEco(s), win = clubCfg().saleWindow;
  for (const f of myHomeFixtures(s)) {
    const left = f.round - s.round; if (left < 0) continue; if (!realtime(s) && left >= win) continue;
    const pr = realtime(s) ? saleProgressAt(s, f.round, now) : (win - left) / win; if (realtime(s) && pr <= 0) continue;
    const rec = (e.tickets[f.id] ||= newSale()); if (rec.closed) continue;
    advanceSales(e, rec, pr, saleCtx(s, f));
  }
}
export function nextHome(s: Save) { return S.myFixture(s)?.home === S.MY_ID ? S.myFixture(s) : myHomeFixtures(s).sort((a, b) => a.round - b.round)[0]; }
/** 31/64: basın/yönetim kararlarının memnuniyet etkisi (çiftçilik azaltması applySat içinde). */
export const applySatPublic = (s: Save, kind: SatKind, mult = 1) => applySat(ensureEco(s), kind, s.round, mult);
export function setTicketPrice(s: Save, cat: CatId, price: number) {
  const e = ensureEco(s), lg = S.leagueOf(s.leagueId), c = CATS.find((x) => x.id === cat); if (!c) return false;
  ensureSales(s); // önce eski fiyattan satılanlar kilitlenir
  const ref = catRef(c, lg.tier), cfg = clubCfg(); e.prices[cat] = Math.round(Math.min(ref * cfg.maxPriceMult, Math.max(ref * cfg.minPriceMult, price))); return true;
}
export function applyRecommended(s: Save) { const e = ensureEco(s), lg = S.leagueOf(s.leagueId); ensureSales(s); e.prices = recommendedPrices(lg.tier, s.stadiumStage, e.sat); }
export function ticketForecast(s: Save, f: { home: string; away: string; id: string }, prices?: Partial<Record<CatId, number>>) {
  const e = ensureEco(s); const q = forecast(e, e.tickets[f.id], saleCtx(s, f), prices || {}); return { ...q, revenue: ticketIncome(s, q.revenue, q.att) };
}
/** Maç başlarken satış kapanır ve doluluk kesinleşir. */
export function beginMatch(s: Save, f: { id: string; home: string; away: string }) {
  const e = ensureEco(s); if (f.home !== S.MY_ID) return null;
  const rec = (e.tickets[f.id] ||= newSale()); if (!rec.closed) { advanceSales(e, rec, Math.max(rec.progress, 0.0), saleCtx(s, f)); closeSales(e, rec, saleCtx(s, f)); }
  s.lastAttendance = rec.att; return rec;
}
export function homeRules(s: Save, f: { id: string; home: string }) {
  if (f.home !== S.MY_ID) return undefined; const e = ensureEco(s), rec = e.tickets[f.id]; if (!rec || !rec.cap) return undefined;
  const fill = rec.att / Math.max(1, rec.cap), k = 0.6 + 0.65 * fill * (0.55 + e.sat / 220); // 0.6–1.25 × taban avantaj: dolu stadyum kesin galibiyet getirmez
  return { homeAdvantage: 0.016 * Math.min(1.25, k) };
}
export function attendanceInfo(s: Save, f: { id: string; home: string }) {
  const e = ensureEco(s), rec = e.tickets[f.id]; if (!rec || f.home !== S.MY_ID) return null;
  return { att: rec.att, cap: rec.cap || stadiumCapacity(s.stadiumStage), fill: rec.att / Math.max(1, rec.cap || stadiumCapacity(s.stadiumStage)), sat: e.sat };
}

// ------------------------------------------------------------------ kombine
export function combineCtx(s: Save) { const e = ensureEco(s), lg = S.leagueOf(s.leagueId); return { sat: e.sat, rep: e.rep, tier: lg.tier, price: e.combine.price, stage: s.stadiumStage, maint: e.maint }; }
export const combineLimitOf = (s: Save) => combineLimit(s.stadiumStage, ensureEco(s).maint);
export const combineForecast = (s: Save) => combineDemand(ensureEco(s), combineCtx(s));
export function sellCombine(s: Save): { ok: boolean; err?: string; sold?: number } {
  const e = ensureEco(s); if (e.combine.booked) return { ok: false, err: 'combine.done' }; if (s.round > 3) return { ok: false, err: 'combine.closed' };
  const sold = Math.min(combineLimit(s.stadiumStage, e.maint), combineDemand(e, combineCtx(s)));
  if (s.seasonStarted === true) { if (e.combine.startedAt) return { ok: false, err: 'combine.done' }; e.combine.target = sold; e.combine.startedAt = Date.now(); e.combine.sold = 0; return { ok: true, sold: 0 }; } // gerçek zamanlı: kademeli satış, tickCombine tamamlar
  e.combine.sold = sold; e.combine.booked = true;
  book(s, { cat: 'combine', amt: combineIncome(s, sold, e.combine.price), key: `combine:${s.season}`, note: String(sold) }); book(s, { cat: 'stadiumStaff', amt: -matchServiceCost(s, combineIncome(s, sold, e.combine.price), 0), key: `combineSvc:${s.season}`, note: 'combine-service' });
  pushNews(e, { tone: sold > e.combine.prevSold ? 'pos' : 'neu', icon: 'ticket', key: 'news.combine', p: { n: sold } }, s.season, s.round);
  return { ok: true, sold };
}
/** Kombine kampanyası: hedefe COMBINE_MS içinde yavaş yavaş ulaşır; bitince gelir bir kez işlenir ve koltuklar ayrılır. */
export function tickCombine(s: Save, now = Date.now()): boolean {
  const e = ensureEco(s), c = e.combine; if (c.booked || !c.startedAt) return false;
  const frac = Math.min(1, (now - c.startedAt) / COMBINE_MS), tgt = c.target || 0; c.sold = Math.floor(tgt * frac); if (frac < 1) return true;
  c.sold = tgt; c.booked = true; book(s, { cat: 'combine', amt: combineIncome(s, tgt, c.price), key: `combine:${s.season}`, note: String(tgt) }); book(s, { cat: 'stadiumStaff', amt: -matchServiceCost(s, combineIncome(s, tgt, c.price), 0), key: `combineSvc:${s.season}`, note: 'combine-service' });
  pushNews(e, { tone: tgt > c.prevSold ? 'pos' : 'neu', icon: 'ticket', key: 'news.combine', p: { n: tgt } }, s.season, s.round); return true;
}
export function setCombinePrice(s: Save, price: number) { const e = ensureEco(s); if (e.combine.booked) return false; const ref = combineRefPrice(S.leagueOf(s.leagueId).tier); e.combine.price = Math.round(Math.min(ref * 4, Math.max(ref * 0.3, price))); return true; }
export function renewalCampaign(s: Save): { ok: boolean; err?: string } {
  const e = ensureEco(s); if (e.combine.booked || e.combine.renewalUsed) return { ok: false, err: 'combine.done' }; const cost = Math.round(S.leagueOf(s.leagueId).tvIncome * 1.2); if (s.money < cost) return { ok: false, err: 'transfer.noMoney' };
  book(s, { cat: 'events', amt: -cost, key: `renew:${s.season}` }); e.combine.renewalUsed = true; return { ok: true };
}

// ------------------------------------------------------------------ işletmeler
export function buildBiz(s: Save, id: BizId): { ok: boolean; err?: string } {
  const e = ensureEco(s), b = bizOf(id), lg = S.leagueOf(s.leagueId), lvl = e.biz[id] || 0;
  if (!bizUnlocked(b, s.stadiumStage, s.managerLevel)) return { ok: false, err: 'biz.locked' }; if (lvl >= BIZ_MAX) return { ok: false, err: 'stadium.max' };
  if (e.jobs.some((j) => j.kind === 'build' && j.ref === id)) return { ok: false, err: 'biz.busy' };
  const cost = bizBuildCost(b, lvl, lg.tier); if (s.money < cost) return { ok: false, err: 'transfer.noMoney' };
  book(s, { cat: 'upgrades', amt: -cost, note: id }); e.jobs.push({ id: `b${e.nextLedger}${id}`, kind: 'build', ref: id, doneRound: s.round + Math.max(1, Math.ceil(b.days / 2)), label: id }); return { ok: true };
}
export function doMaintenance(s: Save): { ok: boolean; err?: string } {
  const e = ensureEco(s), lg = S.leagueOf(s.leagueId); if (e.jobs.some((j) => j.kind === 'maint')) return { ok: false, err: 'biz.busy' }; if (e.maint >= 97) return { ok: false, err: 'maint.good' };
  const cost = maintCost(s.stadiumStage, lg.tier); if (s.money < cost) return { ok: false, err: 'transfer.noMoney' };
  book(s, { cat: 'maint', amt: -cost }); e.jobs.push({ id: `m${e.nextLedger}`, kind: 'maint', ref: 'maint', doneRound: s.round + 2, label: 'maint' }); return { ok: true };
}

// ------------------------------------------------------------------ mağaza
export function orderStock(s: Save, id: ProdId, qty: number): { ok: boolean; err?: string } {
  const e = ensureEco(s), cost = Math.round(qty * prodUnitCost(prodOf(id))); if (qty <= 0) return { ok: false, err: 'common.error' }; if (s.money < cost) return { ok: false, err: 'transfer.noMoney' };
  const r = orderProduct(e, id, qty, s.round); if (!r.ok) return { ok: false, err: 'common.error' }; book(s, { cat: 'production', amt: -r.cost, note: id }); e.jobs.push({ id: `k${e.nextLedger}${id}`, kind: 'kit', ref: id, doneRound: s.round + 1, label: id }); return { ok: true };
}
export const hasStarPlayer = (s: Save) => s.players.some((p) => p.ovr >= 85);

// ------------------------------------------------------------------ sponsor
export function signSponsor(s: Save, offerId: string): { ok: boolean; err?: string } {
  const e = ensureEco(s); let off: Sponsor | undefined; for (const l of Object.values(e.sponsors.offers)) { const f = l.find((x) => x.id === offerId); if (f) off = f; }
  if (!off) return { ok: false, err: 'common.error' }; if (!sponsorEligible(e, off)) return { ok: false, err: 'spons.locked' };
  if (e.sponsors.active.some((a) => a.slot === off!.slot && a.seasonsLeft > 0)) return { ok: false, err: 'spons.slotTaken' };
  { const cf = kitConflict(e, off); if (cf) return { ok: false, err: cf === 'same_brand' ? 'spons.sameBrand' : 'spons.sameCat' }; }
  const c: Sponsor = { ...off, since: s.season, seasonsLeft: off.seasons, condDone: off.conds.map(() => false) }; e.sponsors.active.push(c);
  e.sponsors.offers[off.slot] = (e.sponsors.offers[off.slot] || []).filter((x) => x.id !== offerId);
  Goals.bump(s, 'sponsor'); book(s, { cat: 'sponsor', amt: off.signBonus, key: `signbonus:${off.id}` }); pushNews(e, { tone: 'pos', icon: 'handshake', key: 'news.sponsor', p: { brand: off.brand } }, s.season, s.round);
  return { ok: true };
}
export function adExtraOffer(s: Save): boolean { refreshOffers(s, true); return true; }

// ------------------------------------------------------------------ taraftar etkinlikleri
export function startFanEvent(s: Save, id: string, adHelp = false): { ok: boolean; err?: string } {
  const e = ensureEco(s), d = fanEventOf(id), lg = S.leagueOf(s.leagueId);
  if (d.stage && s.stadiumStage < d.stage) return { ok: false, err: 'biz.locked' }; if ((e.events.cd[id] || 0) > s.round) return { ok: false, err: 'event.cd' };
  if (e.jobs.some((j) => j.kind === 'event')) return { ok: false, err: 'biz.busy' };
  const cost = fanEventCost(d, lg.tvIncome, e, adHelp); if (s.money < cost) return { ok: false, err: 'transfer.noMoney' };
  book(s, { cat: 'events', amt: -cost, note: id }); e.events.cd[id] = s.round + d.cd; e.jobs.push({ id: `e${e.nextLedger}`, kind: 'event', ref: id, doneRound: s.round + d.rounds, label: id });
  if (d.ticketBoost) e.promoMatch = Math.max(e.promoMatch, 1); return { ok: true };
}

// ------------------------------------------------------------------ reklam ödülü (günlük sınır, saat geri alma korumalı)
export function adToday(s: Save, serverNow?: number) { return dayKey(ensureEco(s), Date.now(), serverNow); }
export function claimAd(s: Save, kind: string, serverNow?: number): { ok: boolean; err?: string } { if (adPaused('club')) return { ok: false, err: 'eco.adLimit' } as any;
  const e = ensureEco(s), today = adToday(s, serverNow); if (!adUse(e, kind, today)) return { ok: false, err: 'store.adLimit' };
  switch (kind) {
    case 'speedup': for (const j of e.jobs) if (j.kind === 'build' || j.kind === 'maint') j.doneRound = Math.max(s.round, j.doneRound - 1); break;
    case 'eventHelp': for (const j of e.jobs) if (j.kind === 'event') j.doneRound = Math.max(s.round, j.doneRound - 1); break;
    case 'sponsorOffer': refreshOffers(s, true); break;
    case 'kitSpeed': for (const p of e.shop.prod) p.doneRound = Math.max(s.round, p.doneRound - 1); for (const j of e.jobs) if (j.kind === 'kit') j.doneRound = Math.max(s.round, j.doneRound - 1); break;
    case 'shopPromo': e.shop.hypeLeft = 2; break;
    case 'promoMatch': e.promoMatch = Math.max(e.promoMatch, 1); break;
  }
  return { ok: true };
}
export const adRemain = (s: Save, kind: string, serverNow?: number) => adLeft(ensureEco(s), kind, adToday(s, serverNow));

// ------------------------------------------------------------------ maç sonu ekonomi turu
export interface RoundEco { net: number; att: number; ticketRev: number }
function transferTone(s: Save, p: { ovr: number }) { const top = [...s.players].sort((a, b) => b.ovr - a.ovr).slice(0, 8); return p.ovr >= (top[top.length - 1]?.ovr ?? 0); }
export function onBuyPlayer(s: Save, p: { id: string; ovr: number }, price: number) {
  const e = ensureEco(s); note(s, { cat: 'transfers', amt: -price }); starHype(e, p, s.round, false); pushNews(e, { tone: 'pos', icon: 'swap', key: 'news.transferIn', p: { name: (p as any).name || '', fee: price }, cat: 'transfer', go: 'transfer', ev: `tr:in:${s.season}:${s.round}:${p.id}` }, s.season, s.round, true); // 30/64: salt gösterim
  if (p.ovr >= 60 && transferTone(s, p)) { e.trust.transfer = Math.min(100, e.trust.transfer + 6); applySat(e, 'transferGood', s.round, p.ovr >= 80 ? 1.4 : 0.8); pushNews(e, { tone: 'pos', icon: 'swap', key: p.ovr >= 80 ? 'news.starSigned' : 'news.signed', p: { ovr: p.ovr } }, s.season, s.round, false); }
}
export function onSellPlayer(s: Save, p: { id: string; ovr: number; age: number }, net: number, tax = 0) {
  const e = ensureEco(s); note(s, { cat: 'sales', amt: net, note: 'sale' }); if (tax > 0) { const c = ((e as any).comm ||= {}) as Record<number, number>; c[ledgerSeason(s, e)] = (c[ledgerSeason(s, e)] || 0) + tax; } starHype(e, p, s.round, true); pushNews(e, { tone: 'neu', icon: 'swap', key: 'news.transferOut', p: { name: (p as any).name || '', fee: net }, cat: 'transfer', go: 'transfer', ev: `tr:out:${s.season}:${s.round}:${p.id}` }, s.season, s.round, true);
  if (p.ovr >= 75 && s.players.filter((x) => x.ovr > p.ovr).length < 4) { e.trust.transfer = Math.max(0, e.trust.transfer - 8); applySat(e, 'sellStar', s.round, 1); pushNews(e, { tone: 'neg', icon: 'swap', key: 'news.starSold' }, s.season, s.round, false); }
}
export function onExtend(s: Save, p: { ovr: number }) { const e = ensureEco(s); if (transferTone(s, p)) applySat(e, 'extend', s.round); }
export function onStadiumUp(s: Save) { const e = ensureEco(s); applySat(e, 'stadiumUp', s.round); e.repParts.stadium = Math.min(100, (e.repParts.stadium || 0) + 4); refreshOffers(s, false); pushNews(e, { tone: 'pos', icon: 'stadium', key: 'news.stadiumUp' }, s.season, s.round); }

export function settleRound(s: Save, f: { id: string; home: string; away: string }, o: { gf: number; ga: number; won: boolean; drew: boolean; goalsAgainstOpp?: number }): RoundEco {
  const e = ensureEco(s), cfg = clubCfg(), lg = S.leagueOf(s.leagueId), myHome = f.home === S.MY_ID, oppId = myHome ? f.away : f.home, start = s.money;
  const R = s.round; let ticketRev = 0, att = 0;
  // 1) iç saha: biletler, işletmeler, maç organizasyonu
  if (myHome) {
    const rec = (e.tickets[f.id] ||= newSale()); if (!rec.closed) closeSales(e, rec, saleCtx(s, f)); att = rec.att; s.lastAttendance = att;
    if (!rec.settled) {
      rec.settled = true; ticketRev = ticketIncome(s, rec.rev, att); book(s, { cat: 'tickets', amt: ticketRev, key: `tix:${f.id}`, note: String(att) }); book(s, { cat: 'stadiumStaff', amt: -matchServiceCost(s, ticketRev, rec.svc), key: `tixsvc:${f.id}` });
      { const st: any = (s as any).stt; if (st && !(e as any).tierEco?.[f.id]) { const te = tierMatchEconomy(st.level, att, e.sat, TC.cfg); ((e as any).tierEco ||= {})[f.id] = 1; if (te.income) book(s, { cat: 'stadiumStaff', amt: te.income, key: `tier:in:${f.id}`, note: 'stadium-tier' }); if (te.upkeep) book(s, { cat: 'upgrades', amt: -te.upkeep, key: `tier:up:${f.id}`, note: 'stadium-tier-upkeep' }); } }
      const vipSold = (rec.sold.vip || 0) + (rec.sold.box || 0);
      for (const b of BIZ) { if (b.weekly) continue; const r = bizMatchDay(e, b, { att, sat: e.sat, tier: lg.tier, fans: e.fans, vipSold, rep: e.rep }); if (!r.lvl) continue;
        book(s, { cat: bizCat(b.id), amt: r.gross, key: `biz:${b.id}:${f.id}` }); book(s, { cat: 'biz', amt: -(r.staff + r.maint), key: `bizc:${b.id}:${f.id}` }); }
      e.maint = Math.max(0, e.maint - (1.2 + Math.min(8, s.stadiumStage) * 0.35) * (1 + att / Math.max(1, rec.cap) * 0.5) * sfx(s).decayMul);
      { const rng = SH.createRng(`inc:${f.id}`); const imp = importance(s, f.home === S.MY_ID ? f.away : f.home); const chance = Math.min(0.5, 0.08 * imp) * (1 - sfx(s).safety); if (rng.next() < chance) { const fine = Math.round(ticketRev * 0.05); book(s, { cat: 'maint', amt: -fine, key: `inc:${f.id}`, note: 'incident' }); pushNews(e, { tone: 'neg', icon: 'warn', key: 'news.crisis', p: { stage: 1 } }, s.season, R, false); } }
    }
  }
  if (e.promoMatch > 0 && myHome) e.promoMatch--;
  // 2) her tur: yayın, sponsor, mağaza, haftalık işletmeler, giderler
  book(s, { cat: 'tv', amt: Math.round(lg.tvIncome * sfx(s).broadcastMul * appealMul(s)), key: `tv:${s.season}:${R}` });
  { const up = SH.sysUpkeep((s as any).stad?.model || 'neighborhood', (s as any).stad?.sys || {}); if (up > 0) book(s, { cat: 'maint', amt: -up, key: `sysup:${s.season}:${R}`, note: 'systems' }); }
  for (const sp of e.sponsors.active) if (sp.seasonsLeft > 0) book(s, { cat: 'sponsor', amt: Math.round(sponsorPayment(sp) * appealMul(s)), key: `sp:${sp.id}:${s.season}:${R}`, note: sp.brand });
  const shopKey = `shopwk:${s.season}:${R}`; if (!e.keys[shopKey]) { e.keys[shopKey] = 1; // tur başına mağaza hesabı TEK kez (tekrar kapatmada hypeLeft/stok yeniden tüketilmez)
    const shop = shopWeek(e, { sat: e.sat, tier: lg.tier, rep: e.rep, mgr: s.managerLevel, hasStar: hasStarPlayer(s), round: R, promo: e.shop.hypeLeft > 0 }); if (e.shop.hypeLeft > 0) e.shop.hypeLeft--;
    book(s, { cat: 'jerseys', amt: shop.kits, key: `kits:${s.season}:${R}` }); book(s, { cat: 'merch', amt: shop.goods, key: `goods:${s.season}:${R}` }); }
  for (const b of BIZ) if (b.weekly) { const r = bizWeekly(e, b, { fans: e.fans, sat: e.sat, tier: lg.tier, rep: e.rep }); if (r.lvl) { book(s, { cat: bizCat(b.id), amt: r.gross, key: `bizw:${b.id}:${s.season}:${R}` }); book(s, { cat: 'biz', amt: -(r.staff + r.maint), key: `bizwc:${b.id}:${s.season}:${R}` }); } }
  const wages = wageBill(s), staff = Math.round(S.crewWages(s) * cfg.costMult.staff * (e.austerity ? 0.85 : 1));
  /* V4.3.106: oyuncu maaşı HAFTALIK düşülmez; ödeme yalnız sözleşme yenilemede (imza primi, contracts.offer). `wages` değeri kredi limiti/kriz hesabı için kalır. */ void wages; if (staff) book(s, { cat: 'staff', amt: -staff, key: `staff:${s.season}:${R}` });
  book(s, { cat: 'maint', amt: -operatingCost(s, myHome), key: `logistics:${s.season}:${R}`, note: 'match-logistics' });
  const run = stadiumRunCosts(e, s.stadiumStage, lg.tier, myHome); book(s, { cat: 'maint', amt: -run.total, key: `run:${s.season}:${R}` });
  if (e.debt) { const pay = Math.min(e.debt.per, e.debt.left); book(s, { cat: 'loans', amt: -pay, key: `debt:${s.season}:${R}` }); e.debt.left -= pay; if (e.debt.left <= 0) e.debt = null; }
  Bank.collect(s); // 55/64: banka taksitleri (anahtarlı tek düşüm)
  if (e.optimized > 0) e.optimized--;
  // 3) işler (inşaat/bakım/etkinlik) tamamlanır
  for (const j of jobsDone(e, R + 1)) {
    if (j.kind === 'build') { e.biz[j.ref as BizId] = (e.biz[j.ref as BizId] || 0) + 1; pushNews(e, { tone: 'pos', icon: 'building', key: 'news.bizDone', p: { biz: j.ref } }, s.season, R, false); }
    else if (j.kind === 'maint') { e.maint = 100; pushNews(e, { tone: 'pos', icon: 'wrench', key: 'news.maintDone' }, s.season, R, false); }
    else if (j.kind === 'event') { const d = fanEventOf(j.ref); raiseSat(e, d.sat); if (d.fans) fansBump(e, d.fans, lg.tier); e.trust.loyalty = Math.min(100, e.trust.loyalty + d.sat); pushNews(e, { tone: 'pos', icon: 'friends', key: 'news.event', p: { ev: j.ref } }, s.season, R, false); }
  }
  // 4) memnuniyet ve taraftar olayları
  const res: 'W' | 'D' | 'L' = o.won ? 'W' : o.drew ? 'D' : 'L', oppP = oppPower(s, oppId), myP = S.setupPower(S.mySetup(s)).effective, derby = isDerby(s, oppId);
  const last = s.history.filter((x) => x.season === s.season).slice(0, 4).map((x) => (x.gf > x.ga ? 'W' : x.gf === x.ga ? 'D' : 'L')), seq = [res, ...last];
  if (res === 'W') { applySat(e, 'win', R); if (derby) applySat(e, 'derbyWin', R); if (oppP > myP * 1.05) applySat(e, 'winStrong', R); if (seq.slice(0, 3).every((x) => x === 'W') && seq.length >= 3) applySat(e, 'winStreak', R); e.trust.coach = Math.min(100, e.trust.coach + 2); }
  else if (res === 'D') applySat(e, 'draw', R);
  else { applySat(e, 'loss', R); if (derby) applySat(e, 'derbyLoss', R); if (oppP < myP * 0.9) applySat(e, 'lossWeak', R); if (seq.slice(0, 3).every((x) => x === 'L') && seq.length >= 3) applySat(e, 'lossStreak', R); e.trust.coach = Math.max(0, e.trust.coach - 2.5); }
  { // 24/64: bir maç = TEK fanDelta (anahtar: fikstür); gerçek sonuç, rakip gücü ve seri; prestij=itibar; sadakat kayıp direncini belirler
    const key = `m:${f.id}`; e.fanSeen ||= []; if (!e.fanSeen.includes(key)) {
      const all = s.history.map((x) => (x.gf > x.ga ? 'W' : x.gf === x.ga ? 'D' : 'L') as 'W' | 'D' | 'L'); const seq2 = [res, ...all]; const loyal = Math.round((SH.loyalFans(e) / Math.max(1, e.fans)) * 100);
      const r = SH.matchFanDelta({ fans: e.fans, prestige: e.rep, satisfaction: e.sat, loyalty: loyal }, { res, oppStrength: oppP, ownStrength: myP, winStreak: SH.streakOf(seq2, 'W'), lossStreak: SH.streakOf(seq2, 'L') });
      e.fans = Math.max(100, SH.applyFans(e.fans, r.delta)); e.hist.push(e.fans); if (e.hist.length > 40) e.hist.shift(); e.fanSeen.push(key); if (e.fanSeen.length > 400) e.fanSeen.shift();
      (e.fanLog ||= []).push({ season: s.season, round: R, d: r.delta, fans: e.fans, ev: r.events }); if (e.fanLog.length > 120) e.fanLog.shift();
    }
  }
  const priceRatio = (() => { const rec = e.tickets[f.id]; if (!rec) return 1; let n = 0, acc = 0; for (const c of CATS) { const k = rec.sold[c.id] || 0, pr = rec.prices[c.id]; if (k && pr) { n += k; acc += k * (pr / catRef(c, lg.tier)); } } return n ? acc / n : 1; })();
  if (myHome) { if (priceRatio > 1.4) { applySat(e, 'highTickets', R, Math.min(2, priceRatio - 1)); e.trust.ticket = Math.max(0, e.trust.ticket - 5); } else if (priceRatio < 0.85) { applySat(e, 'cheapTickets', R); e.trust.ticket = Math.min(100, e.trust.ticket + 2); } else e.trust.ticket += (60 - e.trust.ticket) * 0.1; }
  if (e.maint < 45) { applySat(e, 'noMaint', R); e.trust.service = Math.max(0, e.trust.service - 3); } else e.trust.service += ((40 + e.maint * 0.5 + Object.keys(e.biz).length * 3) - e.trust.service) * 0.1;
  if (s.money < 0) { applySat(e, 'unpaid', R); e.trust.board = Math.max(0, e.trust.board - 4); } else e.trust.board += (62 - e.trust.board) * 0.05;
  // ortalamaya dönüş: kalıcı şartlar memnuniyeti yavaşça hedefe çeker (örn. kötü yönetim farm edilemez/iyi kalıcı kalmaz)
  const perf = formIndex(s), target = 0.34 * perf + 0.22 * e.trust.ticket + 0.2 * e.trust.service + 0.12 * e.trust.board + 0.12 * e.trust.coach;
  e.sat = Math.max(0, Math.min(100, e.sat + (target - e.sat) * cfg.meanRevert));
  e.trust.loyalty += (e.sat - e.trust.loyalty) * 0.03;
  if (e.sat < cfg.boycottBelow && myHome) pushNews(e, { tone: 'neg', icon: 'megaphone', key: 'news.boycott' }, s.season, R);
  // 5) itibar
  const rank = S.myRank(s), lgTeams = lg.teams, ratio = 1 - (rank - 1) / Math.max(1, lgTeams - 1);
  const young = s.players.filter((p) => p.age <= 22 && p.ovr >= 55).length, reds = s.players.reduce((a, p) => a + p.stats.red, 0), apps = Math.max(1, s.stats.played);
  repUpdate(e, { success: ratio * 100 * (0.7 + 0.1 * (4 - lg.tier) / 3) + s.titles * 3, finance: Math.max(0, Math.min(100, 50 + (Bank.netMoney(s) - ((e.seasonStart as any).net ?? e.seasonStart.money)) / 2000)), stadium: Math.min(8, s.stadiumStage) * 10 + e.maint * 0.3 + Object.keys(e.biz).length * 3,
    staff: Object.values(s.staff).reduce((a, b) => a + b, 0) * 7, intl: Math.min(100, e.intl / Math.max(1, e.fans) * 300 + e.rep * 0.4), transfer: e.trust.transfer, dev: 30 + young * 8, discipline: Math.max(0, 100 - (reds / apps) * 120) }, lg.tier, cfg);
  // 6) haberler ve kriz
  const prevCrisis = (e.crisis || 0), cs = crisisStage({ money: s.money, weeklyCost: roundCost(s), sat: e.sat, debt: !!e.debt }); e.crisis = cs;
  if (cs >= 3 && cs > prevCrisis) pushNews(e, { tone: 'neg', icon: 'warn', key: 'news.crisis', p: { stage: cs } }, s.season, R);
  if (e.sat >= 80 && prevSatTone(e, 'happy')) pushNews(e, { tone: 'pos', icon: 'heartFill', key: 'news.fansHappy' }, s.season, R);
  if (o.won && seq.length >= 3 && seq.slice(0, 3).every((x) => x === 'W')) pushNews(e, { tone: 'pos', icon: 'trend', key: 'news.winStreak' }, s.season, R);
  if (!o.won && !o.drew && seq.length >= 3 && seq.slice(0, 3).every((x) => x === 'L')) pushNews(e, { tone: 'neg', icon: 'trend', key: 'news.lossStreak' }, s.season, R);
  if (myHome && att / Math.max(1, e.tickets[f.id]?.cap || 1) < 0.4 && e.sat < 50) pushNews(e, { tone: 'neg', icon: 'stadium', key: 'news.emptyStands' }, s.season, R);
  if (myHome && att >= (e.tickets[f.id]?.cap || 1) * 0.98) pushNews(e, { tone: 'pos', icon: 'stadium', key: 'news.sellout' }, s.season, R);
  if (e.shop.hype > 1.15) pushNews(e, { tone: 'pos', icon: 'shirt', key: 'news.shirts' }, s.season, R);
  if (e.fans > 0) e.hist = e.hist.slice(-40);
  s.fans = e.fans; ensureSales(s);
  return { net: s.money - start, att, ticketRev };
}
const toneState: Record<string, string> = {};
function prevSatTone(e: Eco, id: string) { const k = `tone:${id}`; const had = e.notifSeen[k]; e.notifSeen[k] = 1; return !had; }

// ------------------------------------------------------------------ sezon sonu
export function seasonFacts(s: Save, rank: number, promoted: boolean): SeasonFacts {
  const e = ensureEco(s), hs = s.history.filter((x) => x.season === s.season), home = Object.values(e.tickets).filter((r) => r.settled && r.cap);
  return { rank, promoted, wins: hs.filter((x) => x.gf > x.ga).length, goals: hs.reduce((a, x) => a + x.gf, 0), occupancy: home.length ? (home.reduce((a, r) => a + r.att / r.cap, 0) / home.length) * 100 : 0, fans: e.fans, rep: e.rep };
}
export function onSeasonEnd(s: Save, o: { rank: number; champion: boolean; promoted: boolean; relegated: boolean }) {
  const e = ensureEco(s), lg = S.leagueOf(s.leagueId), facts = seasonFacts(s, o.rank, o.promoted);
  for (const m of S.expireCrew(s)) pushNews(e, { tone: 'neu', icon: 'staff', key: 'news.staffLeft', p: { name: m.name || m.role, role: m.role } }, s.season, s.round, false); // 26/64: sözleşmesi biten personel ayrılır
  for (const sp of e.sponsors.active) {
    if (sp.seasonsLeft <= 0) continue;
    sp.conds.forEach((c, i) => { const key = `cond:${sp.id}:${s.season}:${i}`; if (condMet(c, facts)) { if (book(s, { cat: 'sponsor', amt: c.bonus, key, note: sp.brand })) pushNews(e, { tone: 'pos', icon: 'handshake', key: 'news.sponsorBonus', p: { brand: sp.brand } }, s.season, s.round, false); } else sp.penaltyMult = Math.max(0.7, sp.penaltyMult - sp.penalty); });
    sp.seasonsLeft--;
  }
  e.sponsors.active = e.sponsors.active.filter((x) => x.seasonsLeft > 0);
  if (o.champion) { applySat(e, 'title', s.round); fanSeason(s, 'leagueCup', `title:${s.season}`); e.shop.champRounds = 6; e.repParts.success = Math.min(100, e.repParts.success + 10); pushNews(e, { tone: 'pos', icon: 'trophy', key: 'news.champion' }, s.season, s.round, false); }
  if (o.promoted) { applySat(e, 'promotion', s.round); fanSeason(s, 'promotion', `promo:${s.season}`); pushNews(e, { tone: 'pos', icon: 'trend', key: 'news.promoted' }, s.season, s.round, false); }
  if (o.relegated) { applySat(e, 'relegation', s.round); fanSeason(s, 'relegation', `rel:${s.season}`); pushNews(e, { tone: 'neg', icon: 'trend', key: 'news.relegated' }, s.season, s.round, false); }
  // bekleyen SkorX tahminleri geçersiz sayılır (hak iade edilmez; günlük hak zaten sezon sonrası yenilenir)
  for (const p of e.skx.preds) if (p.status === 'pending' && p.season === s.season) p.status = 'void';
  e.skx.seasonTp = 0;
}
export function onSeasonStart(s: Save) {
  const e = ensureEco(s), prev = e.combine.sold; e.combine = { season: s.season, sold: 0, price: combineRefPrice(S.leagueOf(s.leagueId).tier), prevSold: prev, booked: false, renewalUsed: false };
  e.seasonStart = { money: s.money, fans: e.fans, rep: e.rep, net: Bank.netMoney(s) } as typeof e.seasonStart; e.tickets = {}; refreshOffers(s, false); e.maint = Math.max(e.maint, 50);
  pushNews(e, { tone: 'neu', icon: 'ticket', key: 'news.combineOpen' }, s.season, 1);
  ensureSales(s);
}

// ------------------------------------------------------------------ kriz çözümleri
export const crisisOf = (s: Save) => (ensureEco(s).crisis || 0);
export function toggleAusterity(s: Save) { const e = ensureEco(s); e.austerity = !e.austerity; if (e.austerity) applySat(e, 'unmet', s.round, 0.4); return e.austerity; }
export function optimizeStadium(s: Save) { const e = ensureEco(s); if (e.optimized > 0) return false; e.optimized = 6; e.trust.service = Math.max(0, e.trust.service - 4); return true; }
export function bailout(s: Save): { ok: boolean; err?: string } {
  const e = ensureEco(s); if (e.bailoutSeason === s.season || e.debt) return { ok: false, err: 'crisis.used' }; if (crisisOf(s) < 3) return { ok: false, err: 'crisis.notNeeded' };
  const amt = Math.round(roundCost(s) * 3); e.bailoutSeason = s.season; e.debt = { left: Math.round(amt * 1.1), per: Math.max(1, Math.round((amt * 1.1) / 10)) };
  book(s, { cat: 'loans', amt, key: `bail:${s.season}`, note: 'bailout' }); applySat(e, 'unmet', s.round, 0.5); return { ok: true };
}

// ------------------------------------------------------------------ SkorX (yerel demo; çevrimiçi modda sunucu otoriterdir)
export interface SkxMatch { id: string; home: string; away: string; hn: string; an: string; round: number; hp: number; ap: number; hForm: string; aForm: string; comp: string; compName: string; day: number; gender: string; country: string }
const CUP_NAMES: Record<string, string> = { national: 'Ulusal Kupa', champions: 'Şampiyonlar Arenası', europe: 'Avrupa Kupası', continents: 'Kıtalar Kupası', world: 'Dünya Kupası' };
/** 37/64: gerçek fikstür = benim liğimin diğer maçları (ilk 4 tur) + kupaların botlar arası maçları (2 hafta). Kendi takımımın maçı yoktur; günü gelen kupa maçı kilitlidir. */
export function skxMatches(s: Save): SkxMatch[] {
  const today = (s as any).cal?.day ?? 0; const mk = (id: string, home: string, away: string, round: number, comp: string, compName: string, day: number): SkxMatch => { const hd = S.clubDef(s, home); return { id, home, away, hn: hd.name, an: S.clubDef(s, away).name, round, hp: Math.round(oppPower(s, home)), ap: Math.round(oppPower(s, away)), hForm: formStr(s, home), aForm: formStr(s, away), comp, compName, day, gender: hd.gender, country: hd.country }; };
  const lg = s.fixtures.filter((f) => !f.played && f.round >= s.round && f.home !== S.MY_ID && f.away !== S.MY_ID && f.round <= s.round + 3).map((f) => mk(f.id, f.home, f.away, f.round, 'league', S.leagueOf(s.leagueId).id, 6 + (f.round - 1) * 7));
  const cups: SkxMatch[] = []; for (const ed of ((s as any).cups?.eds || []) as SH.CupEdition[]) for (const f of ed.fixtures) if (!f.played && f.day > today && f.day <= today + 14 && f.home !== S.MY_ID && f.away !== S.MY_ID) cups.push(mk(f.id, f.home, f.away, f.round, ed.cup, CUP_NAMES[ed.cup] || ed.cup, f.day));
  return [...lg, ...cups].sort((a, b) => a.day - b.day || a.id.localeCompare(b.id));
}
function formStr(s: Save, id: string) { const g = s.fixtures.filter((f) => f.played && (f.home === id || f.away === id)).slice(-5).map((f) => { const h = f.home === id, a = h ? f.hg! : f.ag!, b = h ? f.ag! : f.hg!; return a > b ? 'W' : a === b ? 'D' : 'L'; }); return g.join(''); }
export function skxDay(s: Save, serverNow?: number) { return adToday(s, serverNow); }
export function skxLeft(s: Save, serverNow?: number) { const e = ensureEco(s), cfg = clubCfg().skorx, d = skxDay(s, serverNow); return e.skx.day === d ? Math.max(0, cfg.daily - e.skx.used) : cfg.daily; }
export function skxPredict(s: Save, matchId: string, type: string, pick: string, label: string, serverNow?: number): { ok: boolean; err?: string } {
  const e = ensureEco(s), cfg = clubCfg().skorx; if (!cfg.enabled) return { ok: false, err: 'skx.off' };
  const m = skxMatches(s).find((x) => x.id === matchId); if (!m) return { ok: false, err: 'skx.closed' };
  if (!cfg.types[type] || !(PRED_TYPES as readonly string[]).includes(type) || !validPick(type, pick)) return { ok: false, err: 'common.error' };
  const d = skxDay(s, serverNow); if (e.skx.day !== d) { e.skx.day = d; e.skx.used = 0; }
  if (e.skx.used >= cfg.daily) return { ok: false, err: 'skx.noRights' };
  const mine = e.skx.preds.filter((p) => p.match === matchId && p.season === s.season && p.status === 'pending');
  if (mine.some((p) => p.type === type)) return { ok: false, err: 'skx.dup' }; if (mine.length >= cfg.maxPerMatch) return { ok: false, err: 'skx.maxMatch' };
  e.skx.preds.unshift({ id: e.skx.nextId++, match: matchId, type, pick, label, at: Date.now(), status: 'pending', tp: 0, home: m.hn, away: m.an, round: m.round, season: s.season, bot: true }); e.skx.used++; if (e.skx.preds.length > 300) e.skx.preds.length = 300;
  return { ok: true };
}
/** Maç tamamlandığında (motorun gerçek sonucundan) tahminler bir kez değerlendirilir. */
export function skxSettle(s: Save, matchId: string, sum: MatchSummary, squadNames: Record<string, string> = {}) {
  const e = ensureEco(s), cfg = clubCfg().skorx; settleCoupons(s, matchId, sum);
  for (const p of e.skx.preds) {
    if (p.match !== matchId || p.status !== 'pending') continue;
    const j = judge(p.type, p.pick, sum); p.status = j.correct ? 'correct' : 'wrong'; p.actual = j.actual; e.skx.settled++;
    if (j.correct) { p.tp = cfg.points[p.type] || 0; e.skx.tp += p.tp; e.skx.seasonTp += p.tp; e.skx.weekTp += p.tp; e.skx.correct++; e.skx.streak++; e.skx.best = Math.max(e.skx.best, e.skx.streak); } else e.skx.streak = 0;
  }
}
// ---- SkorX ücretsiz tahmin kuponu: para/jeton/katsayı yok; yalnızca olasılık bilgisi ve sabit TP ----
export const COUPON_MAX_LEGS = 6;
/** Takım gücünden simülasyon olasılığı (%). Katsayı değil, yalnızca bilgi ve zorluk göstergesidir. */
export function winProbs(hp: number, ap: number): Record<'1' | 'X' | '2', number> {
  const d = hp - ap + 2, pD = 0.27 - Math.min(0.1, Math.abs(d) * 0.006), pH = (1 - pD) / (1 + Math.exp(-d / 6));
  const h = Math.round(pH * 100), x = Math.round(pD * 100); return { '1': h, X: x, '2': 100 - h - x };
}
export const difficulty = (pct: number): 'easy' | 'mid' | 'hard' => (pct >= 50 ? 'easy' : pct >= 30 ? 'mid' : 'hard');
/** 22: ücretsiz tahmin bütçesi (satın alınamaz/aktarılamaz/para değildir) ve zorluk katsayısı. Başarı skoru = bütçe × katsayı; yalnız rozet/istatistik. */
export const SKX_SCORE_CAP = 100_000_000; /* ücretsiz sanal puan tavanı; gerçek ekonomiye bağlı değil */
export const SKX_BUDGET_DAILY = 1000, SKX_BUDGET_QUICK = [50, 100, 250, 500], SKX_BUDGET_MIN = 10, SKX_BUDGET_MAX = 500;
export function skxBudgetLeft(s: Save, serverNow?: number): number { const k = ensureEco(s).skx as any; const d = skxDay(s, serverNow); return k.bday === d ? Math.max(0, SKX_BUDGET_DAILY - (k.bused || 0)) : SKX_BUDGET_DAILY; }
export const legCoef = (prob: number) => Math.round((100 / Math.max(1, prob)) * 100) / 100;
export const couponCoef = (probs: number[]) => Math.min(1000, Math.round(probs.reduce((t, p) => t * legCoef(p), 1) * 100) / 100);
export function placeCoupon(s: Save, picks: { match: string; pick: '1' | 'X' | '2' }[], budget = 100): { ok: boolean; err?: string } {
  const k = ensureEco(s).skx; if (!Number.isInteger(budget) || budget < SKX_BUDGET_MIN || budget > SKX_BUDGET_MAX) return { ok: false, err: 'cpn.budget' }; if (budget > skxBudgetLeft(s)) return { ok: false, err: 'cpn.noBudget' };
  if (!clubCfg().skorx.enabled) return { ok: false, err: 'skx.off' };
  if (!picks.length || picks.length > COUPON_MAX_LEGS || new Set(picks.map((p) => p.match)).size !== picks.length) return { ok: false, err: 'cpn.legs' };
  if (skxLeft(s) < picks.length) return { ok: false, err: 'skx.noRights' };
  const ms = skxMatches(s), legs: CouponLeg[] = []; const probs: number[] = [];
  for (const p of picks) {
    const m = ms.find((x) => x.id === p.match); if (!m || !['1', 'X', '2'].includes(p.pick)) return { ok: false, err: 'skx.closed' };
    if (k.preds.some((q) => q.match === m.id && q.type === 'result' && q.status === 'pending')) return { ok: false, err: 'skx.dup' };
    { const pr = winProbs(m.hp, m.ap)[p.pick]; legs.push({ match: m.id, home: m.hn, away: m.an, pick: p.pick, status: 'pending', coef: legCoef(pr) } as any); probs.push(pr); }
  }
  for (const l of legs) { const r = skxPredict(s, l.match, 'result', l.pick, l.pick); if (!r.ok) return r; } // hakları tüketir, motor doğrulaması aynı
  { const d = skxDay(s), kk = k as any; if (kk.bday !== d) { kk.bday = d; kk.bused = 0; } kk.bused += budget; }
  (k.coupons ||= []).unshift({ id: k.nextId++, at: Date.now(), legs, status: 'pending', correct: 0, season: s.season, budget, bday: skxDay(s), coef: couponCoef(probs) } as any); if (k.coupons.length > 100) k.coupons.length = 100; return { ok: true };
}
function settleCoupons(s: Save, matchId: string, sum: MatchSummary | null) {
  const k = ensureEco(s).skx;
  for (const c of k.coupons || []) {
    if (c.status !== 'pending') continue;
    for (const l of c.legs) if (l.match === matchId && l.status === 'pending') { l.status = sum ? (judge('result', l.pick, sum).correct ? 'correct' : 'wrong') : 'void'; if (sum) l.score = `${sum.score[0]}-${sum.score[1]}`; }
    c.correct = c.legs.filter((l) => l.status === 'correct').length;
    if (c.legs.every((l) => l.status !== 'pending')) { c.status = c.legs.every((l) => l.status === 'void') ? 'void' : c.legs.some((l) => l.status === 'wrong') ? 'fail' : 'success'; const cc = c as any;
      /* V3/18: iptal edilen ayak 1,00 sayılır (katsayıdan çıkar); yalnız geçerli ayakların kilitli katsayıları çarpılır. Tümü iptal → ayrılan miktar bir kez iade. */
      if (c.status === 'success' && cc.budget && !cc.score) { const lc = c.legs.every((l: any) => typeof l.coef === 'number') ? Math.min(1000, Math.round(c.legs.filter((l) => l.status !== 'void').reduce((t: number, l: any) => t * l.coef, 1) * 100) / 100) : (cc.coef || 1); cc.coef = lc; cc.score = Math.round(cc.budget * lc); (k as any).score = Math.min(SKX_SCORE_CAP, ((k as any).score || 0) + cc.score); }
      if (c.status === 'void' && cc.budget && !cc.refunded) { cc.refunded = true; const kk = k as any; if (kk.bday === cc.bday) kk.bused = Math.max(0, (kk.bused || 0) - cc.budget); } }
  }
}
/** Eski sürümdeki bahis jetonlu kuponları şeffaf biçimde ücretsiz kupona çevirir; jeton bakiyesi kaldırılır. */
export function migrateBetCoupons(e: Eco): boolean {
  const k = e.skx as any; if (k.migrated) return false; let ch = false;
  if ('wallet' in k || 'walletDay' in k) { delete k.wallet; delete k.walletDay; ch = true; }
  if (Array.isArray(k.coupons)) for (const c of k.coupons) if ('stake' in c) {
    c.legs = c.legs.map((l: any) => ({ match: l.match, home: l.home, away: l.away, pick: l.pick, status: l.status === 'won' ? 'correct' : l.status === 'lost' ? 'wrong' : l.status }));
    c.correct = c.legs.filter((l: any) => l.status === 'correct').length; c.status = c.status === 'won' ? 'success' : c.status === 'lost' ? 'fail' : c.status; delete c.stake; delete c.payout; ch = true;
  }
  if (ch) pushNews(e, { key: 'news.skxMigrated', icon: 'skx', tone: 'neu', p: {} }, 0, 0, false);
  k.migrated = true; return ch;
}
export function skxVoidMatch(s: Save, matchId: string) { settleCoupons(s, matchId, null); const e = ensureEco(s); for (const p of e.skx.preds) if (p.match === matchId && p.status === 'pending') p.status = 'void'; e.skx.used = Math.max(0, e.skx.used - 0); }
export function skxBuy(s: Save, id: string, cost: number): { ok: boolean; err?: string } {
  const e = ensureEco(s); if (e.skx.owned.includes(id)) return { ok: false, err: 'skx.owned' }; if (e.skx.tp < cost) return { ok: false, err: 'skx.noTp' };
  e.skx.tp -= cost; e.skx.owned.push(id); return { ok: true }; // TP yalnızca görsel ödül içindir; kulüp parası/güç etkilemez
}
export function skxEquip(s: Save, kind: string, id: string) { const e = ensureEco(s); if (e.skx.owned.includes(id)) e.skx.equipped[kind] = id; }
export { skxLevel, summarize };

// ------------------------------------------------------------------ bildirimler
export const NOTIF_TYPES = ['sat', 'tickets', 'sponsor', 'shop', 'stadium', 'rep', 'skorx', 'crisis'] as const;
export function clubNotifs(s: Save): { icon: string; key: string; p?: Record<string, string | number>; go?: string; type: string }[] {
  const e = ensureEco(s), out: { icon: string; key: string; p?: Record<string, string | number>; go?: string; type: string }[] = [];
  const on = (t: string) => !e.notifOff[t];
  if (e.sat < 40 && on('sat')) out.push({ icon: 'warn', key: e.sat < clubCfg().boycottBelow ? 'notif.boycott' : 'notif.satLow', go: 'fans', type: 'sat' });
  const nh = nextHome(s); const rec = nh && e.tickets[nh.id];
  if (rec && !rec.closed && on('tickets')) { const cap = rec.cap || 1; if (soldTotal(rec) + (e.combine.booked ? e.combine.sold : 0) >= cap * 0.9) out.push({ icon: 'ticket', key: 'notif.almostSold', go: 'tickets', type: 'tickets' }); }
  if (!e.combine.booked && s.round <= 3 && on('tickets')) out.push({ icon: 'ticket', key: 'notif.combine', go: 'tickets', type: 'tickets' });
  if (e.sponsors.active.some((x) => x.seasonsLeft === 1) && on('sponsor')) out.push({ icon: 'handshake', key: 'notif.sponsorEnding', go: 'sponsors', type: 'sponsor' });
  if (Object.values(e.sponsors.offers).some((l) => l.length) && on('sponsor') && e.sponsors.active.length < 5) out.push({ icon: 'handshake', key: 'notif.sponsorOffer', go: 'sponsors', type: 'sponsor' });
  if (e.maint < 55 && on('stadium')) out.push({ icon: 'wrench', key: 'notif.maint', go: 'bizs', type: 'stadium' });
  if (crisisOf(s) >= 3 && on('crisis')) out.push({ icon: 'warn', key: 'notif.crisis', go: 'finance', type: 'crisis' });
  const pend = e.skx.preds.filter((p) => p.status === 'pending').length; if (pend && on('skorx')) out.push({ icon: 'chart', key: 'notif.skxPending', p: { n: pend }, go: 'skorx', type: 'skorx' });
  return out;
}
export const satTone = (v: number) => satLevel(v);
export { ledgerSum, ensureSales as _ensureSales, SLOTS, FAN_EVENTS, BIZ, DAYS_PER_ROUND, seasonRounds, usableFrac, capacities };

// ------------------------------------------------------------------ Profil logosu
/** İlk seçim (girişte) ücretsizdir; sonraki her değişim altın (kulüp parası) karşılığındadır. */
export function changeAvatar(s: Save, id: string, cost: number): { ok: boolean; err?: string; paid?: number } {
  if (s.avatar === id) return { ok: false, err: 'avatar.same' };
  if (!s.avatar) { s.avatar = id; s.avatarChanges = 0; return { ok: true, paid: 0 }; } // eski kayıtlar için bir kereye mahsus ücretsiz seçim
  if (s.money < cost) return { ok: false, err: 'transfer.noMoney' };
  const n = (s.avatarChanges || 0) + 1; if (!book(s, { cat: 'other', amt: -cost, key: `avatar:${n}`, note: 'avatar' })) return { ok: false, err: 'common.error' };
  s.avatar = id; s.avatarChanges = n; return { ok: true, paid: cost };
}

/** Takım simgesi: ilk seçim (kulüp kurulurken) ücretsiz; sonraki değişimler altın karşılığıdır. */
export function changeLogo(s: Save, id: string, cost: number): { ok: boolean; err?: string; paid?: number } {
  if (s.club.logo === id) return { ok: false, err: 'avatar.same' };
  if (!s.club.logo) { s.club.logo = id; s.logoChanges = 0; return { ok: true, paid: 0 }; }
  if (s.money < cost) return { ok: false, err: 'transfer.noMoney' };
  const n = (s.logoChanges || 0) + 1; if (!book(s, { cat: 'other', amt: -cost, key: `logo:${n}`, note: 'logo' })) return { ok: false, err: 'common.error' };
  s.club.logo = id; s.logoChanges = n; return { ok: true, paid: cost };
}
// ------------------------------------------------------------------ Klan (yerel; çevrimiçi üyelik sunucuda)
export const CLAN = { minLevel: 5, cost: 100000, max: 20 };
/** Online klan kurma bedeli (altın): sunucu klanı kurduktan SONRA tek sefer, idempotent anahtarla düşülür. */
export const canAffordClan = (s: Save) => s.money >= CLAN.cost;
export function chargeClan(s: Save, clanId: number): boolean { return book(s, { cat: 'other', amt: -CLAN.cost, key: `clan:${clanId}`, note: 'clan' }); }
/** Sunucudaki gerçek klan üyeliğini yerel kayda yansıtır (kullanıcı adı yanındaki arma için). */
export function syncClan(s: Save, c: { id: number; name: string; tag: string; crest: string; memberCount?: number; leaderId?: number } | null) {
  if (!c) { delete s.clan; return; }
  s.clan = { id: String(c.id), name: c.name, tag: c.tag, crest: /^(\d\d|ai:[a-z0-9_]{1,40})$/i.test(c.crest || '') ? c.crest : '01', members: c.memberCount ?? s.clan?.members ?? 1, leader: String(c.leaderId ?? ''), createdAt: s.clan?.createdAt ?? Date.now() } as any;
}


/** 35: erken fesih — kalan süre kadar (en çok 8 hafta ücreti) cezai bedel gerçek finans kaydıyla ödenir; slot boşalır, çift gelir yok. */
export function terminateSponsor(s: Save, id: string): { ok: boolean; err?: string; paid?: number } {
  const e = ensureEco(s); const a = e.sponsors.active.find((x) => x.id === id && x.seasonsLeft > 0); if (!a) return { ok: false, err: 'common.error' }; const fee = Math.round(a.pay * 8 * Math.min(1, a.seasonsLeft / Math.max(1, a.seasons) + 0.25)); if (s.money < fee) return { ok: false, err: 'transfer.noMoney' };
  if (!book(s, { cat: 'sponsor', amt: -fee, key: `sponsorterm:${a.id}:${s.season}`, note: a.brand })) return { ok: false, err: 'duplicate' }; a.seasonsLeft = 0; e.sponsors.active = e.sponsors.active.filter((x) => x !== a); return { ok: true, paid: fee };
}

/** V3/12: kupa iç saha maçı bilet geliri (yalnız bilet + hizmet gideri; haftalık lig ekonomisi/maaş çalışmaz). fixtureId başına tek sefer. */
export function settleCupGate(s: Save, f: { id: string; home: string; away: string }): number {
  if (f.home !== S.MY_ID) return 0; const e = ensureEco(s); const rec = (e.tickets[f.id] ||= newSale()); if (!rec.closed) closeSales(e, rec, saleCtx(s, f)); if (rec.settled) return 0;
  rec.settled = true; const rev = ticketIncome(s, rec.rev, rec.att); book(s, { cat: 'tickets', amt: rev, key: `tix:${f.id}`, note: String(rec.att) }); book(s, { cat: 'stadiumStaff', amt: -matchServiceCost(s, rev, rec.svc), key: `tixsvc:${f.id}` }); return rev;
}
