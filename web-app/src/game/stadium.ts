import * as S from '@fi/shared';
import type { Save } from './state';
import * as G from './state';
import * as C from './club';
import { useStore } from './store';
import { LIVE } from './live';
import { jobsOf, active } from './jobs';

/** 19/64 Stadyum modeli: model + kalite yıldızı + genel seviye (stadiumStage, sınırsız) ayrı tutulur. Takım düzeyindedir (menajer anahtarı değil). */
export interface StadLog { at: number; kind: 'buy' | 'migrate'; model: string; from?: string; paid: number; credit: number; season: number }
export interface StadLook { tribune: string; seat: string; led: string; choreo: 'none' | 'stripes' | 'checker' | 'wave' | 'flag' }
export interface Stad { look?: StadLook; model: string; invested: number; sys: Record<string, number>; log: StadLog[]; traded: boolean }

const investedClassic = (stage: number) => { let t = 0; for (let i = 0; i < Math.min(stage, 100000); i++) t += S.stadiumUpgradeCost(i); return t; };
/** Eski kayıt: mevcut kapasiteyi kayıpsız karşılayan en küçük modele geçirir; yatırım geçmiş yükseltmelerin toplamıdır. */
export function ensureStad(s: Save): Stad {
  const x = s as any; if (x.stad) { const d = x.stad as Stad; d.sys ||= {}; d.log ||= []; d.invested = Math.max(0, d.invested || 0); return d; }
  const model = S.migrateModel(S.classicCapacityAt(s.stadiumStage), s.stadiumStage);
  x.stad = { model, invested: investedClassic(s.stadiumStage), sys: {}, log: [{ at: Date.now(), kind: 'migrate', model, paid: 0, credit: 0, season: s.season }], traded: false } as Stad; return x.stad;
}
export const modelOf = (s: Save): string => (s as any).stad?.model || S.migrateModel(S.classicCapacityAt(s.stadiumStage), s.stadiumStage);
export const fxOf = (s: Save): S.StadFx => S.stadFx((s as any).stad?.sys || {});
/** Kapasite = model/seviye eğrisi × (kapasite + turnike sistemi); fiziksel tavanı aşmaz. */
export const capacityOf = (s: Save) => { const m = S.modelById(modelOf(s)) || S.STADIUM_MODELS[0]; return Math.min(S.physicalCap(m), Math.round(S.capacityOfModel(m.id, s.stadiumStage) * fxOf(s).capacityMul)) + Math.max(0, Math.floor((s as any).stt?.bonus || 0)); };
export const qualityOf = (s: Save) => { const e = C.ensureEco(s); return S.stadiumQuality(S.qualityParts(modelOf(s), (s as any).stad?.sys || {}, e.maint, capacityOf(s))); };
export const starterStad = (): Stad => ({ model: 'neighborhood', invested: 0, sys: {}, log: [], traded: false });
export const addInvested = (s: Save, amt: number) => { ensureStad(s).invested += Math.max(0, Math.round(amt)); };

export interface BuyPreview {
  ok: boolean; err?: string; model: S.StadiumModel; price: number; credit: number; pay: number; capNow: number; capNew: number;
  carry: { id: string; level: number }[]; reset: { id: string; level: number }[]; qualityNow: number; qualityNew: number; runNow: number; runNew: number; effNow: number; effNew: number; investedNow: number;
}
/** Takas ön izleme: fiyat/fark, bakım, verim ve kalite karşılaştırması. Maç sürerken ve süreli iş varken takas yoktur. */
export function previewBuy(s: Save, id: string): BuyPreview {
  const m = S.modelById(id); const cur = modelOf(s); const sys: Record<string, number> = ((s as any).stad?.sys) || {}; const capNow = capacityOf(s); const lg = G.leagueOf(s.leagueId); const e = C.ensureEco(s);
  const carry = Object.entries(sys).filter(([k, v]) => v > 0 && S.isPortable(k)).map(([k, v]) => ({ id: k, level: v })); const reset = Object.entries(sys).filter(([k, v]) => v > 0 && !S.isPortable(k)).map(([k, v]) => ({ id: k, level: v }));
  const invested = ensureStadRead(s).invested; const empty: BuyPreview = { ok: false, model: m || S.STADIUM_MODELS[0], price: 0, credit: 0, pay: 0, capNow, capNew: 0, carry, reset, qualityNow: qualityOf(s), qualityNew: 0, runNow: 0, runNew: 0, effNow: 0, effNew: 0, investedNow: invested };
  if (!m) return { ...empty, err: 'unknown_model' }; if (m.id === cur) return { ...empty, err: 'already_owned', price: m.price };
  if (LIVE.id) return { ...empty, err: 'match_active', price: m.price, pay: m.price }; if (active(s, 'stadsys').length || active(s, 'stadium').length) return { ...empty, err: 'job_exists', price: m.price, pay: m.price };
  const tp = S.tradePreview(invested, id, { alreadyTraded: false }); const carried: Record<string, number> = {}; for (const c of carry) carried[c.id] = c.level;
  const capNew = Math.min(S.physicalCap(m), Math.round(S.capacityOfModel(id, s.stadiumStage) * S.stadFx(carried).capacityMul)); const qNew = S.stadiumQuality(S.qualityParts(id, carried, e.maint, capNew));
  const runNow = S.maintCost(s.stadiumStage, lg.tier) + S.sysUpkeep(cur, sys), runNew = Math.round(S.maintCost(s.stadiumStage, lg.tier) * (capNew / Math.max(1, capNow))) + S.sysUpkeep(id, carried);
  return { ok: tp.ok, err: tp.reason, model: m, price: tp.newPrice, credit: tp.credit, pay: tp.pay, capNow, capNew, carry, reset, qualityNow: empty.qualityNow, qualityNew: qNew, runNow, runNew, effNow: S.efficiencyAt(S.modelById(cur) || S.STADIUM_MODELS[0], s.stadiumStage), effNew: S.efficiencyAt(m, s.stadiumStage), investedNow: invested };
}
const ensureStadRead = (s: Save): Stad => (s as any).stad || { ...starterStad(), invested: investedClassic(s.stadiumStage), model: modelOf(s) };
/** Tek işlem: önce tüm kontroller; başarısızlıkta para ve stadyum DEĞİŞMEZ. Taşınabilir ekipman yeni stadyuma geçer ve takasa ikinci kez eklenmez; diğer sistemler eski yatırımın %70'inde değerlendirilip sıfırlanır. */
export function buyModel(s: Save, id: string): { ok: true; paid: number; credit: number; carried: number } | { ok: false; err: string } {
  const pv = previewBuy(s, id); if (!pv.ok) return { ok: false, err: pv.err || 'invalid' }; if (s.money < pv.pay) return { ok: false, err: 'transfer.noMoney' };
  const d = ensureStad(s); const from = d.model; const keep: Record<string, number> = {}; for (const c of pv.carry) keep[c.id] = c.level;
  C.book(s, { cat: 'upgrades', amt: -pv.pay, note: `stadium-model:${id}` });
  d.model = id; d.invested = pv.pay; d.sys = keep; d.traded = true; // yeni yatırım = gerçekten ödenen; takasla gelen değer ikinci kez takasa eklenmez
  d.log.push({ at: Date.now(), kind: 'buy', model: id, from, paid: pv.pay, credit: pv.credit, season: s.season, carried: pv.carry, reset: pv.reset } as any); if (d.log.length > 200) d.log.splice(0, d.log.length - 200);
  C.onStadiumUp(s); return { ok: true, paid: pv.pay, credit: pv.credit, carried: pv.carry.length };
}

/** Etkin kayıt için model tabanlı kapasiteyi ekonomi çekirdeğine bildirir (bilet, bilet kategorileri, gider hesapları aynı kapasiteyi görür). */
export function syncCapacity(s: Save | null) { if (!s || (s as any).pendingClub) { S.setCapOverride(null); return; } S.setCapOverride({ stage: Math.floor(s.stadiumStage), cap: capacityOf(s) }); }
let wired = false;
export function wireStadiumCapacity() { if (wired) return; wired = true; syncCapacity(useStore.getState().save); useStore.subscribe((st) => syncCapacity(st.save)); }
wireStadiumCapacity();

// ---------------------------------------------------------------- 20/64 teknik sistemler
export interface SysCard { def: S.SysDef; level: number; next: number | null; cost: number; hours: number; upkeepNow: number; busy: boolean }
export function systemCards(s: Save): SysCard[] { const d = ensureStadRead(s); const job = active(s, 'stadsys'); return S.STADIUM_SYSTEMS.map((def) => { const lv = Math.min(def.max, d.sys?.[def.id] || 0); return { def, level: lv, next: lv < def.max ? lv + 1 : null, cost: lv < def.max ? S.sysCost(modelOf(s), def, lv) : 0, hours: S.sysHours(lv), upkeepNow: 0, busy: job.some((j) => j.meta.sys === def.id) }; }); }
/** Doğru bakiyeden düşer (kasa defterine 'upgrades'), süreli iş açar; tamamlanınca kalıcı seviye yazılır. Aynı anda tek sistem işi. */
export function startSystem(s: Save, id: string): { ok: true; cost: number } | { ok: false; err: string } {
  const def = S.sysById(id); if (!def) return { ok: false, err: 'unknown_system' }; const d = ensureStad(s); const lv = d.sys[id] || 0; if (lv >= def.max) return { ok: false, err: 'max' };
  if (active(s, 'stadsys').length) return { ok: false, err: 'job_exists' }; const cost = S.sysCost(d.model, def, lv); if (s.money < cost) return { ok: false, err: 'transfer.noMoney' };
  C.book(s, { cat: 'upgrades', amt: -cost, note: `stadsys:${id}:${lv + 1}` }); if (!S.isPortable(id)) d.invested += cost; /* taşınabilir ekipman takas değerine girmez */ const h = S.sysHours(lv);
  jobsOf(s).push({ id: `ss${s.season}-${s.round}-${id}-${lv + 1}`, kind: 'stadsys', label: `${id} ${lv + 1}`, total: h, left: h, ads: 0, prods: 0, done: false, round: s.round, meta: { sys: id, level: lv + 1 } }); return { ok: true, cost };
}

// ---------------------------------------------------------------- 23/64 görünüm (stadyum adı, tribün/koltuk renkleri, LED yazısı, koreografi, arma)
export const LOOK_COLORS = ['#1e6b3a', '#1d4ed8', '#b91c1c', '#7c3aed', '#c2410c', '#0f172a', '#facc15', '#e5e7eb'];
export const CHOREOS: StadLook['choreo'][] = ['none', 'stripes', 'checker', 'wave', 'flag'];
export const DEFAULT_LOOK: StadLook = { tribune: '#1e6b3a', seat: '#e5e7eb', led: '', choreo: 'none' };
export const lookOf = (s: Save): StadLook => ({ ...DEFAULT_LOOK, ...((s as any).stad?.look || {}) });
const cleanText = (v: string, n: number) => String(v || '').replace(/[^\p{L}\p{N} .\-!&]/gu, '').slice(0, n).trim();
/** Ad/LED/renk/koreografi doğrulanır; durum kalıcıdır ve StadiumArt aynı veriyi çizer (gerçek görünüş). Ücretsizdir; spor avantajı yoktur. */
export function setLook(s: Save, patch: Partial<StadLook> & { name?: string }): { ok: true } | { ok: false; err: string } {
  if (patch.tribune !== undefined && !LOOK_COLORS.includes(patch.tribune)) return { ok: false, err: 'invalid_color' }; if (patch.seat !== undefined && !LOOK_COLORS.includes(patch.seat)) return { ok: false, err: 'invalid_color' };
  if (patch.choreo !== undefined && !CHOREOS.includes(patch.choreo)) return { ok: false, err: 'invalid_choreo' }; if (patch.name !== undefined && cleanText(patch.name, 24).length < 3) return { ok: false, err: 'invalid_name' };
  const d = ensureStad(s); const cur = { ...DEFAULT_LOOK, ...(d.look || {}) }; if (patch.tribune !== undefined) cur.tribune = patch.tribune; if (patch.seat !== undefined) cur.seat = patch.seat; if (patch.choreo !== undefined) cur.choreo = patch.choreo; if (patch.led !== undefined) cur.led = cleanText(patch.led, 16);
  d.look = cur; if (patch.name !== undefined) s.club.stadiumName = cleanText(patch.name, 24); return { ok: true };
}

/** 36: inşaat aşaması gerçek iş ilerlemesinden: plan (0–25%) → vinç/tribün inşaatı (25–75%) → bitiriş (75–100%) → tamamlandı. Bitiş tarihi oyun takvimine göre. */
export type BuildPhase = 'plan' | 'crane' | 'finish' | 'done';
export function buildPhase(job: { total: number; left: number; done?: boolean }): { phase: BuildPhase; pct: number } { if (job.done || job.left <= 0) return { phase: 'done', pct: 100 }; const pct = Math.max(0, Math.min(99, Math.round(((job.total - job.left) / Math.max(1, job.total)) * 100))); return { phase: pct < 25 ? 'plan' : pct < 75 ? 'crane' : 'finish', pct }; }
