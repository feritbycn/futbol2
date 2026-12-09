import * as S from '@fi/shared';
import type { Save } from './state';
import * as C from './club';
import { useStore } from './store';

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
export const capacityOf = (s: Save) => S.capacityOfModel(modelOf(s), s.stadiumStage);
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
