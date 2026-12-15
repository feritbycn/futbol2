// Teknik direktör ekonomisi: piyasa değeri, maaş, doğrudan satış. Tüm katsayılar yönetim panelinden (ECO.td) gelir.
import * as S from '@fi/shared';
import type { Save } from './state';
import * as C from './club';
import { ECO } from './ecoCfg';
import { liveMatchId } from './live';
import { coachSt, GEN_RANGE, severance, type Coach } from './coach';
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
/** Yıldız aralığı içinde GEN'e göre ÜSTEL (yüksek güçte hızlanan) taban değer. */
export function tdBase(gen: number, stars: number): number {
  const st = clamp(Math.round(stars), 1, 5); const [min, max] = ECO.td.star[String(st)]; const [lo, hi] = GEN_RANGE[st]; const t = clamp((gen - lo) / Math.max(1, hi - lo), 0, 1);
  return Math.round(min * Math.pow(max / min, Math.pow(t, 1.3)));
}
/** Piyasa değeri: GEN + yıldız + uzmanlık sayısı + seviye + başarı/deneyim. Yıldız aralığına kenetlenir. */
export function tdValue(c: Pick<Coach, 'gen' | 'stars' | 'level' | 'rec'> & { sp12?: string[] }): number {
  const st = clamp(Math.round(c.stars), 1, 5); const [min, max] = ECO.td.star[String(st)]; const n = Math.max(1, (c.sp12 || []).length);
  const succ = Math.min(1, (c.rec?.cups || 0) / 4 + (c.rec && c.rec.m >= 10 ? (c.rec.w / c.rec.m) / 2 : 0));
  const f = (1 + ECO.td.specCoef * (n - 1)) * (1 + Math.min(0.3, ECO.td.levelCoef * Math.max(0, (c.level || 1) - 1))) * (1 + ECO.td.expCoef * succ);
  return Math.round(clamp(tdBase(c.gen, st) * f, min, max) * ECO.gen.transferMult);
}
/** Maç başı ücret: değerin küçük bir oranı (yönetilebilir); ücret çarpanı genel ekonomiden. */
export const tdSalary = (gen: number, stars: number) => Math.max(1, Math.round(tdBase(gen, stars) * ECO.td.salaryRate * ECO.gen.wageMult));
export interface Quote { value: number; pct: number; gross: number; fee: number; severance: number; net: number; active: boolean }
/** Doğrudan satış teklifi: piyasanın %50–70'i (kimliğe göre deterministik; yeniden zar atılamaz). Aktif TD ise fesih bedeli de düşer. */
export function saleQuote(s: Save, c: Coach): Quote {
  const st = coachSt(s); const active = st.cur?.id === c.id; const value = tdValue(c); const span = Math.max(0, ECO.td.sellMaxPct - ECO.td.sellMinPct); const pct = ECO.td.sellMinPct + (span ? S.hashString(`tdsell:${c.id}`) % (span + 1) : 0);
  const gross = Math.round((value * pct) / 100); const fee = Math.round((gross * ECO.td.sellFeePct * ECO.gen.saleFeeMult) / 100); const sev = active ? severance(c) : 0; return { value, pct, gross, fee, severance: sev, net: Math.max(0, gross - fee - sev), active };
}
export const salesThisSeason = (s: Save) => ((coachSt(s) as any).sales || []).filter((x: any) => x.season === s.season).length;
export interface SaleRes { ok: boolean; err?: string; quote?: Quote; op?: { opId: string; coachId: string; name: string; gen: number; stars: number; gross: number; deduction: number; severance: number; net: number; active: boolean; balBefore: number; balAfter: number } }
/** Atomik satış (tek mutate içinde): TD listeden çıkar, aktifse görev boşalır, para defterine bir kez yazılır. Aynı TD ikinci kez satılamaz. */
export function sellCoach(s: Save, coachId: string, expectNet?: number): SaleRes {
  if (liveMatchId()) return { ok: false, err: 'in_match' }; const st = coachSt(s) as any; const owned = st.owned.findIndex((x: Coach) => x.id === coachId); const isCur = st.cur?.id === coachId; if (owned < 0 && !isCur) return { ok: false, err: 'unknown' };
  if (ECO.td.sellPerSeason <= salesThisSeason(s)) return { ok: false, err: 'season_limit' };
  const c: Coach = isCur ? st.cur : st.owned[owned]; const q = saleQuote(s, c); if (expectNet != null && expectNet !== q.net) return { ok: false, err: 'price_changed', quote: q };
  const key = `coachsale:${c.id}:${s.season}`; const bal0 = s.money; if (!C.book(s, { cat: 'staff', amt: q.net, key, note: 'coachsale' } as any) && q.net > 0) return { ok: false, err: 'duplicate' };
  if (isCur) st.cur = null; else st.owned.splice(owned, 1); (st.sales ||= []).unshift({ season: s.season, round: s.round, id: c.id, name: c.name, gen: c.gen, stars: c.stars, gross: q.gross, deduction: q.fee + q.severance, net: q.net, active: q.active }); if (st.sales.length > 100) st.sales.length = 100;
  return { ok: true, quote: q, op: { opId: `TS-${s.season}-${s.round}-${c.id}`, coachId: c.id, name: c.name, gen: c.gen, stars: c.stars, gross: q.gross, deduction: q.fee, severance: q.severance, net: q.net, active: q.active, balBefore: bal0, balAfter: s.money } };
}
/** Satış sonrası gerçek olayı sunucuya bildir (idempotent). Başarısızlık satışı geri almaz; yerel kayıt esastır. */
export async function reportSale(op: NonNullable<SaleRes['op']>) { try { const { api, getSess } = await import('./online'); if (!getSess()) return; await api('POST', '/api/me/td/sale', op); } catch { /* sessiz */ } }
