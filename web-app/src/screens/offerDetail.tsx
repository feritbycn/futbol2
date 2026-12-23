// V4.3.213 — Gelen transfer teklifi ayrıntısı. Kart ve bütün değerler doğrudan kadrodaki güncel futbolcu kaydından okunur (kopya/örnek veri yok).
// Karar yolu değişmez: kabul/ret/karşı teklif mevcut işlemleri çağırır; kabulden önce her zaman onay sorulur.
import React, { useEffect, useState } from 'react';
import { transferTax, type Player } from '@fi/shared';
import { getLang, t } from '../i18n';
import { useStore } from '../game/store';
import * as G from '../game/state';
import * as Cal from '../game/calendar';
import { Icon, Modal, PlayerCard, Emblem } from '../ui/common';
import { askConfirm } from '../ui/confirmBox';
import { PlayerDetail } from './main';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const money = (n: number) => Math.round(n || 0).toLocaleString(getLang() === 'tr' ? 'tr-TR' : 'en-GB');
/** Teklif veren kulüp: kimlik kayıtta yoksa ad + cinsiyetle bulunur; bulunamazsa logo gösterilmez (yanlış logo çizilmez). */
export const clubByName = (s: G.Save, name: string) => G.world().clubs.find((c) => c.name === name && c.gender === s.club.gender);
export const clubLogo = (s: G.Save, name: string, size = 30) => { const c = clubByName(s, name); return c ? <Emblem club={c} size={size} /> : null; };
/** Piyasa değerine göre fark (yüzde, yuvarlanmış). */
export const offerDiff = (price: number, value: number) => (value > 0 ? Math.round(((price - value) / value) * 100) : 0);
export const leftText = (ms: number) => { const m = Math.max(0, Math.floor(ms / 60_000)), d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60); return m <= 0 ? L('Süresi doldu', 'Expired') : d ? L(`${d} gün ${h} sa kaldı`, `${d}d ${h}h left`) : h ? L(`${h} sa ${m % 60} dk kaldı`, `${h}h ${m % 60}m left`) : L(`${m} dk kaldı`, `${m}m left`); };
/** Kariyer teklifinin geçerlilik süresi oyun takvimine göredir. */
export function careerUntil(s: G.Save, o: G.Offer): string {
  if (o.expires == null) return L('Süre sınırı yok', 'No deadline'); const left = o.expires - Cal.calRead(s).day; const d = Cal.dateStr(s, o.expires, getLang() === 'tr' ? 'tr' : 'en');
  return left < 0 ? L('Süresi doldu', 'Expired') : left === 0 ? L(`Son gün: ${d}`, `Last day: ${d}`) : L(`${left} oyun günü (${d})`, `${left} game days (${d})`);
}
export const sellAsk = (name: string, club: string, price: number) => askConfirm(L(`${name} oyuncunu ${club} kulübüne ${money(price)} Altın karşılığında SATIYORSUN. Vergi (${money(transferTax(price))} Altın) düşülür, hesabına ${money(price - transferTax(price))} Altın eklenir ve oyuncu kadrondan çıkar. Bu işlem geri alınamaz.`, `You SELL ${name} to ${club} for ${money(price)}. After tax you receive ${money(price - transferTax(price))} and the player leaves your squad. This cannot be undone.`), { ok: L('Sat', 'Sell'), no: L('Vazgeç', 'Cancel') });

export interface OfferView { club: string; price: number; until: string; logo?: React.ReactNode; net?: number }
export function OfferDetail({ p, o, lock, busy, onAccept, onReject, onCounter, onClose }: { p: Player; o: OfferView; lock?: string; busy?: boolean; onAccept: () => void; onReject: () => void; onCounter?: (n: number) => void; onClose: () => void }) {
  const [det, setDet] = useState(false), [ctr, setCtr] = useState(false), [val, setVal] = useState('');
  const df = offerDiff(o.price, p.marketValue); const tone = df > 0 ? 'good' : df < 0 ? 'bad' : 'eq'; const n = Number(val.replace(/\D/g, ''));
  const Row = ({ k, children, c = '' }: { k: string; children: React.ReactNode; c?: string }) => <div className={`od-r ${c}`}><small>{k}</small><b>{children}</b></div>;
  if (det) return <PlayerDetail p={p} ctx="squad" onClose={() => setDet(false)} />;
  return <Modal onClose={onClose}><div className="od" role="group" aria-label={L('Transfer teklifi', 'Transfer offer')}>
    <div className="od-h"><Icon name="swap" size={18} /><b>{L('Transfer teklifi', 'Transfer offer')}</b><button className="od-x" onClick={onClose} aria-label={L('Kapat', 'Close')}><Icon name="close" size={16} /></button></div>
    <div className="od-b">
      <button className="od-card" onClick={() => setDet(true)} aria-label={L(`${p.name} ayrıntıları`, `${p.name} details`)}><PlayerCard p={p} variant="large" width={138} hideStatus /><span>{L('Ayrıntı için dokun', 'Tap for details')}</span></button>
      <div className="od-i">
        <div className="od-n"><b>{p.name}</b><span>{t(`pos.${p.position}`)} · {L('GEN', 'OVR')} {p.ovr} · {p.stars}★</span></div>
        <div className="od-c">{o.logo}<span><small>{L('Teklif veren', 'Offer from')}</small><b>{o.club}</b></span></div>
        <div className="od-g">
          <Row k={L('Yaş', 'Age')}>{p.age}</Row>
          <Row k={L('Piyasa değeri', 'Market value')}>{money(p.marketValue)}</Row>
          <Row k={L('Teklif edilen ücret', 'Offered fee')} c="gold">{money(o.price)} {L('Altın', 'Gold')}</Row>
          <Row k={L('Değere göre fark', 'Versus value')} c={tone}>{df > 0 ? '+' : ''}{df}%</Row>
          {o.net != null && <Row k={L('Eline geçen (vergi sonrası)', 'You receive (after tax)')}>{money(o.net)}</Row>}
          <Row k={L('Geçerlilik', 'Valid')}>{o.until}</Row>
        </div>
      </div>
    </div>
    {lock && <div className="od-l"><Icon name="lock" size={13} /> {lock}</div>}
    {ctr && onCounter && <div className="od-ctr"><input className="inp" inputMode="numeric" autoFocus placeholder={L('Karşı teklif tutarı', 'Counter amount')} value={val} onChange={(e) => setVal(e.target.value)} /><button className="btn sm" disabled={busy || !!lock || !(n > o.price)} title={n > o.price ? undefined : L('Gelen tekliften yüksek olmalı', 'Must be above the offer')} onClick={() => onCounter(n)}>{L('Gönder', 'Send')}</button></div>}
    <div className="od-f">
      <button className="btn sec" disabled={busy} onClick={onReject}><Icon name="close" size={15} /> {L('Teklifi Reddet', 'Decline Offer')}</button>
      {onCounter && <button className="btn sec" disabled={busy || !!lock} aria-expanded={ctr} onClick={() => setCtr(!ctr)}><Icon name="swap" size={15} /> {L('Karşı Teklif Ver', 'Counter Offer')}</button>}
      <button className="btn" disabled={busy || !!lock} onClick={onAccept}><Icon name="check" size={15} /> {L('Teklifi Kabul Et', 'Accept Offer')}</button>
    </div>
  </div></Modal>;
}

/** Kariyer teklif satırı: gerçek mini kart + kulüp + tutar + "Teklifi İncele". Dokununca ayrıntı açılır. */
export function CareerOffers({ lock, empty }: { lock?: string; empty: string }) {
  const s = useStore((x) => x.save as G.Save), mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify), celebrate = useStore((x) => x.celebrate); const [open, setOpen] = useState<string | null>(null);
  const day = Cal.calRead(s).day; const list = (s.offers || []).filter((o) => s.players.some((p) => p.id === o.playerId) && !(o.expires != null && day > o.expires));
  const cur = list.find((o) => o.id === open); const curP = cur && s.players.find((p) => p.id === cur.playerId); useEffect(() => { if (open && !cur) setOpen(null); }, [open, !!cur]);
  const accept = async (o: G.Offer, p: Player) => { if (!(await sellAsk(p.name, o.club, o.price))) return; const r = mut((x: G.Save) => G.acceptOffer(x, o.id)); if (r.ok) { setOpen(null); celebrate({ kind: 'sell', title: 'fx.sell', sub: `+${money(r.net)}` }); } else notify(t(r.err || 'common.error')); };
  if (!list.length) return <div className="sm mut center" style={{ padding: 8 }}>{empty}</div>;
  return <div className="of-list">{list.map((o) => { const p = s.players.find((x) => x.id === o.playerId)!; const c = clubByName(s, o.club); const df = offerDiff(o.price, p.marketValue);
    return <button key={o.id} className="of-row" onClick={() => setOpen(o.id)}><PlayerCard p={p} variant="mini" hideStatus /><span className="of-m"><b>{p.name}</b><small className="of-cl">{c && <Emblem club={c} size={16} />}{o.club}</small><small>{careerUntil(s, o)}</small></span><span className="of-p"><b>{money(o.price)}</b><small className={df > 0 ? 'good' : df < 0 ? 'bad' : ''}>{df > 0 ? '+' : ''}{df}%</small><i>{L('İncele', 'Review')} ›</i></span></button>; })}
    {cur && curP && <OfferDetail p={curP} o={{ club: cur.club, price: cur.price, until: careerUntil(s, cur), logo: clubLogo(s, cur.club), net: cur.price - transferTax(cur.price) }} lock={lock} onAccept={() => void accept(cur, curP)} onReject={() => { mut((x: G.Save) => G.declineOffer(x, cur.id)); setOpen(null); }} onClose={() => setOpen(null)} />}</div>;
}
