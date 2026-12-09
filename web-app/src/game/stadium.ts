import * as S from '@fi/shared';
import type { Save } from './state';
import * as C from './club';
import { useStore } from './store';
import { jobsOf, active } from './jobs';

/** 19/64 Stadyum modeli: model + kalite yıldızı + genel seviye (stadiumStage, sınırsız) ayrı tutulur. Takım düzeyindedir (menajer anahtarı değil). */
export interface StadLog { at: number; kind: 'buy' | 'migrate'; model: string; from?: string; paid: number; credit: number; season: number }
export interface Stad { model: string; invested: number; sys: Record<string, number>; log: StadLog[]; traded: boolean }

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
export const capacityOf = (s: Save) => { const m = S.modelById(modelOf(s)) || S.STADIUM_MODELS[0]; return Math.min(S.physicalCap(m), Math.round(S.capacityOfModel(m.id, s.stadiumStage) * fxOf(s).capacityMul)); };
export const qualityOf = (s: Save) => { const e = C.ensureEco(s); return S.stadiumQuality(S.qualityParts(modelOf(s), (s as any).stad?.sys || {}, e.maint, capacityOf(s))); };
export const starterStad = (): Stad => ({ model: 'neighborhood', invested: 0, sys: {}, log: [], traded: false });
export const addInvested = (s: Save, amt: number) => { ensureStad(s).invested += Math.max(0, Math.round(amt)); };

export interface BuyPreview { ok: boolean; err?: string; model: S.StadiumModel; price: number; credit: number; pay: number; capNow: number; capNew: number }
export function previewBuy(s: Save, id: string): BuyPreview {
  const m = S.modelById(id); const cur = modelOf(s); const empty = { model: m || S.STADIUM_MODELS[0], price: 0, credit: 0, pay: 0, capNow: capacityOf(s), capNew: 0 };
  if (!m) return { ...empty, ok: false, err: 'unknown_model' }; if (m.id === cur) return { ...empty, ok: false, err: 'already_owned', price: m.price };
  const tp = S.tradePreview(ensureStadRead(s).invested, id, { alreadyTraded: false }); const capNew = S.capacityOfModel(id, s.stadiumStage);
  return { ok: tp.ok, err: tp.reason, model: m, price: tp.newPrice, credit: tp.credit, pay: tp.pay, capNow: empty.capNow, capNew };
}
const ensureStadRead = (s: Save): Stad => (s as any).stad || { ...starterStad(), invested: investedClassic(s.stadiumStage), model: modelOf(s) };
/** Tek işlem: önce tüm kontroller; başarısızlıkta para ve stadyum DEĞİŞMEZ. İkinci modele geçerken eski model fiyatı yatırım değerine girer, takas payı yeni yatırım sayılmaz. */
export function buyModel(s: Save, id: string): { ok: true; paid: number; credit: number } | { ok: false; err: string } {
  const pv = previewBuy(s, id); if (!pv.ok) return { ok: false, err: pv.err || 'invalid' }; if (s.money < pv.pay) return { ok: false, err: 'transfer.noMoney' };
  const d = ensureStad(s); const from = d.model;
  C.book(s, { cat: 'upgrades', amt: -pv.pay, note: `stadium-model:${id}` });
  d.model = id; d.invested = pv.pay; // yeni yatırım = gerçekten ödenen; takasla gelen değer ikinci kez takasa eklenmez
  d.log.push({ at: Date.now(), kind: 'buy', model: id, from, paid: pv.pay, credit: pv.credit, season: s.season }); if (d.log.length > 200) d.log.splice(0, d.log.length - 200);
  C.onStadiumUp(s); return { ok: true, paid: pv.pay, credit: pv.credit };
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
  C.book(s, { cat: 'upgrades', amt: -cost, note: `stadsys:${id}:${lv + 1}` }); d.invested += cost; const h = S.sysHours(lv);
  jobsOf(s).push({ id: `ss${s.season}-${s.round}-${id}-${lv + 1}`, kind: 'stadsys', label: `${id} ${lv + 1}`, total: h, left: h, ads: 0, prods: 0, done: false, round: s.round, meta: { sys: id, level: lv + 1 } }); return { ok: true, cost };
}
