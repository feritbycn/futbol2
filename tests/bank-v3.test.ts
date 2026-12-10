import { describe, it, expect } from 'vitest';
import * as G from '../web-app/src/game/state';
import * as C from '../web-app/src/game/club';
import * as B from '../web-app/src/game/bank';
import * as Cal from '../web-app/src/game/calendar';
import { mkSave, playRounds, type Policy } from './simlib';

const POL: Policy = { price: 1, invest: false, sponsors: true, leagueId: 'M-TR-1' };
const ledgerLoans = (s: G.Save) => (s.eco as any).ledger.filter((x: any) => x.cat === 'loans' && x.note === 'bank');
describe('55/64 banka ve finansal fair play', () => {
  it('limit gerçek gelir/prestij/borçtan; kredi anaparası gelire sayılmaz; maaş bütçesiyle sınırlı', () => {
    const s = mkSave('M-TR-1'); playRounds(s, 8, POL); const l0 = B.limitOf(s); expect(l0.income).toBeGreaterThan(0); const e = C.ensureEco(s); const raw = Math.round(l0.income * B.INCOME_SHARE * (0.6 + 0.8 * Math.min(100, e.rep) / 100) / 1000) * 1000;
    expect(l0.gross).toBe(Math.min(Math.max(B.BASE_LIMIT, raw), Math.round(B.wageBudget(s) * B.WAGE_CAP / 1000) * 1000)); expect(l0.available).toBe(l0.gross - l0.debt);
    const t = B.take(s, 10000, 10); expect(t.ok).toBe(true); const l1 = B.limitOf(s); expect(l1.income).toBe(l0.income); expect(l1.debt).toBeGreaterThan(l0.debt); expect(l1.available).toBeLessThan(l0.available);
  });
  it('teklif: vade tablosu, toplam geri ödeme = anapara×(1+faiz), taksit planı toplamı tutar; geçersiz tutar/vade reddedilir', () => {
    const s = mkSave('M-TR-1'); playRounds(s, 8, POL); const lim = B.limitOf(s); expect(lim.available).toBeGreaterThanOrEqual(10000);
    for (const t of B.TERMS) { const r = B.quote(s, 10000, t); expect(r.ok).toBe(true); const q = (r as any).q as B.Quote; expect(q.rate).toBeGreaterThanOrEqual(B.BASE_RATE[t]); expect(q.rate).toBeLessThanOrEqual(B.RATE_CAP); expect(q.total).toBe(Math.round(10000 * (1 + q.rate))); expect(q.schedule.length).toBe(t); expect(q.schedule.reduce((a, b) => a + b, 0)).toBe(q.total); expect(q.interest).toBe(q.total - 10000); }
    expect(B.quote(s, 4000, 10)).toMatchObject({ ok: false, err: 'bad_amount' }); expect(B.quote(s, 10500, 10)).toMatchObject({ ok: false, err: 'bad_amount' }); expect(B.quote(s, 10000, 7)).toMatchObject({ ok: false, err: 'bad_term' });
  });
  it('ZORUNLU: borç limitini aşan kredi reddedilir; en fazla 2 açık kredi', () => {
    const s = mkSave('M-TR-1'); playRounds(s, 8, POL); const lim = B.limitOf(s); const over = Math.floor(lim.available / 1000) * 1000 + 1000; const m0 = s.money;
    expect(B.take(s, over, 10)).toEqual({ ok: false, err: 'over_limit' }); expect(s.money).toBe(m0); expect(B.open(s).length).toBe(0);
    expect(B.take(s, 5000, 6).ok).toBe(true); expect(B.take(s, 5000, 6).ok).toBe(true); expect(B.take(s, 5000, 6)).toEqual({ ok: false, err: 'max_loans' });
    const s2 = mkSave('M-TR-1'); playRounds(s2, 8, POL); const a = Math.floor(B.limitOf(s2).available / 1000) * 1000; expect(B.take(s2, a, 20).ok).toBe(true); expect(B.limitOf(s2).available).toBeLessThan(5000); expect(B.take(s2, 5000, 6)).toMatchObject({ ok: false });
  });
  it('ZORUNLU: aynı işlem kimliğiyle kredi iki kez alınmaz; anapara bir kez yatar', () => {
    const s = mkSave('M-TR-1'); playRounds(s, 8, POL); const m0 = s.money; const a = B.take(s, 10000, 10, 'tx-1'); const b = B.take(s, 10000, 10, 'tx-1'); expect(a.ok && b.ok).toBe(true); expect((b as any).dup).toBe(true); expect(s.money - m0).toBe(10000); expect(B.open(s).length).toBe(1);
  });
  it('ZORUNLU: taksit her hafta bir kez; aynı hafta tekrar çağrı düşmez; vade sonunda toplam tam ödenir ve kapanır', () => {
    const s = mkSave('M-TR-1'); playRounds(s, 8, POL); const r = B.take(s, 6000, 6) as any; const loan: B.Loan = r.loan; playRounds(s, 1, POL); expect(loan.paid).toBe(1); expect(ledgerLoans(s).filter((x: any) => x.amt < 0).length).toBe(1); B.collect(s); const paid2 = loan.paidAmt; expect(loan.paid).toBe(2); B.collect(s); B.collect(s); expect(loan.paid).toBe(2); expect(loan.paidAmt).toBe(paid2); // aynı hafta tekrar çağrı düşmez
    playRounds(s, 4, POL); expect(loan.paid).toBe(5); /* elle çağrı sıradaki haftayı kullandı: o hafta ikinci düşüm yok */ playRounds(s, 1, POL); expect(loan.paid).toBe(6); expect(loan.closed).toBe('done'); expect(loan.paidAmt).toBe(loan.total); expect(ledgerLoans(s).reduce((a: number, x: any) => a - x.amt, 0)).toBe(loan.total);
    playRounds(s, 2, POL); expect(loan.paid).toBe(6); expect(ledgerLoans(s).length).toBe(6);
  });
  it('erken kapatma: kalan taksit − kalan faizin yarısı; sonra düşüm olmaz', () => {
    const s = mkSave('M-TR-1'); playRounds(s, 8, POL); const loan = (B.take(s, 10000, 10) as any).loan as B.Loan; playRounds(s, 2, POL); const left = loan.term - loan.paid, intPer = (loan.total - loan.principal) / loan.term; const exp = Math.round(B.remaining(loan) - intPer * left * B.PAYOFF_REBATE); const m0 = s.money;
    const r = B.payoff(s, loan.id); expect(r).toEqual({ ok: true, paid: exp }); expect(m0 - s.money).toBe(exp); expect(exp).toBeLessThan(B.remaining({ ...loan, paidAmt: 0 }) ); expect(loan.closed).toBe('early'); playRounds(s, 2, POL); expect(loan.paid).toBe(loan.term); expect(B.payoff(s, loan.id)).toEqual({ ok: false, err: 'not_found' });
  });
  it('aşırı borç: kredi donar, ücretli transfer/imza kısıtlanır (bedelsiz serbest); toparlanınca kısıt kalkar (histerezis)', () => {
    const s = mkSave('M-TR-1'); playRounds(s, 8, POL); s.money += 5_000_000; const e = C.ensureEco(s); const wb = B.wageBudget(s);
    e.debt = { left: Math.round(wb * 0.9), per: 1000 }; expect(B.statusOf(s)).toMatchObject({ status: 'excess' }); B.collect(s); expect(B.limitOf(s)).toMatchObject({ frozen: true, available: 0 }); expect(B.quote(s, 5000, 6)).toMatchObject({ ok: false, err: 'frozen' });
    const pl = s.market[0]; expect(G.buy(s, pl.id)).toEqual({ ok: false, err: 'bank.transferBlocked' }); expect(B.transferGate(s, 0)).toEqual({ ok: true });
    e.debt.left = Math.round(wb * 0.7); expect(B.statusOf(s).status).toBe('excess'); e.debt.left = Math.round(wb * 0.5); expect(B.statusOf(s).status).toBe('watch'); B.collect(s); expect(G.buy(s, pl.id).ok).toBe(true); e.debt.left = Math.round(wb * 0.1); expect(B.statusOf(s).status).toBe('normal');
  });
  it('bakiye simülasyonu: sürekli azami borçlanma 2 sezonda sınırsız büyüme yaratmaz; borçla net varlık artmaz; bağlantılar tutarlı', () => {
    const run = (borrow: boolean) => { const s = mkSave('M-TR-1'); let maxRatio = 0, maxDebt = 0; for (let i = 0; i < 44; i++) { playRounds(s, 1, POL); if (borrow) { const a = Math.floor(B.limitOf(s).available / 1000) * 1000; if (a >= B.MIN_LOAN) B.take(s, a, 20); } maxRatio = Math.max(maxRatio, B.outstanding(s) / B.wageBudget(s)); maxDebt = Math.max(maxDebt, B.outstanding(s)); } return { s, maxRatio, maxDebt, net: B.netMoney(s) }; };
    const base = run(false), loan = run(true); expect(loan.net).toBeLessThanOrEqual(base.net + 1); expect(loan.maxRatio).toBeLessThan(B.EXCESS * (1 + B.RATE_CAP) + 0.1); expect(loan.maxRatio).toBeGreaterThan(0); expect(base.maxDebt).toBe(0);
    for (const l of B.bankOf(loan.s).loans) { expect(l.paidAmt).toBeLessThanOrEqual(l.total); expect(l.paid).toBeLessThanOrEqual(l.term); } expect(Object.keys(loan.s as any).filter((k) => /clan|treasury/i.test(k))).toEqual([]);
  });
  it('kariyer takvimi sonraki taksiti gösterir; banka verisi sunucuya/klana giden yollarda yok', async () => {
    const s = mkSave('M-TR-1'); playRounds(s, 8, POL); const loan = (B.take(s, 10000, 10) as any).loan as B.Loan; const nm = Cal.nextMatch(s)!; const evs = Cal.eventsOn(s, 6 + (nm.round - 1) * 7, (x) => x, 'tr').filter((e) => e.ref === 'bank:due'); expect(evs.length).toBe(1); expect(evs[0].detail).toBe(`-${loan.per}`);
    const { readFileSync, readdirSync } = await import('node:fs'); for (const f of readdirSync('server/src')) expect(readFileSync(`server/src/${f}`, 'utf8')).not.toMatch(/\.bank\b|bankOf|BankState/);
  });
});
