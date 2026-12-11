// 18/20: sözleşme durumları, ayrılacaklar, ilk 11 uyarısı, TD sözleşmesi, 10/5/1 gün bildirim aşamaları.
import type { Save, } from './state';
import { once } from './state';
import * as K from './contracts';
import * as C from './club';
import * as Coach from './coach';
import { SC } from './seasonCfg';

export type CSt = 'pending' | 'sent' | 'counter' | 'accepted' | 'refused' | 'leaving' | 'renewed';
export interface CRec { st: CSt; season: number; salary?: number; seasons?: number }
export const cstat = (s: Save) => ((s as any).cstat ||= {}) as Record<string, CRec>;
/** Bu sezonun durumu; kayıt yoksa 'pending' (yenilenmesi gereken) — sözleşmesi uzamış ama kayıtsız oyuncu için 'renewed'. */
export function stateOf(s: Save, id: string): CSt {
  const r = cstat(s)[id]; const p = s.players.find((x) => x.id === id);
  if (r && r.season === s.season) { if ((r.st === 'accepted' || r.st === 'renewed') && p && p.contract.seasonsLeft > 1) return 'renewed'; if (r.st !== 'accepted' && r.st !== 'renewed') return r.st; }
  return 'pending';
}
export function setState(s: Save, id: string, st: CSt, extra: Partial<CRec> = {}) { cstat(s)[id] = { st, season: s.season, ...extra }; }
/** Yenilemeyeceğim işareti (geri alınabilir). */
export function setLeaving(s: Save, id: string, on: boolean): boolean { const p = s.players.find((x) => x.id === id); if (!p || p.contract.seasonsLeft > 1) return false; if (on) setState(s, id, 'leaving'); else delete cstat(s)[id]; return true; }
/** Tek oyuncuya teklif; durum kaydı tutulur. Karşı teklifte talep saklanır, ret yeniden denemeyi manipüle edemez (talep saf fonksiyon). */
export function offerOne(s: Save, id: string, salary: number, seasons: number) {
  const r = K.offer(s, id, { salary, seasons });
  if (r.status === 'accepted') setState(s, id, 'accepted', { salary: r.salary, seasons }); else if (r.status === 'counter') setState(s, id, 'counter', { salary: r.salary, seasons }); else setState(s, id, 'refused');
  return r;
}
export const STATE_TXT: Record<CSt, [string, string]> = { pending: ['Bekliyor', 'Pending'], sent: ['Teklif Gönderildi', 'Offer sent'], counter: ['Karşı Teklif', 'Counter-offer'], accepted: ['Kabul', 'Accepted'], refused: ['Ret', 'Refused'], leaving: ['Yenilenmeyecek', 'Not renewing'], renewed: ['Yenilendi', 'Renewed'] };

/** Sezon sonunda ayrılacaklar: sözleşmesi bitiyor ve yenilenmemiş (kiralıklar hariç). */
export const leavers = (s: Save) => s.players.filter((p) => (p as any)._loanLeft == null && p.contract.seasonsLeft <= 1);
const avg = (xs: number[]) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : 0);
/** İlk 11'den ayrılanlar yerine kalan en iyi yedekler konarak tahmini takım gücü (ilk 11 GEN ort.). */
export function impact(s: Save) {
  const L = new Set(leavers(s).map((p) => p.id)); const xi = s.players.filter((p) => s.lineupIds.includes(p.id)); const before = avg(xi.map((p) => p.ovr));
  const pool = s.players.filter((p) => !L.has(p.id) && !s.lineupIds.includes(p.id) && !(p as any)._loanedOut).sort((a, b) => b.ovr - a.ovr); const used = new Set<string>(); const after: number[] = [];
  for (const p of xi) { if (!L.has(p.id)) { after.push(p.ovr); continue; } const rep = pool.find((x) => !used.has(x.id) && x.position === p.position) || pool.find((x) => !used.has(x.id)); if (rep) { used.add(rep.id); after.push(rep.ovr); } }
  return { before, after: avg(after), xiLeaving: xi.filter((p) => L.has(p.id)), count: L.size };
}
export interface Gate { block: 'noGK' | 'tooFew' | null; leavers: ReturnType<typeof leavers>; xi: number; after: number; powerBefore: number; powerAfter: number }
/** Yeni sezon başlatma kapısı: kalan kadroda kaleci yoksa veya oyuncu sayısı 11'den azsa engelle. (Asgari kadro dolgusu mevcut kuralla serbest oyunculardan yapılır.) */
export function gate(s: Save): Gate {
  const lv = leavers(s); const rest = s.players.filter((p) => !lv.includes(p)); const im = impact(s);
  const block = rest.filter((p) => p.position === 'GK').length === 0 ? 'noGK' : rest.length < 11 ? 'tooFew' : null;
  return { block, leavers: lv, xi: im.xiLeaving.length, after: rest.length, powerBefore: im.before, powerAfter: im.after };
}
/** Bitişe kalan gün → bildirim aşaması (10/5/1/0). Aşama değişince imza değişir → tekilleştirilmiş; atlanan aşamalar tek bildirime iner. */
export const milestone = (d: number): 10 | 5 | 1 | 0 | null => (d <= 0 ? 0 : d <= SC.warnDays[2] ? 1 : d <= SC.warnDays[1] ? 5 : d <= SC.warnDays[0] ? 10 : null);
export function warnInfo(s: Save): { m: 10 | 5 | 1 | 0; list: ReturnType<typeof leavers> } | null {
  const list = s.players.filter((p) => (p as any)._loanLeft == null && p.contract.seasonsLeft >= 1 && milestone(K.daysLeft(s, p)) != null && p.contract.seasonsLeft <= 1);
  if (!list.length) return null; const m = Math.min(...list.map((p) => milestone(K.daysLeft(s, p)) as number)) as 10 | 5 | 1 | 0; return { m, list: list.sort((a, b) => K.daysLeft(s, a) - K.daysLeft(s, b)) };
}
/** TD sözleşmesi: devam ediyorsa ücret yok; son sezonda yenile (kısa imza bedeli: maaşın 2 katı, bir kez) veya yeni TD seç. */
export function coachContract(s: Save) { const c = Coach.coachSt(s).cur; if (!c) return null; const ending = c.seasonsLeft <= 1; const raise = Coach.winPct(c.rec) >= 50 && c.rec.m >= 5 ? 1.05 : 1; const req = Math.round((c.salary * raise) / 10) * 10; return { c, ending, req, fee: req * 2, seasonsLeft: Math.max(1, c.seasonsLeft) }; }
export function renewCoach(s: Save, seasons: 1 | 2): { ok: boolean; err?: string } {
  const q = coachContract(s); if (!q) return { ok: false, err: 'noCoach' }; if (!q.ending) return { ok: false, err: 'notEnding' };
  if (!once(s, `coach${q.c.id}:${s.season}`, 'renew')) return { ok: false, err: 'dup' };
  if (s.money < q.fee) { const m = (s as any).ops as Record<string, 1>; delete m[`coach${q.c.id}:${s.season}:renew`]; return { ok: false, err: 'transfer.noMoney' }; }
  C.book(s, { cat: 'staff', amt: -q.fee, key: `coachrenew:${q.c.id}:${s.season}`, note: 'coachRenew' } as any); q.c.salary = q.req; q.c.seasonsLeft = Math.max(1, q.c.seasonsLeft) + seasons; return { ok: true };
}

/** Toplu yenileme önizlemesi: "yenilemeyeceğim" işaretlenmeyen ayrılacaklar, 2 sezonluk talep + imza primi (maaşın 2 katı). */
export function renewAllPlan(s: Save) {
  const list = leavers(s).filter((p) => stateOf(s, p.id) !== 'leaving' && p.contract.seasonsLeft + 2 <= 5).sort((a, b) => b.ovr - a.ovr);
  const rows = list.map((p) => { const salary = K.demand(s, p, 2); return { p, salary, fee: Math.round(salary * 2) }; });
  return { rows, total: rows.reduce((a, r) => a + r.fee, 0), weekly: rows.reduce((a, r) => a + r.salary, 0) };
}
/** Toplu yenileme: en yüksek GEN'den başlayarak talep edilen maaşla 2 sezon; bakiye yetmeyen oyuncuda durur (kalanlar ayrılacak listesinde kalır). Her oyuncu tek ödeme (anahtarlı). */
export function renewAll(s: Save): { done: number; failed: number; spent: number } {
  const m0 = s.money; let done = 0, failed = 0;
  for (const r of renewAllPlan(s).rows) { if (s.money < r.fee) { failed++; continue; } const res = offerOne(s, r.p.id, r.salary, 2); if (res.status === 'accepted') done++; else failed++; }
  return { done, failed, spent: Math.max(0, m0 - s.money) };
}
