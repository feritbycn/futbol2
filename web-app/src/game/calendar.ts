import { jobName } from './labels';
import * as S from '@fi/shared';
import * as Press from './press';
import type { Save } from './state';
import { LIVE } from './live';
import { advanceJobs, jobsOf } from './jobs';
import * as Legends from './legends';
import * as TW from './transferWindow';
import * as FC from './fanClub';
import * as Loans from './loans';
import * as FDK from './fdk';

/** Kariyer takvimi durumu. day: sezon başından beri geçen kurgusal gün; credit: bu tur haftasında işlere zaten işlenmiş saat (çift sayım yok). */
export interface Cal { season: number; day: number; credit: number }
export const calOf = (s: Save): Cal => { const a = s as any; if (!a.cal || a.cal.season !== s.season) a.cal = migrateCal(s); return a.cal as Cal; };
/** Salt okunur (render için): durumu değiştirmez. */
export const calRead = (s: Save): Cal => { const a = s as any; return a.cal && a.cal.season === s.season ? (a.cal as Cal) : migrateCal(s); };
const MY = 'ME'; // state.MY_ID (döngüsel içe aktarma olmasın diye sabit)
const isMine = (f: { home: string; away: string }) => f.home === MY || f.away === MY;
/** Eski kayıt: takvim yoksa oynanan son tura göre türetilir (veri kaybı yok). */
function migrateCal(s: Save): Cal { const last = Math.max(0, ...s.fixtures.filter((f) => f.played && isMine(f)).map((f) => f.round)); return { season: s.season, day: last ? S.matchDay(last) : 0, credit: 0 }; }
export const myFixtures = (s: Save) => s.fixtures.filter((f) => isMine(f)).sort((a, b) => a.round - b.round);
export const roundsOf = (s: Save) => Math.max(0, ...myFixtures(s).map((f) => f.round));
export const nextMatch = (s: Save) => myFixtures(s).find((f) => !f.played);
const nextFixId = (s: Save) => nextMatch(s)?.id;

export type EvKind = 'press' | 'match' | 'income' | 'job' | 'contract' | 'window' | 'suspension' | 'rest' | 'season' | 'injury' | 'loan' | 'sponsor';
export interface CalEvent { kind: EvKind; day: number; title: string; detail?: string; go?: string; ref?: string; played?: boolean; source: 'record' | 'rule' }
export type Lang = 'tr' | 'en';
const L = (lang: Lang, tr: string, en: string) => (lang === 'tr' ? tr : en);

/** Gün için olaylar: yalnız GERÇEK kayıtlardan (fikstür, geçmiş, süreli işler, sözleşme, ceza) ve açık kurallardan (transfer dönemi). */
export function eventsOn(s: Save, day: number, name: (id: string) => string, lang: Lang = 'tr'): CalEvent[] {
  const out: CalEvent[] = []; const rounds = roundsOf(s);
  for (const f of myFixtures(s)) {
    const md = S.matchDay(f.round);
    if (md === day) {
      const home = f.home === MY; const opp = home ? f.away : f.home; out.push({ kind: 'match', day, title: `${L(lang, 'Lig maçı', 'League match')} • ${name(opp)}`, detail: f.played ? `${f.hg}–${f.ag}` : L(lang, home ? 'Ev sahibi' : 'Deplasman', home ? 'Home' : 'Away'), played: f.played, go: f.played ? 'matches' : 'prematch', ref: f.id, source: 'record' });
      const h = s.history.find((x) => x.season === s.season && x.round === f.round); if (f.played && h) out.push({ kind: 'income', day, title: L(lang, 'Maç geliri (bilet/sponsor/gider)', 'Match income (gate/sponsor/costs)'), detail: `${h.money >= 0 ? '+' : ''}${h.money.toLocaleString()}`, go: 'finance', source: 'record' });
      else if (!f.played) out.push({ kind: 'income', day, title: L(lang, 'Maç günü geliri işlenecek', 'Match-day income will be booked'), detail: L(lang, 'bilet, sponsor, maaş', 'gate, sponsor, wages'), go: 'finance', source: 'rule' });
      if (!f.played && f.id === nextFixId(s)) { const due = (((s as any).bank?.loans || []) as { closed?: string; paid: number; term: number; per: number; last: number }[]).filter((l) => !l.closed).reduce((t, l) => t + (l.paid + 1 >= l.term ? l.last : l.per), 0); if (due > 0) out.push({ kind: 'income', day, title: L(lang, 'Kredi taksiti (otomatik, tek düşüm)', 'Loan installment (automatic, single debit)'), detail: `-${due}`, go: 'bank', ref: 'bank:due', source: 'rule' }); }
      const ups = myFixtures(s).filter((x) => !x.played); for (const p of s.players.filter((q) => q.suspension > 0)) { const fin = ups[p.suspension - 1]; if (fin && fin.id === f.id) out.push({ kind: 'suspension', day, title: `${p.name}: ${L(lang, 'cezası bu maçla biter', 'suspension ends with this match')}`, go: 'discipline', source: 'record' }); }
    }
    if (f.played && md + 1 === day) out.push({ kind: 'rest', day, title: L(lang, 'Dinlenme ve kondisyon', 'Rest and recovery'), detail: L(lang, 'Maç sonrası toparlanma', 'Post-match recovery'), source: 'rule' });
  }
  { /* V4.3.167: sakatlık dönüşü, kiralık dönüşü ve sponsorluk bitişi gerçek kayıtlardan; takvimi ilerletmek yalnız kişisel kariyer gününü etkiler */
    const ups = myFixtures(s).filter((x) => !x.played);
    const fin = (n: number) => { const f = ups[n - 1]; return f ? S.matchDay(f.round) : undefined; };
    for (const p of s.players) { const inj = (p as any).injury as { matchesLeft?: number; endAt?: number } | undefined; if (inj && !inj.endAt && (inj.matchesLeft ?? 0) > 0 && fin(inj.matchesLeft as number) === day) out.push({ kind: 'injury', day, title: `${p.name}: ${L(lang, 'sakatlık bu maçla biter', 'injury ends with this match')}`, go: 'squad', ref: p.id, source: 'record' });
      const ll = (p as any)._loanLeft as number | undefined; if (ll != null && ll > 0 && fin(ll) === day) out.push({ kind: 'loan', day, title: `${p.name}: ${L(lang, 'kiralık dönüşü', 'loan return')}`, go: 'squad', ref: p.id, source: 'record' }); }
    if (day === S.seasonEndDay(rounds)) for (const sp of (((s as any).eco?.sponsors?.active || []) as { brand: string; seasonsLeft: number }[]).filter((x) => x.seasonsLeft <= 1)) out.push({ kind: 'sponsor', day, title: `${sp.brand}: ${L(lang, 'sponsorluk sözleşmesi biter', 'sponsorship ends')}`, go: 'finance', source: 'record' });
  }
  for (const j of jobsOf(s).filter((x) => !x.done)) { const due = calRead(s).day + Math.ceil(Math.max(0, j.left - 0) / 24); if (due === day) out.push({ kind: 'job', day, title: jobName(j, lang === 'tr'), detail: L(lang, 'Tamamlanır', 'Completes'), go: 'jobs', ref: j.id, source: 'record' }); }
  for (const pr of ((s as any).press?.promises || []) as { id: string; kind: string; deadlineDay: number; status: string }[]) if (pr.deadlineDay === day) out.push({ kind: 'press', day, title: `${L(lang, 'Verilen söz: son tarih', 'Promise deadline')} • ${L(lang, { signStriker: 'Yeni golcü', startYouth: 'Genç oyuncu', hireStaff: 'Teknik ekip' }[pr.kind] || pr.kind, pr.kind)}`, detail: pr.status === 'open' ? L(lang, 'Açık', 'Open') : pr.status === 'kept' ? L(lang, 'Tutuldu', 'Kept') : L(lang, 'Tutulmadı', 'Broken'), go: 'press', ref: pr.id, source: 'record' });
  { const endD = S.seasonEndDay(rounds); if (day === endD - 30) { const n = s.players.filter((p) => (p as any)._loanLeft == null && p.contract.seasonsLeft <= 1).length; if (n > 0) out.push({ kind: 'contract', day, title: L(lang, `Sözleşme ön uyarısı: ${n} oyuncunun sözleşmesi 30 gün sonra bitiyor`, `Contract warning: ${n} contracts end in 30 days`), go: 'contracts', source: 'rule' }); } }
  const end = S.seasonEndDay(rounds); if (day === end) { const exp = s.players.filter((p) => p.contract.seasonsLeft <= 1).length; out.push({ kind: 'season', day, title: L(lang, 'Sezon sonu', 'Season end'), detail: L(lang, 'Ödüller ve terfi/düşme', 'Prizes and promotion/relegation'), go: 'seasonEnd', source: 'record' }); if (exp) out.push({ kind: 'contract', day, title: `${exp} ${L(lang, 'sözleşme sona eriyor', 'contracts expire')}`, go: 'development', source: 'record' }); }
  { // 50/64: yönetim kurulu ara değerlendirmesi ve sezon sonu raporu (kurul kaydı varsa gerçek hedeflerden)
    const bd = (s as any).board as { season: number; goals: unknown[]; midDone: boolean } | undefined; const mid = S.matchDay(Math.max(1, Math.ceil(rounds / 2))) + 1;
    if (rounds && day === mid) out.push({ kind: 'season', day, title: L(lang, 'Yönetim kurulu: ara değerlendirme', 'Board: mid-season review'), detail: bd && bd.season === s.season ? L(lang, `${bd.goals.length} sezon hedefi`, `${bd.goals.length} season goals`) : L(lang, 'Sezon hedefleri', 'Season goals'), go: 'board', ref: 'board:mid', played: !!(bd && bd.season === s.season && bd.midDone), source: 'rule' });
    if (rounds && day === S.seasonEndDay(rounds)) out.push({ kind: 'season', day, title: L(lang, 'Yönetim kurulu: sezon primi değerlendirmesi', 'Board: season bonus review'), go: 'board', ref: 'board:end', source: 'rule' });
  }
  for (const e of ((s as any).fanClub?.list || []) as { id: string; kind: string; season: number; day: number; state: string }[]) if (e.season === s.season && e.day === day && e.state !== 'cancelled') out.push({ kind: 'season', day, title: `${L(lang, e.kind === 'camp' ? 'Hazırlık kampı' : e.kind === 'choreo' ? 'Koreografi' : 'Taraftar buluşması', e.kind === 'camp' ? 'Training camp' : e.kind === 'choreo' ? 'Choreography' : 'Fan meetup')}`, go: 'fanClub', ref: `fanev:${e.id}`, played: e.state === 'done', source: 'record' });
  for (const t of ((s as any).legends?.tributes || []) as { id: string; name: string; season: number; day: number; done?: unknown }[]) if (t.season === s.season && t.day === day) out.push({ kind: 'season', day, title: `${L(lang, 'Jübile (resmi maç değil)', 'Testimonial (not an official match)')} • ${t.name}`, go: 'legends', ref: `legend:${t.id}`, played: !!t.done, source: 'record' });
  { const nt = (s as any).nt?.active as { country: string; seasons: { season: number; fixtures: { id: string; stage: string; day: number; home: string; away: string; played: boolean; hg?: number; ag?: number; bot?: boolean }[] }[] } | undefined; const ns = nt?.seasons.find((x) => x.season === s.season); // 56/64 milli maçlar kulüp günlerinden ayrı (+5)
    if (nt && ns) for (const f of ns.fixtures) if (!f.bot && f.day === day) out.push({ kind: 'match', day, title: `${L(lang, 'Milli maç', 'National match')} • ${S.countryName(f.home, lang)} – ${S.countryName(f.away, lang)}`, detail: f.played ? `${f.hg}–${f.ag}` : L(lang, f.stage === 'Q' ? 'Elemeler' : f.stage === 'SF' ? 'Yarı final' : 'Final', f.stage === 'Q' ? 'Qualifier' : f.stage === 'SF' ? 'Semi-final' : 'Final'), go: 'national', ref: `nt:${f.id}`, played: f.played, source: 'record' }); }
  for (const w of S.TRANSFER_WINDOWS) { if (day === w.from) out.push({ kind: 'window', day, title: L(lang, 'Transfer dönemi açılır', 'Transfer window opens'), go: 'transfer', source: 'rule' }); if (day === w.to) out.push({ kind: 'window', day, title: L(lang, 'Transfer dönemi kapanır', 'Transfer window closes'), go: 'transfer', source: 'rule' }); }
  return out;
}

/** V3/11: aktif kupalardaki kullanıcının en yakın oynanmamış maç günü (kupa modülüne bağımlılık olmadan; döngüsel import yok). */
export const nextCupDay = (s: Save, notBefore = -1e9): number | undefined => { const eds: any[] = (s as any).cups?.eds || []; let best: number | undefined; for (const ed of eds) { if (ed.done) continue; for (const f of ed.fixtures) if (!f.played && isMine(f) && f.day >= notBefore) if (best === undefined || f.day < best) best = f.day; } return best; };
/** Lig ve kupa birlikte: kullanıcının en yakın maç günü. */
export const nextUserDay = (s: Save): number | undefined => { const nm = nextMatch(s); if (!nm) return nextCupDay(s, calOf(s).day); /* lig bitti ama kullanıcının kupa maçı sürüyor: oynanır; geçmişte kalmış (bayat) kayıtlar sezon sonunda completeAll ile kapanır */ const a = S.matchDay(nm.round); const b = nextCupDay(s); return a === undefined ? b : b === undefined ? a : Math.min(a, b); };
export type StopReason = 'live_match' | 'match_due' | 'season_over' | 'critical' | 'target_reached' | 'none';
export interface AdvanceResult { ok: boolean; reason: StopReason; from: number; to: number; days: number; log: { day: number; events: number }[] }
const block = (s: Save): StopReason | null => { if (LIVE.id) return 'live_match'; if ((s as any).pendingClub) return 'critical'; return null; };
/** Bir gün ilerlet. Bugün maç günüyse ve maç oynanmadıysa DURUR. Günlük işlem yalnız ileri yönde ve bir kez uygulanır; ekonomi/ceza/reklam hakkına DOKUNMAZ. */
export function advanceDay(s: Save): AdvanceResult {
  const c = calOf(s); const from = c.day; const b = block(s); if (b) return { ok: false, reason: b, from, to: from, days: 0, log: [] };
  const nd = nextUserDay(s); if (nd === undefined) return { ok: false, reason: 'season_over', from, to: from, days: 0, log: [] };
  if (nd <= c.day) return { ok: false, reason: 'match_due', from, to: from, days: 0, log: [] };
  c.day++; const h = Math.min(24, Math.max(0, S.HOURS_PER_ROUND - c.credit)); if (h > 0) { advanceJobs(s, h); c.credit += h; } // süreli işler günlük 24 saat ilerler (tur toplamı 168 sabit)
  Press.tick(s); Legends.settleDue(s); TW.process(s); Loans.process(s); FC.settleDue(s); FDK.tick(s); // 61/64 taraftar etkinliği; 57/64 dönem kapanış/son gün; 31/64: verilen sözün son tarihi geldiyse tek sonuç; 54/64: günü gelen jübile
  return { ok: true, reason: 'none', from, to: c.day, days: 1, log: [{ day: c.day, events: 0 }] };
}
/** Hedef güne ilerle; maç günü/kritik karar/canlı maçta durur. */
export function goToDay(s: Save, target: number, cap = 400): AdvanceResult {
  const c = calOf(s); const from = c.day; const log: AdvanceResult['log'] = []; let n = 0;
  if (target <= c.day) return { ok: false, reason: 'target_reached', from, to: from, days: 0, log };
  while (c.day < target && n < cap) { const r = advanceDay(s); if (!r.ok) return { ok: n > 0, reason: r.reason, from, to: c.day, days: n, log }; log.push(...r.log); n++; }
  return { ok: n > 0, reason: c.day >= target ? 'target_reached' : 'none', from, to: c.day, days: n, log };
}
export function goToNextMatch(s: Save): AdvanceResult { const nd = nextUserDay(s); if (nd === undefined) return { ok: false, reason: 'season_over', from: calOf(s).day, to: calOf(s).day, days: 0, log: [] }; const r = goToDay(s, nd); return { ...r, reason: calOf(s).day >= nd ? 'match_due' : r.reason }; }
/** Maç oynandığında çağrılır: tarih maç gününe taşınır (aradaki günler bir kez işlenir), tur için kalan iş saatleri tamamlanır. */
export function onMatchDone(s: Save, f: { round: number }) {
  const c = calOf(s); const md = S.matchDay(f.round);
  while (c.day < md) { c.day++; const h = Math.min(24, Math.max(0, S.HOURS_PER_ROUND - c.credit)); if (h > 0) { advanceJobs(s, h); c.credit += h; } }
  const rest = Math.max(0, S.HOURS_PER_ROUND - c.credit); advanceJobs(s, rest); c.credit = 0; Press.tick(s); Legends.settleDue(s); TW.process(s); FC.settleDue(s); FDK.tick(s);
}
export const dateStr = (s: Save, day: number, lang: Lang = 'tr') => S.dateOf(s.season, day).toLocaleDateString(lang === 'tr' ? 'tr-TR' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

/** Kısa biçimler (üst panel): "11 Eyl 2026" ve "14 Eyl". */
export const dateShort = (s: Save, day: number, lang: Lang = 'tr') => S.dateOf(s.season, day).toLocaleDateString(lang === 'tr' ? 'tr-TR' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).replace('.', '');
export const dayMonth = (s: Save, day: number, lang: Lang = 'tr') => S.dateOf(s.season, day).toLocaleDateString(lang === 'tr' ? 'tr-TR' : 'en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }).replace('.', '');
