import { sponsorMultOf } from './ecoBalance';
// Bilet, kombine, stadyum işletmeleri, kulüp mağazası, sponsor, taraftar etkinlikleri, reklam ödülleri. Saf fonksiyonlar.
import { clamp, createRng, hashString } from './rng';
import { Eco, SaleRec, CatId, BizId, ProdId, SlotId, Sponsor, SponsorCond, Job, Flow, clubCfg, satCoef, repMult, DAYS_PER_ROUND } from './clubeco';
import { STADIUM_STAGES, stadiumCapacityAt, extEfficiency } from './economy';

// ------------------------------------------------------------------ BİLET KATEGORİLERİ
export interface CatDef { id: CatId; w: number; dw: number; ref: number; svc: number; unlock: number }
export const CATS: CatDef[] = [
  { id: 'behind', w: 20, dw: 0.2, ref: 10, svc: 0.3, unlock: 0 }, { id: 'normal', w: 40, dw: 0.38, ref: 20, svc: 0.5, unlock: 0 }, { id: 'marathon', w: 15, dw: 0.16, ref: 30, svc: 0.7, unlock: 1 },
  { id: 'family', w: 12, dw: 0.12, ref: 16, svc: 1, unlock: 2 }, { id: 'premium', w: 8, dw: 0.08, ref: 55, svc: 3, unlock: 3 }, { id: 'vip', w: 4, dw: 0.05, ref: 140, svc: 9, unlock: 4 }, { id: 'box', w: 1, dw: 0.01, ref: 450, svc: 30, unlock: 5 },
];
export const tierPriceMult = (tier: number) => clubCfg().tierPrice[clamp(tier, 1, 4) - 1];
export const catRef = (c: CatDef, tier: number) => Math.max(1, Math.round(c.ref * tierPriceMult(tier)));
export const unlockedCats = (stage: number) => CATS.filter((c) => stage >= c.unlock);
export const stadiumCapacity = (stage: number) => stadiumCapacityAt(stage);
export const usableFrac = (maint: number) => (maint >= 40 ? 1 : 1 - clamp((40 - maint) / 40, 0, 1) * 0.15);
export function capacities(stage: number, maint: number, combineSeats: number): Record<string, number> {
  const cats = unlockedCats(stage), usable = Math.floor(stadiumCapacity(stage) * usableFrac(maint)), sw = cats.reduce((a, c) => a + c.w, 0);
  const out: Record<string, number> = {}; let used = 0;
  for (const c of cats) { out[c.id] = Math.floor((usable * c.w) / sw); used += out[c.id]; }
  out.normal = (out.normal || 0) + Math.max(0, usable - used - 0); // yuvarlama artığı normale
  out.normal = Math.max(0, Math.min(out.normal, usable) - Math.min(combineSeats, out.normal));
  return out;
}
export const combineLimit = (stage: number, maint: number) => { const cap = capacities(stage, maint, 0); return Math.floor(Math.min(stadiumCapacity(stage) * clubCfg().combineMaxFrac, (cap.normal || 0) * 0.6)); };
export const priceFactor = (x: number) => (x <= 1 ? Math.min(1.6, Math.pow(Math.max(0.05, x), -0.9)) : x > 3 ? Math.pow(x, -1.6) * 0.05 : Math.pow(x, -1.6));
export function curPrice(e: Eco, c: CatDef, tier: number) { return clamp(Math.round(e.prices[c.id] ?? catRef(c, tier)), Math.round(catRef(c, tier) * clubCfg().minPriceMult), Math.round(catRef(c, tier) * clubCfg().maxPriceMult)); }

export interface DemandIn { fans: number; sat: number; oppPower: number; myPower: number; oppPop: number; form: number; importance: number; quality: number; rep: number; promo: boolean; vipShare: number }
export function baseDemand(i: DemandIn): number {
  const cfg = clubCfg();
  const oppF = clamp(0.8 + (i.oppPower / Math.max(30, i.myPower) - 1) * 0.9 + i.oppPop * 0.2, 0.7, 1.35);
  const formF = 0.9 + clamp(i.form, 0, 100) / 400;
  return i.fans * cfg.baseAttend * satCoef(i.sat) * oppF * formF * i.importance * i.quality * (0.95 + i.rep / 800) * (i.promo ? 1.08 : 1);
}
export function catDemand(D: number, c: CatDef, stage: number, price: number, tier: number, vipShare: number): number {
  const cats = unlockedCats(stage), dsum = cats.reduce((a, x) => a + x.dw, 0);
  let d = D * (c.dw / dsum) * priceFactor(price / catRef(c, tier));
  if (c.id === 'vip' || c.id === 'box') d *= clamp(vipShare / 0.02, 0.2, 2);
  return Math.max(0, d);
}
export const saleCurve = (p: number) => Math.pow(clamp(p, 0, 1), 0.7);

export interface SaleCtx { stage: number; tier: number; maint: number; combineSeats: number; demand: DemandIn }
export function newSale(): SaleRec { return { sold: {}, rev: 0, svc: 0, prices: {}, progress: 0, closed: false, settled: false, att: 0, cap: 0, combine: 0, importance: 1, promo: false, sat: 0 }; }
/** Satışı verilen ilerlemeye kadar ilerletir; önceden satılan biletler yeni fiyattan etkilenmez. */
export function advanceSales(e: Eco, rec: SaleRec, progress: number, ctx: SaleCtx): SaleRec {
  if (rec.closed) return rec;
  const caps = capacities(ctx.stage, ctx.maint, ctx.combineSeats), D = baseDemand(ctx.demand), k = saleCurve(progress);
  for (const c of unlockedCats(ctx.stage)) {
    const price = curPrice(e, c, ctx.tier), want = Math.min(caps[c.id] || 0, Math.floor(catDemand(D, c, ctx.stage, price, ctx.tier, ctx.demand.vipShare) * k));
    const have = rec.sold[c.id] || 0, delta = want - have;
    if (delta > 0) { rec.sold[c.id] = have + delta; rec.rev += delta * price; rec.svc += delta * c.svc * clubCfg().costMult.stadium; rec.prices[c.id] = price; }
  }
  rec.progress = Math.max(rec.progress, progress); rec.cap = Object.values(caps).reduce((a, b) => a + b, 0) + ctx.combineSeats; rec.sat = ctx.demand.sat; rec.importance = ctx.demand.importance; rec.promo = ctx.demand.promo;
  return rec;
}
export function soldTotal(rec: SaleRec) { return Object.values(rec.sold).reduce((a, b) => a + (b || 0), 0); }
export function closeSales(e: Eco, rec: SaleRec, ctx: SaleCtx): SaleRec {
  advanceSales(e, rec, 1, ctx);
  rec.combine = Math.round(ctx.combineSeats * clamp(0.82 + ctx.demand.sat / 600, 0.82, 0.98));
  rec.att = Math.min(rec.cap || stadiumCapacity(ctx.stage), soldTotal(rec) + rec.combine); rec.closed = true; return rec;
}
export interface Forecast { att: number; occ: number; revenue: number; sold: number; capTotal: number }
/** Fiyat değişikliğinden önce tahmini doluluk ve gelir. */
export function forecast(e: Eco, rec: SaleRec | undefined, ctx: SaleCtx, prices: Partial<Record<CatId, number>>): Forecast {
  const caps = capacities(ctx.stage, ctx.maint, ctx.combineSeats), D = baseDemand(ctx.demand); let revenue = rec ? rec.rev : 0, sold = rec ? soldTotal(rec) : 0;
  for (const c of unlockedCats(ctx.stage)) {
    const price = prices[c.id] ?? curPrice(e, c, ctx.tier), want = Math.min(caps[c.id] || 0, Math.floor(catDemand(D, c, ctx.stage, price, ctx.tier, ctx.demand.vipShare))), have = rec?.sold[c.id] || 0;
    if (want > have) { revenue += (want - have) * price; sold += want - have; }
  }
  const capTotal = Object.values(caps).reduce((a, b) => a + b, 0) + ctx.combineSeats, att = Math.min(capTotal, sold + Math.round(ctx.combineSeats * 0.9));
  return { att, occ: capTotal ? att / capTotal : 0, revenue: Math.round(revenue), sold, capTotal };
}
export function recommendedPrices(tier: number, stage: number, sat: number): Partial<Record<CatId, number>> {
  const out: Partial<Record<CatId, number>> = {}; const f = sat >= 75 ? 1.1 : sat >= 60 ? 1 : sat >= 40 ? 0.85 : 0.7;
  for (const c of unlockedCats(stage)) out[c.id] = Math.max(1, Math.round(catRef(c, tier) * f));
  return out;
}

// ------------------------------------------------------------------ KOMBİNE
export function combineDemand(e: Eco, o: { sat: number; rep: number; tier: number; price: number; stage: number; maint: number }): number {
  const cfg = clubCfg(), norm = CATS[1], per = Math.max(8, Math.round(norm.ref * tierPriceMult(o.tier) * 10)); // kombine ≈ 10 maç
  const fanTerm = e.fans * cfg.combineBase * satCoef(o.sat) * (0.9 + o.rep / 500), renew = e.combine.prevSold * clamp(cfg.combineRenew * (o.sat / 70), 0, 1.1) * (e.combine.renewalUsed ? 1.15 : 1);
  const pf = priceFactor(o.price / per);
  return Math.max(0, Math.min(combineLimit(o.stage, o.maint), Math.floor((fanTerm * 0.55 + renew * 0.6 + fanTerm * 0.45 * 0) * pf + (renew * 0.4) * clamp(pf, 0, 1))));
}
export const combineRefPrice = (tier: number) => Math.max(8, Math.round(CATS[1].ref * tierPriceMult(tier) * 10));

// ------------------------------------------------------------------ STADYUM İŞLETMELERİ
export interface BizDef { id: BizId; icon: string; stage: number; lvl: number; build: number; staff: number; maint: number; cap: number; spend: number; use: number; weekly?: boolean; days: number }
export const BIZ: BizDef[] = [
  { id: 'jersey', icon: 'shirt', stage: 0, lvl: 1, build: 4000, staff: 25, maint: 8, cap: 150, spend: 5, use: 0.07, days: 1 },
  { id: 'scarf', icon: 'scarf', stage: 0, lvl: 1, build: 3000, staff: 18, maint: 6, cap: 150, spend: 3.5, use: 0.08, days: 1 },
  { id: 'food', icon: 'food', stage: 0, lvl: 1, build: 4500, staff: 30, maint: 10, cap: 400, spend: 2, use: 0.32, days: 1 },
  { id: 'drink', icon: 'drink', stage: 0, lvl: 2, build: 3500, staff: 22, maint: 8, cap: 500, spend: 1.6, use: 0.4, days: 1 },
  { id: 'parking', icon: 'parking', stage: 1, lvl: 3, build: 9000, staff: 28, maint: 14, cap: 300, spend: 3, use: 0.2, days: 2 },
  { id: 'cafe', icon: 'cafe', stage: 2, lvl: 4, build: 16000, staff: 55, maint: 22, cap: 250, spend: 4.5, use: 0.14, days: 2 },
  { id: 'tour', icon: 'tour', stage: 2, lvl: 5, build: 24000, staff: 60, maint: 28, cap: 120, spend: 6, use: 0, weekly: true, days: 3 },
  { id: 'restaurant', icon: 'restaurant', stage: 3, lvl: 6, build: 38000, staff: 110, maint: 45, cap: 150, spend: 13, use: 0.06, days: 3 },
  { id: 'digital', icon: 'screen', stage: 3, lvl: 7, build: 30000, staff: 20, maint: 30, cap: 0, spend: 0.5, use: 0.9, days: 2 },
  { id: 'museum', icon: 'museum', stage: 3, lvl: 8, build: 48000, staff: 80, maint: 50, cap: 160, spend: 5, use: 0, weekly: true, days: 4 },
  { id: 'fanzone', icon: 'fanzone', stage: 4, lvl: 9, build: 60000, staff: 120, maint: 70, cap: 300, spend: 4, use: 0.1, days: 4 },
  { id: 'vipbox', icon: 'box', stage: 4, lvl: 10, build: 80000, staff: 150, maint: 90, cap: 0, spend: 0, use: 0, days: 5 },
  { id: 'fun', icon: 'fanzone', stage: 5, lvl: 11, build: 95000, staff: 140, maint: 80, cap: 350, spend: 6, use: 0.05, days: 5 },
  { id: 'hotel', icon: 'building', stage: 6, lvl: 12, build: 150000, staff: 220, maint: 120, cap: 120, spend: 22, use: 0, weekly: true, days: 7 },
];
export const bizOf = (id: string) => BIZ.find((b) => b.id === id) as BizDef;
export const BIZ_MAX = 5;
export const bizScale = (tier: number) => [2.4, 1.7, 1.25, 1][clamp(tier, 1, 4) - 1];
export const bizBuildCost = (b: BizDef, lvl: number, tier: number) => Math.round(b.build * Math.pow(1.7, lvl) * bizScale(tier) * clubCfg().costMult.biz);
export function bizUnlocked(b: BizDef, stage: number, mgr: number) { return stage >= b.stage && mgr >= b.lvl; }
export interface BizRes { id: BizId; lvl: number; customers: number; gross: number; staff: number; maint: number; net: number; capacity: number }
export function bizMatchDay(e: Eco, b: BizDef, o: { att: number; sat: number; tier: number; fans: number; vipSold: number; rep: number }): BizRes {
  const lvl = e.biz[b.id] || 0; if (!lvl) return { id: b.id, lvl: 0, customers: 0, gross: 0, staff: 0, maint: 0, net: 0, capacity: 0 };
  const sc = bizScale(o.tier), pm = clubCfg().priceMult.biz, satF = 0.75 + (clamp(o.sat, 0, 100) / 100) * 0.4, cap = Math.round(b.cap * (1 + 0.6 * (lvl - 1)));
  let customers = 0, gross = 0;
  if (b.id === 'vipbox') { customers = Math.min(lvl * 4, o.vipSold); gross = customers * 90 * sc * satF * pm; }
  else if (b.id === 'digital') { customers = o.att; gross = o.att * b.spend * b.use * lvl * sc * (0.7 + o.rep / 200) * pm; }
  else if (b.weekly) { customers = 0; gross = 0; }
  else { customers = Math.min(cap, Math.round(o.att * b.use * satF)); gross = customers * b.spend * (1 + 0.18 * (lvl - 1)) * sc * pm; }
  const staff = b.staff * lvl * sc * clubCfg().costMult.biz * (e.austerity ? 0.85 : 1), maint = b.maint * Math.pow(1.3, lvl - 1) * lvl * sc * clubCfg().costMult.maint;
  return { id: b.id, lvl, customers, gross: Math.round(gross), staff: Math.round(staff), maint: Math.round(maint), net: Math.round(gross - staff - maint), capacity: cap };
}
/** Müze/tur gibi haftalık işletmeler (maçtan bağımsız). */
export function bizWeekly(e: Eco, b: BizDef, o: { fans: number; sat: number; tier: number; rep: number }): BizRes {
  const lvl = e.biz[b.id] || 0; if (!lvl || !b.weekly) return { id: b.id, lvl, customers: 0, gross: 0, staff: 0, maint: 0, net: 0, capacity: 0 };
  const sc = bizScale(o.tier), cap = Math.round(b.cap * (1 + 0.6 * (lvl - 1))), customers = Math.min(cap, Math.round(o.fans * 0.006 * (0.6 + o.sat / 150) * (0.7 + o.rep / 150))), gross = customers * b.spend * (1 + 0.18 * (lvl - 1)) * sc * clubCfg().priceMult.biz;
  const staff = b.staff * lvl * sc * clubCfg().costMult.biz * (e.austerity ? 0.85 : 1) * 0.5, maint = b.maint * Math.pow(1.3, lvl - 1) * lvl * sc * clubCfg().costMult.maint * 0.5;
  return { id: b.id, lvl, customers, gross: Math.round(gross), staff: Math.round(staff), maint: Math.round(maint), net: Math.round(gross - staff - maint), capacity: cap };
}
export const bizCat = (id: BizId) => (id === 'jersey' ? 'jerseys' : id === 'scarf' ? 'merch' : id === 'parking' ? 'parking' : id === 'vipbox' ? 'vip' : id === 'museum' || id === 'tour' ? 'museum' : id === 'hotel' ? 'hotel' : id === 'fun' ? 'fun' : 'food');

// ------------------------------------------------------------------ STADYUM GİDERLERİ
export const RUN_COSTS: [string, number][] = [['electricity', 0.012], ['water', 0.004], ['pitch', 0.006], ['security', 0.015], ['cleaning', 0.01], ['tribune', 0.008], ['staff', 0.01], ['facility', 0.006], ['org', 0.02]];
export function stadiumRunCosts(e: Eco, stage: number, tier: number, home: boolean): { total: number; parts: [string, number][] } {
  const cap = stadiumCapacity(stage), k = clubCfg().costMult.stadium * extEfficiency(stage) * (e.optimized > 0 ? 0.9 : 1) * (e.austerity ? 0.9 : 1), m = [1.4, 1.2, 1.05, 1][clamp(tier, 1, 4) - 1];
  const parts: [string, number][] = RUN_COSTS.filter(([id]) => home || id !== 'org').map(([id, c]) => [id, Math.round(cap * c * k * m * (id === 'org' ? 1 : 0.7))]);
  const maintExtra = e.maint < 60 ? Math.round(cap * 0.01 * (60 - e.maint) / 60 * m) : 0; if (maintExtra) parts.push(['wear', maintExtra]);
  return { total: parts.reduce((a, [, v]) => a + v, 0), parts };
}
export const maintCost = (stage: number, tier: number) => Math.round(stadiumCapacity(stage) * 0.06 * [1.4, 1.2, 1.05, 1][clamp(tier, 1, 4) - 1] * clubCfg().costMult.maint);

// ------------------------------------------------------------------ KULÜP MAĞAZASI
export interface ProdDef { id: ProdId; kit: boolean; price: number; cost: number; rate: number; rep: number; mgr: number }
export const PRODUCTS: ProdDef[] = [
  { id: 'home', kit: true, price: 35, cost: 12, rate: 0.0009, rep: 0, mgr: 1 }, { id: 'away', kit: true, price: 32, cost: 11, rate: 0.0005, rep: 0, mgr: 2 }, { id: 'third', kit: true, price: 34, cost: 12, rate: 0.0003, rep: 15, mgr: 4 },
  { id: 'gk', kit: true, price: 30, cost: 10, rate: 0.00012, rep: 0, mgr: 3 }, { id: 'special', kit: true, price: 45, cost: 16, rate: 0.0003, rep: 35, mgr: 6 }, { id: 'star', kit: true, price: 40, cost: 14, rate: 0.0006, rep: 0, mgr: 5 },
  { id: 'scarf', kit: false, price: 12, cost: 3, rate: 0.0012, rep: 0, mgr: 1 }, { id: 'flag', kit: false, price: 10, cost: 2.5, rate: 0.0007, rep: 0, mgr: 1 }, { id: 'cap', kit: false, price: 14, cost: 4, rate: 0.0005, rep: 10, mgr: 2 },
  { id: 'collect', kit: false, price: 25, cost: 8, rate: 0.0003, rep: 45, mgr: 7 }, { id: 'champ', kit: false, price: 30, cost: 9, rate: 0.002, rep: 0, mgr: 1 },
];
export const prodOf = (id: string) => PRODUCTS.find((p) => p.id === id) as ProdDef;
export const prodRef = (p: ProdDef, tier: number) => Math.round(p.price * [1.5, 1.3, 1.1, 1][clamp(tier, 1, 4) - 1] * clubCfg().priceMult.shop);
export const prodUnitCost = (p: ProdDef) => Math.round(p.cost * clubCfg().costMult.prod * 100) / 100;
export function prodAvailable(p: ProdDef, o: { rep: number; mgr: number; hasStar: boolean; champ: number }) {
  if (o.mgr < p.mgr || o.rep < p.rep) return false; if (p.id === 'star') return o.hasStar || false; if (p.id === 'champ') return o.champ > 0; return true;
}
export function prodPrice(e: Eco, p: ProdDef, tier: number) { const ref = prodRef(p, tier); return clamp(Math.round((e.shop.prices[p.id] ?? ref) * 100) / 100, ref * 0.3, ref * 3); }
export function prodDemand(e: Eco, p: ProdDef, o: { sat: number; tier: number; rep: number }): number {
  const ref = prodRef(p, o.tier), price = prodPrice(e, p, o.tier), el = Math.pow(ref / price, 1.35);
  const hype = p.id === 'star' || p.kit ? 1 + (e.shop.hype - 1) * (p.id === 'star' ? 1 : 0.35) : 1;
  return e.fans * p.rate * satCoef(o.sat) * clamp(el, 0, 2.2) * repMult(o.rep) * hype * (p.id === 'champ' ? 1.5 : 1);
}
/** Haftalık mağaza satışı; stok ve talep ile sınırlı. */
export function shopWeek(e: Eco, o: { sat: number; tier: number; rep: number; mgr: number; hasStar: boolean; round: number; promo: boolean }): { kits: number; goods: number; units: Record<string, number> } {
  let kits = 0, goods = 0; const units: Record<string, number> = {};
  const arrived = e.shop.prod.filter((x) => x.doneRound <= o.round); for (const a of arrived) e.shop.stock[a.prod] = (e.shop.stock[a.prod] || 0) + a.qty; e.shop.prod = e.shop.prod.filter((x) => x.doneRound > o.round);
  for (const p of PRODUCTS) {
    if (!prodAvailable(p, { rep: o.rep, mgr: o.mgr, hasStar: o.hasStar, champ: e.shop.champRounds })) continue;
    const dem = Math.floor(prodDemand(e, p, o) * (o.promo ? 1.1 : 1)), sold = Math.min(e.shop.stock[p.id] || 0, dem);
    if (sold > 0) { e.shop.stock[p.id] = (e.shop.stock[p.id] || 0) - sold; const rev = sold * prodPrice(e, p, o.tier); if (p.kit) kits += rev; else goods += rev; units[p.id] = sold; }
  }
  e.shop.lastSold = units; e.shop.lastRev = Math.round(kits + goods);
  e.shop.hype = 1 + (e.shop.hype - 1) * 0.85; if (e.shop.hype < 1.02) e.shop.hype = 1; if (e.shop.champRounds > 0) e.shop.champRounds--;
  return { kits: Math.round(kits), goods: Math.round(goods), units };
}
/** Yıldız transferi/satışı: geçici talep artışı; aynı oyuncudan tekrar tekrar yararlanılamaz. */
export function starHype(e: Eco, p: { id: string; ovr: number }, round: number, sold: boolean) {
  if (p.ovr < 80) return; const last = e.shop.hypeSeen[p.id]; if (last != null && round - last < 24) return; e.shop.hypeSeen[p.id] = round;
  const k = clamp((p.ovr - 78) / 22, 0.1, 1) * 0.9; e.shop.hype = clamp(e.shop.hype + (sold ? -k * 0.4 : k), 0.8, 1.7);
}
export function orderProduct(e: Eco, id: ProdId, qty: number, round: number): { ok: boolean; cost: number } {
  const p = prodOf(id); if (qty <= 0 || qty > 5000) return { ok: false, cost: 0 }; const cost = Math.round(qty * prodUnitCost(p));
  e.shop.prod.push({ prod: id, qty, doneRound: round + 1 }); return { ok: true, cost };
}

// ------------------------------------------------------------------ SPONSORLAR
export const BRANDS = ['Aksu Enerji', 'Mavi Kıyı Bank', 'Demirpars Çelik', 'Yıldızyol Havayolu', 'Nova Telekom', 'Kuzey Sigorta', 'Ege Gıda', 'Atlas Lojistik', 'Zirve Mobilya', 'Pınar Su', 'Orion Yazılım', 'Kaya İnşaat', 'Bora Otomotiv', 'Altın Başak', 'Sahil Turizm', 'Rüzgar Spor', 'Helios Solar', 'Meridyen Medya', 'Efe Market', 'Titan Teknik', 'Lale Kozmetik', 'Boğaz Feribot', 'Kristal Cam', 'Vega Elektronik'];
export const SLOTS: { id: SlotId; w: number; stage: number }[] = [
  { id: 'main', w: 0.35, stage: 0 }, { id: 'back', w: 0.21, stage: 0 }, { id: 'sleeve', w: 0.105, stage: 0 }, { id: 'sleeveL', w: 0.105, stage: 0 }, { id: 'shorts', w: 0.07, stage: 0 }, { id: 'socks', w: 0.035, stage: 0 }, { id: 'boots', w: 0.049, stage: 0 }, { id: 'stadium', w: 0.2, stage: 3 }, { id: 'training', w: 0.06, stage: 1 },
  { id: 'digital', w: 0.08, stage: 2 }, { id: 'transport', w: 0.05, stage: 1 }, { id: 'equipment', w: 0.06, stage: 0 }, { id: 'store', w: 0.06, stage: 1 },
  { id: 'tribune', w: 0.07, stage: 2 }, { id: 'broadcast', w: 0.1, stage: 3 }, { id: 'champion', w: 0.05, stage: 2 },
];
export const seasonRounds = (teams: number) => (teams - 1) * 2;
/** V4.3.116: sponsor gelirinin lig seviyesine göre dengeli çarpanı (merkezi: ecoBalance.sponsorMult); seviye, sponsor potansiyelinden (100·0,6^seviye) çıkarılır. */
const tierOfPot = (pot: number) => Math.max(1, Math.min(4, Math.round(Math.log(Math.max(1, pot) / 100) / Math.log(0.6)) + 1));
export function sponsorBase(sponsorPot: number, slot: SlotId) { return sponsorPot * 18 * (SLOTS.find((s) => s.id === slot)?.w || 0.05) * clubCfg().sponsorMult * sponsorMultOf(tierOfPot(sponsorPot)); }
/** 27/64: teklif değeri taraftar/prestij (repMult), stadyum kalitesi, kapasite (isim hakkı) ve yayın sistemi (yayın sponsoru) ile ölçeklenir. Sponsorlar spor gücü SATIN ALMAZ. */
export interface OfferExtra { quality?: number; capacity?: number; broadcast?: number }
export function slotFactor(slot: SlotId, x: OfferExtra = {}) { const q = 0.85 + Math.min(100, Math.max(0, x.quality ?? 50)) / 100 * 0.3; if (slot === 'stadium') return q * Math.min(1.8, Math.max(0.6, Math.sqrt((x.capacity ?? 10000) / 10000))); if (slot === 'broadcast') return q * Math.min(2, Math.max(0.5, x.broadcast ?? 1)); if (slot === 'tribune' || slot === 'digital') return q; return 1; }
export function genSponsorOffers(e: Eco, o: { sponsorPot: number; stage: number; teams: number; season: number; extra: boolean } & OfferExtra): Record<string, Sponsor[]> {
  const rng = createRng(`spo:${e.sponsors.seed}:${o.season}`), out: Record<string, Sponsor[]> = {}, taken = new Set(e.sponsors.active.map((s) => s.brand));
  for (const sl of SLOTS) {
    if (o.stage < sl.stage) continue; const n = 2 + (o.extra ? 1 : 0), list: Sponsor[] = [];
    for (let i = 0; i < n; i++) {
      const brand = BRANDS.filter((b) => !taken.has(b) && !list.some((x) => x.brand === b))[rng.int(0, 100) % Math.max(1, BRANDS.length - taken.size - list.length)];
      if (!brand) continue;
      const rm = repMult(e.rep), pay = Math.max(8, Math.round(sponsorBase(o.sponsorPot, sl.id) * rm * slotFactor(sl.id, o) * (sl.id === 'champion' ? 0.4 : 1) * (0.85 + rng.next() * 0.3))), seasons = rng.int(1, 3), conds: SponsorCond[] = [];
      const pool: SponsorCond['kind'][] = ['top', 'wins', 'occupancy', 'promote', 'fans', 'rep', 'goals'];
      if (sl.id === 'champion') conds.push({ kind: 'top', target: 1, bonus: Math.round(pay * 40) }); // şampiyonluk sponsoru: yalnız lig 1.liğinde büyük prim
      const nc = sl.id === 'champion' ? 0 : rng.int(0, 2); for (let c = 0; c < nc; c++) { const k = pool.splice(rng.int(0, pool.length - 1), 1)[0]; conds.push(condFor(k, o.teams, e, pay, o.season)); }
      list.push({ id: `${o.season}-${sl.id}-${i}-${hashString(brand) % 999}`, slot: sl.id, brand, pay, seasons, seasonsLeft: seasons, signBonus: pay * 3, conds, penalty: 0.15, minRep: Math.round(Math.max(0, e.rep - 12)), minFans: Math.round(e.fans * 0.5), penaltyMult: 1, since: o.season });
    }
    out[sl.id] = list;
  }
  return out;
}
function condFor(k: SponsorCond['kind'], teams: number, e: Eco, pay: number, season: number): SponsorCond {
  const bonus = Math.round(pay * 6);
  switch (k) {
    case 'top': return { kind: k, target: Math.max(2, Math.round(teams * 0.4)), bonus };
    case 'wins': return { kind: k, target: Math.round(((teams - 1) * 2) * 0.4), bonus };
    case 'occupancy': return { kind: k, target: 65, bonus };
    case 'promote': return { kind: k, target: 1, bonus: bonus * 2 };
    case 'fans': return { kind: k, target: Math.round(e.fans * 1.12), bonus };
    case 'rep': return { kind: k, target: Math.min(95, Math.round(e.rep + 5)), bonus };
    default: return { kind: 'goals', target: Math.round(((teams - 1) * 2) * 1.3), bonus };
  }
}
/** 35: forma slotları; marka kategorisi sabit hash'ten (8 kurgusal kategori). Aynı marka iki forma alanında, aynı kategori iki forma alanında aktif olamaz. */
export const KIT_SLOTS: SlotId[] = ['main', 'back', 'sleeve', 'sleeveL', 'shorts', 'socks', 'boots'];
export const BRAND_CATS = ['energy', 'bank', 'air', 'telecom', 'food', 'logistics', 'tech', 'retail'] as const;
export const brandCat = (brand: string) => BRAND_CATS[hashString(`bc:${brand}`) % BRAND_CATS.length];
export function kitConflict(e: Eco, o: { slot: SlotId; brand: string }): 'same_brand' | 'same_category' | null {
  if (!KIT_SLOTS.includes(o.slot)) return null; for (const a of e.sponsors.active) { if (a.seasonsLeft <= 0 || !KIT_SLOTS.includes(a.slot) || a.slot === o.slot) continue; if (a.brand === o.brand) return 'same_brand'; if (brandCat(a.brand) === brandCat(o.brand)) return 'same_category'; } return null;
}
export type KitStatus = 'empty' | 'offer' | 'active' | 'expiring';
export function slotStatus(e: Eco, slot: SlotId): KitStatus { const a = e.sponsors.active.find((x) => x.slot === slot && x.seasonsLeft > 0); if (a) return a.seasonsLeft <= 1 ? 'expiring' : 'active'; return (e.sponsors.offers[slot] || []).length ? 'offer' : 'empty'; }
export function sponsorEligible(e: Eco, s: Sponsor) { return e.rep >= s.minRep && e.fans >= s.minFans; }
export function sponsorPayment(s: Sponsor) { return Math.round(s.pay * s.penaltyMult); }
export interface SeasonFacts { rank: number; promoted: boolean; wins: number; goals: number; occupancy: number; fans: number; rep: number }
export function condMet(c: SponsorCond, f: SeasonFacts) {
  switch (c.kind) { case 'top': return f.rank <= c.target; case 'wins': return f.wins >= c.target; case 'occupancy': return f.occupancy >= c.target; case 'promote': return f.promoted; case 'fans': return f.fans >= c.target; case 'rep': return f.rep >= c.target; default: return f.goals >= c.target; }
}

// ------------------------------------------------------------------ TARAFTAR ETKİNLİKLERİ
export interface FanEventDef { id: string; icon: string; cost: number; sat: number; rounds: number; cd: number; ticketBoost?: boolean; fans?: number; stage?: number }
export const FAN_EVENTS: FanEventDef[] = [
  { id: 'discount', icon: 'ticket', cost: 1.2, sat: 2.5, rounds: 1, cd: 6, ticketBoost: true }, { id: 'meetup', icon: 'friends', cost: 0.8, sat: 2, rounds: 1, cd: 5 }, { id: 'signing', icon: 'pen', cost: 1.0, sat: 2.5, rounds: 1, cd: 6 },
  { id: 'openTraining', icon: 'dumbbell', cost: 0.7, sat: 2, rounds: 1, cd: 5 }, { id: 'tour', icon: 'stadium', cost: 0.5, sat: 1.5, rounds: 1, cd: 4, stage: 1 }, { id: 'family', icon: 'family', cost: 1.1, sat: 3, rounds: 2, cd: 8, fans: 0.004 },
  { id: 'kitSale', icon: 'shirt', cost: 0.9, sat: 1.5, rounds: 1, cd: 6 }, { id: 'anniversary', icon: 'cake', cost: 1.6, sat: 3.5, rounds: 2, cd: 20, fans: 0.006 }, { id: 'celebration', icon: 'trophy', cost: 2.2, sat: 5, rounds: 2, cd: 26 }, { id: 'press', icon: 'megaphone', cost: 0.3, sat: 1, rounds: 1, cd: 4 },
];
export const fanEventOf = (id: string) => FAN_EVENTS.find((f) => f.id === id) as FanEventDef;
export const fanEventCost = (d: FanEventDef, tvIncome: number, e?: Eco, adDiscount = false) => Math.round(Math.max(400, tvIncome * 1.4) * d.cost * clubCfg().costMult.event * (adDiscount ? 0.7 : 1));

// ------------------------------------------------------------------ REKLAM ÖDÜLLERİ (günlük sınır)
export const AD_KINDS = ['speedup', 'eventHelp', 'sponsorOffer', 'kitSpeed', 'shopPromo', 'promoMatch'] as const;
/** Gün anahtarı; cihaz saati geriye alınırsa daha önce görülen en ileri gün esas alınır. */
export function dayKey(e: Eco, now: number, serverNow?: number): string {
  const t = serverNow ?? now; e.clockMax = Math.max(e.clockMax || 0, t); return new Date(Math.max(t, e.clockMax)).toISOString().slice(0, 10);
}
export function adLeft(e: Eco, kind: string, today: string): number { const lim = clubCfg().ads[kind] ?? 0; const used = e.ads.day === today ? e.ads.counts[kind] || 0 : 0; return Math.max(0, lim - used); }
export function adUse(e: Eco, kind: string, today: string): boolean {
  if (e.ads.day !== today) e.ads = { day: today, counts: {} }; if (adLeft(e, kind, today) <= 0) return false; e.ads.counts[kind] = (e.ads.counts[kind] || 0) + 1; return true;
}
export function jobsDone(e: Eco, round: number): Job[] { const done = e.jobs.filter((j) => j.doneRound <= round); e.jobs = e.jobs.filter((j) => j.doneRound > round); return done; }
export type { Flow };
export { DAYS_PER_ROUND };
