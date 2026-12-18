// 36/64 soyunma odası: oyuncu başına oynama süresi + maaş memnuniyeti + moral → ruh hali; kaptan, menajer güveni, kimya; söz (oynatma), prim,
// takım konuşması/toplantı, ayrılma isteği ve toparlanma. Hepsi ücretsiz/oyun içi; reklam/ücretli boost resmi rekabeti etkilemez (yalnız mevcut sistemler).
import type { Player } from '@fi/shared';
import * as S from '@fi/shared';
import type { Save } from './state';
import * as C from './club';
import * as K from './contracts';

export const PROMISE_ROUNDS = 6, PROMISE_STARTS = 4, LEAVE_STREAK = 3, BONUS_WEEKS = 2;
export type Reason = 'play' | 'bench' | 'wage' | 'morale' | 'ok';
export interface PSat { play: number; recent: string[]; low: number; talk: number; bonus: string }
export interface Promise { id: string; pid: string; kind: 'start'; round: number; season: number; due: number; starts: number; status: 'open' | 'kept' | 'broken' }
export interface LState { captain: string | null; trust: number; sat: Record<string, PSat>; promises: Promise[]; leave: Record<string, { season: number; round: number; status: 'open' | 'kept' | 'listed' }>; talkRound: string; meetRound: string; log: { season: number; round: number; key: string; name?: string }[] }
export const lOf = (s: Save): LState => { const a = s as any; return (a.locker ||= { captain: null, trust: 55, sat: {}, promises: [], leave: {}, talkRound: '', meetRound: '', log: [] } as LState); };
const clamp = (v: number, a = 0, b = 100) => Math.max(a, Math.min(b, v));
const rk = (s: Save) => `${s.season}:${s.round}`;
const log = (s: Save, key: string, name?: string) => { const l = lOf(s).log; l.push({ season: s.season, round: s.round, key, name }); if (l.length > 60) l.splice(0, l.length - 60); };
export const satOf = (s: Save, id: string): PSat => { const l = lOf(s); return (l.sat[id] ||= { play: 70, recent: [], low: 0, talk: -99, bonus: '' }); };
/** Beklenen rol: kadro OVR sırasına göre ilk 11 = ilk 11 bekler, 12–16 rotasyon, kalanı yedek. */
export function roleOf(s: Save, id: string): 'star' | 'rot' | 'fringe' { const r = [...s.players].sort((a, b) => b.ovr - a.ovr).findIndex((x) => x.id === id); return r < 11 ? 'star' : r < 16 ? 'rot' : 'fringe'; }
/** Maaş memnuniyeti: mevcut maaş / oyuncunun bugünkü talebi (1.0 → 85, 0.7 → 40, ≥1.2 → 100). */
export function wageSat(s: Save, p: Player) { const need = Math.max(1, S.weeklySalary(p.marketValue) * K.perfFactor(p)); /* V4.3.116: tatmin, yeni (GEN bazlı) maaş ölçeğine göre; eski imzalı sözleşmeler yüksek olduğundan memnun kalır */ return Math.round(clamp(85 + (p.contract.salary / need - 1) * 150)); }
export const moodOf = (s: Save, p: Player) => Math.round(clamp(satOf(s, p.id).play * 0.45 + wageSat(s, p) * 0.25 + p.morale * 0.3));
export function reasonOf(s: Save, p: Player): Reason { const sat = satOf(s, p.id), w = wageSat(s, p); const m = moodOf(s, p); if (m >= 70) return 'ok'; if (sat.play < 50 && roleOf(s, p.id) !== 'fringe') return 'bench'; if (w < 55) return 'wage'; if (sat.play < 60) return 'play'; return 'morale'; }
/** Temel sorun: maaş memnuniyetsizliği, kadro dışı kalma, açık ayrılma isteği veya bu sezon bozulan söz. Ürün/reklam morali bu durumda en fazla CORE_MORALE_CAP'e çıkarır (sorunu örtmez). */
export const CORE_MORALE_CAP = 60;
export function coreProblem(s: Save, p: Player): boolean { const l = lOf(s), sat = satOf(s, p.id); return wageSat(s, p) < 55 || (sat.play < 50 && roleOf(s, p.id) !== 'fringe') || l.leave[p.id]?.status === 'open' || l.promises.some((x) => x.pid === p.id && x.status === 'broken' && x.season === s.season); }
const captainOk = (s: Save) => { const c = s.players.find((p) => p.id === lOf(s).captain); return c && moodOf(s, c) >= 55 ? c : null; };
export function setCaptain(s: Save, id: string): { ok: boolean; err?: string } { const p = s.players.find((x) => x.id === id); if (!p) return { ok: false, err: 'not_found' }; const l = lOf(s); if (l.captain === id) return { ok: false, err: 'same' }; l.captain = id; l.trust = clamp(l.trust + (roleOf(s, id) === 'star' ? 2 : -2)); log(s, 'locker.captain', p.name); return { ok: true }; }

/** Maç sonu (finishMyMatch): oynama süresi + söz + toparlanma + ayrılma isteği + takım morali/kimya etkisi. started/played = benim kadrodan kimlikler. */
export function onMatch(s: Save, r: { won: boolean; drew: boolean; started: string[]; played: string[] }) {
  const l = lOf(s), st = new Set(r.started), pl = new Set(r.played), cap = captainOk(s);
  for (const p of s.players) {
    if ((p as any)._loanLeft != null) continue; const sat = satOf(s, p.id), role = roleOf(s, p.id); const tag = st.has(p.id) ? 'S' : pl.has(p.id) ? 'B' : 'N'; sat.recent.push(tag); if (sat.recent.length > 6) sat.recent.shift();
    if (p.injury || p.suspension > 0) { /* sakat/cezalı: oynamamak memnuniyetsizlik yaratmaz */ }
    else if (role === 'star') sat.play = clamp(sat.play + (tag === 'S' ? 3 : tag === 'B' ? -3 : -10)); else if (role === 'rot') sat.play = clamp(sat.play + (tag === 'N' ? -3 : tag === 'S' ? 3 : 1)); else sat.play = clamp(sat.play + (tag === 'N' ? -1 : 2));
    if (sat.play < 45 && !(p.injury || p.suspension > 0)) p.morale = clamp(p.morale - 2, 10, 100); else if (sat.play >= 65 && p.morale < 70) p.morale = clamp(p.morale + 1.5, 10, 100); // kötü döngü / toparlanma
    if (cap && p.id !== cap.id && sat.play >= 40) p.morale = clamp(p.morale + 0.5, 10, 100);
    const m = moodOf(s, p); sat.low = m < 40 ? sat.low + 1 : 0; if (sat.low >= LEAVE_STREAK && !l.leave[p.id] && p.age < 36) { l.leave[p.id] = { season: s.season, round: s.round, status: 'open' }; log(s, 'locker.leaveReq', p.name); C.ensureEco(s); }
    if (l.leave[p.id]?.status === 'open' && m >= 55) { l.leave[p.id].status = 'kept'; log(s, 'locker.recovered', p.name); }
  }
  for (const pr of l.promises.filter((x) => x.status === 'open')) { const sat = satOf(s, pr.pid), tag = sat.recent[sat.recent.length - 1]; if (tag === 'S') pr.starts++; const rounds = (s.season - pr.season) * 99 + (s.round - pr.round);
    if (pr.starts >= PROMISE_STARTS) { pr.status = 'kept'; l.trust = clamp(l.trust + 5); sat.play = clamp(sat.play + 10); log(s, 'locker.promiseKept', s.players.find((x) => x.id === pr.pid)?.name); }
    else if (rounds >= PROMISE_ROUNDS) { pr.status = 'broken'; l.trust = clamp(l.trust - 10); sat.play = clamp(sat.play - 15); const pl2 = s.players.find((x) => x.id === pr.pid); if (pl2) pl2.morale = clamp(pl2.morale - 8, 10, 100); log(s, 'locker.promiseBroken', pl2?.name); } }
  l.trust = clamp(l.trust + (r.won ? 1 : r.drew ? 0 : -1));
  // Taktik etkisi dengeli: ilk 11'in ortalama ruh hali takım morali/kimyaya ±1 tur başı kadar yansır
  const xi = [...s.players].sort((a, b) => b.ovr - a.ovr).slice(0, 11), avg = xi.reduce((a, p) => a + moodOf(s, p), 0) / Math.max(1, xi.length); s.morale = clamp(s.morale + Math.max(-1.5, Math.min(1.5, (avg - 60) * 0.04)), 15, 100); s.chemistry = clamp(s.chemistry + (avg < 40 ? -1 : avg > 75 ? 0.5 : 0), 0, 100);
}
/** Takımla konuş: tur başına bir kez; ton etkisi sınırlı, ücretsiz. */
export function teamTalk(s: Save, style: 'motivate' | 'calm' | 'demand'): { ok: boolean; err?: string } {
  const l = lOf(s); if (l.talkRound === rk(s)) return { ok: false, err: 'cooldown' }; l.talkRound = rk(s);
  for (const p of s.players) { const m = moodOf(s, p); if (style === 'motivate') p.morale = clamp(p.morale + (m < 60 ? 4 : 1), 10, 100); else if (style === 'calm') { if (m < 50) p.morale = clamp(p.morale + 6, 10, 100); } else { if (m >= 60) p.morale = clamp(p.morale + 3, 10, 100); else p.morale = clamp(p.morale - 3, 10, 100); } }
  if (style === 'demand') l.trust = clamp(l.trust - 1); else l.trust = clamp(l.trust + 1); log(s, `locker.talk.${style}`); return { ok: true };
}
/** Takım toplantısı (kaptanla): 4 turda bir; kaptanın ruh hali iyiyse kimya +3, değilse +1. */
export function meeting(s: Save): { ok: boolean; err?: string } {
  const l = lOf(s); const last = l.meetRound ? l.meetRound.split(':').map(Number) : null; if (last && last[0] === s.season && s.round - last[1] < 4) return { ok: false, err: 'cooldown' }; l.meetRound = rk(s);
  s.chemistry = clamp(s.chemistry + (captainOk(s) ? 3 : 1), 0, 100); log(s, 'locker.meeting'); return { ok: true };
}
/** Oyuncuyla konuş: durum açıklama (yedek kalana +10; 3 turda bir). */
export function explain(s: Save, id: string): { ok: boolean; err?: string } {
  const p = s.players.find((x) => x.id === id); if (!p) return { ok: false, err: 'not_found' }; const sat = satOf(s, id), now = s.season * 100 + s.round; if (now - sat.talk < 3) return { ok: false, err: 'cooldown' }; sat.talk = now; sat.play = clamp(sat.play + 10); p.morale = clamp(p.morale + 3, 10, 100); log(s, 'locker.explain', p.name); return { ok: true };
}
/** Oynatma sözü: ilk 6 maçta en az 4 kez ilk 11 → tutulursa güven +5, tutulmazsa −10 ve oyuncu daha mutsuz. Oyuncu başına tek açık söz. */
export function promiseStart(s: Save, id: string): { ok: boolean; err?: string } {
  const p = s.players.find((x) => x.id === id); if (!p) return { ok: false, err: 'not_found' }; const l = lOf(s); if (l.promises.some((x) => x.pid === id && x.status === 'open')) return { ok: false, err: 'exists' };
  l.promises.push({ id: `pr${s.season}-${s.round}-${id}`, pid: id, kind: 'start', round: s.round, season: s.season, due: PROMISE_ROUNDS, starts: 0, status: 'open' }); satOf(s, id).play = clamp(satOf(s, id).play + 12); p.morale = clamp(p.morale + 4, 10, 100); log(s, 'locker.promise', p.name); return { ok: true };
}
/** Prim: iki haftalık maaş; sezonda oyuncu başına tek; wage memnuniyeti için morale +8. Ekonomiye işlenir. */
export function bonus(s: Save, id: string): { ok: boolean; err?: string } {
  const p = s.players.find((x) => x.id === id); if (!p) return { ok: false, err: 'not_found' }; const sat = satOf(s, id), key = `${s.season}`; if (sat.bonus === key) return { ok: false, err: 'already' }; const amt = p.contract.salary * BONUS_WEEKS; if (s.money < amt) return { ok: false, err: 'common.insufficient' };
  C.book(s, { cat: 'wages', amt: -amt, key: `lbonus:${id}:${key}`, note: 'bonus' }); sat.bonus = key; p.morale = clamp(p.morale + 8, 10, 100); sat.play = clamp(sat.play + 3); log(s, 'locker.bonus', p.name); return { ok: true };
}
/** Ayrılma isteği: kal (söz+konuşma gerektirir değil; güven ≥40 ise ikna) ya da transfer listesine koy (satış ekonomisi state.sell). */
export function resolveLeave(s: Save, id: string, how: 'persuade' | 'list'): { ok: boolean; err?: string } {
  const l = lOf(s), q = l.leave[id]; if (!q || q.status !== 'open') return { ok: false, err: 'no_request' }; const p = s.players.find((x) => x.id === id); if (!p) return { ok: false, err: 'not_found' };
  if (how === 'persuade') { if (l.trust < 40) return { ok: false, err: 'low_trust' }; satOf(s, id).play = clamp(satOf(s, id).play + 15); p.morale = clamp(p.morale + 10, 10, 100); satOf(s, id).low = 0; q.status = 'kept'; log(s, 'locker.persuaded', p.name); return { ok: true }; }
  q.status = 'listed'; log(s, 'locker.listed', p.name); return { ok: true };
}
export const openLeaves = (s: Save) => Object.entries(lOf(s).leave).filter(([, v]) => v.status === 'open').map(([id]) => s.players.find((p) => p.id === id)).filter(Boolean) as Player[];
