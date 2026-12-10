// NPC KİRALAMA PAZARI (şartname 56–60, 69). Sahiplik değişmez; oyuncu yalnız resmi maçta fiilen oynayınca hak düşer (matchId+loanId tekil).
// Kiralama bedeli oyun TL'sidir (ledger'a harcama olarak), gerçek para YOK. Kullanıcılar arası kiralama bu sürümde KAPALI (sunucu bayrağı USER_LOAN_MARKET_ENABLED=false).
import * as S from '@fi/shared';
import { generatePlayer, createRng, loanPrice, LOAN_TERMS, LOAN_MAX_DAYS, LOAN_LIMITS, type LoanMatches, type Player } from '@fi/shared';
import type { Save } from './state';
import * as C from './club';
import { calRead } from './calendar';

export const SOURCE = 'npc' as const;
export type Placement = 'xi' | 'td' | 'bench';
export interface LoanOffer { id: string; week: number; player: Player; trial?: boolean; trialMatches?: number }
export interface LoanContract { id: string; playerId: string; name: string; ovr0: number; position: string; term: LoanMatches; left: number; price: number; priceVersion: number; startDay: number; endDay: number; seasonEnd: number; status: 'active' | 'returned' | 'expired' | 'cancelled'; reason?: string; trial?: boolean; source: 'npc'; played: number; usage: string[]; txId: string }
export interface LoanRec { contracts: LoanContract[]; seq: number; trials: Record<string, number>; notified: Record<string, number> }
export const lOf = (s: Save): LoanRec => { const a = s as any; return (a.loanRec ||= { contracts: [], seq: 0, trials: {}, notified: {} } as LoanRec); };
const dayOf = (s: Save) => calRead(s).day;
const weekOf = (s: Save) => Math.floor(dayOf(s) / 7);
export const active = (s: Save) => lOf(s).contracts.filter((c) => c.status === 'active');
const seasonEndDay = (s: Save) => S.seasonEndDay(Math.max(1, ...s.fixtures.map((f) => f.round)));
/** Döngüsel içe aktarmayı önlemek için state.ts bu kancaları kurar. */
export const hooks: { autoPick: (s: Save) => void; live: () => boolean } = { autoPick: () => {}, live: () => false };

/** Haftalık NPC havuzu: sezon+hafta tohumuyla deterministik; her oyuncu kurgusal, 70–90 GEN. */
export function offers(s: Save): LoanOffer[] {
  const wk = weekOf(s); const rng = createRng(`loan:${s.username}:${s.season}:${wk}`); const out: LoanOffer[] = []; const gender = s.club.gender;
  const bands = [72, 74, 76, 78, 80, 82, 83, 85, 86, 87, 88, 90, 71, 77, 81, 84];
  const poss = ['GK', 'CB', 'LB', 'RB', 'CDM', 'CM', 'CAM', 'LW', 'RW', 'ST', 'CB', 'CM', 'ST', 'CAM', 'GK', 'LW'] as const;
  bands.forEach((ovr, i) => { const p = generatePlayer(rng, { gender, ovr, position: poss[i] as any, index: i, seedKey: `loan${s.season}:${wk}:${i}` }); p.id = `NL-${s.season}-${wk}-${i}`; p.marketValue = Math.max(p.marketValue, 1); out.push({ id: p.id, week: wk, player: p }); });
  return out;
}
/** Haftalık deneme futbolcuları (sabit, önceden bilinen): 85 GEN kaleci 3 maç, 88 GEN orta saha 3 maç, 90 GEN forvet 1 maç. */
export function trials(s: Save): LoanOffer[] {
  const wk = weekOf(s); const rng = createRng(`trial:${s.username}:${s.season}:${wk}`); const g = s.club.gender;
  const spec: [number, string, number][] = [[85, 'GK', 3], [88, 'CM', 3], [90, 'ST', 1]];
  return spec.map(([ovr, pos, m], i) => { const p = generatePlayer(rng, { gender: g, ovr, position: pos as any, index: 100 + i, seedKey: `trial${s.season}:${wk}:${i}` }); p.id = `NT-${s.season}-${wk}-${i}`; return { id: p.id, week: wk, player: p, trial: true, trialMatches: m } as LoanOffer; });
}
export const trialClaimed = (s: Save, id: string) => !!lOf(s).trials[id];

export interface Quote { ok: boolean; err?: string; price: number; maxDays: number; endDay: number; balanceAfter: number; ninety: boolean; priceVersion: number }
export function quote(s: Save, offerId: string, term: LoanMatches): Quote {
  const base = { price: 0, maxDays: LOAN_MAX_DAYS[term] ?? 0, endDay: 0, balanceAfter: s.money, ninety: false, priceVersion: S.LOAN_PRICE_VERSION };
  const o = offers(s).find((x) => x.id === offerId) || trials(s).find((x) => x.id === offerId); if (!o) return { ok: false, err: 'loan.notFound', ...base };
  const trial = !!o.trial; const m = (trial ? o.trialMatches : term) as LoanMatches; if (!trial && !LOAN_TERMS.includes(term)) return { ok: false, err: 'loan.badTerm', ...base };
  const price = trial ? 0 : (loanPrice(o.player.ovr, term, o.player.age, o.player.potential) ?? -1); if (price < 0) return { ok: false, err: 'loan.badPlayer', ...base };
  const maxDays = LOAN_MAX_DAYS[m] ?? 10; const endDay = Math.min(dayOf(s) + maxDays, seasonEndDay(s)); const ninety = o.player.ovr >= 90;
  const q = { price, maxDays, endDay, balanceAfter: s.money - price, ninety, priceVersion: S.LOAN_PRICE_VERSION };
  if (trial && trialClaimed(s, o.id)) return { ok: false, err: 'loan.trialUsed', ...q };
  if (active(s).length >= LOAN_LIMITS.active) return { ok: false, err: 'loan.limit', ...q };
  if (ninety && active(s).some((c) => c.ovr0 >= 90)) return { ok: false, err: 'loan.limit90', ...q };
  if (s.money < price) return { ok: false, err: 'loan.noMoney', ...q };
  if (s.players.length >= S.CARD_STORE_MAX) return { ok: false, err: 'loan.squadFull', ...q };
  if (endDay <= dayOf(s)) return { ok: false, err: 'loan.seasonEnd', ...q };
  if (s.players.some((p) => p.id === o.id)) return { ok: false, err: 'loan.already', ...q };
  return { ok: true, ...q };
}
/** Kiralama: tek atomik işlem. Bedel sunucu matrisiyle yeniden hesaplanır (istemci fiyatı kabul edilmez); başarısızsa bakiye/kadro değişmez. */
export function rent(s: Save, offerId: string, term: LoanMatches, placement: Placement = 'td', quotedPrice?: number): { ok: boolean; err?: string; contract?: LoanContract } {
  const q = quote(s, offerId, term); if (!q.ok) return { ok: false, err: q.err }; if (quotedPrice != null && quotedPrice !== q.price) return { ok: false, err: 'loan.priceChanged' };
  const o = offers(s).find((x) => x.id === offerId) || trials(s).find((x) => x.id === offerId)!; const r = lOf(s); const trial = !!o.trial; const m = (trial ? o.trialMatches : term) as LoanMatches;
  const id = `L${s.season}-${++r.seq}`; const tx = `loan:${id}`;
  if (q.price > 0 && !C.book(s, { cat: 'loans', amt: -q.price, key: tx, note: `npc:${o.id}` })) { r.seq--; return { ok: false, err: 'loan.noMoney' }; }
  const lp: any = { ...o.player, fitness: 100, form: Math.max(o.player.form, 70), injury: null, suspension: 0, stats: o.player.stats, _loanLeft: m, _loanId: id, _loanOvr0: o.player.ovr, _loanSource: SOURCE };
  s.players.push(lp);
  const c: LoanContract = { id, playerId: o.id, name: o.player.name, ovr0: o.player.ovr, position: o.player.position, term: m, left: m, price: q.price, priceVersion: q.priceVersion, startDay: dayOf(s), endDay: q.endDay, seasonEnd: seasonEndDay(s), status: 'active', trial: trial || undefined, source: SOURCE, played: 0, usage: [], txId: tx };
  r.contracts.push(c); if (trial) r.trials[o.id] = dayOf(s); place(s, lp, placement); return { ok: true, contract: c };
}
/** Yerleştirme: İlk 11 (aynı mevki grubundaki en zayıf ilk 11 oyuncusunun yerine), Teknik Direktöre Bırak (otomatik seçim), Yedek. */
export function place(s: Save, p: Player, how: Placement) {
  const xi = s.lineupIds, bench = s.benchIds;
  if (how === 'xi') {
    const g = S.posGroup(p.position); let worst = -1, w = 999; xi.forEach((id, i) => { const q = s.players.find((x) => x.id === id); if (q && S.posGroup(q.position) === g && q.ovr < w) { w = q.ovr; worst = i; } });
    if (worst >= 0 && !hooks.live()) { const out = xi[worst]; xi[worst] = p.id; if (!bench.includes(out)) bench.unshift(out); const bi = bench.indexOf(p.id); if (bi >= 0) bench.splice(bi, 1); return; }
  }
  if (how === 'bench' || how === 'xi') { if (!bench.includes(p.id) && bench.length < 9) bench.push(p.id); return; }
  // td: teknik direktör seçer
  hooks.autoPick(s);
}
/** Maç sonu: yalnız resmî maçta FİİLEN oynayan kiralık futbolcunun hakkı düşer; matchId+loanId tekil. */
export function onMatchFinal(s: Save, matchId: string, playedIds: Set<string>, official: boolean) {
  const r = lOf(s); const hit: string[] = [];
  if (official) for (const c of r.contracts) {
    if (c.status !== 'active') continue; const key = `${c.id}:${matchId}`; if (c.usage.includes(key)) continue; // aynı fixture tekrarında çift hak yok
    if (!playedIds.has(c.playerId)) continue; c.usage.push(key); c.played++; c.left = Math.max(0, c.left - 1); const p = s.players.find((x) => x.id === c.playerId); if (p) (p as any)._loanLeft = c.left; hit.push(c.id);
  }
  process(s, { afterMatch: true }); return hit;
}
function giveBack(s: Save, c: LoanContract, status: LoanContract['status'], reason: string) {
  c.status = status; c.reason = reason; const i = s.lineupIds.indexOf(c.playerId); s.benchIds = s.benchIds.filter((id) => id !== c.playerId); s.players = s.players.filter((p) => p.id !== c.playerId);
  if (i >= 0) { const sub = s.benchIds.shift(); if (sub) s.lineupIds[i] = sub; else s.lineupIds.splice(i, 1); } // kadro düzeltmesi: boşluk yedekten, yoksa repairLineup
}
/** Hak bitti / gün sınırı / sezon sonu → iade. Aktif canlı maç varsa o maç bitene kadar bekler (futbolcu maç ortasında silinmez). */
export function process(s: Save, o: { afterMatch?: boolean } = {}) {
  const day = dayOf(s); let n = 0;
  for (const c of lOf(s).contracts) if (c.status === 'active') {
    const done = c.left <= 0 ? 'matches' : day > c.endDay ? 'days' : day > c.seasonEnd ? 'season' : null; /* bitiş günü dahil */
    if (!done) continue;
    if (!o.afterMatch && hooks.live()) continue; giveBack(s, c, done === 'matches' ? 'returned' : 'expired', done); n++;
  }
  return n;
}
/** Erken iade: kullanılmamış maç bedeli geri ödenmez (onaydan önce gösterilir). */
export function returnEarly(s: Save, id: string): { ok: boolean; err?: string } {
  const c = lOf(s).contracts.find((x) => x.id === id); if (!c || c.status !== 'active') return { ok: false, err: 'loan.notActive' }; if (hooks.live()) return { ok: false, err: 'loan.liveMatch' };
  giveBack(s, c, 'returned', 'early'); return { ok: true };
}
export const mine = (s: Save) => lOf(s).contracts.filter((c) => c.status === 'active');
export const history = (s: Save) => lOf(s).contracts.filter((c) => c.status !== 'active').slice(-30).reverse();
export const isLoaned = (p: Player) => !!(p as any)._loanId;
/** Kalan gün, süre sonuna yaklaşan bir kez hatırlatma. */
export function reminders(s: Save): LoanContract[] { const day = dayOf(s), r = lOf(s); const out: LoanContract[] = []; for (const c of active(s)) { if ((c.left <= 1 || c.endDay - day <= 2) && !r.notified[c.id]) { r.notified[c.id] = day; out.push(c); } } return out; }
