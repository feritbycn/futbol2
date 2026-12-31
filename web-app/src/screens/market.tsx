import { useSubPage } from '../game/friendsLive';
import { EarnCard } from '../ui/EarnCard';
import { useState, useRef, useEffect } from 'react';
import * as PB from '../game/playBilling';
import { GOLD_IAP, DIAMOND_IAP, diamondAdvantage, DIAMOND_BADGE, CLUB_MONEY, CLUB_MONEY_WEEKLY_CAP, PACK_TYPES, PACKS, type IapProduct } from '@fi/shared';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import * as G from '../game/state';
import * as P from '../game/packs';
import * as CM from '../game/clubMoney';
import { Page } from './main';
import { ProductPanel } from './productPanel';
import { askConfirm } from '../ui/confirmBox';
import { Modal } from '../ui/common';
import { AdPackCard } from '../ui/AdPackCard';
import { AdFreeShop } from '../ui/AdFreeShop';
import imReklam from '../ui/mkimg/reklamsiz.webp';
import { SponsorStrip } from '../ui/SponsorStrip';
import { BAL_ICON, onIconErr } from '../ui/balIcons';
import imAltin from '../ui/mkimg/altin.webp'; import imElmas from '../ui/mkimg/elmas.webp'; import imPara from '../ui/mkimg/para.webp'; import imPaket from '../ui/mkimg/paketler.webp'; import imTakviye from '../ui/mkimg/takviyeler.webp';
const MK_IMG: Record<string, string> = { altin: imAltin, elmas: imElmas, para: imPara, paketler: imPaket, takviyeler: imTakviye, reklam: imReklam };
const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const PACK_TR: Record<string, string> = { bronze: 'Bronz Paket', silver: 'Gümüş Paket', gold: 'Altın Paket', premium: 'Premium Paket', gk: 'Kaleci Paketi', def: 'Defans Paketi', mid: 'Orta Saha Paketi', fwd: 'Forvet Paketi', wing: 'Kanat Paketi', youth: 'Genç Yetenek Paketi', veteran: 'Tecrübeli Paket' };
const priceTxt = (cur: string, price: number) => (cur === 'money' ? `${price.toLocaleString('tr-TR')} Altın` : `${price.toLocaleString('tr-TR')} ${getLang() === 'tr' ? 'Elmas' : 'Diamonds'}`);
/** Aşama 51.3: ödeme onayından ÖNCE gerçek olasılıklar (toplam %100; hesaba/harcamaya göre değişmez). */
function PackConfirm({ t, s, onBuy, onClose, info }: { t: string; s: G.Save; onBuy: (price: number, cur: any) => void; onClose: () => void; info?: boolean }) {
  const d = PACKS[t as keyof typeof PACKS]; const cur = P.packCur(t as any), price = P.packPrice(t as any, cur); const tot = d.table.reduce((a, r) => a + r[2], 0); const ok = P.balanceOf(s, cur) >= price;
  const bal = P.balanceOf(s, cur);
  return <Modal onClose={onClose}><div className="pf2" role="dialog" aria-label={PACK_TR[t] || t}>
    <div className="pf2-b">
      <div className="pf2-l"><img src={`./assets/packs/${t}.webp`} alt="" width={96} height={128} /><h3>{PACK_TR[t] || t}</h3><div className="sm mut">1 {L('Futbolcu', 'Player')} · GEN {d.ovr[0]}–{d.ovr[1]}</div>{(d.positions || d.age) && <div className="sm mut">{d.positions ? d.positions.join('/') : ''}{d.age ? ` ${L('yaş', 'age')} ${d.age[0]}–${d.age[1]}` : ''}</div>}<b className="gold pf2-pr">{priceTxt(cur, price)}</b></div>
      <div className="pf2-r">
        {!info && <div className="card sm pf2-bal"><div className="row"><span className="sp">{L('Mevcut bakiye', 'Current balance')}</span><b>{priceTxt(cur, bal)}</b></div><div className="row"><span className="sp">{L('Satın alma sonrası', 'After purchase')}</span><b className={ok ? '' : 'bad'}>{ok ? priceTxt(cur, bal - price) : L('Yetersiz bakiye', 'Insufficient')}</b></div></div>}
        <div className="card sm pf2-od"><b>{L('Çıkma olasılıkları', 'Drop rates')} (%{tot})</b>{d.table.map(([a, b, p]) => <div key={`${a}-${b}`} className="row"><span className="sp">GEN {a === b ? a : `${a}–${b}`}</span><b>%{p}</b></div>)}<small className="mut">{L('Oranlar kişiye veya harcamaya göre değişmez. GEN aralığı garanti değildir.', 'Rates never change per person or spending. GEN range is not guaranteed.')}</small></div>
      </div></div>
    {info ? <div className="pf2-f"><button className="btn full" onClick={onClose}>{L('Kapat', 'Close')}</button></div> : <div className="pf2-f"><button className="btn sec" onClick={onClose}>{L('Vazgeç', 'Cancel')}</button><button className="btn" disabled={!ok} onClick={() => onBuy(price, cur)}>{L('Satın Al ve Aç', 'Buy & Open')}</button></div>}</div></Modal>;
}
/** V4.3.179: tek satış merkezi — Market > Paketler. Kategoriler: Tümü / Standart / Mevki / Özel. */
export type PCat = 'all' | 'std' | 'pos' | 'spc';
export const PACK_CATS: [PCat, string, string, string[]][] = [['all', 'Tümü', 'All', []], ['std', 'Standart', 'Standard', ['bronze', 'silver', 'gold', 'premium']], ['pos', 'Mevki', 'Position', ['gk', 'def', 'mid', 'fwd', 'wing']], ['spc', 'Özel', 'Special', ['youth', 'veteran']]];
export type MTab = 'altin' | 'elmas' | 'paketler' | 'takviyeler' | 'reklam';
const TABS: [MTab, string, string][] = [['altin', 'ALTIN', 'GOLD'], ['elmas', 'ELMAS', 'DIAMONDS'], ['paketler', 'PAKETLER', 'PACKS'], ['takviyeler', 'TAKVİYELER', 'BOOSTS'], ['reklam', 'REKLAM KALDIRMA', 'REMOVE ADS']];
const num = (n: number) => Math.round(n).toLocaleString(getLang() === 'tr' ? 'tr-TR' : 'en-US');
const ERR: Record<string, [string, string]> = { level: ['Menajer seviyen yetmiyor.', 'Manager level too low.'], weekly_cap: ['Haftalık alım sınırına ulaştın.', 'Weekly purchase limit reached.'], no_gold: ['Yeterli altın yok.', 'Not enough gold.'], unknown: ['İşlem yapılamadı.', 'Could not complete.'], no_money: ['Yetersiz bakiye.', 'Not enough money.'], no_diamond: ['Yeterli elmas yok.', 'Not enough diamonds.'], no_gold2: ['Yeterli altın yok.', 'Not enough gold.'] };
/** Tek modern Market: üstteki bakiye alanlarına dokunarak açılır (dolar→PARA, altın→ALTIN, elmas→ELMAS). Her sekmenin kendi görseli vardır; bakiye/fiyat/miktar canlı metindir. */

function DiamondShop() {
  const notify = useStore((x) => x.notify); const [pr, setPr] = useState<Record<string, PB.PlayPrice> | null>(null); const [busy, setBusy] = useState<string | null>(null); const [ready, setReady] = useState(false);
  useEffect(() => { let live = true; void PB.prices(DIAMOND_IAP.map((p) => p.id)).then((r) => { if (live) { setPr(r); setReady(true); } }); return () => { live = false; }; }, []);
  const can = ready && !!pr && PB.available(); const adv = diamondAdvantage(pr ? Object.fromEntries(Object.entries(pr).map(([k, v]) => [k, v.micros])) : null);
  const buy = async (id: string) => { if (busy || !can) return; setBusy(id); const r = await PB.buy(id); setBusy(null);
    if (r.ok) { if (r.diamonds > 0) notify(L(`${num(r.diamonds)} Elmas hesabına eklendi`, `${num(r.diamonds)} Diamonds added`)); }
    else notify(r.err === 'cancelled' ? L('Satın alma iptal edildi', 'Purchase cancelled') : r.err === 'pending' ? L('Ödeme beklemede; onaylanınca Elmas eklenecek', 'Payment pending; Diamonds will be added once confirmed') : r.err === 'offline' ? L('Bağlantı kesildi. Ödeme yapıldıysa Elmas bağlantı gelince eklenir.', 'Connection lost. If you paid, Diamonds are added once you are back online.') : r.err === 'retry' ? L('Google Play şu an yanıt vermiyor. Ödeme yapıldıysa Elmas kısa süre içinde eklenir.', 'Google Play is not responding. If you paid, Diamonds are added shortly.') : L('İşlem doğrulanamadı. Lütfen tekrar deneyin.', 'The transaction could not be verified. Please try again.')); };
  return <><div className="card sm mut dm-note">{can ? L('Fiyatlar Google Play tarafından yerel para biriminde gösterilir.', 'Prices are shown by Google Play in your local currency.') : L('Google Play Faturalandırma şu an hazır değil; hazır olana kadar satın alma kapalıdır.', 'Google Play Billing is not ready; purchases are disabled until it is.')}</div>
    <div className="dm-grid">{DIAMOND_IAP.map((p) => { const b = DIAMOND_BADGE[p.id], a = adv[p.id], q = pr?.[p.id];
      return <div key={p.id} className={`dm-card${b ? ' ' + b : ''}`}>{b && <i className={`dm-badge ${b}`}>{b === 'recommended' ? L('Önerilen', 'Recommended') : L('En Avantajlı Paket', 'Best Value')}</i>}
        <img className="dm-ic" src={BAL_ICON.diamond} alt="" onError={onIconErr} /><b className="dm-q">{num(p.amount)}</b>
        <div className="dm-p">{q ? q.text : '—'}</div><div className="dm-a">{a ? L(`%${a} avantaj`, `${a}% better`) : '\u00a0'}</div>
        <button className="btn sm dm-buy" disabled={!can || !!busy} onClick={() => void buy(p.id)}>{busy === p.id ? '…' : L('Satın Al', 'Buy')}</button></div>; })}</div></>;
}
export function MarketHub() {
  const s = useStore((x) => x.save as G.Save), go = useStore((x) => x.go), notify = useStore((x) => x.notify), mut = useStore((x) => x.mutate); const prm = (useStore((x) => x.params) || {}) as { tab?: MTab };
  const [tab, setTab] = useState<MTab>(TABS.some((t) => t[0] === prm.tab) ? (prm.tab as MTab) : 'paketler'); useSubPage('market', tab); const bar = useRef<HTMLDivElement>(null); const [buyT, setBuyT] = useState<string | null>(null); const [oddsT, setOddsT] = useState<string | null>(null); const [cat, setCat] = useState<PCat>('all'); const gold = P.goldOf(s); const dia = s.diamonds;
  useEffect(() => { if (prm.tab && TABS.some((x) => x[0] === prm.tab)) setTab(prm.tab as MTab); }, [prm.tab]);
  useEffect(() => { const el = bar.current?.querySelector('[aria-selected="true"]') as HTMLElement | null; el?.scrollIntoView?.({ inline: 'center', block: 'nearest' }); }, [tab]);
  const iap = (p: IapProduct, unit: string, ic?: string) => <div key={p.id} className="card mk-prod">{ic && <img className="mk-pi" src={ic} alt="" onError={onIconErr} />}<b>{num(p.amount)} {unit}</b>{p.bonus > 0 && <div className="sm gold">{L(`Bonus dahil (+${num(p.bonus)})`, `Bonus included (+${num(p.bonus)})`)}</div>}
    <div className="sm mut">{L('Fiyat Google Play’de cihazına göre yerel para biriminde gösterilir.', 'Price is shown by Google Play in your local currency.')}</div>
    <button className="btn sm full" style={{ minHeight: 44, marginTop: 6 }} disabled title={L('Ödeme sağlayıcısı (Google Play Faturalandırma) bu sürümde bağlı değil.', 'Payment provider (Google Play Billing) is not connected in this build.')}>{L('Satın al (yakında)', 'Buy (soon)')}</button></div>;
  const buyCM = async (o: { money: number; gold: number }) => { if (!(await askConfirm(L(`${num(P.dCost(o.gold))} Elmas karşılığı ${num(o.money)} Altın alınsın mı?`, `Spend ${num(P.dCost(o.gold))} Diamonds for ${num(o.money)} Altın?`)))) return; const r = mut((x: G.Save) => CM.buyClubMoney(x, o.money)) as any; notify(r?.ok ? L(`${num(o.money)} Altın eklendi`, `${num(o.money)} Altın added`) : (ERR[r?.err || 'unknown'] || ERR.unknown)[getLang() === 'tr' ? 0 : 1]); };
  const packs = P.pOf(s).inv; const mine = packs.filter((p) => !p.opened);
  return <Page title={L('Market', 'Market')} back><div className="span2 mk-wrap">
    <div className="mk-tabs" role="tablist" ref={bar}>{TABS.map(([k, a, b]) => <button key={k} role="tab" aria-selected={tab === k} className={`mk-tab${tab === k ? ' on' : ''}`} onClick={() => setTab(k)}><img src={MK_IMG[k]} alt="" onError={onIconErr} /><span>{L(a, b)}</span></button>)}</div>
    <SponsorStrip slot={tab === 'paketler' ? 'packs' : 'market'} compact />
    {tab === 'altin' && <><EarnCard k="gold" /><div className="card sm mut">{L(`ALTIN, oyun içi normal paradır; ELMAS ile alınır (gerçek para değil). Altın elmasa veya gerçek paraya çevrilemez, başkasına gönderilemez. Haftalık sınır: ${num(CLUB_MONEY_WEEKLY_CAP)} Altın · bu hafta kalan: ${num(CM.cmLeft(s))} Altın. Seçenekler menajer seviyene göre açılır.`, `ALTIN is the normal in-game currency, bought with DIAMONDS (not real money). It cannot be converted back or sent. Weekly limit: ${num(CLUB_MONEY_WEEKLY_CAP)} Altın · left this week: ${num(CM.cmLeft(s))} Altın. Options unlock by manager level.`)}</div>
      <div className="mk-grid">{CLUB_MONEY.map((o) => { const dc = P.dCost(o.gold); const lock = s.managerLevel < o.minLevel, cap = CM.cmOf(s).bought + o.money > CLUB_MONEY_WEEKLY_CAP, poor = dia < dc; const why = lock ? L(`Seviye ${o.minLevel} gerekir`, `Level ${o.minLevel} needed`) : cap ? L('Haftalık sınır', 'Weekly limit') : poor ? L('Elmas yetersiz', 'Not enough diamonds') : '';
        return <div key={o.money} className="card mk-prod"><img className="mk-pi" src={BAL_ICON.gold} alt="" onError={onIconErr} /><b>{num(o.money)} Altın</b><div className="sm gold">{num(dc)} {L('Elmas', 'Diamonds')}</div><button className="btn sm full" style={{ minHeight: 44, marginTop: 6 }} disabled={!!why} title={why} onClick={() => buyCM(o)}>{why || L('Satın al', 'Buy')}</button></div>; })}</div></>}
    {tab === 'elmas' && <><EarnCard k="diamond" /><DiamondShop /></>}
    {tab === 'reklam' && <AdFreeShop />}
    {tab === 'paketler' && <><AdPackCard />
      <div className="seg mk-pcats" role="tablist" aria-label={L('Paket kategorileri', 'Pack categories')}>{PACK_CATS.map(([k, a2, b2]) => <button key={k} role="tab" aria-selected={cat === k} className={cat === k ? 'on' : ''} onClick={() => setCat(k)}>{L(a2, b2)}</button>)}</div>
      <div className="mk-grid mk-packs">{PACK_TYPES.filter((t) => cat === 'all' || PACK_CATS.find((c) => c[0] === cat)![3].includes(t)).map((t) => { const cur = P.packCur(t), price = P.packPrice(t, cur); const have = P.balanceOf(s, cur); const short = have < price; const tgt: MTab = cur === 'money' ? 'altin' : 'elmas'; const d = PACKS[t];
        return <div key={t} className="card mk-pk"><img className="mk-pkimg" src={`./assets/packs/${t}.webp`} alt={PACK_TR[t] || t} loading="lazy" width={120} height={160} /><b className="mk-pkn">{(PACK_TR[t] || t).toUpperCase()}</b><div className="sm mut mk-pks">1 {L('Futbolcu', 'Player')} · GEN {d.ovr[0]}–{d.ovr[1]}</div><div className="sm gold mk-pkp"><b>{priceTxt(cur, price)}</b></div>
          <div className="mk-pkb"><button className="btn sec sm" onClick={() => setOddsT(t)}>{L('Olasılıklar', 'Odds')}</button><button className="btn sm" onClick={() => (short ? setTab(tgt) : setBuyT(t))}>{short ? (cur === 'money' ? L('Altın Al', 'Get Altın') : L('Elmas Al', 'Get Diamonds')) : L('Satın Al', 'Buy')}</button></div></div>; })}</div>
      <div className="card row mk-mine" style={{ gap: 8 }}><b className="sp">{L('Paketlerim', 'My packs')}: {mine.length}</b><button className="btn sm" style={{ minHeight: 44 }} onClick={() => go('packs')}>{L('Paketlerime Git', 'Go to My Packs')}</button></div></>}
    {oddsT && <PackConfirm t={oddsT} info onClose={() => setOddsT(null)} s={s} onBuy={() => undefined} />}
    {buyT && <PackConfirm t={buyT} onClose={() => setBuyT(null)} s={s} onBuy={(price, cur) => { const r = mut((x: G.Save) => P.buy(x, buyT as any, 'store', price, cur)) as any; notify(r?.ok ? L('Paket envantere eklendi', 'Pack added to inventory') : (ERR[r?.err === 'no_gold' ? 'no_gold' : r?.err || 'unknown'] || ERR.unknown)[getLang() === 'tr' ? 0 : 1]); setBuyT(null); if (r?.ok) go('packs', { open: r.pack?.id }); }} />}
    {tab === 'takviyeler' && <><div className="card sm mut">{L('Takviyeler mevcut sistemle çalışır: satın alma otomatik kullanım değildir; hedefi ve etkiyi sen onaylarsın. Gerçek PvP/turnuva/klan savaşında ücretli takviye avantajı kapalıdır.', 'Boosts use the existing system: buying is not auto-use; you confirm target and effect. Paid boost advantages are off in real PvP/tournaments/clan wars.')}</div><ProductPanel mode="store" /><div className="card" style={{ marginTop: 8 }}><b>{L('Envanterim', 'My inventory')}</b><ProductPanel mode="inv" /></div></>}
  </div></Page>;
}
