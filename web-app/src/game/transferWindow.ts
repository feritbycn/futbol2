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
export interface TWRec { season: number; last: number; resolved: Record<string, 1>; counters: Counter[]; log: { day: number; key: string; n: number }[]; seq: number }
export const DEADLINE_BURST = 4; // son gün: rakip kulüplerin ek serbest oyuncu imzası

export function twOf(s: Save): TWRec {
  const a = s as any; const day = calRead(s).day;
  if (!a.tw || a.tw.season !== s.season) { a.tw = { season: s.season, last: a.tw ? -1 : day - 1, resolved: {}, counters: [], log: [], seq: 0 } as TWRec; }
  return a.tw as TWRec;
}
export interface WStatus { day: number; open: boolean; idx: number; from: number; to: number; daysLeft: number; lastDay: boolean; nextOpenIn: number | null; deadlineLabel: string }
export function status(s: Save, day = calRead(s).day): WStatus {
  const W = S.TRANSFER_WINDOWS; const idx = W.findIndex((w) => day >= w.from && day <= w.to);
  if (idx >= 0) { const w = W[idx]; return { day, open: true, idx, from: w.from, to: w.to, daysLeft: w.to - day, lastDay: day === w.to, nextOpenIn: null, deadlineLabel: '23:59' }; }
  const nx = W.findIndex((w) => w.from > day); return { day, open: false, idx: nx, from: nx >= 0 ? W[nx].from : -1, to: nx >= 0 ? W[nx].to : -1, daysLeft: 0, lastDay: false, nextOpenIn: nx >= 0 ? W[nx].from - day : null, deadlineLabel: '23:59' };
}
export const isOpen = (s: Save) => status(s).open;
export type GateKind = 'buy' | 'loan' | 'sell' | 'swap' | 'offer' | 'free' | 'pre' | 'academy';
/** Kural: yalnız kulüplerarası işlemler dönem ister. free/pre/academy her zaman serbest. */
export function gate(s: Save, kind: GateKind): { ok: boolean; err?: string } {
  if (kind === 'free' || kind === 'pre' || kind === 'academy') return { ok: true };
  return status(s).open ? { ok: true } : { ok: false, err: 'transfer.windowClosed' };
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
