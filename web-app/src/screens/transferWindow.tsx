import React from 'react';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import * as G from '../game/state';
import * as TW from '../game/transferWindow';
import * as WM from '../game/worldmkt';
import { dateStr } from '../game/calendar';
import { Page } from './main';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const money = (n: number) => `${Math.round(n).toLocaleString(getLang() === 'tr' ? 'tr-TR' : 'en-GB')} ₺`;
const ERR: Record<string, [string, string]> = { 'transfer.windowClosed': ['Transfer dönemi kapalı', 'Window is closed'], 'transfer.offerExpired': ['Teklif süresi doldu', 'Offer expired'], 'transfer.noMoney': ['Yetersiz bakiye', 'Not enough money'], 'transfer.squadFull': ['Kadro sınırı', 'Squad limit'], 'transfer.moved': ['Oyuncu başka kulübe geçti', 'Player moved'], 'common.error': ['İşlem yapılamadı', 'Action failed'] };

/** Transfer son günü: dönem durumu (oyun takvimi), gelen teklifler, bekleyen karşı teklifler, rakip transfer haberleri. */
export function TransferWindowScreen() {
  const s = useStore((x) => x.save as G.Save), mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify), go = useStore((x) => x.go);
  const st = TW.status(s); const offers = (s.offers || []).filter((o) => !TW.expired(s, o)); const counters = TW.countersOf(s); const rivals = TW.rivalMoves(s, 8);
  const err = (e?: string) => L(...(ERR[e || 'common.error'] || ERR['common.error']));
  const nm = (id: string) => s.players.find((p) => p.id === id)?.name ?? id;
  return <Page title={L('Transfer son günü', 'Transfer deadline')} back>
    <div className="card" role="status" style={{ borderColor: st.lastDay ? 'var(--red,#e5484d)' : undefined }}>
      <div className="row" style={{ gap: 8 }}><b>{st.open ? L('Dönem açık', 'Window open') : L('Dönem kapalı', 'Window closed')}</b><span className="sp" />{st.lastDay && <span className="chip">{L('SON GÜN', 'LAST DAY')} {st.deadlineLabel}</span>}</div>
      {st.open ? <div className="sm">{st.lastDay ? L(`Pencere bugün ${st.deadlineLabel}'de kapanır — son dakika onayları.`, `The window closes today at ${st.deadlineLabel}.`) : L(`${st.daysLeft} gün kaldı • kapanış ${dateStr(s, st.to, getLang() === 'tr' ? 'tr' : 'en')} ${st.deadlineLabel}`, `${st.daysLeft} days left • closes ${dateStr(s, st.to, getLang() === 'tr' ? 'tr' : 'en')} ${st.deadlineLabel}`)}</div>
        : <div className="sm">{st.nextOpenIn != null ? L(`Sonraki dönem ${st.nextOpenIn} gün sonra (${dateStr(s, st.from, getLang() === 'tr' ? 'tr' : 'en')}).`, `Next window in ${st.nextOpenIn} days (${dateStr(s, st.from, getLang() === 'tr' ? 'tr' : 'en')}).`) : L('Bu sezon başka dönem yok.', 'No more windows this season.')}</div>}
      <div className="sm mut" style={{ marginTop: 4 }}>{L('Süre oyun takvimine göredir; cihaz veya sunucu saatine bağlı değildir. Serbest oyuncu ve ön sözleşme her zaman açıktır.', 'Time follows the game calendar, not device or server clock. Free agents and pre-contracts are always open.')}</div></div>
    <div className="card"><b>{L('Gelen teklifler', 'Incoming offers')}</b>{offers.length === 0 && <div className="sm mut">{L('Bekleyen teklif yok.', 'No pending offers.')}</div>}
      {offers.map((o) => <div key={o.id} className="row sm" style={{ marginTop: 6, gap: 6 }}><span><b>{nm(o.playerId)}</b> • {o.club}<br />{L('Son tarih', 'Deadline')}: {o.expires != null ? dateStr(s, o.expires, getLang() === 'tr' ? 'tr' : 'en') : '—'}</span><span className="sp" /><b>{money(o.price)}</b>
        <button className="btn green sm" disabled={!st.open} onClick={() => { const r = mut((x: G.Save) => G.acceptOffer(x, o.id)); notify(r.ok ? L('Teklif kabul edildi', 'Offer accepted') : err(r.err)); }}>{L('Kabul', 'Accept')}</button><button className="btn sec sm" onClick={() => mut((x: G.Save) => G.declineOffer(x, o.id))}>{L('Reddet', 'Decline')}</button></div>)}</div>
    <div className="card"><b>{L('Karşı teklifler', 'Counter offers')}</b>{counters.length === 0 && <div className="sm mut">{L('Pazarlıkta karşı teklif beklemiyor. Futbolcu ara ekranından teklif verin.', 'None waiting. Make a bid from Find players.')}</div>}
      {counters.map((c) => <div key={c.id} className="row sm" style={{ marginTop: 6, gap: 6 }}><span><b>{c.name}</b><br />{L('Teklifiniz', 'Your bid')}: {money(c.bid)} • {L('Son tarih', 'Deadline')}: {dateStr(s, c.expires, getLang() === 'tr' ? 'tr' : 'en')}</span><span className="sp" /><b>{money(c.price)}</b>
        <button className="btn green sm" disabled={!st.open} onClick={() => { const r = mut((x: G.Save) => TW.acceptCounter(x, c.id)); notify(r.ok ? L('Anlaşma sağlandı', 'Deal done') : err(r.err)); }}>{L('Kabul', 'Accept')}</button><button className="btn sec sm" onClick={() => mut((x: G.Save) => TW.withdrawCounter(x, c.id))}>{L('Geri çek', 'Withdraw')}</button></div>)}
      <button className="btn sm" style={{ marginTop: 8 }} onClick={() => go('worldMarket')}>{L('Teklif ver', 'Make a bid')}</button></div>
    <div className="card"><b>{L('Rakip transferleri', 'Rival transfers')}</b>{rivals.length === 0 && <div className="sm mut">{L('Henüz gerçekleşen işlem yok.', 'No completed moves yet.')}</div>}
      {rivals.map((r) => <div key={r.id} className="row sm" style={{ marginTop: 4 }}><span>{r.name} → {G.clubDef(s, r.to).name}</span><span className="sp" /><span className="mut">{r.fee > 0 ? money(r.fee) : L('Serbest', 'Free')}</span></div>)}</div>
  </Page>;
}
