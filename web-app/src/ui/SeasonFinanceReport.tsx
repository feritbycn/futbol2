import React from 'react';
import { getLang } from '../i18n';
import { Emblem, Icon, money } from './common';
import { INC_GROUPS, EXP_GROUPS, type FinReport, type FinGroup } from '../game/finReport';
import type { Save } from '../game/state';
const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const nf = (n: number) => Math.round(Math.abs(n)).toLocaleString(getLang() === 'tr' ? 'tr-TR' : undefined);
const NOTE_TR: Record<string, string> = { league: 'Lig sıralama ödülü', sale: 'Futbolcu satışı (komisyon düşülmüş net)', renew: 'Sözleşme yenileme imza bedeli', incident: 'Maç günü olay cezası', coach: 'Teknik direktör', bank: 'Banka', starter: 'Başlangıç ödülü', stadium: 'Stadyum yatırımı', 'stadium-tier': 'Stadyum seviyesi geliri' };
const CAT_TR: Record<string, string> = { tickets: 'Bilet', sponsor: 'Sponsor', tv: 'TV yayın', broadcast: 'Yayın', combine: 'Kombine', jerseys: 'Forma satışı', merch: 'Mağaza', food: 'Yiyecek', parking: 'Otopark', vip: 'VIP', museum: 'Müze', prizes: 'Ödül', sales: 'Satış', transfers: 'Transfer', contracts: 'Sözleşme', training: 'Antrenman', upgrades: 'Yatırım', staff: 'Teknik ekip', maint: 'Bakım', stadiumStaff: 'Stadyum personeli', biz: 'İşletme', events: 'Etkinlik', production: 'Üretim', loans: 'Kredi / kiralama', loanIn: 'Kredi girişi', wages: 'Bonus', other: 'Diğer' };
const txLabel = (x: { cat: string; note: string }) => { const base = L(CAT_TR[x.cat] || x.cat, CAT_TR[x.cat] || x.cat); const n = NOTE_TR[x.note] || (x.note && !/^\d+$/.test(x.note) ? x.note : ''); return n ? `${base} · ${L(n, n)}` : base; };
/** Sezon sonu finans raporu (yalnız gerçek defter kayıtları). Dokununca kategori ayrıntısı; ayrıntı listesi kendi içinde kayar. */
export function SeasonFinanceReport({ rep, save, onClose, onContinue, readOnly }: { rep: FinReport; save: Save; onClose: () => void; onContinue?: () => void; readOnly?: boolean }) {
  const [sel, setSel] = React.useState<{ side: 'i' | 'e'; id: string } | null>(null);
  const yr = new Date(Date.UTC(2026 + rep.season - 1, 8, 1)).getUTCFullYear(); const seasonLabel = `${yr}/${yr + 1}`;
  const lab = (defs: [string, string, string][], id: string) => { const d = defs.find((x) => x[0] === id); return d ? L(d[1], d[2]) : id; };
  const row = (side: 'i' | 'e', g: FinGroup) => <button key={g.id} type="button" className={`fr-row ${side}${sel && sel.id === g.id && sel.side === side ? ' on' : ''}`} onClick={() => setSel(sel && sel.id === g.id && sel.side === side ? null : { side, id: g.id })} aria-expanded={!!sel && sel.id === g.id && sel.side === side}>
    <span className="fr-l">{lab(side === 'i' ? INC_GROUPS : EXP_GROUPS, g.id)}</span><b className="fr-v">{side === 'i' ? '+' : '−'}{nf(g.amt)}</b><i className="fr-ch" aria-hidden>›</i></button>;
  const grp = sel ? (sel.side === 'i' ? rep.inc : rep.exp).find((g) => g.id === sel.id) : null;
  const rankTxt = rep.champion ? L('Lig Şampiyonu', 'League Champions') : `${rep.rank}. ${L('sıra', 'place')}`;
  return <div className="fr-ov" role="dialog" aria-modal="true" aria-label={L('Sezon Sonu Finans Raporu', 'Season Finance Report')}>
    <div className="fr-top"><button type="button" className="rbtn" onClick={onClose} aria-label={L('Geri', 'Back')}><Icon name="back" size={18} /></button><h2>{L('Sezon Sonu Finans Raporu', 'Season Finance Report')}</h2><span className="fr-yr">{seasonLabel}</span></div>
    <div className="fr-club"><Emblem club={save.club as any} size={38} /><b className="fr-cn">{rep.club}</b><span className="fr-rk">{rep.champion && <Icon name="trophy" size={15} />} {rankTxt}</span><span className="fr-rec">{rep.played} {L('maç', 'm')} · {rep.won}G {rep.drawn}B {rep.lost}M</span></div>
    <div className="fr-cols">
      <div className="fr-col inc"><h3>{L('SEZON GELİRLERİ', 'SEASON INCOME')}</h3><div className="fr-list">{rep.inc.length ? rep.inc.map((g) => row('i', g)) : <div className="fr-none">{L('Gelir kaydı yok', 'No income')}</div>}</div><div className="fr-tot g"><span>{L('Toplam gelir', 'Total income')}</span><b>{nf(rep.income)}</b></div></div>
      <div className="fr-col exp"><h3>{L('SEZON GİDERLERİ', 'SEASON EXPENSES')}</h3><div className="fr-list">{rep.exp.length ? rep.exp.map((g) => row('e', g)) : <div className="fr-none">{L('Gider kaydı yok', 'No expenses')}</div>}</div><div className="fr-tot r"><span>{L('Toplam gider', 'Total expenses')}</span><b>{nf(rep.expense)}</b></div></div>
    </div>
    {grp && <div className="fr-det" role="region" aria-label={L('İşlem ayrıntıları', 'Transactions')}><div className="fr-dh"><b>{lab(sel!.side === 'i' ? INC_GROUPS : EXP_GROUPS, grp.id)}</b><span>{grp.tx.length} {L('işlem', 'transactions')} · <b className={sel!.side === 'i' ? 'up' : 'dn'}>{nf(grp.amt)} Altın</b></span><button type="button" className="btn sec sm" onClick={() => setSel(null)}>{L('Kapat', 'Close')}</button></div>
      <div className="fr-dl">{[...grp.tx].sort((a, b) => a.round - b.round).map((x, i) => <div key={i} className="fr-tx"><span className="fr-tr">{L('Hafta', 'Wk')} {x.round}</span><span className="fr-tn">{txLabel(x)}</span><b className={x.amt >= 0 ? 'up' : 'dn'}>{x.amt >= 0 ? '+' : '−'}{nf(x.amt)}</b></div>)}
        {grp.amt > grp.tx.reduce((a, x) => a + Math.abs(x.amt), 0) && <div className="fr-tn mut">{L('Listede yalnız ilk 400 işlem gösterilir; toplam tüm kayıtları içerir.', 'Only the first 400 transactions are listed; the total includes all.')}</div>}
        {sel!.id === 'sales' && rep.commission > 0 && <div className="fr-tn mut">{L(`Transfer komisyonu ${nf(rep.commission)} Altın satış tutarından zaten düşülmüştür (ayrıca kesinti yoktur).`, `Commission of ${nf(rep.commission)} was already deducted from sale proceeds.`)}</div>}</div></div>}
    <div className="fr-sum"><div><small>{L('Sezon başı bakiye', 'Opening balance')}{rep.openEstimated ? '*' : ''}</small><b>{nf(rep.open)}</b></div><div><small>{L('Sezon net sonucu', 'Net result')}</small><b className={rep.net >= 0 ? 'up' : 'dn'}>{rep.net >= 0 ? '+' : '−'}{nf(rep.net)}</b></div><div><small>{L('Kalan bakiye', 'Closing balance')}</small><b className="gold">{nf(rep.close)} Altın</b></div></div>
    {(rep.unbooked !== 0 || rep.openEstimated) && <div className="fr-note">{rep.unbooked !== 0 && <span>{L(`Deftere işlenmemiş doğrudan bakiye hareketi: ${rep.unbooked > 0 ? '+' : '−'}${nf(rep.unbooked)} Altın (net sonuca dahil).`, `Unbooked balance movement: ${nf(rep.unbooked)}.`)} </span>}{rep.openEstimated && <span>{L('* Bu sezonun açılış bakiyesi kayıtlı değildi; defter kayıtlarından hesaplandı.', '* Opening balance was not recorded; derived from the ledger.')}</span>}</div>}
    <div className="fr-up">{L('Ödenmemiş yaklaşan sözleşme yenilemeleri (gider değildir, tahmindir)', 'Upcoming unpaid renewals (estimate, not an expense)')}: <b>{rep.upcoming.n} {L('oyuncu', 'players')} · ~{nf(rep.upcoming.total)} Altın</b></div>
    <div className="fr-act"><span className="fr-eq">{nf(rep.open)} + {nf(rep.income)} − {nf(rep.expense)}{rep.unbooked ? ` ${rep.unbooked > 0 ? '+' : '−'} ${nf(rep.unbooked)}` : ''} = {nf(rep.close)}</span>{onContinue && !readOnly ? <button type="button" className="btn fr-go" onClick={onContinue}>» {L('Yeni Sezona Devam Et', 'Continue to next season')}</button> : <button type="button" className="btn fr-go" onClick={onClose}>{L('Kapat', 'Close')}</button>}</div>
  </div>;
}
export { money };
