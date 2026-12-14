// 57/64 Transfer dönemi son günü. Tek zaman kaynağı OYUN TAKVİMİ günüdür (calRead); cihaz/sunucu saati hiçbir karara girmez.
// Kapalı dönemde yeni satın alma/kiralama/satış/takas ve gelen teklif kabulü engellenir. İstisnalar: serbest oyuncu (kulübü olmayan), ön sözleşme (sezon sonunda geçerli), akademi.
// Kapanışta bekleyen gelen teklifler ve karşı teklifler kurala göre sona erer (hiçbir şey sessizce işlenmez, haber/kayıt düşer).
import * as S from '@fi/shared';
import type { Save } from './state';
import { MY_ID, clubDef } from './state';
import { calRead } from './calendar';
import * as C from './club';
import * as WM from './worldmkt';

export interface Counter { id: string; playerId: string; name: string; bid: number; price: number; day: number; expires: number }
export interface TWRec { season: number; last: number; resolved: Record<string, 1>; counters: Counter[]; log: { day: number; key: string; n: number }[]; seq: number; freeUsed?: Record<string, number> }
export const DEADLINE_BURST = 4; // son gün: rakip kulüplerin ek serbest oyuncu imzası

export function twOf(s: Save): TWRec {
  const a = s as any; const day = calRead(s).day;
  if (!a.tw || a.tw.season !== s.season) { a.tw = { season: s.season, last: a.tw ? -1 : day - 1, resolved: {}, counters: [], log: [], seq: 0 } as TWRec; }
  return a.tw as TWRec;
}
export interface WStatus { day: number; open: boolean; idx: number; from: number; to: number; daysLeft: number; lastDay: boolean; nextOpenIn: number | null; deadlineLabel: string; kind: 'summer' | 'winter' | 'none'; periodId: string; progress: number; label: string }
/** Kariyer dönemi: merkezi hesap shared/transferCal.careerStatus (yalnız sezon + oyun günü). Ekranlar tarih sabitlemez. */
export function status(s: Save, day = calRead(s).day): WStatus {
  const c = S.careerStatus(s.season, day); const W = S.TRANSFER_WINDOWS; const idx = c.open ? W.findIndex((w) => day >= w.from && day <= w.to) : W.findIndex((w) => w.from > day);
  return { day, open: c.open, idx, from: c.from, to: c.to, daysLeft: c.daysLeft, lastDay: c.lastDay, nextOpenIn: c.nextOpenIn, deadlineLabel: '23:59', kind: c.kind, periodId: c.periodId, progress: c.progress, label: c.label };
}
export const isOpen = (s: Save) => status(s).open;
export type GateKind = 'buy' | 'loan' | 'sell' | 'swap' | 'offer' | 'free' | 'pre' | 'academy';
export const FREE_EXC: S.FreeExceptionCfg = { ...S.DEFAULT_FREE_EXC };
/** Kapalı dönemde serbest oyuncu kaydı istisnası (V4.0.3): oyuncu son kapanıştan ÖNCE serbest kalmış olmalı ve dönem kontenjanı dolmamış olmalı.
 *  Kapanıştan sonra fesih/serbest bırakma ile açılan boşluk kullanılamaz; o oyuncu için sonraki dönem ön anlaşması kalır. */
export function freeException(s: Save, playerId?: string): { ok: boolean; err?: string } {
  if (!playerId) return { ok: false, err: 'transfer.windowClosed' }; const day = calRead(s).day; const W = S.TRANSFER_WINDOWS; const lastClose = W.filter((w) => w.to < day).reduce((m, w) => Math.max(m, w.to), -1e9);
  const hist = WM.historyOf(s, playerId); const rel = [...hist].reverse().find((h) => h.kind === 'release' && h.season === s.season); const freedAt = rel ? (rel.day ?? day) : -1e9; // kayıtlı gün yoksa en kötü varsayım: bugün
  const t = twOf(s); const used = (t.freeUsed ||= {})[String(lastClose)] || 0; const r = S.freeExceptionOk({ freedAt, lastCloseAt: lastClose, used }, FREE_EXC);
  return r.ok ? { ok: true } : { ok: false, err: r.err === 'freed_after_close' ? 'transfer.freeAfterClose' : r.err === 'quota_full' ? 'transfer.freeQuota' : 'transfer.windowClosed' };
}
/** Başarılı kapalı-dönem serbest kaydını kontenjana işler. */
export function noteFree(s: Save) { if (status(s).open) return; const day = calRead(s).day; const lastClose = S.TRANSFER_WINDOWS.filter((w) => w.to < day).reduce((m, w) => Math.max(m, w.to), -1e9); const u = (twOf(s).freeUsed ||= {}); u[String(lastClose)] = (u[String(lastClose)] || 0) + 1; }
/** Kural: yalnız kulüplerarası işlemler dönem ister. pre/academy her zaman serbest; free kapalı dönemde yalnız istisna şartlarıyla. */
export function gate(s: Save, kind: GateKind, playerId?: string): { ok: boolean; err?: string } {
  if (kind === 'pre' || kind === 'academy') return { ok: true };
  if (status(s).open) return { ok: true };
  if (kind === 'free') return freeException(s, playerId);
  return { ok: false, err: 'transfer.windowClosed' };
}
/** Gelen teklif son tarihi (oyun günü). Kapanış günü sonunda sona erer. */
export const expired = (s: Save, o: { expires?: number }) => o.expires != null && calRead(s).day > o.expires;

// ---- pazarlık (karşı teklif bekleyen) ----
export function registerCounter(s: Save, playerId: string, bid: number, price: number): Counter | null {
  const st = status(s); if (!st.open) return null; const t = twOf(s); const p = WM.playerOf(s, playerId); if (!p) return null;
  const old = t.counters.find((x) => x.playerId === playerId); if (old) { old.bid = bid; old.price = price; old.day = st.day; return old; }
  const c: Counter = { id: `CT${s.season}-${++t.seq}`, playerId, name: p.name, bid, price, day: st.day, expires: st.to }; t.counters.push(c); return c;
}
export const countersOf = (s: Save) => twOf(s).counters.filter((c) => !expired(s, c));
export function acceptCounter(s: Save, id: string): { ok: boolean; err?: string } {
  const t = twOf(s); const c = t.counters.find((x) => x.id === id); if (!c) return { ok: false, err: 'common.error' };
  if (expired(s, c)) { t.counters = t.counters.filter((x) => x !== c); return { ok: false, err: 'transfer.windowClosed' }; }
  const own = WM.ownerOf(s, c.playerId); const kind = own === null ? 'free' : 'buy'; const r = WM.signFrom(s, c.playerId, c.price, kind); if (r.ok) t.counters = t.counters.filter((x) => x.playerId !== c.playerId); return r;
}
export const withdrawCounter = (s: Save, id: string) => { const t = twOf(s); const n = t.counters.length; t.counters = t.counters.filter((x) => x.id !== id); return t.counters.length < n; };

// ---- rakip transfer haberleri (gerçek WM kaydından) ----
export interface RivalMove { id: string; name: string; from: string | null; to: string; fee: number; round: number; kind: string }
export function rivalMoves(s: Save, limit = 8): RivalMove[] {
  const out: RivalMove[] = []; const w = WM.wmOf(s) as any;
  for (const [id, m] of Object.entries<any>(w.moves)) { const h = m.hist?.[m.hist.length - 1]; if (!h || h.season !== s.season || h.to === MY_ID || h.from === MY_ID || !h.to || h.kind === 'release') continue; const p = WM.playerOf(s, id); if (p) out.push({ id, name: p.name, from: h.from, to: h.to, fee: h.fee, round: h.round, kind: h.kind }); }
  return out.sort((a, b) => b.round - a.round || b.fee - a.fee || a.id.localeCompare(b.id)).slice(0, limit);
}
const news = (s: Save, key: string, tone: 'pos' | 'neg' | 'neu', icon: string, p: Record<string, string | number>, ev: string) => S.pushNews(C.ensureEco(s), { key, tone, icon, cat: 'club', go: 'transferWindow', p, ev } as any, s.season, s.round, true);

// ---- günlük işlem: kaçırılan günler sırayla bir kez işlenir ----
function processDay(s: Save, d: number) {
  const t = twOf(s); S.TRANSFER_WINDOWS.forEach((w, i) => {
    if (d === w.to && !t.resolved[`dl${i}`]) { t.resolved[`dl${i}`] = 1; const n = WM.botTransfers(s, s.marketSeed + 900 + i, DEADLINE_BURST); t.log.push({ day: d, key: 'deadline', n }); news(s, 'news.tw.deadline', 'neu', 'swap', { n }, `dl:${s.season}:${i}`); }
    if (d === w.to + 1 && !t.resolved[`cl${i}`]) { t.resolved[`cl${i}`] = 1; const so = (s.offers || []).length; const sc = t.counters.length; s.offers = (s.offers || []).filter((o) => !(o.expires != null && o.expires <= w.to)); const dropped = so - (s.offers || []).length; t.counters = t.counters.filter((c) => c.expires > w.to); t.log.push({ day: d, key: 'closed', n: dropped + sc }); news(s, 'news.tw.closed', 'neg', 'clock', { offers: dropped, counters: sc }, `cl:${s.season}:${i}`); }
  });
}
/** Takvim ilerledikçe çağrılır (advanceDay, onMatchDone, tur sonu). Geriye gitmez, aynı gün iki kez işlenmez. */
export function process(s: Save) {
  const t = twOf(s); const now = calRead(s).day; for (let d = t.last + 1; d <= now; d++) { processDay(s, d); t.last = d; }
}
/** Mevcut bir teklife dönem sonu tarihi ekler (genOffers). Kapalı dönemde teklif üretilmez. */
export function stampOffers(s: Save) { const st = status(s); if (!st.open) { s.offers = []; return; } for (const o of s.offers || []) if (o.expires == null) o.expires = st.to; }
