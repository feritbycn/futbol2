import { useState, useRef, useEffect } from 'react';
import { GOLD_IAP, DIAMOND_IAP, CLUB_MONEY, CLUB_MONEY_WEEKLY_CAP, PACK_TYPES, PACKS, type IapProduct } from '@fi/shared';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import * as G from '../game/state';
import * as P from '../game/packs';
import * as CM from '../game/clubMoney';
import { Page } from './main';
import { ProductPanel } from './productPanel';
import { askConfirm } from '../ui/confirmBox';
import { Modal } from '../ui/common';
import { SponsorStrip } from '../ui/SponsorStrip';
const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const PACK_TR: Record<string, string> = { bronze: 'Bronz Paket', silver: 'Gümüş Paket', gold: 'Altın Paket', premium: 'Premium Paket', gk: 'Kaleci Paketi', def: 'Defans Paketi', mid: 'Orta Saha Paketi', fwd: 'Forvet Paketi', wing: 'Kanat Paketi', youth: 'Genç Yetenek Paketi', veteran: 'Tecrübeli Paket' };
const priceTxt = (cur: string, price: number) => (cur === 'money' ? `$${price.toLocaleString('tr-TR')}` : cur === 'gold' ? `${price.toLocaleString('tr-TR')} ${getLang() === 'tr' ? 'altın' : 'gold'}` : `${price.toLocaleString('tr-TR')} ${getLang() === 'tr' ? 'elmas' : 'diamonds'}`);
/** Aşama 51.3: ödeme onayından ÖNCE gerçek olasılıklar (toplam %100; hesaba/harcamaya göre değişmez). */
function PackConfirm({ t, s, onBuy, onClose }: { t: string; s: G.Save; onBuy: (price: number, cur: any) => void; onClose: () => void }) {
  const d = PACKS[t as keyof typeof PACKS]; const cur = P.packCur(t as any), price = P.packPrice(t as any, cur); const tot = d.table.reduce((a, r) => a + r[2], 0); const ok = P.balanceOf(s, cur) >= price;
  return <Modal onClose={onClose}><div className="pf-mod"><img src={`/assets/packs/${t}.webp`} alt="" width={96} height={120} style={{ alignSelf: 'center' }} /><h3 style={{ margin: 0, textAlign: 'center' }}>{PACK_TR[t] || t}</h3><div className="sm" style={{ textAlign: 'center' }}>1 {L('Futbolcu', 'Player')} · GEN {d.ovr[0]}–{d.ovr[1]} · <b className="gold">{priceTxt(cur, price)}</b></div>
    <div className="card sm"><b>{L('Çıkma olasılıkları', 'Drop rates')} (%{tot})</b>{d.table.map(([a, b, p]) => <div key={`${a}-${b}`} className="row" style={{ justifyContent: 'space-between' }}><span>GEN {a === b ? a : `${a}–${b}`}</span><b>%{p}</b></div>)}<small className="mut">{L('Oranlar kişiye veya harcamaya göre değişmez. GEN aralığı garanti değildir.', 'Rates never change per person or spending. GEN range is not guaranteed.')}</small></div>
    <div className="row" style={{ gap: 8 }}><button className="btn sec sp" onClick={onClose}>{L('Vazgeç', 'Cancel')}</button><button className="btn sp" disabled={!ok} onClick={() => onBuy(price, cur)}>{L('Satın Al ve Aç', 'Buy & Open')}</button></div></div></Modal>;
}
export type MTab = 'altin' | 'elmas' | 'para' | 'paketler' | 'takviyeler';
const TABS: [MTab, string, string][] = [['altin', 'ALTIN', 'GOLD'], ['elmas', 'ELMAS', 'DIAMONDS'], ['para', 'PARA', 'MONEY'], ['paketler', 'PAKETLER', 'PACKS'], ['takviyeler', 'TAKVİYELER', 'BOOSTS']];
const num = (n: number) => Math.round(n).toLocaleString(getLang() === 'tr' ? 'tr-TR' : 'en-US');
const ERR: Record<string, [string, string]> = { level: ['Menajer seviyen yetmiyor.', 'Manager level too low.'], weekly_cap: ['Haftalık alım sınırına ulaştın.', 'Weekly purchase limit reached.'], no_gold: ['Yeterli altın yok.', 'Not enough gold.'], unknown: ['İşlem yapılamadı.', 'Could not complete.'], no_money: ['Yetersiz bakiye.', 'Not enough money.'], no_diamond: ['Yeterli elmas yok.', 'Not enough diamonds.'], no_gold2: ['Yeterli altın yok.', 'Not enough gold.'] };
/** Tek modern Market: üstteki bakiye alanlarına dokunarak açılır (dolar→PARA, altın→ALTIN, elmas→ELMAS). Her sekmenin kendi görseli vardır; bakiye/fiyat/miktar canlı metindir. */
export function MarketHub() {
  const s = useStore((x) => x.save as G.Save), go = useStore((x) => x.go), notify = useStore((x) => x.notify), mut = useStore((x) => x.mutate); const prm = (useStore((x) => x.params) || {}) as { tab?: MTab };
  const [tab, setTab] = useState<MTab>(TABS.some((t) => t[0] === prm.tab) ? (prm.tab as MTab) : 'paketler'); const bar = useRef<HTMLDivElement>(null); const [buyT, setBuyT] = useState<string | null>(null); const gold = P.goldOf(s);
  useEffect(() => { if (prm.tab && TABS.some((x) => x[0] === prm.tab)) setTab(prm.tab as MTab); }, [prm.tab]);
  useEffect(() => { const el = bar.current?.querySelector('[aria-selected="true"]') as HTMLElement | null; el?.scrollIntoView?.({ inline: 'center', block: 'nearest' }); }, [tab]);
  const bal = (img: string, lab: string, v: number, k: MTab) => <button className={`mk-bal${tab === k ? ' on' : ''}`} onClick={() => setTab(k)} aria-label={`${lab}: ${num(v)}`}><img src={`/assets/market/${img}.webp`} alt="" width={22} height={22} loading="lazy" /><span><small>{lab}</small><b>{k === 'para' ? '$' : ''}{num(v)}</b></span></button>;
  const iap = (p: IapProduct, unit: string) => <div key={p.id} className="card mk-prod"><b>{num(p.amount)} {unit}</b>{p.bonus > 0 && <div className="sm gold">{L(`Bonus dahil (+${num(p.bonus)})`, `Bonus included (+${num(p.bonus)})`)}</div>}
    <div className="sm mut">{L('Fiyat Google Play’de cihazına göre yerel para biriminde gösterilir.', 'Price is shown by Google Play in your local currency.')}</div>
    <button className="btn sm full" style={{ minHeight: 44, marginTop: 6 }} disabled title={L('Ödeme sağlayıcısı (Google Play Faturalandırma) bu sürümde bağlı değil.', 'Payment provider (Google Play Billing) is not connected in this build.')}>{L('Satın al (yakında)', 'Buy (soon)')}</button></div>;
  const buyCM = async (o: { money: number; gold: number }) => { if (!(await askConfirm(L(`${num(o.gold)} altın karşılığı $${num(o.money)} Kulüp Parası alınsın mı?`, `Spend ${num(o.gold)} gold for $${num(o.money)} club money?`)))) return; const r = mut((x: G.Save) => CM.buyClubMoney(x, o.money)) as any; notify(r?.ok ? L(`$${num(o.money)} eklendi`, `$${num(o.money)} added`) : (ERR[r?.err || 'unknown'] || ERR.unknown)[getLang() === 'tr' ? 0 : 1]); };
  const packs = P.pOf(s).inv; const mine = packs.filter((p) => !p.opened);
  return <Page title={L('Market', 'Market')} back><div className="span2 mk-wrap">
    <div className="mk-bals" aria-label={L('Bakiyeler', 'Balances')}>{bal('ic-dollar', L('Dolar', 'Dollars'), s.money, 'para')}{bal('ic-gold', L('Altın', 'Gold'), gold, 'altin')}{bal('ic-diamond', L('Elmas', 'Diamonds'), s.diamonds, 'elmas')}</div>
    <div className="mk-tabs" role="tablist" ref={bar}>{TABS.map(([k, a, b]) => <button key={k} role="tab" aria-selected={tab === k} className={`mk-tab${tab === k ? ' on' : ''}`} onClick={() => setTab(k)}><img src={`/assets/market/${k}.webp`} alt="" loading="lazy" /><span>{L(a, b)}</span></button>)}</div>
    <SponsorStrip slot={tab === 'paketler' ? 'packs' : 'market'} compact />
    {tab === 'altin' && <><div className="card sm mut">{L('Altın: paketler ve özel ürünler içindir. Miktarlar bonus DAHİL toplamdır. Görev, sezon başarısı ve takvimle ücretsiz de kazanılır.', 'Gold is for packs and special items. Amounts include bonuses. Also earned free via tasks, seasons and calendar.')}</div><div className="mk-grid">{GOLD_IAP.map((p) => iap(p, L('Altın', 'Gold')))}</div></>}
    {tab === 'elmas' && <><div className="card sm mut">{L('Elmas: takviye ve hızlandırma içindir.', 'Diamonds are for boosts and speed-ups.')}</div><div className="mk-grid">{DIAMOND_IAP.map((p) => iap(p, L('Elmas', 'Diamonds')))}</div></>}
    {tab === 'para' && <><div className="card sm mut">{L(`Kulüp Parası altınla alınır (gerçek para değil). Nakde çevrilemez, başkasına gönderilemez. Haftalık sınır: $${num(CLUB_MONEY_WEEKLY_CAP)} · bu hafta kalan: $${num(CM.cmLeft(s))}. Seçenekler menajer seviyene göre açılır.`, `Club money is bought with gold (not real money). It cannot be cashed out or sent. Weekly limit: $${num(CLUB_MONEY_WEEKLY_CAP)} · left this week: $${num(CM.cmLeft(s))}. Options unlock by manager level.`)}</div>
      <div className="mk-grid">{CLUB_MONEY.map((o) => { const lock = s.managerLevel < o.minLevel, cap = CM.cmOf(s).bought + o.money > CLUB_MONEY_WEEKLY_CAP, poor = gold < o.gold; const why = lock ? L(`Seviye ${o.minLevel} gerekir`, `Level ${o.minLevel} needed`) : cap ? L('Haftalık sınır', 'Weekly limit') : poor ? L('Altın yetersiz', 'Not enough gold') : '';
        return <div key={o.money} className="card mk-prod"><b>${num(o.money)}</b><div className="sm gold">{num(o.gold)} {L('altın', 'gold')}</div><button className="btn sm full" style={{ minHeight: 44, marginTop: 6 }} disabled={!!why} title={why} onClick={() => buyCM(o)}>{why || L('Satın al', 'Buy')}</button></div>; })}</div></>}
    {tab === 'paketler' && <><div className="card row" style={{ gap: 8 }}><b className="sp">{L('Paketlerim', 'My packs')}: {mine.length}</b><button className="btn sm" style={{ minHeight: 44 }} onClick={() => go('packs')}>{L('Aç / Gör', 'Open / View')}</button></div>
      <div className="mk-grid mk-packs">{PACK_TYPES.map((t) => { const cur = P.packCur(t), price = P.packPrice(t, cur); const have = P.balanceOf(s, cur); const short = have < price; const tgt: MTab = cur === 'money' ? 'para' : cur === 'gold' ? 'altin' : 'elmas';
        return <div key={t} className="card mk-pk"><img className="mk-pkimg" src={`/assets/packs/${t}.webp`} alt={PACK_TR[t] || t} loading="lazy" width={120} height={150} /><b>{(PACK_TR[t] || t).toUpperCase()}</b><div className="sm mut">1 {L('Futbolcu', 'Player')}</div><div className="sm gold"><b>{priceTxt(cur, price)}</b></div>
          <button className="btn sm full" style={{ minHeight: 44 }} onClick={() => (short ? setTab(tgt) : setBuyT(t))}>{short ? L('Bakiye yetersiz — Market\'e git', 'Not enough — open Market tab') : L('SATIN AL', 'BUY')}</button></div>; })}</div></>}
    {buyT && <PackConfirm t={buyT} onClose={() => setBuyT(null)} s={s} onBuy={(price, cur) => { const r = mut((x: G.Save) => P.buy(x, buyT as any, 'store', price, cur)) as any; notify(r?.ok ? L('Paket envantere eklendi', 'Pack added to inventory') : (ERR[r?.err === 'no_gold' ? 'no_gold' : r?.err || 'unknown'] || ERR.unknown)[getLang() === 'tr' ? 0 : 1]); setBuyT(null); if (r?.ok) go('packs'); }} />}
    {tab === 'takviyeler' && <><div className="card sm mut">{L('Takviyeler mevcut sistemle çalışır: satın alma otomatik kullanım değildir; hedefi ve etkiyi sen onaylarsın. Gerçek PvP/turnuva/klan savaşında ücretli takviye avantajı kapalıdır.', 'Boosts use the existing system: buying is not auto-use; you confirm target and effect. Paid boost advantages are off in real PvP/tournaments/clan wars.')}</div><ProductPanel mode="store" /><div className="card" style={{ marginTop: 8 }}><b>{L('Envanterim', 'My inventory')}</b><ProductPanel mode="inv" /></div></>}
  </div></Page>;
}
