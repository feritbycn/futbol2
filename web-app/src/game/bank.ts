import * as S from '@fi/shared';
import type { Save } from './state';
import { MY_ID } from './state';
import * as C from './club';

/**
 * 55/64 Banka ve finansal fair play. YALNIZ kurgusal serbest kariyer oyun parası; gerçek para/kredi değildir.
 * - Limit: son 22 maçın GERÇEK gelirinden (kredi anaparası hariç) ve prestijden; mevcut borç düşülür; maaş bütçesiyle de sınırlı.
 * - Teklif: vade 6/10/20 taksit, faiz sabit tabloda (+risk eki); toplam geri ödeme ve taksit planı önceden görünür.
 * - Taksit: her maç haftası otomatik, anahtarlı TEK düşüm (aynı taksit iki kez alınmaz). Erken kapatmada kalan faizin yarısı iade edilir.
 * - Aşırı borç (borç / yıllık maaş bütçesi): kredi donar, transfer harcaması kısıtlanır; toparlanınca (histerezis) kalkar.
 * - Kredi yalnız bu kariyerin kasasına girer; klan kasasına veya rekabetçi ekonomiye aktarma yolu YOKTUR (sunucuya hiçbir banka verisi gitmez).
 */
export const TERMS = [6, 10, 20] as const; export type Term = (typeof TERMS)[number];
export const BASE_RATE: Record<Term, number> = { 6: 0.04, 10: 0.07, 20: 0.12 };
export const MIN_LOAN = 5000, STEP = 1000, MAX_ACTIVE = 2, BASE_LIMIT = 10_000, WINDOW_ROUNDS = 22, INCOME_SHARE = 0.3, WAGE_CAP = 0.8, WATCH = 0.4, EXCESS = 0.8, RECOVER = 0.65, RATE_CAP = 0.15, PAYOFF_REBATE = 0.5;
export interface Loan { id: string; season: number; round: number; principal: number; rate: number; term: Term; total: number; per: number; last: number; paid: number; paidAmt: number; lr?: number; closed?: 'done' | 'early' }
export type Status = 'normal' | 'watch' | 'excess';
export interface BankState { v: 1; loans: Loan[]; seq: number; inc: Record<string, number>; lastLedger: number; status: Status }
export const bankOf = (s: Save): BankState => { const a = s as any; return (a.bank ||= { v: 1, loans: [], seq: 0, inc: {}, lastLedger: (a.eco?.nextLedger ?? 1) - 1, status: 'normal' } as BankState); };
const abs = (season: number, round: number) => season * 100 + round;
const r1k = (n: number) => Math.round(n / STEP) * STEP;
const rounds = (s: Save) => Math.max(1, ...s.fixtures.filter((f) => f.home === MY_ID || f.away === MY_ID).map((f) => f.round));
export const open = (s: Save) => bankOf(s).loans.filter((l) => !l.closed);
export const remaining = (l: Loan) => l.total - l.paidAmt;
/** Toplam ödenecek borç: banka kredileri + acil durum (kriz) borcu. */
export const outstanding = (s: Save) => open(s).reduce((a, l) => a + remaining(l), 0) + (C.ensureEco(s).debt?.left || 0);
export const netMoney = (s: Save) => s.money - outstanding(s);
export const wageBudget = (s: Save) => Math.max(1, C.roundCost(s) * rounds(s));

/** Defterdeki yeni gelirleri maç haftasına toplar (kredi anaparası sayılmaz). */
export function syncIncome(s: Save): number {
  const b = bankOf(s), e = C.ensureEco(s);
  for (const x of e.ledger) { if (x.id <= b.lastLedger) continue; b.lastLedger = x.id; if (x.amt > 0 && x.cat !== 'loanIn') { const k = String(abs(x.season, x.round)); b.inc[k] = (b.inc[k] || 0) + x.amt; } }
  const keys = Object.keys(b.inc).map(Number).sort((a, c) => c - a); for (const k of keys.slice(WINDOW_ROUNDS)) delete b.inc[String(k)];
  return Object.values(b.inc).reduce((a, v) => a + v, 0);
}
export function statusOf(s: Save): { ratio: number; status: Status } {
  const ratio = outstanding(s) / wageBudget(s), prev = bankOf(s).status;
  const status: Status = ratio >= EXCESS || (prev === 'excess' && ratio >= RECOVER) ? 'excess' : ratio >= WATCH ? 'watch' : 'normal';
  return { ratio: Math.round(ratio * 100) / 100, status };
}
export interface Limit { gross: number; available: number; income: number; rep: number; debt: number; ratio: number; status: Status; frozen: boolean }
export function limitOf(s: Save): Limit {
  const e = C.ensureEco(s), income = syncIncome(s), debt = outstanding(s), st = statusOf(s); const raw = income * INCOME_SHARE * (0.6 + 0.8 * S.clamp(e.rep, 0, 100) / 100);
  const cap = r1k(wageBudget(s) * WAGE_CAP), gross = Math.max(0, Math.min(Math.max(BASE_LIMIT, r1k(raw)), cap)); const frozen = st.status === 'excess';
  return { gross, available: frozen ? 0 : Math.max(0, gross - debt), income: Math.round(income), rep: Math.round(e.rep), debt: Math.round(debt), ratio: st.ratio, status: st.status, frozen };
}
export interface Quote { principal: number; term: Term; rate: number; interest: number; total: number; per: number; last: number; schedule: number[] }
export type QErr = 'bad_amount' | 'bad_term' | 'over_limit' | 'frozen' | 'max_loans';
export function quote(s: Save, amount: number, term: number): { ok: true; q: Quote } | { ok: false; err: QErr; limit: Limit } {
  const lim = limitOf(s); const fail = (err: QErr) => ({ ok: false as const, err, limit: lim });
  if (!(TERMS as readonly number[]).includes(term)) return fail('bad_term'); if (!Number.isInteger(amount) || amount < MIN_LOAN || amount % STEP !== 0) return fail('bad_amount');
  if (open(s).length >= MAX_ACTIVE) return fail('max_loans'); if (lim.frozen) return fail('frozen'); if (amount > lim.available) return fail('over_limit');
  const util = (lim.debt + amount) / Math.max(1, lim.gross); const crisis = C.crisisOf(s);
  const rate = Math.min(RATE_CAP, BASE_RATE[term as Term] + (util > 0.6 ? 0.02 : 0) + (crisis >= 3 ? 0.02 : 0)); const total = Math.round(amount * (1 + rate)); const per = Math.floor(total / term), last = total - per * (term - 1);
  return { ok: true, q: { principal: amount, term: term as Term, rate, interest: total - amount, total, per, last, schedule: Array.from({ length: term }, (_, i) => (i === term - 1 ? last : per)) } };
}
/** Krediyi alır. `tx` aynıysa ikinci kez ALINMAZ (aynı krediyi döndürür). */
export function take(s: Save, amount: number, term: number, tx?: string): { ok: true; loan: Loan; dup?: boolean } | { ok: false; err: QErr } {
  const b = bankOf(s); const id = tx ? `L-${tx}` : `L-${b.seq + 1}`; const ex = b.loans.find((l) => l.id === id); if (ex) return { ok: true, loan: ex, dup: true };
  const q = quote(s, amount, term); if (!q.ok) return { ok: false, err: q.err }; b.seq++;
  const loan: Loan = { id, season: s.season, round: s.round, principal: q.q.principal, rate: q.q.rate, term: q.q.term, total: q.q.total, per: q.q.per, last: q.q.last, paid: 0, paidAmt: 0 };
  if (!C.book(s, { cat: 'loanIn', amt: loan.principal, key: `bankloan:${id}`, note: 'bank' })) return { ok: false, err: 'bad_amount' };
  b.loans.push(loan); S.pushNews(C.ensureEco(s), { tone: 'neu', icon: 'coin', key: 'news.bank.loan', p: { amount: loan.principal, term: loan.term } }, s.season, s.round, false); return { ok: true, loan };
}
export const nextAmount = (l: Loan) => (l.paid + 1 >= l.term ? l.last : l.per);
/** Maç haftası sonunda her açık kredinin sıradaki taksidini bir kez düşer (anahtarlı: tekrar çalışsa da ikinci düşüm olmaz). */
export function collect(s: Save) {
  const b = bankOf(s);
  const at = abs(s.season, s.round);
  for (const l of b.loans) { if (l.closed || l.lr === at) continue; const n = l.paid + 1; const amt = nextAmount(l); // aynı hafta ikinci kez düşmez (hem lr hem anahtar)
    if (C.book(s, { cat: 'loans', amt: -amt, key: `bankinst:${l.id}:${at}`, note: 'bank' })) { l.paid = n; l.paidAmt += amt; l.lr = at; if (l.paid >= l.term) l.closed = 'done'; } }
  syncIncome(s); const prev = b.status, st = statusOf(s); b.status = st.status;
  if (st.status !== prev) S.pushNews(C.ensureEco(s), { tone: st.status === 'normal' ? 'pos' : 'neg', icon: 'warn', key: `news.bank.${st.status}`, p: {} }, s.season, s.round, false);
}
/** Erken kapatma: kalan taksitler − kalan faizin yarısı. */
export function payoff(s: Save, id: string): { ok: true; paid: number } | { ok: false; err: 'not_found' | 'no_money' } {
  const l = bankOf(s).loans.find((x) => x.id === id && !x.closed); if (!l) return { ok: false, err: 'not_found' }; const left = l.term - l.paid, intPer = (l.total - l.principal) / l.term;
  const amt = Math.round(remaining(l) - intPer * left * PAYOFF_REBATE); if (s.money < amt) return { ok: false, err: 'no_money' };
  if (!C.book(s, { cat: 'loans', amt: -amt, key: `bankpay:${l.id}`, note: 'bank' })) return { ok: false, err: 'not_found' }; l.paidAmt = l.total; l.paid = l.term; l.closed = 'early'; statusOfRefresh(s); return { ok: true, paid: amt };
}
const statusOfRefresh = (s: Save) => { bankOf(s).status = statusOf(s).status; };
/** Aşırı borçta transfer/imza harcaması kısıtı (bedelsiz serbest oyuncu serbest). */
export function transferGate(s: Save, fee: number): { ok: true } | { ok: false; err: 'bank.transferBlocked' } {
  if (fee > 0 && statusOf(s).status === 'excess') return { ok: false, err: 'bank.transferBlocked' }; return { ok: true };
}
