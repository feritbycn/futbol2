// V3.7: maç tekrarı — orijinal maç olaylarının DEĞİŞMEZ kaydı. Tekrar izleme salt okunurdur: kayıt yalnız maç kesinleşirken (tek yetkili işlem) yazılır; izleme hiçbir kariyer verisini değiştirmez.
import { unpack, packAsync } from './packStore';
import * as PL from './posLib';
import type { MatchResult } from '@fi/match-engine';
import type { Save } from './state';
import { clubDef, MY_ID } from './state';
import * as KC from './coach';
import { FORMATIONS } from '@fi/shared';

export const REPLAY_SCHEMA = 2; export const ENGINE_VERSION = 'v3.5';
export type Comp = { kind: 'league' | 'cup' | 'clan' | 'friendly'; name: string };
export interface RepEv { i: number; t: number; m: number; x?: number; h: number; ty: string; sd: 'home' | 'away'; p?: string; a?: string; o?: string; vid?: string; av?: string; px?: number; py?: number; sc?: [number, number]; d?: Record<string, number | string | boolean> }
export interface RepPlayer { id: string; n: string; pos: string; st: 0 | 1; rt: number }
export interface Rec {
  v: number; key: string; season: number; round: number; fixtureId: string; comp: Comp; playedAt: number; engine: string; quality: 'events';
  home: { id: string; name: string; short: string }; away: { id: string; name: string; short: string }; mine: 'home' | 'away';
  score: [number, number]; pens?: [number, number]; extraTime: boolean; ticks: number; coach: { home: string | null; away: string | null };
  names: Record<string, string>; players: { home: RepPlayer[]; away: RepPlayer[] };
  stats: { shots: [number, number]; onT: [number, number]; corners: [number, number]; fouls: [number, number]; poss: number; yellow: [number, number]; red: [number, number] };
  ev: RepEv[];
  /** v2: motorun kaydettiği top konumları [tik, x, y, 0=ev|1=dep] (olay dışı 'attack/counter/throwIn' dahil); gerçek oyuncu hareketi YOK */
  bt?: [number, number, number, 0 | 1][];
  /** v2: başlangıç 11'inden türetilen diziliş (temsili yerleşim için) */
  form?: { home: string; away: string };
}
export interface Store { rec: Record<string, Rec>; order: string[]; fav: Record<string, 1> }
export const CFG = { maxRecords: 100 }; // arşiv politikası: son N maç (favoriler hariç); yönetimden ayarlanabilir, kullanıcı kaydı habersiz silinmez (eski kayıtlar için 'Tekrar kaydı yok' gösterilir)
// Arşiv kayıt dosyasının DIŞINDA tutulur: her mutate'te kopyalanıp yazılmaz (donma/kota). Ayrı anahtar + geciktirilmiş yazma.
const MEM: Record<string, Store> = {}; const timers: Record<string, any> = {};
const SKEY = (s: Save) => `fi.replay.v37.${(s as any).username || 'x'}`;
export const st = (s: Save): Store => {
  const a = s as any; const k = SKEY(s); let m = MEM[k];
  if (!m) { try { const raw = typeof localStorage !== 'undefined' ? unpack(localStorage.getItem(k)) : null; if (raw) m = JSON.parse(raw); } catch { /* */ } m ||= { rec: {}, order: [], fav: {} }; MEM[k] = m; }
  if (a.v37) { for (const x of Object.keys(a.v37.rec || {})) m.rec[x] ||= a.v37.rec[x]; for (const x of a.v37.order || []) if (!m.order.includes(x)) m.order.push(x); Object.assign(m.fav, a.v37.fav || {}); delete a.v37; flush(s); } // eski kayıttan taşı
  return m;
};
export const flush = (s: Save) => { const k = SKEY(s); clearTimeout(timers[k]); timers[k] = setTimeout(() => { void (async () => { try { if (typeof localStorage === 'undefined' || !MEM[k]) return; const raw = JSON.stringify(MEM[k]); const v = raw.length > 20_000 ? await packAsync(raw) : raw; /* sıkıştırırken daha yeni kayıt gelmişse o yazar */ if (MEM[k] && JSON.stringify(MEM[k]).length === raw.length) localStorage.setItem(k, v); } catch { /* kota dolu: arşiv bellekte kalır, kariyer etkilenmez */ } })(); }, 1500); };
export const wipeAll = () => { for (const k of Object.keys(MEM)) { delete MEM[k]; try { localStorage.removeItem(k); } catch { /* */ } } };
const SKIP = new Set(['throwIn', 'tired', 'counter', 'attack', 'tactic', 'advantage']);
export const KEY_TYPES = new Set(['goal', 'penaltyAwarded', 'penaltyScored', 'penaltyMissed', 'penaltySaved', 'penaltyCancelled', 'goalDisallowed', 'varReview', 'varDecision', 'red', 'secondYellow', 'injury', 'sub', 'halftime', 'fulltime', 'extraTime', 'shootoutKick']);
export const SUMMARY_TYPES = new Set(['goal', 'penaltyAwarded', 'penaltyScored', 'penaltyMissed', 'penaltySaved', 'goalDisallowed', 'varDecision', 'red', 'secondYellow', 'halftime', 'fulltime', 'save', 'post', 'bigChance']);
export const keyOf = (s: Save, fixtureId: string) => `s${s.season}:${fixtureId}`;
/** Maç kesinleşirken çağrılır (tek sefer, anahtarlı). Orijinal motor olayları sırasıyla, eventId = sıra numarası. */
export function record(s: Save, fx: { id: string; home: string; away: string; round: number }, res: MatchResult, comp: Comp, now = Date.now(), ext?: { home: { id: string; name: string; short: string; crest?: string }; away: { id: string; name: string; short: string; crest?: string } }): string {
  const S = st(s); const key = keyOf(s, fx.id); if (S.rec[key]) return key; const names: Record<string, string> = {}; const ev: RepEv[] = []; let i = 0;
  const bt: [number, number, number, 0 | 1][] = []; for (const e of res.events) { if (e.x != null && e.y != null && e.type !== 'tactic') { const b = bt[bt.length - 1]; const poss = (e.type === 'save' || e.type === 'foul' || e.type === 'handball') ? (e.side === 'home' ? 1 : 0) : (e.side === 'home' ? 0 : 1); const q: [number, number, number, 0 | 1] = [e.tick, Math.round(e.x * 100) / 100, Math.round(e.y * 100) / 100, poss as 0 | 1]; if (!b || b[0] !== q[0] || b[1] !== q[1] || b[2] !== q[2]) bt.push(q); } }
  for (const e of res.events) { if (SKIP.has(e.type)) continue; const r: RepEv = { i: i++, t: e.tick, m: e.minute, h: e.half, ty: e.type, sd: e.side };
    if (e.extra) r.x = e.extra; if (e.playerId) { r.p = e.playerId; if (e.playerName) names[e.playerId] = e.playerName; } if (e.assistId) { r.a = e.assistId; if (e.assistName) names[e.assistId] = e.assistName; } if (e.otherId) { r.o = e.otherId; if (e.otherName) names[e.otherId] = e.otherName; }
    if (e.x != null && e.y != null) { r.px = Math.round(e.x * 100) / 100; r.py = Math.round(e.y * 100) / 100; } if (e.type === 'goal' || e.type === 'penaltyScored' || e.type === 'fulltime') r.sc = [e.score[0], e.score[1]]; if (e.data && Object.keys(e.data).length) r.d = e.data as any; ev.push(r); }
  { const hist: Record<string, PL.Hist> = {}; for (const r of ev) { const ty = PL.typeOfEvent(r.ty); if (!ty) continue; const h = (hist[ty] ||= PL.newHist()); const v = PL.pick(ty, { matchId: key, eventId: r.i, engineVersion: ENGINE_VERSION, side: r.sd === 'home' ? 0 : 1 }, h); PL.remember(h, v); r.vid = v.vid; r.av = PL.ANIM_VERSION; } } // V3.9: görsel senaryo kimliği KALICI kaydedilir (kütüphane sonra değişse de eski maç yeniden yazılmaz); motor olayını değiştirmez
  const mine = fx.home === MY_ID ? 'home' : 'away'; const H = res.stats.home, A = res.stats.away; const pt = Math.max(1, H.possessionTicks + A.possessionTicks); const co: any = KC.coachSt(s).cur; const hd = ext?.home || clubDef(s, fx.home), ad = ext?.away || clubDef(s, fx.away);
  const pl = (side: 'home' | 'away'): RepPlayer[] => res.players.filter((p) => p.side === side && (p.started || p.minutes > 0)).map((p) => ({ id: p.id, n: p.name, pos: p.pos as string, st: p.started ? 1 : 0, rt: Math.round(p.rating * 10) / 10 }));
  const rec: Rec = { v: REPLAY_SCHEMA, key, season: s.season, round: fx.round, fixtureId: fx.id, comp, playedAt: now, engine: ENGINE_VERSION, quality: 'events', home: { id: fx.home, name: hd.name, short: hd.short, ...((hd as any).crest ? { crest: (hd as any).crest } : {}) }, away: { id: fx.away, name: ad.name, short: ad.short, ...((ad as any).crest ? { crest: (ad as any).crest } : {}) }, mine,
    score: [res.score[0], res.score[1]], pens: res.penalties ? [res.penalties[0], res.penalties[1]] : undefined, extraTime: !!res.extraTime, ticks: res.ticks, coach: { home: mine === 'home' ? co?.name || null : null, away: mine === 'away' ? co?.name || null : null }, names, players: { home: pl('home'), away: pl('away') },
    stats: { shots: [H.shots, A.shots], onT: [H.onTarget, A.onTarget], corners: [H.corners, A.corners], fouls: [H.fouls, A.fouls], poss: Math.round((H.possessionTicks / pt) * 100), yellow: [H.yellow, A.yellow], red: [H.red, A.red] }, ev };
  rec.bt = bt; rec.form = { home: guessForm(rec.players.home), away: guessForm(rec.players.away) };
  S.rec[key] = rec; S.order.unshift(key); trim(S); flush(s); return key;
}
/** Başlangıç 11'indeki mevkilerle en uyumlu diziliş (kayıtlı bilgi yoksa). */
export function guessForm(pl: RepPlayer[]): string { const c: Record<string, number> = {}; for (const p of pl.filter((x) => x.st)) c[p.pos] = (c[p.pos] || 0) + 1; let best = FORMATIONS[0].id, bs = -1; for (const f of FORMATIONS) { const fc: Record<string, number> = {}; for (const sl of f.slots) fc[sl.pos] = (fc[sl.pos] || 0) + 1; let sc = 0; for (const k of new Set([...Object.keys(c), ...Object.keys(fc)])) sc -= Math.abs((c[k] || 0) - (fc[k] || 0)); if (sc > bs) { bs = sc; best = f.id; } } return best; }
function trim(S: Store) { const keep = S.order.filter((k) => !S.fav[k]); for (const k of keep.slice(CFG.maxRecords)) { delete S.rec[k]; S.order.splice(S.order.indexOf(k), 1); } }
export const recOf = (s: Save, key?: string): Rec | undefined => (key ? st(s).rec[key] : undefined);
export function toggleFav(s: Save, key: string): boolean { const S = st(s); if (!S.rec[key]) return false; if (S.fav[key]) delete S.fav[key]; else S.fav[key] = 1; flush(s); return !!S.fav[key]; }
export interface ListQ { kind?: 'all' | 'league' | 'cup' | 'clan' | 'friendly'; season?: number; team?: string; offset?: number; limit?: number }
export interface Row { key: string; season: number; round: number; comp: Comp; home: Rec['home']; away: Rec['away']; score: [number, number]; pens?: [number, number]; mine: 'home' | 'away'; playedAt: number; fav: boolean }
/** Hafif liste özeti: olay dizisini taşımaz (tam kayıt yalnız izleme anında okunur). Sayfalı. */
export function list(s: Save, q: ListQ = {}): { rows: Row[]; total: number } {
  const S = st(s); const f = S.order.map((k) => S.rec[k]).filter((r) => r && (!q.kind || q.kind === 'all' || r.comp.kind === q.kind) && (q.season == null || r.season === q.season) && (!q.team || r.home.id === q.team || r.away.id === q.team));
  const off = q.offset || 0, lim = q.limit || 20; return { total: f.length, rows: f.slice(off, off + lim).map((r) => ({ key: r.key, season: r.season, round: r.round, comp: r.comp, home: r.home, away: r.away, score: r.score, pens: r.pens, mine: r.mine, playedAt: r.playedAt, fav: !!S.fav[r.key] })) };
}
// ---------- Zaman çizelgesi ve salt-okunur durum ----------
export type Mode = 'full' | 'summary' | 'goals';
export const FULL_REAL_SEC = 300; // 1x: tam maç ≈ 5 gerçek dakika (yalnız sunum süresi)
export interface TL { at: number; ev: RepEv }
export interface Timeline { mode: Mode; items: TL[]; duration: number; supported: Mode[] }
export const isGoal = (e: RepEv) => e.ty === 'goal' || e.ty === 'penaltyScored';
export function supported(rec: Rec): Mode[] { const m: Mode[] = ['full', 'summary']; if (rec.ev.some(isGoal)) m.push('goals'); return m; }
/** Çizelge yalnız kayıtlı olaylardan kurulur; tam modda orijinal tik aralıkları, özet/gol modunda sabit sunum aralıkları. */
export function timeline(rec: Rec, mode: Mode): Timeline {
  const total = Math.max(1, rec.ticks || rec.ev[rec.ev.length - 1]?.t || 1); let items: TL[];
  if (mode === 'full') items = rec.ev.map((ev) => ({ at: (ev.t / total) * FULL_REAL_SEC, ev }));
  else { const set = mode === 'goals' ? (e: RepEv) => isGoal(e) : (e: RepEv) => SUMMARY_TYPES.has(e.ty); const gap = mode === 'goals' ? 4 : 2.5; items = rec.ev.filter(set).map((ev, k) => ({ at: 1 + k * gap, ev })); }
  const last = items.length ? items[items.length - 1].at : 0; return { mode, items, duration: Math.max(3, last + (mode === 'full' ? 4 : 3)), supported: supported(rec) };
}
export interface View { score: [number, number]; minute: number; half: number; shown: TL[]; reds: [number, number]; finished: boolean; ball?: { x: number; y: number; ty: string } }
/** Konumdaki salt-okunur görünüm: skor yalnız kayıtlı goller (karar anında) ile ilerler; iptal edilen gol/penaltı skoru değiştirmez. */
export function viewAt(tl: Timeline, pos: number): View {
  const shown = tl.items.filter((x) => x.at <= pos); let score: [number, number] = [0, 0]; const reds: [number, number] = [0, 0]; let minute = 0, half = 1; let ball: View['ball'];
  for (const { ev } of shown) { if (ev.sc && isGoal(ev)) score = [ev.sc[0], ev.sc[1]]; if (ev.ty === 'red' || ev.ty === 'secondYellow') reds[ev.sd === 'home' ? 0 : 1]++; minute = Math.max(minute, ev.m); half = ev.h; if (ev.px != null && ev.py != null) ball = { x: ev.px, y: ev.py, ty: ev.ty }; }
  return { score, minute, half, shown, reds, finished: pos >= tl.duration - 0.001 || (shown.length > 0 && shown[shown.length - 1].ev.ty === 'fulltime' && shown.length === tl.items.length), ball };
}
export const keyMoments = (tl: Timeline) => tl.items.filter((x) => KEY_TYPES.has(x.ev.ty) && x.ev.ty !== 'halftime' && x.ev.ty !== 'fulltime' && x.ev.ty !== 'varReview');
export const prevKey = (tl: Timeline, pos: number) => [...keyMoments(tl)].reverse().find((x) => x.at < pos - 0.05)?.at ?? 0;
export const nextKey = (tl: Timeline, pos: number) => keyMoments(tl).find((x) => x.at > pos + 0.05)?.at ?? tl.duration;
// ---------- Konum (kariyerden bağımsız; yerel) ----------
const POS = (k: string) => `fi.replay.pos.${k}`; const SPOIL = 'fi.replay.spoiler';
const ls = () => { try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch { return null; } };
export const savePos = (k: string, mode: Mode, pos: number) => { try { ls()?.setItem(POS(k), JSON.stringify({ mode, pos })); } catch { /* */ } };
export const loadPos = (k: string): { mode: Mode; pos: number } | null => { try { const r = ls()?.getItem(POS(k)); return r ? JSON.parse(r) : null; } catch { return null; } };
export const clearPos = (k: string) => { try { ls()?.removeItem(POS(k)); } catch { /* */ } };
export const spoilerOn = () => { try { return ls()?.getItem(SPOIL) === '1'; } catch { return false; } };
export const setSpoiler = (on: boolean) => { try { ls()?.setItem(SPOIL, on ? '1' : '0'); } catch { /* */ } };
