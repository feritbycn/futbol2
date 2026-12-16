import React, { useRef, useState } from 'react';
import * as S from '@fi/shared';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import * as G from '../game/state';
import * as B from '../game/bank';
import { dateStr, nextMatch } from '../game/calendar';
import { Bar, Icon, Modal } from '../ui/common';
import { Page } from './main';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const money = (n: number) => `${Math.round(n).toLocaleString(getLang() === 'tr' ? 'tr-TR' : 'en-GB')} Altın`;
const pct = (r: number) => `%${Math.round(r * 1000) / 10}`;
const ST: Record<B.Status, [string, string, string]> = { normal: ['Normal', 'Normal', 'g'], watch: ['Dikkat', 'Watch', 'y'], excess: ['Aşırı borç', 'Excessive', 'r'] };
const ERR: Record<string, [string, string]> = { bad_amount: ['Tutar en az 5.000 ve 1.000’in katı olmalı', 'Amount must be at least 5,000 in steps of 1,000'], bad_term: ['Geçersiz vade', 'Invalid term'], over_limit: ['Tutar kredi limitini aşıyor', 'Amount exceeds the credit limit'], frozen: ['Aşırı borç: yeni kredi donduruldu', 'Excessive debt: new credit is frozen'], max_loans: ['En fazla 2 açık kredi olabilir', 'At most 2 open loans'], no_money: ['Yeterli bakiye yok', 'Not enough balance'], not_found: ['Kredi bulunamadı', 'Loan not found'] };

/** Banka: kurgusal oyun parası; limit gelir/prestij/borca göre; teklif ve taksit önizlemesi; otomatik tek düşüm; aşırı borçta kısıt. Gerçek para/kredi değildir. */
export function BankScreen() {
  const s = useStore((x) => x.save as G.Save), mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify);
  const lim = B.limitOf(s), loans = B.open(s); const [amount, setAmount] = useState(Math.max(B.MIN_LOAN, Math.min(lim.available, 20000))); const [term, setTerm] = useState<B.Term>(10); const [sched, setSched] = useState<B.Quote | null>(null); const [ask, setAsk] = useState<B.Quote | null>(null); const tx = useRef('');
  const nm = nextMatch(s), nextDay = nm ? dateStr(s, S.matchDay(nm.round), getLang() === 'tr' ? 'tr' : 'en') : null; const due = loans.reduce((t, l) => t + B.nextAmount(l), 0); const ok = lim.available >= B.MIN_LOAN;
  const quotes = B.TERMS.map((t) => ({ t, q: B.quote(s, ok ? Math.min(Math.max(amount, B.MIN_LOAN), lim.available) : amount, t) }));
  const take = () => { if (!ask) return; const r = mut((x: G.Save) => B.take(x, ask.principal, ask.term, tx.current)); setAsk(null); notify(r.ok ? L('Kredi alındı', 'Loan taken') : L(...(ERR[r.err] || ['Hata', 'Error']))); };
  return <Page title={L('Banka', 'Bank')} back>
    <div className="card sm">{L('Bu bölüm yalnızca oyun içi kurgusal paradır; gerçek para veya gerçek kredi değildir. Kredi sadece bu kariyerin kasasına girer; klan kasasına ya da rekabetçi ekonomiye aktarılamaz.', 'This is fictional in-game money only — not real money or real credit. Loans go into this career’s treasury only and cannot be moved to a clan treasury or the competitive economy.')}</div>
    <div className="card"><div className="row sm"><b>{L('Kredi limiti', 'Credit limit')}</b><span className="sp" /><b>{money(lim.gross)}</b></div><div className="sm mut">{L('Gelir, prestij ve borçluluğa göre', 'Based on income, prestige and debt')}</div>
      <div className="grid3 sm center" style={{ marginTop: 6 }}><span>{L('Kullanılabilir', 'Available')}<br /><b>{money(lim.available)}</b></span><span>{L('Borç', 'Debt')}<br /><b>{money(lim.debt)}</b></span><span>{L('Gelir (22 maç)', 'Income (22 rounds)')}<br /><b>{money(lim.income)}</b></span></div>
      <div className="sm mut" style={{ marginTop: 4 }}>{L('Prestij', 'Prestige')}: {lim.rep}</div></div>
    <div className="card"><div className="row sm"><b>{L('Finansal uyarı', 'Financial warning')}</b><span className="sp" /><span className={`chip ${ST[lim.status][2]}`}>{L(ST[lim.status][0], ST[lim.status][1])}</span></div><div className="sm">{L('Borç / maaş bütçesi', 'Debt / wage budget')}: {pct(lim.ratio)} ({L('dikkat', 'watch')} {pct(B.WATCH)}, {L('aşırı', 'excess')} {pct(B.EXCESS)})</div><Bar v={Math.min(100, (lim.ratio / B.EXCESS) * 100)} kind={ST[lim.status][2]} />
      {lim.status === 'excess' && <div className="sm" style={{ marginTop: 6 }}>{L(`Yeni kredi donduruldu ve ücretli transferler kısıtlandı. ${pct(B.RECOVER)} altına inince kalkar: taksitleri ödeyin veya erken kapatın.`, `New credit is frozen and paid transfers are restricted. They lift below ${pct(B.RECOVER)}: keep paying or close loans early.`)}</div>}
      {lim.status === 'watch' && <div className="sm" style={{ marginTop: 6 }}>{L('Borç artarsa kredi ve transfer kısıtları devreye girer.', 'If debt grows, credit and transfer restrictions apply.')}</div>}</div>
    <div className="card"><div className="row sm"><b>{L('Sonraki taksit', 'Next installment')}</b><span className="sp" /><b>{due > 0 ? `${nextDay ?? '—'} • ${money(due)}` : '—'}</b></div><div className="sm mut">{due > 0 ? L('Otomatik • her maç haftası tek düşüm', 'Automatic • one debit per match week') : L('Açık kredi yok.', 'No open loans.')}</div></div>
    {loans.map((l) => <div key={l.id} className="card"><div className="row sm"><b>{money(l.principal)}</b><span className="chip">{l.paid}/{l.term}</span><span className="sp" /><span>{L('Kalan', 'Remaining')}: <b>{money(B.remaining(l))}</b></span></div><Bar v={(l.paid / l.term) * 100} kind="g" />
      <div className="sm mut">{L('Faiz', 'Rate')} {pct(l.rate)} • {L('toplam', 'total')} {money(l.total)} • {L('sıradaki', 'next')} {money(B.nextAmount(l))}</div>
      <button className="btn sec sm" style={{ marginTop: 6 }} onClick={() => { const r = mut((x: G.Save) => B.payoff(x, l.id)); notify(r.ok ? L(`Kredi kapatıldı (${money(r.paid)})`, `Loan closed (${money(r.paid)})`) : L(...(ERR[r.err] || ['Hata', 'Error']))); }}>{L('Erken kapat', 'Pay off early')}</button></div>)}
    <div className="card"><b>{L('Kredi teklifleri', 'Loan offers')}</b>
      {!ok ? <div className="sm" style={{ marginTop: 6 }}>{lim.frozen ? L(...ERR.frozen) : loans.length >= B.MAX_ACTIVE ? L(...ERR.max_loans) : L('Şu an limit yetersiz: kullanılabilir tutar en az 5.000 olmalı.', 'Limit is too low right now: at least 5,000 must be available.')}</div> : <>
        <label className="sm" style={{ display: 'block', marginTop: 6 }}>{L('Tutar', 'Amount')}: <b>{money(amount)}</b><input type="range" aria-label={L('Kredi tutarı', 'Loan amount')} min={B.MIN_LOAN} max={Math.max(B.MIN_LOAN, Math.floor(lim.available / B.STEP) * B.STEP)} step={B.STEP} value={amount} onChange={(e) => setAmount(+e.target.value)} style={{ width: '100%' }} /></label>
        {quotes.map(({ t, q }) => q.ok ? <div key={t} className="card" style={{ borderColor: term === t ? 'var(--gold,#e8b923)' : undefined }}><div className="row sm"><b>{t} {L('taksit', 'installments')}</b><span className="sp" /><span>{L('Faiz', 'Rate')} {pct(q.q.rate)}</span></div><div className="sm">{L('Anapara', 'Principal')} {money(q.q.principal)} • {L('toplam ödeme', 'total repayment')} <b>{money(q.q.total)}</b> • {L('taksit', 'installment')} {money(q.q.per)}</div>
          <div className="row" style={{ gap: 6, marginTop: 4 }}><button className="btn sec sm" onClick={() => setSched(q.q)}>{L('Taksit planı', 'Schedule')}</button><button className="btn sm" onClick={() => { setTerm(t); tx.current = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`; setAsk(q.q); }}>{L('Krediyi al', 'Take loan')}</button></div></div>
          : <div key={t} className="sm mut">{t} {L('taksit', 'installments')}: {L(...(ERR[q.err] || ['Hata', 'Error']))}</div>)}</>}
    </div>
    {sched && <Modal onClose={() => setSched(null)}><h3 style={{ marginTop: 0 }}>{L('Taksit planı', 'Installment schedule')}</h3><div className="sm">{L('Anapara', 'Principal')} {money(sched.principal)} • {L('faiz', 'interest')} {money(sched.interest)} • {L('toplam', 'total')} {money(sched.total)}</div><div style={{ maxHeight: 260, overflow: 'auto' }}>{sched.schedule.map((a, i) => <div key={i} className="row sm"><span>{i + 1}. {L('maç haftası', 'match week')}</span><span className="sp" /><b>{money(a)}</b></div>)}</div><button className="btn full" style={{ marginTop: 8 }} onClick={() => setSched(null)}>{L('Kapat', 'Close')}</button></Modal>}
    {ask && <Modal onClose={() => setAsk(null)}><h3 style={{ marginTop: 0 }}><Icon name="coin" size={18} /> {L('Krediyi onayla', 'Confirm loan')}</h3><div className="sm">{money(ask.principal)} • {ask.term} {L('taksit', 'installments')} • {L('faiz', 'rate')} {pct(ask.rate)}</div><div className="sm">{L('Toplam geri ödeme', 'Total repayment')}: <b>{money(ask.total)}</b> ({money(ask.per)} × {ask.term})</div><div className="sm mut">{L('Taksitler her maç haftası otomatik düşer.', 'Installments are debited automatically each match week.')}</div>
      <div className="grid2" style={{ marginTop: 8 }}><button className="btn sec" onClick={() => setAsk(null)}>{L('Vazgeç', 'Cancel')}</button><button className="btn" onClick={take}>{L('Onayla', 'Confirm')}</button></div></Modal>}
  </Page>;
}
