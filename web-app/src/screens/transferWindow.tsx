import React from 'react';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import * as G from '../game/state';
import * as TW from '../game/transferWindow';
import * as WM from '../game/worldmkt';
import { dateStr } from '../game/calendar';
import { Page } from './main';
import { TransferStatusCard } from '../ui/TransferStatusCard';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const money = (n: number) => `${Math.round(n).toLocaleString(getLang() === 'tr' ? 'tr-TR' : 'en-GB')} Altın`;
const ERR: Record<string, [string, string]> = { 'transfer.windowClosed': ['Transfer dönemi kapalı', 'Window is closed'], 'transfer.offerExpired': ['Teklif süresi doldu', 'Offer expired'], 'transfer.noMoney': ['Yetersiz bakiye', 'Not enough money'], 'transfer.squadFull': ['Kadro sınırı', 'Squad limit'], 'transfer.moved': ['Oyuncu başka kulübe geçti', 'Player moved'], 'transfer.freeAfterClose': ['Dönem kapandıktan sonra serbest kaldı; sonraki dönem için ön anlaşma yap', 'Became free after close; use a pre-agreement'], 'transfer.freeQuota': ['Kapalı dönem serbest oyuncu kontenjanı doldu', 'Closed-window free-agent quota reached'], 'common.error': ['İşlem yapılamadı', 'Action failed'] };

/** Transfer son günü: dönem durumu (oyun takvimi), gelen teklifler, bekleyen karşı teklifler, rakip transfer haberleri. */
export function TransferWindowScreen() {
  const s = useStore((x) => x.save as G.Save), mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify), go = useStore((x) => x.go);
  const st = TW.status(s); const offers = (s.offers || []).filter((o) => !TW.expired(s, o)); const counters = TW.countersOf(s); const rivals = TW.rivalMoves(s, 8);
  const err = (e?: string) => L(...(ERR[e || 'common.error'] || ERR['common.error']));
  const nm = (id: string) => s.players.find((p) => p.id === id)?.name ?? id;
  return <Page title={L('Transfer son günü', 'Transfer deadline')} back>
    <TransferStatusCard scope="career" />
    <div className="card sm mut">{L('Süre oyun takvimine göredir; cihaz veya sunucu saatine bağlı değildir. Kapalı dönemde araştırma, takip, sözleşme yenileme ve ön anlaşma açıktır; yeni alım/satış/kiralama/takas kapalıdır.', 'Time follows the game calendar. While closed, scouting, watchlist, renewals and pre-agreements stay open; new buy/sell/loan/swap are closed.')}</div>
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
