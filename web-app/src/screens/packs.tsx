import React, { useEffect, useRef, useState } from 'react';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import * as G from '../game/state';
import * as P from '../game/packs';
import * as Shop from '../game/shop';
import { BUNDLES } from '../game/shop';
import { CARD_STORE_MAX, PACK_TYPES, PACKS, type PackType, type Player } from '@fi/shared';
import { Page } from './main';
import { noteOpened } from '../game/gifts';
import { Modal, PlayerCard, money } from '../ui/common';
import { askConfirm } from '../ui/confirmBox';
import { asset } from '../ui/card';
import { PackCinematic, ResultCard, CLASS_TR, posName, nationName } from './packOpen';
import { Icon } from '../ui/common';
import { getSess } from '../game/online';
import { syncNow } from '../game/adminSync';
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
  const [res, setRes] = useState<{ rec: P.OpenRec; player?: Player; vip?: boolean } | null>(null); const [anim, setAnim] = useState(false);
  const rec = P.pOf(s); const reduce = !!(s.settings as any).reduceMotion || s.settings.quality === 'low';
  const [det, setDet] = useState<string | null>(null);
  const open = (id: string) => { const gc = P.pOf(useStore.getState().save as G.Save).inv.find((x) => x.id === id)?.gc; const r = mut((x: G.Save) => P.open(x, id)); if (!r.ok) { notify(L(...(ERR[r.err || ''] || ['Açılamadı', 'Cannot open']))); return; } { const sv = useStore.getState().save as G.Save | null; if (sv && !r.again) { if (gc) noteOpened(gc); G.persist(sv, true); if (getSess()) void syncNow().catch(() => undefined); } } /* sonuç animasyondan önce hemen kalıcı: uygulama kapansa da futbolcu kaybolmaz */ setRes({ rec: r.rec!, player: r.player, vip: !!gc?.vip }); setAnim(!reduce && !r.again && !!r.player); }; // sonuç (r) animasyondan ÖNCE belirlendi ve kaydedildi
  const pOpen = useStore((x) => (x.params as any)?.open) as string | undefined; const doneOpen = useRef('');
  useEffect(() => { if (pOpen && doneOpen.current !== pOpen) { doneOpen.current = pOpen; open(pOpen); } }, [pOpen]); // eslint-disable-line
  const pc = P.compareTo(s, res?.player || ({} as any)); const curTxt = (c: P.Cur, n: number) => (c === 'money' ? `${money(n)} Altın` : c === 'gold' ? `${money(n)} ${L('altın', 'gold')}` : `${money(n)} ${L('elmas', 'diamonds')}`);
  const busyBuy = useRef(false);
  /** Al ve Aç: önce fiyatı gösteren onay; onaydan sonra mevcut satın alma + açılış akışı (animasyon, kadroya ekleme) çalışır. Çift dokunuş tek işlem sayılır. */
  const [sellOpt, setSellOpt] = useState<Player | null>(null);
  const sellRes = async (p: Player) => { if (busyBuy.current) return; busyBuy.current = true; try { const st = useStore.getState().save as G.Save; const price = G.salePrice(st, p); const ok = await askConfirm(L(`${p.name} sistemce ${money(price)} Altın karşılığında satılsın mı? Bu işlem geri alınamaz.`, `Sell ${p.name} to the system for ${money(price)} Altın? This cannot be undone.`), { ok: L('Sat', 'Sell'), no: L('Vazgeç', 'Cancel') }); if (!ok) return; const r = mut((x: G.Save) => G.sell(x, p.id)) as any; if (r?.ok) { notify(L(`Satıldı: +${money(r.net)} Altın`, `Sold: +${money(r.net)} Altın`)); setRes(null); } else notify(r?.err === 'transfer.squadFull' ? L('Kadroda en az 16 oyuncu kalmalı.', 'Keep at least 16 players.') : r?.err === 'transfer.listedLocked' ? L('Oyuncu pazarda ilanda.', 'Player is listed.') : L('Satılamadı.', 'Could not sell.')); } finally { busyBuy.current = false; } };
  const goMarket = () => useStore.getState().go('market', { tab: 'paketler' });
  return <Page title={L('Paketlerim', 'My Packs')} back>
    <div className="card row pk-top" style={{ gap: 8 }}><span className="sp"><b>{L('Açılmamış paket', 'Unopened packs')}: {rec.inv.length}</b><div className="sm mut">{L('Satın aldığın ve ödül olarak kazandığın paketler burada durur. Satış yalnız Market > Paketler bölümündedir.', 'Packs you bought or won are kept here. Packs are sold only in Market > Packs.')}</div></span><button className="btn pk-market" onClick={goMarket}>{L('Markete Git', 'Go to Market')}</button></div>
    {rec.inv.length ? rec.inv.map((pk) => <div key={pk.id} className="card row pk-inv" style={{ gap: 10 }}><img className="pk-inv-img" src={asset(`packs/${pk.ad ? 'adfree' : pk.type}.webp`)} alt="" width={48} height={64} loading="lazy" /><span className="sp"><b>{pk.ad ? L('Ücretsiz Futbolcu Paketi', 'Free Player Pack') : `${L(...NAME[pk.type])} ${L('Paket', 'Pack')}`}</b><div className="sm mut">{L('kaynak', 'source')}: {pk.ad ? L('reklam ödülü • hesaba bağlı', 'ad reward • account-bound') : pk.source}</div></span><button className="btn pk-open" onClick={() => open(pk.id)}>{L('Aç', 'Open')}</button></div>)
      : <div className="card center sm mut"><p>{L('Açılmamış paketin yok.', 'No unopened packs.')}</p><button className="btn pk-market" onClick={goMarket}>{L('Markete Git', 'Go to Market')}</button></div>}
    <button className="card row pk-stock" style={{ width: '100%', minHeight: 48, textAlign: 'left' }} onClick={() => useStore.getState().go('stock')}><span className="sp"><b>{L('Kart Deposu', 'Card Storage')}</b>: {s.players.length} / {CARD_STORE_MAX}</span><b className="gold">{L('Fazlaları sat', 'Sell extras')}</b></button>
    {res && res.player && anim && <PackCinematic player={res.player} packType={res.rec.type} vip={res.vip} onDone={() => setAnim(false)} />}
    {res && !anim && <Modal onClose={() => { setRes(null); setAnim(false); }}>{(() => { const p = res.player; if (!p) return <div className="sm">{L('Futbolcu kartı bulunamadı (satılmış olabilir).', 'Card not found (may be sold).')}<div className="sm mut">{res.rec.name} · {res.rec.ovr0} GEN</div></div>; const cc = cardClass(p.ovr, p.gender); const cn = L(...(CLASS_TR[cc.id] || [cc.id, cc.id]));
      const cmp = P.samePos(s, p); const bound = P.isBound(p) || !!(p as any)._bound; const nx = rec.inv.find((x) => x.type === res.rec.type && !x.ad === !P.isBound(p)) || rec.inv.find((x) => x.type === res.rec.type) || rec.inv[0]; const nxName = nx ? (nx.ad ? L('Ücretsiz Futbolcu Paketi', 'Free Player Pack') : `${L(...NAME[nx.type])} ${L('Paket', 'Pack')}`) : '';
      const buyType = !nx && !bound && PACKS[res.rec.type] ? res.rec.type : null; const cur = buyType ? P.packCur(buyType) : null, price = buyType && cur ? P.packPrice(buyType, cur) : 0; const poor = !!buyType && !!cur && P.balanceOf(s, cur) < price;
      const buyAgain = async () => { if (!buyType || !cur || busyBuy.current) return; busyBuy.current = true; try { if (!(await askConfirm(L(`${NAME[buyType][0]} Paket ${curTxt(cur, price)} karşılığında satın alınıp açılsın mı?`, `Buy and open a ${NAME[buyType][1]} Pack for ${curTxt(cur, price)}?`), { ok: L('Satın Al ve Aç', 'Buy & Open'), no: L('Vazgeç', 'Cancel') }))) return; const b = mut((x: G.Save) => P.buy(x, buyType, 'store', price, cur)) as any; if (!b?.ok) { notify(L(...(ERR[b?.err || ''] || ['Satın alınamadı', 'Purchase failed']))); return; } open(b.pack.id); } finally { busyBuy.current = false; } };
      const Row = ({ k, children }: { k: string; children: React.ReactNode }) => <div className="pkr-r"><small>{k}</small><b>{children}</b></div>;
      return <div className="pk-result" style={{ ['--q' as any]: cc.glow }}><h3>{p.ovr >= 90 ? L('EFSANEVİ FUTBOLCU', 'LEGENDARY PLAYER') : `${cn} ${L('kart', 'card')}`}</h3>
        <div className="pk-body"><ResultCard key={p.id} p={p} />
        <div className="pk-info"><div className="pkr-n"><b>{p.name}</b><span><Flag cc={p.nationality} /> {nationName(p.nationality)}</span></div>
          <div className="pkr-g"><Row k={L('Genel güç', 'Overall')}><em>{p.ovr}</em></Row><Row k={L('Potansiyel', 'Potential')}>{p.potential}</Row><Row k={L('Mevki', 'Position')}>{posName(p.position)}</Row><Row k={L('Yaş', 'Age')}>{p.age}</Row><Row k={L('Seviye', 'Level')}>{p.level}</Row><Row k={L('Yıldız', 'Stars')}>{p.stars}★</Row><Row k={L('Kart kalitesi', 'Card quality')}><i style={{ color: cc.glow }}>{cn}</i></Row><Row k={L('Piyasa değeri', 'Market value')}>{money(p.marketValue)} Altın</Row></div>
          <div className="pkr-c">{cmp ? <><small>{cmp.exact ? (cmp.xi ? L('İlk 11’de aynı mevki', 'Same position in your XI') : L('Kadronda aynı mevki', 'Same position in squad')) : L(`Bu mevkide futbolcun yok · en yakın: ${posName(cmp.position)}`, `None in this position · closest: ${posName(cmp.position)}`)}</small><span><b>{cmp.name}</b> <b className={p.ovr > cmp.ovr ? 'up' : p.ovr < cmp.ovr ? 'dn' : ''}>{cmp.ovr} → {p.ovr}</b></span></> : <small>{L('Bu mevkide futbolcun yok', 'No player in this position')}</small>}</div>
          {bound && <div className="pkr-w"><Icon name="lock" size={12} /> {L('Reklam ödülü • Hesaba bağlı: satılamaz ve devredilemez.', 'Ad reward • account-bound: cannot be sold or transferred.')}</div>}</div>
        </div>
        <div className="pk-acts"><button className="btn" onClick={() => { const ok = mut((x: G.Save) => P.addToXI(x, p.id)) as any; notify(ok === false || ok?.ok === false ? L('İlk 11\'e girmedi: aynı mevkide ondan güçlü oyuncu var.', 'Not placed: a stronger player holds that spot.') : L('Kadroya konuldu.', 'Added to lineup.')); }}><Icon name="plus" size={14} /> {L('Kadroya Koy', 'Add to lineup')}</button><button className="btn sec" onClick={() => { setRes(null); useStore.getState().go('team'); }}><Icon name="team" size={14} /> {L('Kadroya Git', 'Go to squad')}</button><button className="btn sec" onClick={() => { setRes(null); goMarket(); }}><Icon name="cart" size={14} /> {L('Markete Git', 'Go to Market')}</button><button className="btn sec" disabled={bound} title={bound ? L('Reklam ödülü • Hesaba bağlı: satılamaz', 'Ad reward • account-bound: cannot be sold') : undefined} onClick={() => setSellOpt(p)}><Icon name={bound ? 'lock' : 'coin'} size={14} /> {L('Sat', 'Sell')}</button></div>
        {/* aynı sayfada kal — envanterdeki sıradaki paketi aç (ücretsiz) ya da onayla yeni paket al; veya pencereyi kapat */}
        <div className="pk-acts pk-acts2">{buyType && cur ? <button className="btn pk-again" disabled={poor} onClick={() => void buyAgain()}><span>{L('Satın Al ve Aç', 'Buy & Open')}</span><small>{L(...NAME[buyType])} {L('Paket', 'Pack')} · {curTxt(cur, price)}{poor ? ` · ${L('bakiye yetersiz', 'not enough')}` : ''}</small></button> : <button className="btn pk-again" disabled={!nx} title={nx ? undefined : L('Açılmamış paketin yok', 'No unopened packs')} onClick={() => { if (nx) open(nx.id); }}><span>{nx ? L(`Tekrar Aç (${rec.inv.length})`, `Open again (${rec.inv.length})`) : L('Tekrar Aç (paket yok)', 'Open again (none)')}</span>{nx && <small>{nxName} · {L('elindeki paket, ücretsiz', 'already yours, free')}</small>}</button>}<button className="btn sec pk-close" onClick={() => { setRes(null); setAnim(false); }}>{L('Kapat', 'Close')}</button></div></div>; })()}
    </Modal>}
    {sellOpt && <Modal onClose={() => setSellOpt(null)}><h3 style={{ marginTop: 0 }}>{L('Nasıl satmak istersin?', 'How do you want to sell?')}</h3><p className="sm"><b>{sellOpt.name}</b> · GEN {sellOpt.ovr}</p>
      <div style={{ display: 'grid', gap: 8 }}><button className="btn" style={{ minHeight: 46 }} onClick={() => { const q = sellOpt; setSellOpt(null); void sellRes(q); }}>{L('Sisteme Hemen Sat', 'Sell to system now')} — {money(G.salePrice(useStore.getState().save as G.Save, sellOpt))} Altın</button>
        <OnlineSellBtn p={sellOpt} onClose={() => { setSellOpt(null); setRes(null); }} />
        <button className="btn sec" style={{ minHeight: 44 }} onClick={() => setSellOpt(null)}>{L('Vazgeç', 'Cancel')}</button></div>
      <p className="sm mut">{L('Online Pazar: istediğin fiyattan sabit satış ya da açık artırma (isteğe bağlı Hemen Al fiyatıyla) ilan edebilirsin; %5 komisyon uygulanır.', 'Online Market: list at your own price as fixed sale or auction (optional buy-now); 5% fee applies.')}</p></Modal>}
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
      <button className="btn full" style={{ minHeight: 48 }} onClick={() => go('market', { tab: 'paketler' })}>{L('Futbolcu paketleri (Market)', 'Player packs (Market)')}</button></div>}
    {only !== 'gold' && BUNDLES.map((b) => <div className="card" key={b.id}><div className="row"><b className="sp">{b.name[tr ? 0 : 1]}</b><span>{P.dCost(b.cost)} {L('Elmas', 'Diamonds')}</span></div>
      <div className="sm mut">{b.items.map((i) => `${i.n}× ${nm(i.t)} (${i.q})`).join(' • ')} • {L('günlük sınır', 'daily limit')} {b.dayLimit}</div>
      <button className="btn sm" style={{ minHeight: 44, marginTop: 6 }} onClick={() => { const r = mut((x: G.Save) => Shop.buy(x, b.id, b.cost)) as any; void r; const res = Shop.lastBuy; notify(res?.ok ? L('Satın alındı', 'Purchased') : (ERR[res?.err || 'unknown'][tr ? 0 : 1])); }}>{L('Satın al', 'Buy')}</button></div>)}
  </>;
}

/** Kulüp Merkezi > Koleksiyon ve Sezon: Açılış Geçmişi (satın alma/açılış kayıtları; satılsa da kalır). */
export function PackHistScreen() {
  const s = useStore((x) => x.save as G.Save); const rec = P.pOf(s);
  return <Page title={L('Açılış Geçmişi', 'Pack History')} back>
    {rec.hist.length ? rec.hist.slice(0, 50).map((h) => <div key={h.txId} className="card sm pk-hist"><b>{h.name}</b> • {h.ovr0} {L(...RN[h.rarity])} • {h.position} • {L(...NAME[h.type])} • {h.cur === 'money' ? `${money(h.cost)} Altın` : h.cur === 'diamond' ? `${h.cost} ${L('elmas', 'diamonds')}` : `${h.cost} ${L('altın', 'gold')}`} • {h.source} <span className="mut">{(() => { const p = s.players.find((x) => x.id === h.playerId); return p ? `${L('şimdi', 'now')} ${p.ovr}` : L('kadroda değil', 'not in squad'); })()}</span></div>) : <div className="card sm mut">{L('Henüz paket açılmadı.', 'No packs opened yet.')}</div>}
  </Page>;
}
/** Kulüp Merkezi > Koleksiyon ve Sezon: Futbolcu Albümü (açılış geçmişinden; satılan kart albümde kalır). */
export function PackAlbumScreen() {
  const s = useStore((x) => x.save as G.Save); const a = P.album(s);
  return <Page title={L('Futbolcu Albümü', 'Player Album')} back><div className="card sm"><b>{L('Kart albümü', 'Card album')}: {a.total}</b>{(['legendary', 'elite', 'rare', 'gold', 'silver', 'bronze'] as const).map((r) => <div key={r}>{L(...RN[r])}: {a.byR[r] || 0}</div>)}<div>{L('Ülke', 'Nations')}: {a.nations}</div><div className="mut">{L('Satılan futbolcu kartı albümde kalır; fiziksel sahiplik ayrıdır.', 'Sold players stay in the album; physical ownership is separate.')}</div></div></Page>;
}
