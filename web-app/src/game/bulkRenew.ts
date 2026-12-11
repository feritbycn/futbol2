// 17/20: toplu sözleşme yenileme. Yerel (demo) otorite bu modüldür; her oyuncu tek tek doğrulanır, parti işlem anahtarı ve oyuncu uygunluğu çift tıklamada çift ücreti engeller.
import type { Save } from './state';
import { once } from './state';
import * as K from './contracts';
import { SC } from './seasonCfg';

export const BULK_SEASONS = 2; const bs = () => SC.bulkSeasons;
export interface Quote { id: string; cur: number; req: number; pct: number; seasons: number; sign: number }
export type Outcome = 'renewed' | 'counter' | 'noMoney' | 'notEligible' | 'refused';
export interface BulkResult { id: string; name: string; outcome: Outcome; salary?: number; fee?: number }
/** Yenilenmesi gereken (son sözleşme sezonu) oyuncular. */
export const eligible = (s: Save) => K.renewalList(s).map((r) => r.p);
/** Zam yüzdesi: talep edilen YENİ haftalık maaşın MEVCUT maaşa oranı (zam bir kez; talep zaten nihai yeni maaştır). */
export function quote(s: Save, id: string, seasons = bs()): Quote | null {
  const p = s.players.find((x) => x.id === id); if (!p) return null; const cur = p.contract.salary, req = K.demand(s, p, seasons);
  return { id, cur, req, pct: cur > 0 ? Math.round((req / cur - 1) * 100) : 0, seasons, sign: Math.round(req * 2) };
}
export interface Preview { n: number; curTotal: number; newTotal: number; diff: number; signTotal: number; yearly: number; seasons: number; afford: boolean }
export function preview(s: Save, ids: string[], seasons = bs()): Preview {
  const qs = ids.map((i) => quote(s, i, seasons)).filter(Boolean) as Quote[]; const curTotal = qs.reduce((a, q) => a + q.cur, 0), newTotal = qs.reduce((a, q) => a + q.req, 0), signTotal = qs.reduce((a, q) => a + q.sign, 0);
  return { n: qs.length, curTotal, newTotal, diff: newTotal - curTotal, signTotal, yearly: (newTotal - curTotal) * 52, seasons, afford: s.money >= signTotal };
}
/** Seçilenleri yenile. Aynı `batchId` ikinci kez çalışmaz; yenilenmiş oyuncu uygun listeden düşer (çift ücret yok). Yalnız imza primi tahsil edilir (gelecek haftaların maaşı peşin alınmaz). */
export function applyBulk(s: Save, ids: string[], batchId: string, seasons = bs()): { ran: boolean; results: BulkResult[] } {
  if (!once(s, `bulk:${batchId}`, 'run')) return { ran: false, results: [] };
  const ok = new Set(eligible(s).map((p) => p.id)); const out: BulkResult[] = [];
  for (const id of [...new Set(ids)]) {
    const p = s.players.find((x) => x.id === id); if (!p) continue;
    if (!ok.has(id)) { out.push({ id, name: p.name, outcome: 'notEligible' }); continue; }
    const q = quote(s, id, seasons)!; const m0 = s.money; const r = K.offer(s, id, { salary: q.req, seasons });
    if (r.status === 'accepted') out.push({ id, name: p.name, outcome: 'renewed', salary: r.salary, fee: m0 - s.money });
    else if (r.status === 'counter') out.push({ id, name: p.name, outcome: 'counter', salary: r.salary });
    else out.push({ id, name: p.name, outcome: r.err === 'transfer.noMoney' ? 'noMoney' : 'refused' });
  }
  return { ran: true, results: out };
}
