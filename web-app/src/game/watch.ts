// 59/64 Transfer takip ve karşılaştırma. Favori listesi KALICI oyuncu kimliğine bağlıdır (s.watchlist): pazar yenilense, oyuncu pazardan çıksa
// ya da başka kulübe geçse de kaybolmaz; oyuncu dünya kaydından çözülür. Fiyat değişimi bildirimi isteğe bağlıdır ve yalnız GERÇEK piyasa değeri değişiminden üretilir.
import * as S from '@fi/shared';
import type { Player } from '@fi/shared';
import type { Save } from './state';
import { MY_ID, clubDef } from './state';
import * as WM from './worldmkt';
import * as C from './club';

export interface WInfo { price: number; ovr: number; since: number; last: number }
export interface WRec { info: Record<string, WInfo>; notify: boolean }
export const THRESHOLD = 0.05; // %5 ve üzeri değişim bildirilir
export const wOf = (s: Save): WRec => { const a = s as any; return (a.watchRec ||= { info: {}, notify: false } as WRec); };
export const ids = (s: Save) => s.watchlist || [];
export function isWatched(s: Save, id: string) { return ids(s).includes(id); }
/** Takip et / bırak (kimlik bazlı). Takibe alırken fiyat/GEN anlık görüntüsü tutulur. */
export function toggle(s: Save, id: string): boolean {
  const w = (s.watchlist ||= []); const i = w.indexOf(id); const r = wOf(s);
  if (i >= 0) { w.splice(i, 1); delete r.info[id]; return false; }
  const p = WM.playerOf(s, id); w.push(id); if (p) r.info[id] = { price: Math.round(p.marketValue), ovr: p.ovr, since: s.season, last: Math.round(p.marketValue) }; return true;
}
export interface Row { id: string; p: Player | null; club: string | null | undefined; clubName: string; mine: boolean; listed: boolean; price: number | null; since: number | null; delta: number | null }
/** Favori satırları: pazar listesine bağlı DEĞİL; dünya kaydından çözülür. */
export function rows(s: Save, o: { q?: string; pos?: string; minOvr?: number; maxPrice?: number } = {}): Row[] {
  const q = (o.q || '').trim().toLowerCase(); const r = wOf(s); const out: Row[] = [];
  for (const id of ids(s)) { const p = WM.playerOf(s, id) || null; if (!p) { if (!q && !o.pos && !o.minOvr) out.push({ id, p: null, club: undefined, clubName: '', mine: false, listed: false, price: null, since: null, delta: null }); continue; }
    if (q && !p.name.toLowerCase().includes(q)) continue; if (o.pos && o.pos !== 'ALL' && S.posGroup(p.position) !== o.pos) continue; if (o.minOvr && p.ovr < o.minOvr) continue; if (o.maxPrice != null && p.marketValue > o.maxPrice) continue;
    const own = WM.ownerOf(s, id); const info = r.info[id]; out.push({ id, p, club: own, clubName: own === MY_ID ? s.club.name : own ? clubDef(s, own).name : '', mine: own === MY_ID, listed: s.market.some((x) => x.id === id), price: Math.round(p.marketValue), since: info?.since ?? null, delta: info ? Math.round(p.marketValue) - info.price : null }); }
  return out.sort((a, b) => (b.p?.ovr ?? 0) - (a.p?.ovr ?? 0) || a.id.localeCompare(b.id));
}
export interface CmpRow { key: string; a: number | string; b: number | string; better: 'a' | 'b' | null }
export interface Cmp { a: Player; b: Player; rows: CmpRow[]; mixed: boolean }
const win = (a: number, b: number, lowerBetter = false): 'a' | 'b' | null => (a === b ? null : (lowerBetter ? a < b : a > b) ? 'a' : 'b');
/** İki oyuncuyu yan yana karşılaştırır: yaş, mevki, GEN, potansiyel, 6 yüz özelliği, maaş, değer, sözleşme. Farklı mevki grubunda yalnız ortak ölçülebilenler (GK ve saha oyuncusu özellikleri karıştırılmaz). */
export function compare(s: Save, aId: string, bId: string): Cmp | null {
  const a = WM.playerOf(s, aId), b = WM.playerOf(s, bId); if (!a || !b || aId === bId) return null; const rows: CmpRow[] = [];
  rows.push({ key: 'age', a: a.age, b: b.age, better: win(a.age, b.age, true) }); rows.push({ key: 'pos', a: a.position, b: b.position, better: null });
  rows.push({ key: 'ovr', a: a.ovr, b: b.ovr, better: win(a.ovr, b.ovr) }); rows.push({ key: 'pot', a: a.potential, b: b.potential, better: win(a.potential, b.potential) });
  const mixed = (a.position === 'GK') !== (b.position === 'GK'); const fa = S.faceStats(a), fb = S.faceStats(b);
  if (!mixed) fa.forEach((x, i) => rows.push({ key: x.key, a: x.v, b: fb[i].v, better: win(x.v, fb[i].v) })); else { const pa = S.faceStats(a).find((x) => /pace|spd/.test(x.key))!, pb = fb.find((x) => /pace|spd/.test(x.key))!; rows.push({ key: 'pace', a: pa.v, b: pb.v, better: win(pa.v, pb.v) }); }
  rows.push({ key: 'salary', a: a.contract.salary, b: b.contract.salary, better: win(a.contract.salary, b.contract.salary, true) }); rows.push({ key: 'value', a: Math.round(a.marketValue), b: Math.round(b.marketValue), better: win(Math.round(a.marketValue), Math.round(b.marketValue), true) });
  rows.push({ key: 'contract', a: a.contract.seasonsLeft, b: b.contract.seasonsLeft, better: win(a.contract.seasonsLeft, b.contract.seasonsLeft) });
  return { a, b, rows, mixed };
}
export const setNotify = (s: Save, on: boolean) => { wOf(s).notify = on; };
/** Gerçek piyasa değeri değişimini haber/bildirim yapar (yalnız isteğe bağlı açıksa). Eşik %5, olay anahtarı ile bir kez. Dönen: üretilen haber sayısı. */
export function sync(s: Save): number {
  const r = wOf(s); let n = 0;
  for (const id of ids(s)) { const p = WM.playerOf(s, id); const info = r.info[id]; if (!p) continue; if (!info) { r.info[id] = { price: Math.round(p.marketValue), ovr: p.ovr, since: s.season, last: Math.round(p.marketValue) }; continue; }
    const cur = Math.round(p.marketValue); if (!info.last || Math.abs(cur - info.last) / info.last < THRESHOLD) continue; const up = cur > info.last;
    if (r.notify && S.pushNews(C.ensureEco(s), { key: up ? 'news.watch.up' : 'news.watch.down', tone: up ? 'pos' : 'neg', icon: 'trend', cat: 'club', go: 'watchlist', p: { name: p.name, from: info.last, to: cur }, ev: `wp:${id}:${cur}` } as any, s.season, s.round, true)) n++;
    info.last = cur; }
  return n;
}
