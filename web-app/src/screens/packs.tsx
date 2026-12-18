import React, { useEffect, useRef, useState } from 'react';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import * as G from '../game/state';
import * as P from '../game/packs';
import * as Shop from '../game/shop';
import { BUNDLES } from '../game/shop';
import { CARD_STORE_MAX, PACK_TYPES, PACKS, type PackType, type Player } from '@fi/shared';
import { Page } from './main';
import { Modal, PlayerCard, money } from '../ui/common';
import { askConfirm } from '../ui/confirmBox';
import { asset } from '../ui/card';
import { PackCinematic, ResultCard, CLASS_TR } from './packOpen';
import { cardClass } from '@fi/shared';
import { Flag } from '../ui/card';
import { OnlineSellBtn } from '../ui/OnlineSellBtn';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const NAME: Record<PackType, [string, string]> = { bronze: ['Bronz', 'Bronze'], silver: ['Gümüş', 'Silver'], gold: ['Altın', 'Gold'], premium: ['Premium', 'Premium'], gk: ['Kaleci', 'Goalkeeper'], def: ['Defans', 'Defender'], mid: ['Orta saha', 'Midfielder'], fwd: ['Forvet', 'Forward'], wing: ['Kanat', 'Winger'], youth: ['Genç (17–21)', 'Youth (17–21)'], veteran: ['Tecrübeli (29–34)', 'Veteran (29–34)'] };
const SECS: Record<string, number> = { bronze: 1.5, silver: 2, gold: 2.5, rare: 3.5, elite: 4.5, legendary: 6 };
const ERR: Record<string, [string, string]> = { no_gold: ['Altın yetersiz', 'Not enough gold'], no_money: ['Bakiye (Altın) yetersiz', 'Not enough balance (Altın)'], no_diamond: ['Elmas yetersiz', 'Not enough diamonds'], duplicate: ['Bu satın alma zaten işlendi', 'Purchase already processed'], squad_full: ['Kart deposu dolu (400): fazla kartları sat', 'Card storage full (400): sell extra cards'], not_found: ['Paket bulunamadı', 'Pack not found'], price_changed: ['Fiyat değişti', 'Price changed'] };
const RC: Record<string, string> = { bronze: '#b0703a', silver: '#b8c0c8', gold: '#f0c040', rare: '#7a5cff', elite: '#111', legendary: '#6fd6ff' };
const RN: Record<string, [string, string]> = { bronze: ['Bronz', 'Bronze'], silver: ['Gümüş', 'Silver'], gold: ['Altın', 'Gold'], rare: ['Nadir', 'Rare'], elite: ['Elit', 'Elite'], legendary: ['EFSANEVİ', 'LEGENDARY'] };
/** Paket mağazası/envanter/açılış. Sonuç animasyondan ÖNCE belirlenir; "Atla" yalnız görseli geçer, sonucu değiştirmez. */
export function PacksScreen() {
  const s = useStore((x) => x.save as G.Save), mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify);
  const [tab, setTab] = useState<'shop' | 'inv' | 'hist' | 'album'>('shop'); const [res, setRes] = useState<{ rec: P.OpenRec; player?: Player } | null>(null); const [anim, setAnim] = useState(false); const [sel, setSel] = useState<PackType | null>(null);
  const rec = P.pOf(s); const reduce = !!(s.settings as any).reduceMotion || s.settings.quality === 'low';
  const [again, setAgain] = useState<PackType | null>(null); const [det, setDet] = useState<string | null>(null);
  const open = (id: string) => { const r = mut((x: G.Save) => P.open(x, id)); if (!r.ok) { notify(L(...(ERR[r.err || ''] || ['Açılamadı', 'Cannot open']))); return; } setRes({ rec: r.rec!, player: r.player }); setAnim(!reduce && !r.again && !!r.player); }; // sonuç (r) animasyondan ÖNCE belirlendi ve kaydedildi
  const pOpen = useStore((x) => (x.params as any)?.open) as string | undefined; const doneOpen = useRef('');
  useEffect(() => { if (pOpen && doneOpen.current !== pOpen) { doneOpen.current = pOpen; open(pOpen); } }, [pOpen]); // eslint-disable-line
  const pc = P.compareTo(s, res?.player || ({} as any)); const curTxt = (c: P.Cur, n: number) => (c === 'money' ? `${money(n)} Altın` : c === 'gold' ? `${money(n)} ${L('altın', 'gold')}` : `${money(n)} ${L('elmas', 'diamonds')}`);
  const busyBuy = useRef(false);
  /** Al ve Aç: önce fiyatı gösteren onay; onaydan sonra mevcut satın alma + açılış akışı (animasyon, kadroya ekleme) çalışır. Çift dokunuş tek işlem sayılır. */
  const [sellOpt, setSellOpt] = useState<Player | null>(null);
  const sellRes = async (p: Player) => { if (busyBuy.current) return; busyBuy.current = true; try { const st = useStore.getState().save as G.Save; const price = G.salePrice(st, p); const ok = await askConfirm(L(`${p.name} sistemce ${money(price)} Altın karşılığında satılsın mı? Bu işlem geri alınamaz.`, `Sell ${p.name} to the system for ${money(price)} Altın? This cannot be undone.`), { ok: L('Sat', 'Sell'), no: L('Vazgeç', 'Cancel') }); if (!ok) return; const r = mut((x: G.Save) => G.sell(x, p.id)) as any; if (r?.ok) { notify(L(`Satıldı: +${money(r.net)} Altın`, `Sold: +${money(r.net)} Altın`)); setRes(null); } else notify(r?.err === 'transfer.squadFull' ? L('Kadroda en az 16 oyuncu kalmalı.', 'Keep at least 16 players.') : r?.err === 'transfer.listedLocked' ? L('Oyuncu pazarda ilanda.', 'Player is listed.') : L('Satılamadı.', 'Could not sell.')); } finally { busyBuy.current = false; } };
  const buyAndOpen = async (ty: PackType) => { if (busyBuy.current) return; busyBuy.current = true; try { const cur = P.packCur(ty), price = P.packPrice(ty, cur); if (P.balanceOf(s, cur) < price) { notify(L(...ERR[cur === 'diamond' ? 'no_diamond' : cur === 'gold' ? 'no_gold' : 'no_money'])); return; } const ok = await askConfirm(L(`${L(...NAME[ty])} paket ${curTxt(cur, price)} karşılığında satın alınıp açılsın mı?`, `Buy and open the ${L(...NAME[ty])} pack for ${curTxt(cur, price)}?`), { ok: L('Al ve Aç', 'Buy & Open'), no: L('Vazgeç', 'Cancel') }); if (ok) buyPack(ty, true); } finally { busyBuy.current = false; } };
  const buyPack = (ty: PackType, openNow: boolean) => { const cur = P.packCur(ty), price = P.packPrice(ty, cur); const r = mut((x: G.Save) => P.buy(x, ty, 'store', price, cur)); if (!r.ok) { notify(L(...(ERR[r.err || ''] || ['Başarısız', 'Failed']))); return; } if (openNow) open(r.pack!.id); else notify(L('Envantere eklendi', 'Added to inventory')); };
  return <Page title={L('Futbolcu paketleri', 'Player packs')} back>
    <div className="card sm"><div className="pk-wallet"><b>{money(s.money)} Altın</b><span>|</span><b>{money(s.diamonds)} {L('elmas', 'diamonds')}</b></div><div className="mut">{L('Her paket 1 futbolcu verir. Olasılıklar sabit ve herkes için aynıdır; garanti, gizli oran ve harcamaya bağlı ayar yoktur. Her paketin fiyatı kendi para biriminde gösterilir ve yalnızca o bakiyeden düşer. Altın/elmas gerçek paraya çevrilemez/aktarılamaz; bu sürümde mağaza ödemesi kapalıdır.', 'Each pack gives 1 player. Odds are fixed and identical for everyone; no guarantees, hidden odds or spend-based tuning. Gold cannot be cashed out or transferred; store payments are off in this build.')}</div></div>
    <button className="card row" style={{ width: '100%', minHeight: 48, textAlign: 'left' }} onClick={() => useStore.getState().go('stock')}><span className="sp"><b>{L('Kart deposu', 'Card storage')}</b>: {s.players.length} / {CARD_STORE_MAX}</span><b className="gold">{L('Fazlaları sat', 'Sell extras')}</b></button>
    <div className="seg scroll">{([['shop', L('Mağaza', 'Shop')], ['inv', `${L('Envanter', 'Inventory')} (${rec.inv.length})`], ['hist', L('Geçmiş', 'History')], ['album', L('Albüm', 'Album')]] as const).map(([k, n]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k as any)}>{n}</button>)}</div>
    {tab === 'shop' && <>
      <div className="pk-grid">{PACK_TYPES.map((t2) => { const dd = PACKS[t2], cur = P.packCur(t2), price = P.packPrice(t2, cur), bal = P.balanceOf(s, cur), miss = Math.max(0, price - bal);
        return <div key={t2} className={`pk-card pk-${t2}`}>
          <img className="pk-img" src={asset(`packs/${t2}.webp`)} alt={L(...NAME[t2])} width={120} height={160} loading="lazy" />
          <b className="pk-name">{L(...NAME[t2])} {L('Paket', 'Pack')}</b>
          <div className="sm mut">GEN {dd.ovr[0]}–{dd.ovr[1]} • 1 {L('futbolcu', 'player')}{dd.positions ? ` • ${dd.positions.join('/')}` : ''}{dd.age ? ` • ${L('yaş', 'age')} ${dd.age[0]}–${dd.age[1]}` : ''}</div>
          <div className="pk-price">{curTxt(cur, price)}</div>
          {miss > 0 && <div className="sm pk-miss">{L('Eksik', 'Missing')}: {curTxt(cur, miss)}</div>}
          <button className="btn sec sm pk-info-btn" onClick={() => setSel(t2)} aria-label={L('İçerik ve olasılıklar', 'Contents & odds')}>{L('İçerik', 'Contents')}</button>
          <button className="btn sm pk-go" disabled={miss > 0} title={miss > 0 ? L('Bakiye yetersiz', 'Insufficient balance') : ''} onClick={() => void buyAndOpen(t2)}>{L('Al ve Aç', 'Buy & Open')}</button>
        </div>; })}</div>
      {sel && (() => { const dd = PACKS[sel], cur = P.packCur(sel), price = P.packPrice(sel, cur), bal = P.balanceOf(s, cur); return <Modal onClose={() => setSel(null)}><div><h3>{L(...NAME[sel])} {L('Paket', 'Pack')} — {L('içerik ve olasılıklar', 'contents & odds')}</h3>
        <div className="sm mut">{L('Olasılık tablosu', 'Odds table')} v{P.info(sel).version} • GEN {dd.ovr[0]}–{dd.ovr[1]} • 1 {L('futbolcu', 'player')}{dd.positions ? ` • ${L('mevki', 'positions')}: ${dd.positions.join('/')}` : ` • ${L('tüm mevkiler', 'all positions')}`}{dd.age ? ` • ${L('yaş', 'age')} ${dd.age[0]}–${dd.age[1]}` : ` • ${L('yaş', 'age')} 20–31`}</div>
        {P.info(sel).tableTxt.map((x) => <div key={x} className="sm">{x}</div>)}<div className="sm mut">{L('Toplam %100. Aralık içinde GEN eşit olasılıkla seçilir. Garanti, gizli oran ve harcamaya bağlı ayar yoktur; oranlar herkes için aynıdır.', 'Total 100%. OVR is uniform within a range. No guarantees, hidden odds or spend-based tuning; same for everyone.')}</div>
        <div className="card sm" style={{ marginTop: 8 }}><div className="row"><span className="sp">{L('Mevcut bakiye', 'Current balance')}</span><b>{curTxt(cur, bal)}</b></div><div className="row"><span className="sp">{L('Fiyat', 'Price')}</span><b>{curTxt(cur, price)}</b></div><div className="row"><span className="sp">{L('Satın alma sonrası', 'After purchase')}</span><b>{bal >= price ? curTxt(cur, bal - price) : `${L('Eksik', 'Missing')} ${curTxt(cur, price - bal)}`}</b></div></div>
        <button className="btn full" style={{ marginTop: 8 }} onClick={() => setSel(null)}>{L('Kapat', 'Close')}</button></div></Modal>; })()}</>}
    {tab === 'inv' && (rec.inv.length ? rec.inv.map((pk) => <div key={pk.id} className="card row sm" style={{ gap: 8 }}><span className="sp"><b>{L(...NAME[pk.type])}</b> • {L('kaynak', 'source')}: {pk.source}</span><button className="btn sm" onClick={() => open(pk.id)}>{L('Aç', 'Open')}</button></div>) : <div className="card sm mut">{L('Envanter boş.', 'Inventory empty.')}</div>)}
    {tab === 'hist' && (rec.hist.length ? rec.hist.slice(0, 50).map((h) => <div key={h.txId} className="card sm"><b>{h.name}</b> • {h.ovr0} {L(...RN[h.rarity])} • {h.position} • {L(...NAME[h.type])} • {h.cur === 'money' ? `${money(h.cost)} Altın` : h.cur === 'diamond' ? `${h.cost} ${L('elmas', 'diamonds')}` : `${h.cost} ${L('altın', 'gold')}`} • {h.source} <span className="mut">{(() => { const p = s.players.find((x) => x.id === h.playerId); return p ? `${L('şimdi', 'now')} ${p.ovr}` : L('kadroda değil', 'not in squad'); })()}</span></div>) : <div className="card sm mut">{L('Henüz paket açılmadı.', 'No packs opened yet.')}</div>)}
    {tab === 'album' && (() => { const a = P.album(s); return <div className="card sm"><b>{L('Kart albümü', 'Card album')}: {a.total}</b>{(['legendary', 'elite', 'rare', 'gold', 'silver', 'bronze'] as const).map((r) => <div key={r}>{L(...RN[r])}: {a.byR[r] || 0}</div>)}<div>{L('Ülke', 'Nations')}: {a.nations}</div><div className="mut">{L('Satılan futbolcu kartı albümde kalır; fiziksel sahiplik ayrıdır.', 'Sold players stay in the album; physical ownership is separate.')}</div></div>; })()}
    {res && res.player && anim && <PackCinematic player={res.player} packType={res.rec.type} onDone={() => setAnim(false)} />}
    {res && !anim && <Modal onClose={() => { setRes(null); setAnim(false); }}>{(() => { const p = res.player; if (!p) return <div className="sm">{L('Futbolcu kartı bulunamadı (satılmış olabilir).', 'Card not found (may be sold).')}<div className="sm mut">{res.rec.name} · {res.rec.ovr0} GEN</div></div>; const cc = cardClass(p.ovr, p.gender); const cn = L(...(CLASS_TR[cc.id] || [cc.id, cc.id])); const pc2 = P.compareTo(s, p);
      return <div className="pk-result"><h3 style={{ color: cc.glow, margin: '0 0 6px', textAlign: 'center' }}>{p.ovr >= 90 ? L('EFSANEVİ FUTBOLCU', 'LEGENDARY PLAYER') : `${cn} ${L('kart', 'card')}`}</h3>
        <ResultCard p={p} />
        <div className="pk-info sm"><div><b>{p.name}</b></div><div>{L('Genel güç', 'Overall')}: <b>{p.ovr}</b> · {L('Potansiyel', 'Potential')}: <b>{p.potential}</b> · {L('Yaş', 'Age')}: <b>{p.age}</b></div><div><Flag cc={p.nationality} /> {p.nationality} · {L('Mevki', 'Position')}: <b>{p.position}</b> · {L('Yıldız', 'Stars')}: <b>{p.stars}★</b></div><div>{L('Kart kalitesi', 'Card quality')}: <b>{cn}</b> · {L('Piyasa değeri', 'Market value')}: <b>{money(p.marketValue)} Altın</b></div>
          {pc2 && <div className="mut">{L('Mevcut aynı mevki', 'Current same group')}: {pc2.name} • {pc2.ovr} GEN</div>}</div>
        <div className="pk-acts"><button className="btn" style={{ minHeight: 46 }} onClick={() => { setRes(null); useStore.getState().go('team'); }}>{L('Kadroya Git', 'Go to squad')}</button><button className="btn sec" style={{ minHeight: 46 }} onClick={() => setAgain(res.rec.type)}>{L('Tekrar Paket Aç', 'Open another')}</button><button className="btn sec" style={{ minHeight: 46 }} onClick={() => { const ok = mut((x: G.Save) => P.addToXI(x, p.id)) as any; notify(ok === false || ok?.ok === false ? L('İlk 11\'e girmedi: aynı mevkide ondan güçlü oyuncu var.', 'Not placed: a stronger player holds that spot.') : L('Kadroya konuldu.', 'Added to lineup.')); }}>{L('Kadroya Koy', 'Add to lineup')}</button><button className="btn sec" style={{ minHeight: 46 }} onClick={() => setSellOpt(p)}>{L('Sat', 'Sell')}</button></div></div>; })()}
    </Modal>}
    {sellOpt && <Modal onClose={() => setSellOpt(null)}><h3 style={{ marginTop: 0 }}>{L('Nasıl satmak istersin?', 'How do you want to sell?')}</h3><p className="sm"><b>{sellOpt.name}</b> · GEN {sellOpt.ovr}</p>
      <div style={{ display: 'grid', gap: 8 }}><button className="btn" style={{ minHeight: 46 }} onClick={() => { const q = sellOpt; setSellOpt(null); void sellRes(q); }}>{L('Sisteme Hemen Sat', 'Sell to system now')} — {money(G.salePrice(useStore.getState().save as G.Save, sellOpt))} Altın</button>
        <OnlineSellBtn p={sellOpt} onClose={() => { setSellOpt(null); setRes(null); }} />
        <button className="btn sec" style={{ minHeight: 44 }} onClick={() => setSellOpt(null)}>{L('Vazgeç', 'Cancel')}</button></div>
      <p className="sm mut">{L('Online Pazar: istediğin fiyattan sabit satış ya da açık artırma (isteğe bağlı Hemen Al fiyatıyla) ilan edebilirsin; %5 komisyon uygulanır.', 'Online Market: list at your own price as fixed sale or auction (optional buy-now); 5% fee applies.')}</p></Modal>}
    {again && <Modal onClose={() => setAgain(null)}><h3 style={{ marginTop: 0 }}>{L('Yeni paket satın al', 'Buy another pack')}</h3>{(() => { const cur = P.packCur(again), price = P.packPrice(again, cur), have = P.balanceOf(s, cur) >= price; return <><p className="sm">{L(...NAME[again])} {L('paketi', 'pack')}: <b>{curTxt(cur, price)}</b><br />{L('Bakiyeniz', 'Balance')}: {curTxt(cur, P.balanceOf(s, cur))}</p><p className="sm mut">{L('Yeni paket yalnız onayınızla satın alınır ve açılır.', 'A new pack is only bought and opened after your confirmation.')}</p>
      <button className="btn full" style={{ minHeight: 46 }} disabled={!have} title={have ? '' : L('Bakiye yetersiz', 'Insufficient balance')} onClick={() => { const ty = again; setAgain(null); setRes(null); buyPack(ty, true); }}>{L('Onayla, satın al ve aç', 'Confirm, buy and open')}</button>{!have && <div className="sm" style={{ color: '#ff9d9d' }}>{L('Bakiye yetersiz: satın alma kapalı.', 'Insufficient balance.')}</div>}<button className="btn sec full" style={{ minHeight: 44, marginTop: 6 }} onClick={() => setAgain(null)}>{L('Vazgeç', 'Cancel')}</button></>; })()}</Modal>}
    {det && s.players.find((x) => x.id === det) && <Modal onClose={() => setDet(null)}><ResultCard p={s.players.find((x) => x.id === det)!} /><button className="btn sec full" style={{ minHeight: 44, marginTop: 8 }} onClick={() => setDet(null)}>{L('Kapat', 'Close')}</button></Modal>}
  </Page>;
}

/** 08/15: Mağaza — altın/elmas açıklaması, futbolcu paketleri bağlantısı, sabit içerikli antrenman kutuları. */
export function GoldShop({ only }: { only?: 'gold' | 'cards' }) {
  const s = useStore((x) => x.save)!, mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify), go = useStore((x) => x.go); const tr = getLang() === 'tr';
  const ERR: Record<string, [string, string]> = { no_gold: ['Yeterli altın yok', 'Not enough gold'], limit: ['Günlük sınıra ulaştın', 'Daily limit reached'], price_changed: ['Fiyat değişti', 'Price changed'], unknown: ['Ürün yok', 'Unknown item'] };
  const nm = (t: string) => ({ shot: 'Şut', pass: 'Pas', speed: 'Hız', dribble: 'Top sürme', defense: 'Savunma', physical: 'Fizik', stamina: 'Dayanıklılık', keeper: 'Kalecilik', vision: 'Oyun görüşü', finishing: 'Bitiricilik', freekick: 'Frikik', penalty: 'Penaltı', xp: 'XP' } as Record<string, string>)[t] || t;
  return <>
    {only !== 'cards' && <div className="card"><b>{L('Altın', 'Altın')}: {money(s.money)}</b> • {L('Elmas', 'Diamonds')}: {s.diamonds}
      <p className="sm mut">{L('İki ayrı premium birim: ALTIN futbolcu paketleri ve antrenman kutuları içindir; ELMAS eski mağaza ürünleri içindir. Aralarında dönüşüm yok, ikisi de gerçek paraya çevrilemez ve oyuncular arasında aktarılamaz. Altın görev, sezon başarısı ve şampiyonlukla ücretsiz kazanılır.', 'Two separate premium units: GOLD is for player packs and training boxes; DIAMONDS are for the legacy store. No conversion between them; neither converts to real money or can be transferred. Gold is earned free from goals, season success and titles.')}</p>
      <button className="btn full" style={{ minHeight: 48 }} onClick={() => go('packs')}>{L('Futbolcu paketleri', 'Player packs')}</button></div>}
    {only !== 'gold' && BUNDLES.map((b) => <div className="card" key={b.id}><div className="row"><b className="sp">{b.name[tr ? 0 : 1]}</b><span>{P.dCost(b.cost)} {L('Elmas', 'Diamonds')}</span></div>
      <div className="sm mut">{b.items.map((i) => `${i.n}× ${nm(i.t)} (${i.q})`).join(' • ')} • {L('günlük sınır', 'daily limit')} {b.dayLimit}</div>
      <button className="btn sm" style={{ minHeight: 44, marginTop: 6 }} onClick={() => { const r = mut((x: G.Save) => Shop.buy(x, b.id, b.cost)) as any; void r; const res = Shop.lastBuy; notify(res?.ok ? L('Satın alındı', 'Purchased') : (ERR[res?.err || 'unknown'][tr ? 0 : 1])); }}>{L('Satın al', 'Buy')}</button></div>)}
  </>;
}
