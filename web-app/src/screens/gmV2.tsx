// V4.3.47 — Global Pazar V2 arayüzü: Satılık / Açık Artırma / İlanlarım / Tekliflerim / Favoriler / Geçmiş.
// Tüm kararlar sunucudadır (fiyat, süre, teklif, emanet, iade); burası yalnız gösterir ve açık onayla istek gönderir. Kartı çevirmek ASLA satın alma/teklif tetiklemez.
import { useSubPage } from '../game/friendsLive';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Select } from '../ui/Select';
import { NATIONALITIES, countryName, isValidPrice, nearestValid, transferTax, faceStats, type Player } from '@fi/shared';
import { getLang, t } from '../i18n';
import { useStore } from '../game/store';
import * as G from '../game/state';
import * as M from '../game/gm';
import { api, getSess } from '../game/online';
import { Page } from './main';
import { OfferDetail, careerUntil, clubLogo } from './offerDetail';
import { Icon, Modal, PlayerCard, Flag, Stars } from '../ui/common';
import { CardBack } from '../ui/card';
import { FlipBox } from '../ui/FlipBox';
import { askConfirm } from '../ui/confirmBox';
import { markListed, isListed } from '../game/gmSync';
import { syncGmInbox } from '../game/gmInbox';
import { syncNow } from '../game/adminSync';
import { friendlyErr } from '../game/errText';
import { TransferDealsPanel } from '../ui/TransferDeals';
import { showResult } from '../game/resultMgr';
import { buyOkSpec, bidOkSpec, soldOkSpec, listedOkSpec, gmFailSpec, type GmPlayerInfo } from '../game/gmResults';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const money = (n: number) => Number(n || 0).toLocaleString(getLang() === 'tr' ? 'tr-TR' : 'en-GB');
const ERR: Record<string, [string, string]> = {
  unverified_card: ['Bu kart sunucuda doğrulanmadı. Kadroda kullanılabilir; satış için destek ekibine başvur.', 'This card is not server-verified. You may use it in your squad; contact support to trade it.'], not_owner: ['Kartın sahibi doğrulanamadı.', 'Card ownership could not be verified.'],
  price_step: ['Fiyat geçerli basamakta değil (örn. 11.000 ya da 12.000).', 'Price is not on a valid step (e.g. 11,000 or 12,000).'], relation_block: ['Bu ilan sana gösterilemez.', 'This listing is not available to you.'],
  disabled: ['Global Pazar şu an kapalı.', 'Global Market is closed.'], no_funds: ['Çevrimiçi doğrulanmış Altın yetersiz.', 'Insufficient verified online Gold.'], own_listing: ['Kendi ilanına işlem yapamazsın.', 'You cannot act on your own listing.'],
  not_active: ['Bu futbolcu satıldı ya da ilan yayından kalktı.', 'This player was sold or the listing is gone.'], already: ['Bu futbolcu az önce başkası tarafından satın alındı (satıldı).', 'Someone else just bought this player (sold).'], locked: ['Bu futbolcu zaten satışta.', 'This player is already listed.'],
  level_locked: ['Global Pazar 5. seviyede açılır.', 'The Global Market unlocks at level 5.'], bad_duration: ['Geçersiz ilan süresi.', 'Invalid listing duration.'], is_auction: ['Bu ilan açık artırma: teklif ver.', 'This is an auction: place a bid.'],
  not_auction: ['Bu ilan açık artırma değil.', 'This is not an auction.'], bid_too_low: ['Teklif, asgari geçerli tutarın altında.', 'Bid is below the minimum.'], self_top: ['En yüksek teklif zaten senin.', 'You already hold the highest bid.'],
  daily_cap: ['Bugünkü Hemen Sat sınırına ulaştın.', 'Daily Instant Sell limit reached.'], dead_card: ['Bu kart artık kullanılamaz.', 'This card is no longer available.'], in_match: ['Maçtaki futbolcu satılamaz.', 'A player in a match cannot be sold.'],
  bad_card: ['Kart doğrulanamadı.', 'Card could not be verified.'], not_eligible: ['Bu kart satışa uygun değil.', 'This card is not eligible.'], limit: ['Aynı anda en fazla 5 aktif ilanın olabilir.', 'You can have at most 5 active listings.'], rate_limited: ['Saatlik ilan sınırına ulaştın.', 'Hourly listing limit reached.'],
  risk: ['Bu işlem güvenlik kuralı nedeniyle engellendi.', 'Blocked by a safety rule.'], wrong_pool: ['Bu ilan sana gösterilemez.', 'This listing is not available to you.'], bad_input: ['Geçersiz istek.', 'Invalid request.'],
  bad_buynow: ['Hemen Al fiyatı, başlangıç fiyatından yüksek ve geçerli basamakta olmalı.', 'Buy-now price must be above the start price and on a valid step.'], window_closed: ['İşlem şu an yapılamıyor; tekrar dene.', 'Action unavailable; try again.'], not_found: ['Bu futbolcu satıldı ya da ilan süresi doldu. Liste yenilendi.', 'This player was sold or the listing expired. List refreshed.'], under_review: ['Bu ilan incelemede.', 'This listing is under review.'], price_out_of_band: ['Fiyat izin verilen aralığın dışında.', 'Price is outside the allowed range.'], bad_range: ['Geçersiz aralık.', 'Invalid range.'], bad_start: ['Geçersiz başlangıç fiyatı.', 'Invalid start price.'],
};
/** Yetersiz doğrulanmış Altın: sunucunun gerçek rakamlarını göster (uydurma değil). */
const fundsNote = (d: any) => (d?.err === 'no_funds' && Number.isFinite(d.have) && Number.isFinite(d.need) ? L(` Doğrulanmış bakiyen: ${money(d.have)} Altın, gereken: ${money(d.need)} Altın. Altın harcanmadı.`, ` Verified balance: ${money(d.have)} Gold, needed: ${money(d.need)} Gold. No Gold spent.`) : '');
/** Sonuç penceresi için gerçek liste/kart verisinden oyuncu bilgisi + kart görseli. */
const infoOf = (snap: any, view: any, id: string): GmPlayerInfo => ({ name: snap?.name, ovr: snap?.ovr, position: snap?.position, age: snap?.age, card: <PlayerCard p={viewPlayer(snap, view, id)} variant="medium" hideStatus /> });
const SOLD_ST = [403, 404, 409, 410]; const errMsg = (e?: string, st?: number) => (e && ERR[e] ? ERR[e][getLang() === 'tr' ? 0 : 1] : !e && st && SOLD_ST.includes(st) ? L('Bu futbolcu satıldı ya da ilan artık yok. Liste yenilendi.', 'This player was sold or the listing is gone. List refreshed.') : `${friendlyErr(e)} (${e || (st ? `HTTP ${st}` : 'bağlantı')})`);
const left = (t0: number) => { const ms = Math.max(0, t0 - Date.now()); const h = Math.floor(ms / 3600_000), m = Math.floor((ms % 3600_000) / 60_000); return h >= 24 ? `${Math.floor(h / 24)}g ${h % 24}sa` : h > 0 ? `${h}sa ${m}dk` : `${m}dk`; };
const mmss = (ms: number) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
/** Liste özetinden + sunucunun verdiği gerçek kart verilerinden (öznitelik/yetenek) görüntü oyuncusu; satıcı/kimlik içermez. */
export const viewPlayer = (snap: any, view?: any, id = 'x'): Player => ({ id, name: snap.name, gender: snap.gender || 'M', age: snap.age, nationality: snap.nationality, position: snap.position, ovr: snap.ovr, potential: snap.potential, stars: view?.stars ?? snap.stars ?? 1, level: view?.level ?? 1, portrait: view?.portrait || '', attrs: (view?.attrs || {}) as any, altPositions: view?.altPositions || [], heightCm: view?.heightCm || 180, weightKg: 75, foot: view?.foot || 'R', weakFoot: view?.weakFoot || 3, xp: 0, devPoints: 0, form: view?.form ?? 70, fitness: 100, morale: 70, injury: null, suspension: 0, contract: { salary: 0, seasonsLeft: snap.seasonsLeft || 1 }, skills: view?.skills || [], marketValue: 0, style: '', stats: {} as any } as unknown as Player);

function Facts({ snap, view }: { snap: any; view?: any }) {
  return <div className="gm-facts"><b className="gm-name">{snap.name}</b><div className="sm"><Flag cc={snap.nationality} /> {t(`pos.${snap.position}`)} · {L('Yaş', 'Age')} {snap.age}</div><div className="sm">{L('GEN', 'OVR')} <b>{snap.ovr}</b> · {L('Pot.', 'Pot')} {snap.potential}</div><div className="sm"><Stars n={view?.stars ?? snap.stars ?? 1} small /> · {L('Gelişim sv.', 'Dev lvl')} {view?.level ?? 1}</div></div>;
}
/** Ön yüz: orijinal kart + temel bilgiler. Arka yüz: gerçek öznitelik ve yetenekler. Çevirme düğmesi/çift dokunuş kart alanındadır; aksiyon düğmeleri kartın DIŞINDA durur. */
export function Face({ snap, view, id }: { snap: any; view?: any; id: string }) {
  const p = viewPlayer(snap, view, id);
  return <div className="gm-flip"><FlipBox single={false} front={<div className="gm-top"><PlayerCard p={p} variant="medium" hideStatus /><Facts snap={snap} view={view} /></div>} back={<div className="gm-bk"><CardBack p={p} /><div className="gm-bi"><b className="gm-name">{snap.name}</b><div className="gm-at">{faceStats(p).map((f) => <div key={f.key}><span>{t(`card.${f.key}`)}</span><i><u className={f.v >= 80 ? 'hi' : f.v >= 60 ? 'mid' : 'low'} style={{ width: `${Math.max(4, Math.min(100, f.v))}%` }} /></i><b>{f.v}</b></div>)}</div><small>{L('Potansiyel', 'Potential')} {snap.potential} · {L('Gelişim sv.', 'Dev lvl')} {view?.level ?? 1}</small></div></div>} /></div>;
}
function useAvg(snap: any) { const [v, setV] = useState<number | null>(null); useEffect(() => { let ok = true; void api('GET', `/api/gm/value?pos=${encodeURIComponent(snap.position)}&ovr=${snap.ovr}&age=${snap.age}`).then((r) => { if (ok && r.ok && (r.data as any)?.enough) setV((r.data as any).value); }); return () => { ok = false; }; }, [snap.position, snap.ovr, snap.age]); return v; }
function Reference({ snap }: { snap: any }) { const avg = useAvg(snap); return <span>{avg ? `${L('Referans değer', 'Reference value')}: ${money(avg)} Altın` : L('Referans değer: yeterli veri yok', 'Reference value: not enough data')}</span>; }

// ---------------------------------------------------------------- filtreler
interface F { name: string; minOvr: string; maxOvr: string; minPrice: string; maxPrice: string; minAge: string; maxAge: string; minPot: string; maxPot: string; pos: string; country: string; minLevel: string; maxLevel: string; stars: string; skill: string; kind: string; maxLeftH: string }
const F0: F = { name: '', minOvr: '', maxOvr: '', minPrice: '', maxPrice: '', minAge: '', maxAge: '', minPot: '', maxPot: '', pos: '', country: '', minLevel: '', maxLevel: '', stars: '', skill: '', kind: '', maxLeftH: '' };
const POS = ['GK', 'CB', 'LB', 'RB', 'CDM', 'CM', 'CAM', 'LM', 'RM', 'LW', 'RW', 'CF', 'ST'];
const SKILLS = ['sniper', 'longRange', 'penaltyExpert', 'freeKickMaster', 'aerialKing', 'paceBurst', 'passGenius', 'playmaker', 'ironDefender', 'lastMinuteHero', 'leader', 'counterExpert', 'twoFooted', 'reflexMaster', 'penaltySaver', 'enduranceMaster', 'calmUnderPressure', 'dribbleMaster'];
/** İstemci doğrulaması (sunucu da doğrular): en az > en çok ise anlaşılır Türkçe hata. Boş alanlar kısıtlama oluşturmaz. */
export function checkRanges(f: F): string | null {
  const pairs: [keyof F, keyof F, string][] = [['minOvr', 'maxOvr', 'GEN'], ['minPrice', 'maxPrice', 'Fiyat'], ['minAge', 'maxAge', 'Yaş'], ['minPot', 'maxPot', 'Potansiyel'], ['minLevel', 'maxLevel', 'Gelişim seviyesi']];
  for (const [a, b, n] of pairs) { for (const k of [a, b]) { const v = f[k]; if (v !== '' && (!Number.isFinite(Number(v)) || Number(v) < 0)) return L(`${n} değeri geçersiz.`, `${n} is invalid.`); } if (f[a] !== '' && f[b] !== '' && Number(f[a]) > Number(f[b])) return L(`${n}: en az değer en çok değerden büyük olamaz.`, `${n}: minimum cannot exceed maximum.`); }
  return null;
}
const qs = (f: F, extra: Record<string, string | number>) => { const p = new URLSearchParams(); for (const [k, v] of Object.entries({ ...f, ...extra })) if (v !== '' && v !== undefined) p.set(k, String(v)); return p.toString(); };
const SORTS: [string, string, string][] = [['new', 'Yeni ilanlar', 'Newest'], ['cheap', 'En düşük fiyat', 'Lowest price'], ['pricey', 'En yüksek fiyat', 'Highest price'], ['ovr', 'En yüksek GEN', 'Highest OVR'], ['young', 'En genç', 'Youngest'], ['pot', 'En yüksek potansiyel', 'Highest potential'], ['dev', 'En yüksek gelişim', 'Highest dev level'], ['value', 'Fiyat/performans', 'Price-to-performance'], ['ending', 'Süresi yakında bitenler', 'Ending soonest']];
function Num({ v, set, ph, w }: { v: string; set: (x: string) => void; ph: string; w?: number }) { return <input className="inp gm-f" inputMode="numeric" placeholder={ph} value={v} style={w ? { width: w } : undefined} onChange={(e) => set(e.target.value.replace(/[^0-9]/g, ''))} aria-label={ph} />; }
function Filters({ f, setF, onApply, onClear, err }: { f: F; setF: (f: F) => void; onApply: () => void; onClear: () => void; err: string | null }) {
  const s = (k: keyof F) => (x: string) => setF({ ...f, [k]: x });
  return <div className="card gm-filters">
    <div className="gm-frow"><input className="inp gm-f gm-fname" placeholder={L('Oyuncu adı', 'Player name')} value={f.name} onChange={(e) => s('name')(e.target.value)} aria-label={L('Oyuncu adı', 'Player name')} /></div>
    <div className="gm-frow"><span className="gm-fl">{L('GEN', 'OVR')}</span><Num v={f.minOvr} set={s('minOvr')} ph={L('En az', 'Min')} /><Num v={f.maxOvr} set={s('maxOvr')} ph={L('En çok', 'Max')} /><span className="gm-fl">{L('Fiyat', 'Price')}</span><Num v={f.minPrice} set={s('minPrice')} ph={L('En az', 'Min')} /><Num v={f.maxPrice} set={s('maxPrice')} ph={L('En çok', 'Max')} /></div>
    <div className="gm-frow"><span className="gm-fl">{L('Yaş', 'Age')}</span><Num v={f.minAge} set={s('minAge')} ph={L('En az', 'Min')} /><Num v={f.maxAge} set={s('maxAge')} ph={L('En çok', 'Max')} /><span className="gm-fl">{L('Potansiyel', 'Potential')}</span><Num v={f.minPot} set={s('minPot')} ph={L('En az', 'Min')} /><Num v={f.maxPot} set={s('maxPot')} ph={L('En çok', 'Max')} /></div>
    <div className="gm-frow"><span className="gm-fl">{L('Gelişim', 'Dev')}</span><Num v={f.minLevel} set={s('minLevel')} ph={L('En az', 'Min')} /><Num v={f.maxLevel} set={s('maxLevel')} ph={L('En çok', 'Max')} />
      <Select className="inp gm-f" value={f.pos} onChange={(e) => s('pos')(e.target.value)} aria-label={L('Mevki', 'Position')}><option value="">{L('Mevki', 'Position')}</option>{POS.map((p) => <option key={p} value={p}>{p}</option>)}</Select>
      <Select className="inp gm-f" value={f.country} onChange={(e) => s('country')(e.target.value)} aria-label={L('Uyruk', 'Nationality')}><option value="">{L('Uyruk', 'Nationality')}</option>{NATIONALITIES.map((c) => <option key={c} value={c}>{countryName(c, getLang() === 'tr' ? 'tr' : 'en')}</option>)}</Select></div>
    <div className="gm-frow">
      <Select className="inp gm-f" value={f.stars} onChange={(e) => s('stars')(e.target.value)} aria-label={L('Kart nadirliği', 'Rarity')}><option value="">{L('Nadirlik', 'Rarity')}</option>{[1, 2, 3, 4, 5, 6, 7].map((n) => <option key={n} value={n}>{'★'.repeat(n)}</option>)}</Select>
      <Select className="inp gm-f" value={f.skill} onChange={(e) => s('skill')(e.target.value)} aria-label={L('Özel yetenek', 'Special ability')}><option value="">{L('Yetenek', 'Ability')}</option>{SKILLS.map((k) => <option key={k} value={k}>{t(`skill.${k}`)}</option>)}</Select>
      <Select className="inp gm-f" value={f.kind} onChange={(e) => s('kind')(e.target.value)} aria-label={L('Satış türü', 'Sale type')}><option value="">{L('Satış türü', 'Sale type')}</option><option value="fixed">{L('Sabit fiyat', 'Fixed price')}</option><option value="auction">{L('Açık artırma', 'Auction')}</option></Select>
      <Select className="inp gm-f" value={f.maxLeftH} onChange={(e) => s('maxLeftH')(e.target.value)} aria-label={L('Kalan süre', 'Time left')}><option value="">{L('Kalan süre', 'Time left')}</option>{[1, 6, 12, 24, 48].map((h) => <option key={h} value={h}>{L(`≤ ${h} saat`, `≤ ${h} h`)}</option>)}</Select></div>
    {err && <div className="gm-ferr" role="alert">{err}</div>}
    <div className="gm-frow"><button className="btn sm pk-go" onClick={onApply}><Icon name="check" size={14} /> {L('Tamam', 'Done')}</button><button className="btn sm sec" onClick={onClear}>{L('Temizle', 'Clear')}</button></div>
  </div>;
}

// ---------------------------------------------------------------- ana ekran
type Tab = 'sale' | 'auction' | 'mine' | 'bids' | 'favs' | 'hist';
const STATUS_TR: Record<string, string> = { waiting: 'Yayın Bekliyor', review: 'Yayın Bekliyor', checking: 'Yayın Bekliyor', active: 'Yayında', bidding: 'Teklif Alıyor', sold: 'Satıldı', expired: 'Süresi Doldu' };
const STATUS_EN: Record<string, string> = { waiting: 'Awaiting publication', review: 'Awaiting publication', checking: 'Awaiting publication', active: 'Live', bidding: 'Receiving bids', sold: 'Sold', expired: 'Expired' };
const SCOL: Record<string, string> = { active: '#22c55e', bidding: '#22c55e', waiting: '#eab308', review: '#eab308', checking: '#eab308', sold: '#3b82f6', expired: '#9ca3af' };
const listStatus = (l: any) => (l.status === 'active' && l.kind === 'auction' && (l.bids || 0) > 0 ? 'bidding' : l.status);
const BID_TR: Record<string, string> = { leading: 'En Yüksek Teklif Senin', outbid: 'Geçildin', won: 'Kazandın', lost: 'Kaybettin', expired: 'Süresi Doldu' };
const BID_EN: Record<string, string> = { leading: 'You hold the top bid', outbid: 'Outbid', won: 'You won', lost: 'You lost', expired: 'Expired' };

/** V4.3.60: Transfer rozeti "gelen teklif" sayar; teklifler artık Global Pazar'ın en üstünde görünür ve oradan kabul/red edilir. */
function IncomingOffers() {
  const s = useStore((x) => x.save as G.Save); const mut = useStore((x) => x.mutate); const notify = useStore((x) => x.notify); const celebrate = useStore((x) => x.celebrate); const [open, setOpen] = useState<string | null>(null);
  const list = ((s as any)?.offers || []).filter((o: any) => s.players.some((p) => p.id === o.playerId)); if (!list.length) return null;
  const accept = async (o: any, p: Player) => { if (!(await askConfirm(L(`${p.name} oyuncunu ${o.club} kulübüne ${money(o.price)} Altın karşılığında SATIYORSUN. Vergi (${money(transferTax(o.price))} Altın) düşülür, hesabına ${money(o.price - transferTax(o.price))} Altın eklenir ve oyuncu kadrondan çıkar. Bu işlem geri alınamaz.`, `You SELL ${p.name} to ${o.club} for ${money(o.price)}. After tax you receive ${money(o.price - transferTax(o.price))} and the player leaves your squad. This cannot be undone.`), { ok: L('Sat', 'Sell'), no: L('Vazgeç', 'Cancel') }))) return; const r = mut((x: G.Save) => G.acceptOffer(x, o.id)); if (r.ok) { celebrate({ kind: 'sell', title: 'fx.sell', sub: `+${money(r.net)}` }); showResult({ ...soldOkSpec({ name: p.name, ovr: p.ovr, position: p.position, age: p.age, card: <PlayerCard p={p} variant="medium" hideStatus /> }, r.net), rows: [{ k: L('Kulüp', 'Club'), v: String(o.club) }, { k: L('Satış bedeli', 'Sale price'), v: `${money(o.price)} ${L('Altın', 'Gold')}` }, { k: L('Vergi', 'Tax'), v: `${money(transferTax(o.price))} ${L('Altın', 'Gold')}` }, { k: L('Hesabına eklenen', 'Added to your account'), v: `${money(r.net)} ${L('Altın', 'Gold')}`, tone: 'good' }] }); } else showResult({ tone: 'error', title: L('Satış Başarısız', 'Sale Failed'), icon: 'cancel', player: p.name, reason: { title: L('Neden?', 'Why?'), text: t(r.err || 'common.error') }, spent: { text: L('Futbolcu kadronda kaldı.', 'The player stays in your squad.'), tone: 'success' } }); };
  return <div className="card gm-offers" role="region" aria-label={L('Gelen transfer teklifleri', 'Incoming transfer offers')}>
    <div className="row" style={{ gap: 8, alignItems: 'center' }}><Icon name="swap" size={18} /><b className="gold">{L('Oyuncularına gelen satın alma teklifleri', 'Offers to buy your players')} ({list.length})</b></div>
    <div className="sm mut" style={{ margin: '4px 0 6px' }}>{L('Bir kulüp senin oyuncunu satın almak istiyor. "Sat"a basarsan oyuncu kadrondan çıkar ve Altın hesabına eklenir; "Reddet" dersen hiçbir şey olmaz.', 'A club wants to buy your player. "Sell" removes the player and adds the Altın to your account; "Decline" changes nothing.')}</div>
    {list.map((o: any) => { const p = s.players.find((x) => x.id === o.playerId) as Player; return <div className="gm-off" key={o.id}><button className="of-c" onClick={() => setOpen(o.id)} aria-label={L('Teklifi incele', 'Review offer')}><PlayerCard p={p} variant="mini" hideStatus /></button><div className="sp" style={{ minWidth: 0 }}><b>{p.name}</b> <span className="chip" style={{ fontSize: 10, padding: '1px 6px', borderRadius: 8, border: '1px solid #34d39988', color: '#34d399' }}>{L('SATIŞ TEKLİFİ', 'OFFER TO BUY')}</span><div className="sm mut">{p.position} · GEN {p.ovr} · {L(`${o.club} kulübü bu oyuncunu satın almak istiyor`, `${o.club} wants to buy this player`)}</div><CostLine cost={M.buyCostOf(s, p.id)} net={o.price - transferTax(o.price)} /></div><div className="gm-offp"><b className="gold">{money(o.price)} Altın</b><small className="mut">{L('Vergi', 'Tax')}: {money(transferTax(o.price))}</small><small className="mut">{L('Eline geçen', 'You receive')}: <b>{money(o.price - transferTax(o.price))}</b></small></div><div className="row" style={{ gap: 6, flexWrap: 'wrap' }}><button className="btn sm sec" onClick={() => setOpen(o.id)}><Icon name="search" size={14} /> {L('İncele', 'Review')}</button><button className="btn sm" onClick={() => accept(o, p)}>{L('Sat (Kabul)', 'Sell (Accept)')}</button><button className="btn sm sec" onClick={() => mut((x: G.Save) => G.declineOffer(x, o.id))}>{L('Reddet', 'Decline')}</button></div></div>; })}
    {(() => { const o = list.find((x: any) => x.id === open), p = o && s.players.find((x) => x.id === o.playerId); return o && p ? <OfferDetail p={p as Player} o={{ club: o.club, price: o.price, until: careerUntil(s, o), logo: clubLogo(s, o.club), net: o.price - transferTax(o.price) }} onAccept={() => void accept(o, p as Player)} onReject={() => { mut((x: G.Save) => G.declineOffer(x, o.id)); setOpen(null); }} onClose={() => setOpen(null)} /> : null; })()}
  </div>;
}

export function GlobalMarketScreen() {
  const params = useStore((x) => x.params) as any; const s = useStore((x) => x.save)!, notify = useStore((x) => x.notify); const online = !!getSess(); const tr = getLang() === 'tr';
  const [tab, setTab] = useState<Tab>(params?.tab === 'sell' ? 'mine' : 'sale'); useSubPage('gmarket', tab); const [selling, setSelling] = useState<boolean>(params?.tab === 'sell'); const [f, setF] = useState<F>(F0); const [applied, setApplied] = useState<F>(F0); const [ferr, setFerr] = useState<string | null>(null); const [showF, setShowF] = useState(false);
  const [sort, setSort] = useState<string>(''); const [items, setItems] = useState<any[]>([]); const [total, setTotal] = useState(0); const [lock, setLock] = useState<{ minLevel: number; level: number } | null>(null); const [enabled, setEnabled] = useState<boolean | null>(null);
  const [next, setNext] = useState(0); const [minInc, setMinInc] = useState(1000); const [mine, setMine] = useState<any[]>([]); const [bids, setBids] = useState<any[]>([]); const [hist, setHist] = useState<any[]>([]); const [bal, setBal] = useState(0); const [busy, setBusy] = useState(false); const [det, setDet] = useState<any>(null);
  const [, tick] = useState(0); const alive = useRef(true); useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => { const i = setInterval(() => tick((x) => x + 1), 1000); return () => clearInterval(i); }, []);

  const load = useCallback(async () => {
    if (!online) return; await syncGmInbox();
    if (tab === 'sale' || tab === 'auction') { const b = await api('GET', `/api/gm/browse?${qs(applied, { tab, sort })}`); if (b.ok && alive.current) { const d: any = b.data; setEnabled(!!d.enabled); setLock(d.locked ? { minLevel: d.minLevel, level: d.level } : null); if (d.invalid) setFerr(d.invalid.msg); else { setItems(d.items || []); setTotal(d.total || 0); setNext(d.nextPublishAt || 0); setMinInc(d.minBidInc || 1000); } } }
    else if (tab === 'favs') { const r = await api('GET', '/api/gm/favs'); if (r.ok && alive.current) setItems((r.data as any).items || []); }
    else if (tab === 'bids') { const r = await api('GET', '/api/gm/mybids'); if (r.ok && alive.current) setBids((r.data as any).items || []); }
    else if (tab === 'mine') { const m = await api('GET', '/api/gm/mine'); if (m.ok && alive.current) { const list = (m.data as any).items || []; setMine(list); useStore.getState().mutate((x: G.Save) => { for (const l of list) if (['checking', 'waiting', 'active', 'review'].includes(l.status)) markListed(x, l.assetId, l.expiresAt); }); } }
    else if (tab === 'hist') { const lg = await api('GET', '/api/gm/ledger'); if (lg.ok && alive.current) setHist((lg.data as any).items || []); }
    const bl = await api('GET', '/api/gm/balance'); if (bl.ok && alive.current) setBal(((bl.data as any).spendable || 0) + ((bl.data as any).balance || 0));
  }, [online, tab, applied, sort]);
  useEffect(() => { void load(); }, [load]);
  // Açık artırma ve Tekliflerim anlık: 8 sn'de bir yalnız veriyi yeniler (filtre/kaydırma korunur). Sabit fiyat listesi 5 dk yayın slotunda yenilenir.
  useEffect(() => { const ms = tab === 'auction' || tab === 'bids' ? 8000 : 30_000; const i = setInterval(() => { if (!document.hidden) void load(); }, ms); return () => clearInterval(i); }, [tab, load]);
  useEffect(() => { if (!next) return; const d = next - Date.now(); if (d <= 0) return; const to = setTimeout(() => void load(), d + 1500); return () => clearTimeout(to); }, [next, load]);

  if (!online) return <Page title={L('Global Pazar', 'Global Market')} back><div className="card">{L('Global Pazar için çevrimiçi hesap gerekir. Çevrimiçi giriş yaptıktan sonra Transfer menüsünden bu pazara girebilirsin.', 'The Global Market needs an online account. Sign in online to use it from the Transfer menu.')}</div></Page>;
  if (lock) return <Page title={L('Global Pazar', 'Global Market')} back><div className="card gm-lock" role="status"><Icon name="lock" size={28} /><b>{L(`${lock.minLevel}. seviyede açılır`, `Unlocks at level ${lock.minLevel}`)}</b><div className="sm mut">{L(`Şu an ${lock.level}. seviyedesin. Menajer seviyen ${lock.minLevel}'e ulaşınca Global Pazar kendiliğinden açılır.`, `You are level ${lock.level}. The Global Market unlocks automatically at level ${lock.minLevel}.`)}</div></div></Page>;

  const apply = () => { const e = checkRanges(f); setFerr(e); if (!e) setApplied(f); };
  const clear = () => { setF(F0); setApplied(F0); setFerr(null); };
  const buy = async (it: any) => {
    if (busy) return; const ok = await askConfirm(L(`${it.snap.name} (GEN ${it.snap.ovr}) için ${money(it.price)} Altın ödenecek. Onaylıyor musun?`, `Pay ${money(it.price)} Altın for ${it.snap.name} (OVR ${it.snap.ovr})?`), { ok: L('Satın Al', 'Buy'), no: L('Vazgeç', 'Cancel') }); if (!ok) return;
    setBusy(true); try { await syncNow(); const r = await api('POST', '/api/gm/buy', { id: it.id, price: it.price }); const d: any = r.data; const inf = infoOf(it.snap, it.view, it.id); if (d?.ok) { await syncGmInbox(); const got = !!useStore.getState().save?.players?.some((x: any) => x.id === d.assetId); showResult(buyOkSpec(inf, d.paid ?? it.price, d.left, got, () => useStore.getState().go('team'))); } else showResult(gmFailSpec(d?.err || d?.error, d, errMsg(d?.err || d?.error, (r as any).status), inf, L('Satın alma', 'Purchase'))); } finally { setBusy(false); void load(); }
  };
  const bid = async (it: any, amount: number) => {
    if (busy) return; const ok = await askConfirm(L(`${it.snap.name} için ${money(amount)} Altın teklif verilecek. Tutar teklif geçilene ya da müzayede bitene kadar emanette tutulur. Onaylıyor musun?`, `Bid ${money(amount)} Altın for ${it.snap.name}? The amount is held in escrow until you are outbid or the auction ends.`), { ok: L('Teklif Ver', 'Place bid'), no: L('Vazgeç', 'Cancel') }); if (!ok) return;
    setBusy(true); try { await syncNow(); const r = await api('POST', '/api/gm/bid', { id: it.id, amount }); const d: any = r.data; const inf = infoOf(it.snap, it.view, it.id); if (d?.ok) { await syncGmInbox(); showResult(bidOkSpec(inf, amount, d.left)); } else showResult(gmFailSpec(d?.err || d?.error, d, d?.err === 'bid_too_low' && d?.min ? L('Teklif güncel değil; başka bir teklif geldi.', 'Your bid is outdated; another bid came in.') : errMsg(d?.err || d?.error, (r as any).status), inf, L('Teklif', 'Bid'))); } finally { setBusy(false); void load(); }
  };
  const toggleFav = async (id: string, on: boolean) => { await api('POST', '/api/gm/fav', { id, on }); await load(); };
  const sortVal = sort || (tab === 'auction' ? 'ending' : (Object.values(applied).some((v) => v !== '') ? 'cheap' : 'new'));
  const TABS: [Tab, string, string][] = [['sale', 'Satılık', 'For sale'], ['auction', 'Açık Artırma', 'Auctions'], ['mine', 'İlanlarım', 'My listings'], ['bids', 'Tekliflerim', 'My bids'], ['favs', 'Favoriler', 'Favorites']];
  const pct = 5;

  return <Page title={L('Global Pazar', 'Global Market')} back><div className="gm-root">
    <IncomingOffers />
    {enabled === false && <div className="card" style={{ borderColor: '#f59e0b' }}>{L('Global Pazar özelliği henüz yönetim tarafından açılmadı. İlanlar, özellik açılana kadar görünmez.', 'The Global Market feature has not been enabled by the admin yet. Listings stay hidden until then.')}</div>}
    <div className="gm-head"><span className="gm-wallet"><Icon name="coin" size={14} /> {L('Harcanabilir Altın', 'Verified spendable Gold') + ': ' + money(bal)}</span><span className="sm mut gm-note">{L('Satıcı kimliği, klan ve ilan kodu gösterilmez.', 'Seller identity, clan and listing codes are hidden.')} {L(`Komisyon %${pct}`, `Commission ${pct}%`)}</span></div>
    <div className="seg scroll gm-tabs" role="tablist">{TABS.map(([k, a, b]) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => { setTab(k); setSelling(false); setItems([]); }}>{tr ? a : b}</button>)}</div>
    {(tab === 'sale' || tab === 'auction') && <>
      <div className="row gm-bar"><button className={`btn sm ${showF ? '' : 'sec'}`} onClick={() => setShowF(!showF)} aria-expanded={showF}><Icon name="filter" size={14} /> {L('Filtre', 'Filters')}</button>
        <button className={`btn sm pk-go${JSON.stringify(f) !== JSON.stringify(applied) ? ' gm-dirty' : ''}`} onClick={apply} aria-label={L('Ara', 'Search')}><Icon name="search" size={14} /> {L('Ara', 'Search')}</button>
        <Select className="inp gm-sort" value={sortVal} onChange={(e) => setSort(e.target.value)} aria-label={L('Sıralama', 'Sort')}>{SORTS.map(([k, a, b]) => <option key={k} value={k}>{tr ? a : b}</option>)}</Select>
        <span className="gm-count sm mut">{total} {L('ilan', 'listings')}</span>{next > 0 && <span className="gm-cd sm" title={L('Yeni ilanlar bu sayaç bitince yayınlanır', 'New listings go live when this ends')}><Icon name="clock" size={12} /> {L('Yenilenmesine', 'Refresh in')} {mmss(next - Date.now())}</span>}</div>
      {showF && <Filters f={f} setF={setF} onApply={() => { const e = checkRanges(f); setFerr(e); if (!e) setShowF(false); }} onClear={clear} err={ferr} />}
      {!showF && ferr && <div className="gm-ferr" role="alert">{ferr}</div>}
      {items.length === 0 && <div className="card sm mut">{Object.values(applied).some((v) => v !== '') ? L('Bu filtrelere uyan ilan yok.', 'No listings match these filters.') : L('Şu an uygun ilan yok. Yeni ilanlar 5 dakikalık yayın döngüsüyle görünür.', 'No listings right now. New listings appear every 5 minutes.')}</div>}
      <div className="gm-grid">{items.map((it) => it.sale === 'auction' || it.kind === 'auction' ? <AuctionCard key={it.id} it={it} inc={minInc} busy={busy} onBid={bid} onFav={toggleFav} onBuyNow={(x: any) => void buy({ ...x, price: x.buyNow })} /> : <SaleCard key={it.id} it={it} busy={busy} onBuy={buy} onFav={toggleFav} />)}</div></>}
    {tab === 'favs' && <>{items.length === 0 && <div className="card sm mut">{L('Favori ilanın yok. İlan kartındaki yıldızla ekleyebilirsin.', 'No favorites yet. Use the star on a listing.')}</div>}<div className="gm-grid">{items.map((it) => <SaleCard key={it.id} it={{ ...it, fav: true }} busy={busy} onBuy={buy} onFav={toggleFav} />)}</div></>}
    {tab === 'bids' && <><div className="card sm mut">{L('Teklif durumunu buradan takip edersin; her yeni teklif için bildirim gönderilmez. Kazandığında ya da satış tamamlandığında bildirim alırsın.', 'Track your bids here. You only get a notification when you win or a sale completes.')}</div>
      {bids.length === 0 && <div className="card sm mut">{L('Henüz teklif vermedin.', 'You have not placed any bids.')}</div>}<div className="gm-grid">{bids.map((b) => <BidCard key={b.id} b={b} inc={minInc} busy={busy} onBid={bid} onBuyNow={(x: any) => void buy(x)} />)}</div>
      <h4 style={{ margin: '12px 0 4px' }}>{L('Doğrudan teklifler', 'Direct offers')}</h4><TransferDealsPanel scope="online" /></>}
    {tab === 'hist' && <>{hist.length === 0 && <div className="card sm mut">{L('Henüz işlem geçmişin yok.', 'No transactions yet.')}</div>}{hist.map((h: any, i: number) => <div className="card sm" key={h.key || i}><div className="row"><b className="sp">{({ sale: L('Satış', 'Sale'), purchase: L('Satın alma', 'Purchase'), commission: L('Komisyon', 'Fee'), earn: L('Kazanç', 'Earning'), refund: L('İade', 'Refund'), instant: L('Hemen Sat', 'Instant sell'), bid: L('Teklif emaneti', 'Bid escrow'), release: L('Emanet iadesi', 'Escrow refund'), hold: L('Rezerv', 'Hold') } as Record<string, string>)[h.kind] || h.kind}</b><span style={{ color: h.amount < 0 ? '#f87171' : '#4ade80' }}>{h.amount > 0 ? '+' : ''}{money(Number(h.amount || 0))} Altın</span></div><div className="mut">{new Date(h.at).toLocaleString(tr ? 'tr-TR' : 'en-GB')}</div></div>)}</>}
    {tab === 'mine' && <>
      <div className="seg" style={{ marginTop: 6 }}><button className={!selling ? 'on' : ''} onClick={() => setSelling(false)}>{L('İlanlarım', 'My listings')}</button><button className={selling ? 'on' : ''} onClick={() => setSelling(true)}>{L('Futbolcu sat', 'Sell a player')}</button></div>
      {!selling && <>{mine.length === 0 && <div className="card sm mut">{L('Satılık futbolcun yok.', 'No listings.')}</div>}<div className="gm-grid">{mine.map((l) => <MyListing key={l.id} l={l} pct={pct} onDetail={() => setDet(l)} />)}</div></>}
      {selling && <SellList s={s} pid={params?.pid} onDone={() => { setSelling(false); void load(); }} />}</>}
    {det && <Modal onClose={() => setDet(null)}><div className="gm-det"><Face snap={det.snap} view={det.card} id={det.assetId} /><div className="sm">{L('Fiyat', 'Price')}: {money(det.price)} Altın</div><button className="btn sm sec" onClick={() => setDet(null)}>{L('Kapat', 'Close')}</button></div></Modal>}
  </div></Page>;
}

// ---------------------------------------------------------------- kartlar
const SysTag = (_: { sys: boolean }) => null; /* V4.3.56: sistem ilanları oyuncu ilanından ayırt edilmez */
function SaleCard({ it, busy, onBuy, onFav }: { it: any; busy: boolean; onBuy: (it: any) => void; onFav: (id: string, on: boolean) => void }) {
  return <div className="card gm-card"><Face snap={it.snap} view={it.view} id={it.id} /><SysTag sys={!!it.system} /><div className="gm-price">{money(it.price)} Altın</div><div className="sm mut"><Reference snap={it.snap} /> · {L('Kalan süre', 'Time left')}: {left(it.expiresAt)}</div>
    <div className="gm-actions"><button className="btn sm pk-go" disabled={busy} onClick={() => onBuy(it)}>{L('Satın Al', 'Buy')}</button><button className="btn sm sec gm-fav" aria-pressed={!!it.fav} aria-label={L('Favori', 'Favorite')} onClick={() => onFav(it.id, !it.fav)}><Icon name="star" size={14} /></button></div></div>;
}
/** Teklif girişi: asgari geçerli teklif otomatik hazırlanır (otomatik GÖNDERİLMEZ). + / − yapılandırılmış artışla çalışır; − asla asgari teklifin altına inmez. */
function BidBox({ min, inc, busy, onSubmit }: { min: number; inc: number; busy: boolean; onSubmit: (amt: number) => void }) {
  const [sel, setSel] = useState(min); const touched = useRef(false);
  useEffect(() => { setSel((cur) => (touched.current ? Math.max(cur, min) : min)); }, [min]);
  return <div className="gm-bidbox"><div className="gm-bidrow"><button className="btn sm sec" aria-label={L('Azalt', 'Decrease')} disabled={sel - inc < min} onClick={() => { touched.current = true; setSel(Math.max(min, sel - inc)); }}>−</button><div className="gm-bidval" aria-live="polite"><small>{L('Seçilen teklif', 'Selected bid')}</small><b>{money(sel)}</b></div><button className="btn sm sec" aria-label={L('Artır', 'Increase')} onClick={() => { touched.current = true; setSel(sel + inc); }}>+</button></div>
    <button className="btn sm pk-go full" disabled={busy || sel < min} onClick={() => onSubmit(sel)}>{L('Teklif Ver', 'Place bid')}</button></div>;
}
function AuctionCard({ it, inc, busy, onBid, onFav, onBuyNow }: { it: any; inc: number; busy: boolean; onBid: (it: any, a: number) => void; onFav: (id: string, on: boolean) => void; onBuyNow?: (it: any) => void }) {
  return <div className="card gm-card gm-auc"><Face snap={it.snap} view={it.view} id={it.id} /><SysTag sys={!!it.system} />
    <div className="gm-aucrow"><span>{it.top ? L('En yüksek teklif', 'Highest bid') : L('Başlangıç fiyatı', 'Starting price')}: <b>{money(it.top ?? it.price)} Altın</b></span><span className="sm mut">{it.bids} {L('teklif', 'bids')}</span></div>
    <div className="sm">{L('Asgari geçerli teklif', 'Minimum next bid')}: <b>{money(it.minBid)} Altın</b></div><div className="sm mut"><Reference snap={it.snap} /> · {L('Kalan süre', 'Time left')}: {left(it.expiresAt)}</div>
    {it.mineTop && <div className="gm-badge" style={{ background: '#22c55e33', color: '#22c55e', borderColor: '#22c55e' }}>{L('En Yüksek Teklif Senin', 'You hold the top bid')}</div>}
    <BidBox min={it.minBid} inc={inc} busy={busy || !!it.mineTop} onSubmit={(a) => onBid(it, a)} />{it.buyNow ? <button className="btn sm full" style={{ marginTop: 6 }} disabled={busy} onClick={() => onBuyNow?.(it)}>{L('Hemen Al', 'Buy now')} — {money(it.buyNow)} Altın</button> : null}<button className="btn sm sec gm-fav" aria-pressed={!!it.fav} aria-label={L('Favori', 'Favorite')} onClick={() => onFav(it.id, !it.fav)}><Icon name="star" size={14} /></button></div>;
}
function BidCard({ b, inc, busy, onBid, onBuyNow }: { b: any; inc: number; busy: boolean; onBid: (it: any, a: number) => void; onBuyNow?: (it: any) => void }) {
  const tr = getLang() === 'tr'; const col = b.status === 'leading' || b.status === 'won' ? '#22c55e' : b.status === 'outbid' ? '#f59e0b' : '#9ca3af';
  return <div className="card gm-card" style={{ borderColor: col }}><Face snap={b.snap} view={b.view} id={b.id} /><div className="gm-badge" style={{ background: col + '33', color: col, borderColor: col }}>{(tr ? BID_TR : BID_EN)[b.status] || b.status}</div>
    <div className="sm">{L('Son teklifin', 'Your last bid')}: <b>{money(b.last)}</b> · {L('En yüksek', 'Highest')}: <b>{money(b.top)}</b> Altın</div><div className="sm mut">{b.bids} {L('teklif', 'bids')} · {L('Rezerve', 'Reserved')}: {money(b.reserved)} Altın{b.status === 'leading' || b.status === 'outbid' ? ` · ${L('Kalan', 'Left')}: ${left(b.expiresAt)}` : ''}</div>
    {b.status === 'outbid' && <BidBox min={b.minNext} inc={inc} busy={busy} onSubmit={(a) => onBid({ id: b.id, snap: b.snap }, a)} />}{b.buyNow && (b.status === 'outbid' || b.status === 'leading') ? <button className="btn sm full" style={{ marginTop: 6 }} disabled={busy} onClick={() => onBuyNow?.({ id: b.id, snap: b.snap, price: b.buyNow })}>{L('Hemen Al', 'Buy now')} — {money(b.buyNow)} Altın</button> : null}</div>;
}
function MyListing({ l, pct, onDetail }: { l: any; pct: number; onDetail: () => void }) {
  const tr = getLang() === 'tr'; const mySave = useStore((x) => x.save); const cost = mySave ? M.buyCostOf(mySave, l.assetId) : undefined; const cur = l.top?.amount ?? l.price; const st = listStatus(l); const c = SCOL[st] || '#9ca3af'; const com = Math.round((l.price * pct) / 100);
  return <div className="card gm-card" style={{ borderColor: c }}><Face snap={l.snap} view={l.card} id={l.assetId} /><div className="gm-badge" style={{ background: c + '33', color: c, borderColor: c }}>{(tr ? STATUS_TR : STATUS_EN)[st] || st}{l.kind === 'auction' ? ` · ${L('Açık artırma', 'Auction')}` : ''}</div>
    <div className="gm-price">{money(l.top?.amount ?? l.price)} Altın{l.kind === 'auction' ? <small> {L('(güncel)', '(current)')}</small> : null}</div><div className="sm">{L('Komisyon', 'Fee')} %{pct}: {money(com)} · {L('Net kazanç', 'Net')}: <b>{money(l.price - com)} Altın</b></div>
    <CostLine cost={cost} net={cur - Math.round((cur * pct) / 100)} />
    {l.kind === 'auction' && <div className="sm" style={{ marginTop: 4, display: 'grid', gap: 2 }}>
      <div>{L('Başlangıç fiyatı', 'Start price')}: <b>{money(l.startPrice ?? l.price)}</b>{l.buyNow ? <> · {L('Hemen Al', 'Buy now')}: <b>{money(l.buyNow)}</b></> : null}</div>
      <div>{L('Toplam teklif', 'Total bids')}: <b>{l.bids || 0}</b>{l.bidders ? <> · {L('Teklif veren', 'Bidders')}: <b>{l.bidders}</b></> : null}{l.top ? <> · {L('En yüksek teklif', 'Highest bid')}: <b>{money(l.top.amount)} Altın</b></> : null}</div>
      {l.minBid ? <div className="mut">{L('Sıradaki asgari teklif', 'Next minimum bid')}: {money(l.minBid)} Altın</div> : null}
      {(l.bidList?.length || 0) > 0 && <details><summary style={{ cursor: 'pointer', color: 'var(--gold)' }}>{L('Teklif geçmişi', 'Bid history')} ({l.bidList.length})</summary>{l.bidList.map((b: any) => <div key={b.n} className="mut">{b.n}. {L('teklif', 'bid')}: <b>{money(b.amount)}</b> · {new Date(b.at).toLocaleString(tr ? 'tr-TR' : 'en-GB', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</div>)}</details>}
    </div>}
    {['waiting', 'active', 'review', 'checking'].includes(l.status) ? <div className="sm mut">{L(l.status === 'waiting' ? 'Yayın bekliyor; süre yayınla başlar. Süre' : 'Kalan süre', l.status === 'waiting' ? 'Awaiting publication; the timer starts when it goes live. Duration' : 'Time left')}: {l.status === 'waiting' ? `${l.hours || 24}sa` : left(l.expiresAt)}</div> : <div className="sm mut">{l.status === 'expired' ? L('Süre doldu; futbolcu serbest, yeni fiyatla tekrar satışa çıkarabilirsin.', 'Expired; you can list again with a new price.') : l.closedAt ? new Date(l.closedAt).toLocaleString(tr ? 'tr-TR' : 'en-GB') : ''}</div>}
    <div className="gm-actions"><button className="btn sm sec" onClick={onDetail}>{L('Futbolcu Detayları', 'Player details')}</button></div></div>;
}

// ---------------------------------------------------------------- satış (Hemen Sat / Sabit Fiyat / Açık Artırma)
const DURS = [12, 24, 48, 72];
/** V4.3.85: alış fiyatı ve (varsa) kâr/zarar satırı */
function CostLine({ cost, net }: { cost?: number; net?: number }) {
  if (!cost) return <div className="sm mut" style={{ marginTop: 2 }}>{L('Alış fiyatı kayıtlı değil (eski alım, paket veya başlangıç oyuncusu)', 'Purchase price not recorded')}</div>; const d = net == null ? null : net - cost;
  return <div className="sm" style={{ marginTop: 2 }}>{L('Alış fiyatı', 'Bought for')}: <b>{money(cost)} Altın</b>{d == null ? null : <> · {d >= 0 ? L('Kâr', 'Profit') : L('Zarar', 'Loss')}: <b style={{ color: d >= 0 ? '#34d399' : '#f87171' }}>{d >= 0 ? '+' : '−'}{money(Math.abs(d))} Altın</b></>}</div>;
}
function SellList({ s, pid, onDone }: { s: G.Save; pid?: string; onDone: () => void }) {
  const [pick, setPick] = useState<{ p: any; mode: 'fixed' | 'auction' | 'instant' } | null>(null);
  const sellable = s.players.filter((p) => (pid ? p.id === pid : M.canList(s, p).ok && !isListed(s, p.id))); /* V4.3.78: 'Futbolcu sat' listesinde yalnız satılabilir oyuncular (belirli oyuncu açıldıysa gerekçesiyle gösterilir) */
  if (!pid && sellable.length === 0) return <p className="sm mut" style={{ padding: 12 }}>{L('Şu an satılabilir futbolcun yok. İlk 11 ve ilanda olanlar listelenmez.', 'No sellable players right now. Starting XI and listed players are hidden.')}</p>;
  return <div className="gm-grid">{sellable.map((p) => { const c = M.canList(s, p); const listed = isListed(s, p.id);
    return <div className="card gm-card" key={p.id}><Face snap={M.snapOf(p)} view={{ stars: p.stars, level: p.level, portrait: p.portrait, attrs: p.attrs, skills: p.skills, altPositions: p.altPositions, foot: p.foot, weakFoot: p.weakFoot, heightCm: p.heightCm, form: p.form }} id={p.id} />
      <CostLine cost={M.buyCostOf(s, p.id)} />
      {listed ? <div className="sm mut">{L('Bu futbolcu şu an ilanda.', 'Already listed.')}</div> : c.ok ? <div className="gm-sellbtns"><button className="btn sm pk-go" onClick={() => setPick({ p, mode: 'instant' })}>{L('Hemen Sat', 'Instant Sell')}</button><button className="btn sm" onClick={() => setPick({ p, mode: 'fixed' })}>{L('Sabit Fiyatla Sat', 'Fixed price')}</button><button className="btn sm sec" onClick={() => setPick({ p, mode: 'auction' })}>{L('Açık Artırmaya Koy', 'Auction')}</button></div>
        : <div className="sm mut">{c.err === 'review' ? L('Kaynağı bilinmeyen kayıt incelemeye alınır; otomatik uygun sayılmaz.', 'Unknown source: reviewed, never auto-eligible.') : c.err === 'loaned' ? L('Kiralık oyuncu satılamaz.', 'Loaned players cannot be sold.') : c.err === 'in_xi' ? L('İlk 11\'de oynuyor: önce kadrodan çıkar (yedeğe al), sonra satışa koy.', 'In your starting XI: remove them from the lineup first.') : L('Bu kart satışa uygun değil (kariyere bağlı).', 'This card is not eligible (career-bound).')}</div>}</div>; })}
    {pick && <SellModal p={pick.p} mode={pick.mode} onClose={() => setPick(null)} onDone={() => { setPick(null); onDone(); }} />}</div>;
}
function SellModal({ p, mode, onClose, onDone }: { p: any; mode: 'fixed' | 'auction' | 'instant'; onClose: () => void; onDone: () => void }) {
  const notify = useStore((x) => x.notify); const cost = M.buyCostOf(useStore.getState().save!, p.id); const base = nearestValid(M.refOf(p)).down; const [price, setPrice] = useState(String(base)); const [bnow, setBnow] = useState(''); const [hours, setHours] = useState(24); const [busy, setBusy] = useState(false); const [quote, setQuote] = useState<{ value: number; capLeft: number } | null>(null); const [qerr, setQerr] = useState('');
  const body = () => ({ assetId: p.id, source: M.sourceOf(p), snap: M.snapOf(p), card: p });
  useEffect(() => { if (mode !== 'instant') return; let ok = true; void api('POST', '/api/gm/instant/quote', body()).then((r) => { const d: any = r.data; if (!ok) return; if (d?.ok) setQuote({ value: d.value, capLeft: d.capLeft }); else setQerr((errMsg(d?.err || d?.error, (r as any).status)) + fundsNote(d)); }); return () => { ok = false; }; }, []);
  const n = Number(price); const bn = Number(bnow); const bnOk = mode !== 'auction' || bnow === '' || (isValidPrice(bn) && bn > n); const valid = isValidPrice(n) && bnOk; const com = valid ? Math.round(n * 0.05) : 0;
  const confirmInstant = async () => { if (!quote || busy) return; setBusy(true); try { const r = await api('POST', '/api/gm/instant/sell', { ...body(), quoted: quote.value }); const d: any = r.data; const inf = infoOf(M.snapOf(p), p, p.id); if (d?.ok) { showResult(soldOkSpec(inf, d.paid)); await syncGmInbox(); onDone(); } else showResult(gmFailSpec(d?.err || d?.error, d, errMsg(d?.err || d?.error, (r as any).status), inf, L('Hemen Sat', 'Instant sell'))); } finally { setBusy(false); } };
  const confirmList = async () => {
    if (busy) return; if (!valid) return notify(ERR.price_step[getLang() === 'tr' ? 0 : 1]);
    const ok = await askConfirm(L(`Futbolcunuzu satışa çıkardıktan sonra ilan fiyatını değiştiremez veya ilanı geri çekemezsiniz. Satış gerçekleşene ya da ilan süresi dolana kadar beklemeniz gerekmektedir. Süre de değiştirilemez; süre ilan yayınlandığında başlar.`, 'After listing you cannot change the price or duration or withdraw the listing. You must wait until it sells or expires. The timer starts when the listing goes live.'), { ok: L('Satışa Çıkar', 'List'), no: L('Vazgeç', 'Cancel') }); if (!ok) return;
    setBusy(true); try { const r = await api('POST', '/api/gm/list', { ...body(), price: n, kind: mode, hours, ...(mode === 'auction' && bnow !== '' ? { buyNow: bn } : {}) }); const d: any = r.data; if (d?.ok && d.listing) { useStore.getState().mutate((x: G.Save) => { markListed(x, p.id, d.listing.expiresAt); }); showResult(listedOkSpec(infoOf(M.snapOf(p), p, p.id), n, mode as 'fixed' | 'auction', hours)); onDone(); } else showResult(gmFailSpec(d?.err || d?.error, d, errMsg(d?.err || d?.error, (r as any).status), infoOf(M.snapOf(p), p, p.id), L('İlan', 'Listing'))); } finally { setBusy(false); }
  };
  return <Modal onClose={onClose}><div className="gm-sell"><b>{p.name}</b> · GEN {p.ovr}
    {mode === 'instant' ? <>
      <h3>{L('Hemen Sat', 'Instant Sell')}</h3>{qerr ? <div className="gm-ferr">{qerr}</div> : !quote ? <div className="sm mut">…</div> : <><div className="gm-price">{money(quote.value)} Altın</div><CostLine cost={cost} net={quote.value} /><div className="sm mut">{L('Sisteme anında satış değeri (net). İlan oluşturulmaz; kart kadronuzdan çıkar.', 'Net instant-sale value. No listing is created; the card leaves your squad.')} {L(`Bugün kalan limit: ${money(quote.capLeft)} Altın.`, `Daily limit left: ${money(quote.capLeft)} Altın.`)}</div>
        {quote.value > quote.capLeft && <div className="gm-ferr" role="alert">{L(`Hemen Sat yapılamıyor: bu oyuncunun satış değeri ${money(quote.value)} Altın, bugün kalan Hemen Sat limitin ${money(quote.capLeft)} Altın. Limit yarın yenilenir; bu oyuncuyu "Sabit Fiyatla Sat" ya da "Açık Artırmaya Koy" ile satabilirsin.`, `Instant sell unavailable: value ${money(quote.value)} Altın exceeds your remaining daily limit of ${money(quote.capLeft)} Altın. Use fixed-price or auction instead.`)}</div>}
        <div className="gm-actions">{quote.value <= quote.capLeft && <button className="btn sm pk-go" disabled={busy} onClick={confirmInstant}>{L('Onayla ve Sat', 'Confirm & sell')}</button>}<button className="btn sm sec" onClick={onClose}>{L('Vazgeç', 'Cancel')}</button></div></>}</>
    : <>
      <h3>{mode === 'auction' ? L('Açık Artırmaya Koy', 'Start an auction') : L('Sabit Fiyatla Sat', 'Sell at a fixed price')}</h3>
      <label className="sm">{mode === 'auction' ? L('Başlangıç fiyatı (Altın)', 'Starting price (Altın)') : L('Satış fiyatı (Altın)', 'Price (Altın)')}<input className="inp" inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value.replace(/[^0-9]/g, ''))} /></label>
      {mode === 'auction' && <label className="sm">{L('Hemen Al fiyatı (Altın, isteğe bağlı)', 'Buy-now price (Altın, optional)')}<input className="inp" inputMode="numeric" placeholder={L('Boş bırak: yalnız açık artırma', 'Empty: auction only')} value={bnow} onChange={(e) => setBnow(e.target.value.replace(/[^0-9]/g, ''))} />{bnow !== '' && !bnOk && <span className="gm-ferr">{L('Başlangıç fiyatından yüksek ve geçerli basamakta olmalı.', 'Must be above the start price and a valid step.')}</span>}{bnow !== '' && bnOk && <span className="mut">{L(`Alıcı bu fiyatı ödeyerek açık artırmayı beklemeden alabilir. Net kazanç: ${money(bn - Math.round(bn * 0.05))} Altın`, `A buyer can pay this price to skip the auction. Net: ${money(bn - Math.round(bn * 0.05))} Altın`)}</span>}</label>}
      <div className="sm mut"><SellRef p={p} /></div>
      <div className="gm-durs" role="radiogroup" aria-label={L('İlan süresi', 'Duration')}>{DURS.map((h) => <button key={h} role="radio" aria-checked={hours === h} className={`btn sm ${hours === h ? '' : 'sec'}`} onClick={() => setHours(h)}>{h} {L('saat', 'h')}</button>)}</div>
      <CostLine cost={cost} net={valid ? n - com : undefined} />
      <div className="sm">{valid ? <>{L('Komisyon', 'Fee')} %5: {money(com)} · {L('Net kazanç', 'Net')}: <b>{money(n - com)} Altın</b></> : <span className="gm-ferr">{L('Geçerli bir fiyat gir (örn. 11.000).', 'Enter a valid price (e.g. 11,000).')}</span>}</div>
      <div className="sm mut">{L('Fiyat ve süre sonradan değiştirilemez; ilan geri çekilemez. Süre ilan yayınlandığında başlar (5 dk yayın döngüsü).', 'Price and duration cannot be changed and the listing cannot be withdrawn. The timer starts at publication (5-minute cycle).')}</div>
      <div className="gm-actions"><button className="btn sm pk-go" disabled={busy || !valid} onClick={confirmList}>{L('Satışa Çıkar', 'List')}</button><button className="btn sm sec" onClick={onClose}>{L('Vazgeç', 'Cancel')}</button></div></>}</div></Modal>;
}
function SellRef({ p }: { p: any }) { const [v, setV] = useState<any>(null); useEffect(() => { let ok = true; void api('GET', `/api/gm/value?pos=${encodeURIComponent(p.position)}&ovr=${p.ovr}&age=${p.age}`).then((r) => { if (ok && r.ok) setV(r.data); }); return () => { ok = false; }; }, [p.id, p.ovr]); return v?.enough ? <span>{L('Tahmini piyasa değeri', 'Estimated market value')}: <b>{money(v.value)} Altın</b> ({money(v.low)}–{money(v.high)})</span> : <span>{L('Tahmini değer — yeterli piyasa verisi yok', 'Estimated value — not enough market data')}</span>; }
void useMemo;
