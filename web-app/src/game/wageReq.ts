import * as S from '@fi/shared';
import type { Save } from './state';
import type { Player } from '@fi/shared';
import * as K from './contracts';
import * as L from './locker';
import { liveMatchId } from './live';

/** 34: Maaş talebi tetikleri (gol kralı/yüksek performans/transfer teklifi), kişilik, kabul/karşı teklif/sezon sonu ertele/ret, transfer sözü.
 *  Otomatik yönetim hiçbir zaman kabul etmez (FORBIDDEN'a 'wageAccept'); son tarihte güvenli varsayılan = ertele (maaş değişmez, hafif moral kaybı). Sezon durmaz. */
export type Trait = 'ambitious' | 'loyal' | 'aggressive' | 'professional';
export type Cause = 'topScorer' | 'performance' | 'offer';
export interface Req { id: string; pid: string; season: number; round: number; cause: Cause; cur: number; ask: number; deadline: number; status: 'open' | 'accepted' | 'refused' | 'postponed' | 'expired'; counter?: number; tries: number }
export interface TPromise { id: string; pid: string; season: number; status: 'open' | 'kept' | 'broken' }
export interface WState { reqs: Req[]; cool: Record<string, number>; tprom: TPromise[]; seq: number }
export const wOf = (s: Save): WState => { const a = s as any; return (a.wage ||= { reqs: [], cool: {}, tprom: [], seq: 0 } as WState); };
export const COOLDOWN_ROUNDS = 10, DEADLINE_ROUNDS = 4, MAX_RAISE = 1.8, MIN_RAISE = 1.1;
export const traitOf = (p: { id: string }): Trait => (['ambitious', 'loyal', 'aggressive', 'professional'] as const)[S.hashString(`trait:${p.id}`) % 4];
const ASK_K: Record<Trait, number> = { ambitious: 1.1, loyal: 0.92, aggressive: 1.05, professional: 1 };
const PEN_K: Record<Trait, number> = { ambitious: 1.2, loyal: 0.6, aggressive: 1.6, professional: 0.5 };
/** Arkadaşlık: aynı mevki grubundan deterministik 1-2 takım arkadaşı; satış/ret durumunda moral etkisi. */
export function friendsOf(s: Save, id: string): Player[] { return s.players.filter((x) => x.id !== id && S.hashString(`fr:${[id, x.id].sort().join('|')}`) % 9 === 0).slice(0, 2); }
export function leadership(p: Player) { return Math.round(Math.min(99, p.ovr * 0.5 + p.age * 1.2 + (traitOf(p) === 'professional' ? 8 : traitOf(p) === 'loyal' ? 5 : 0))); }
const open = (s: Save) => wOf(s).reqs.filter((r) => r.status === 'open');
/** Maç sonu taraması: gerçek istatistik + bekleyen transfer teklifi. Cooldown ve oyuncu başına tek açık talep; abartılı tekrar yok. */
export function scan(s: Save): Req[] {
  const w = wOf(s), made: Req[] = []; const rows = s.players.filter((p) => (p as any)._loanLeft == null && !(p as any)._loanId); if (!rows.length) return made;
  const top = [...rows].sort((a, b) => b.stats.goals - a.stats.goals)[0]; const keyOf = (p: Player) => `${p.id}`;
  for (const p of rows) {
    if (open(s).some((r) => r.pid === p.id)) continue; if (s.season * 1000 + s.round - (w.cool[keyOf(p)] ?? -9999) < COOLDOWN_ROUNDS) continue;
    let cause: Cause | null = null; const st = p.stats;
    if (s.offers?.some((o) => o.playerId === p.id)) cause = 'offer'; else if (p === top && st.goals >= 8 && st.apps >= 8) cause = 'topScorer'; else if (st.apps >= 8 && st.ratingSum / st.apps >= 7.4) cause = 'performance';
    if (!cause) continue; const ask = Math.min(Math.round(p.contract.salary * MAX_RAISE), Math.round((K.demand(s, p, 2) * ASK_K[traitOf(p)]) / 10) * 10); if (ask < p.contract.salary * MIN_RAISE) continue;
    const r: Req = { id: `WR${++w.seq}`, pid: p.id, season: s.season, round: s.round, cause, cur: p.contract.salary, ask, deadline: s.round + DEADLINE_ROUNDS, status: 'open', tries: 0 }; w.reqs.unshift(r); w.cool[keyOf(p)] = s.season * 1000 + s.round; made.push(r);
  }
  if (w.reqs.length > 60) w.reqs.length = 60; return made;
}
function penalty(s: Save, p: Player, mult = 1) { const k = PEN_K[traitOf(p)] * mult; p.morale = Math.max(0, Math.round(p.morale - 5 * k)); const l = L.lOf(s); l.trust = Math.max(0, l.trust - (k > 1 ? 1 : 0)); for (const f of friendsOf(s, p.id)) f.morale = Math.max(0, f.morale - 1); }
const find = (s: Save, id: string) => wOf(s).reqs.find((r) => r.id === id && r.status === 'open');
export function accept(s: Save, id: string): { ok: boolean; err?: string } { if (liveMatchId()) return { ok: false, err: 'in_match' }; const r = find(s, id); if (!r) return { ok: false, err: 'none' }; const p = s.players.find((x) => x.id === r.pid); if (!p) return { ok: false, err: 'gone' }; const ask = r.counter ?? r.ask; p.contract.salary = ask; p.morale = Math.min(100, p.morale + 6); r.status = 'accepted'; return { ok: true }; }
/** Karşı teklif: ≥%92 isteğe kabul; %80–92 oyuncu ortada buluşur (tek tur); altı ret. */
export function counter(s: Save, id: string, salary: number): { ok: boolean; err?: string; result?: 'accepted' | 'counter' | 'refused'; salary?: number } {
  if (liveMatchId()) return { ok: false, err: 'in_match' }; const r = find(s, id); if (!r) return { ok: false, err: 'none' }; const p = s.players.find((x) => x.id === r.pid)!; if (r.tries >= 2) return { ok: false, err: 'no_more' }; r.tries++; if (salary < r.cur) return { ok: false, err: 'below_current' };
  if (salary >= r.ask * 0.92) { p.contract.salary = Math.round(salary); p.morale = Math.min(100, p.morale + 4); r.status = 'accepted'; return { ok: true, result: 'accepted', salary: p.contract.salary }; }
  if (salary >= r.ask * 0.8 && r.tries === 1) { r.counter = Math.round((salary + r.ask) / 20) * 10; return { ok: true, result: 'counter', salary: r.counter }; }
  r.status = 'refused'; penalty(s, p, 0.6); return { ok: true, result: 'refused' };
}
/** Sezon sonuna ertele: maaş değişmez; yeni son tarih sezon sonu; ambitious oyuncu daha çok sinirlenir. */
export function postpone(s: Save, id: string): { ok: boolean; err?: string } { const r = find(s, id); if (!r) return { ok: false, err: 'none' }; const p = s.players.find((x) => x.id === r.pid)!; if (r.deadline > 900) return { ok: false, err: 'already_postponed' }; r.deadline = 999; p.morale = Math.max(0, p.morale - (traitOf(p) === 'ambitious' ? 3 : 1)); return { ok: true }; }
export function refuse(s: Save, id: string): { ok: boolean; err?: string } { const r = find(s, id); if (!r) return { ok: false, err: 'none' }; const p = s.players.find((x) => x.id === r.pid)!; r.status = 'refused'; penalty(s, p); return { ok: true }; }
/** Son tarih: otomatik kabul YOK. Güvenli varsayılan = ret yerine hafif ertele; talep süresi doldu işaretlenir. */
export function tick(s: Save) { for (const r of open(s)) if (s.round >= r.deadline && r.deadline < 900) { r.status = 'expired'; const p = s.players.find((x) => x.id === r.pid); if (p) penalty(s, p, 0.4); } }
/** Sezon sonu: ertelenen talepler kapanır (ret sayılır); transfer sözü tutulmadıysa bozulur. */
export function onSeasonEnd(s: Save) { const w = wOf(s); for (const r of open(s)) { r.status = 'expired'; const p = s.players.find((x) => x.id === r.pid); if (p) penalty(s, p, 0.6); }
  for (const t of w.tprom.filter((x) => x.status === 'open' && x.season === s.season)) { const p = s.players.find((x) => x.id === t.pid); if (!p) t.status = 'kept'; else { t.status = 'broken'; penalty(s, p, 1.2); L.lOf(s).trust = Math.max(0, L.lOf(s).trust - 2); } } }
export function promiseTransfer(s: Save, pid: string): { ok: boolean; err?: string } { const p = s.players.find((x) => x.id === pid); if (!p) return { ok: false, err: 'none' }; const w = wOf(s); if (w.tprom.some((t) => t.pid === pid && t.status === 'open')) return { ok: false, err: 'already' }; w.tprom.push({ id: `TP${++w.seq}`, pid, season: s.season, status: 'open' }); p.morale = Math.min(100, p.morale + 3); return { ok: true }; }
