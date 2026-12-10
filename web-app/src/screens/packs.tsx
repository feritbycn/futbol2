import React, { useState } from 'react';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import * as G from '../game/state';
import * as P from '../game/packs';
import * as Shop from '../game/shop';
import { BUNDLES } from '../game/shop';
import { isTest } from '../game/cards';
import { CARD_STORE_MAX, PACK_TYPES, PACKS, type PackType, type Player } from '@fi/shared';
import { Page } from './main';
import { Modal, PlayerCard } from '../ui/common';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const NAME: Record<PackType, [string, string]> = { bronze: ['Bronz', 'Bronze'], silver: ['Gümüş', 'Silver'], gold: ['Altın', 'Gold'], premium: ['Premium', 'Premium'], gk: ['Kaleci', 'Goalkeeper'], def: ['Defans', 'Defender'], mid: ['Orta saha', 'Midfielder'], fwd: ['Forvet', 'Forward'], wing: ['Kanat', 'Winger'], youth: ['Genç (17–21)', 'Youth (17–21)'], veteran: ['Tecrübeli (29–34)', 'Veteran (29–34)'] };
const SECS: Record<string, number> = { bronze: 1.5, silver: 2, gold: 2.5, rare: 3.5, elite: 4.5, legendary: 6 };
const ERR: Record<string, [string, string]> = { no_gold: ['Altın yetersiz', 'Not enough gold'], squad_full: ['Kart deposu dolu (400): fazla kartları sat', 'Card storage full (400): sell extra cards'], not_found: ['Paket bulunamadı', 'Pack not found'], price_changed: ['Fiyat değişti', 'Price changed'] };
const RC: Record<string, string> = { bronze: '#b0703a', silver: '#b8c0c8', gold: '#f0c040', rare: '#7a5cff', elite: '#111', legendary: '#6fd6ff' };
const RN: Record<string, [string, string]> = { bronze: ['Bronz', 'Bronze'], silver: ['Gümüş', 'Silver'], gold: ['Altın', 'Gold'], rare: ['Nadir', 'Rare'], elite: ['Elit', 'Elite'], legendary: ['EFSANEVİ', 'LEGENDARY'] };
/** Paket mağazası/envanter/açılış. Sonuç animasyondan ÖNCE belirlenir; "Atla" yalnız görseli geçer, sonucu değiştirmez. */
export function PacksScreen() {
  const s = useStore((x) => x.save as G.Save), mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify);
  const [tab, setTab] = useState<'shop' | 'inv' | 'hist' | 'album'>('shop'); const [res, setRes] = useState<{ rec: P.OpenRec; player?: Player } | null>(null); const [anim, setAnim] = useState(false); const [sel, setSel] = useState<PackType>('bronze');
  const rec = P.pOf(s); const reduce = !!(s.settings as any).reduceMotion || s.settings.quality === 'low'; const test = isTest(s);
  const open = (id: string) => { const r = mut((x: G.Save) => P.open(x, id)); if (!r.ok) { notify(L(...(ERR[r.err || ''] || ['Açılamadı', 'Cannot open']))); return; } setRes({ rec: r.rec!, player: r.player }); setAnim(!reduce); if (!reduce) setTimeout(() => setAnim(false), (SECS[r.rec!.rarity] || 2) * 1000); };
  const d = PACKS[sel], pc = P.compareTo(s, res?.player || ({} as any));
  return <Page title={L('Futbolcu paketleri', 'Player packs')} back>
    <div className="card sm"><b>{L('Altın', 'Gold')}: {P.goldOf(s)}</b>{test && <button className="btn sm sec" style={{ marginLeft: 8 }} onClick={() => { mut((x: G.Save) => P.grantTestGold(x)); notify('+1000 TEST'); }}>+1000 {L('test altını', 'test gold')}</button>}<div className="mut">{L('Her paket 1 futbolcu verir. Olasılıklar sabit ve herkes için aynıdır; garanti, gizli oran ve harcamaya bağlı ayar yoktur. Altın gerçek paraya çevrilemez/aktarılamaz; bu sürümde mağaza ödemesi kapalıdır.', 'Each pack gives 1 player. Odds are fixed and identical for everyone; no guarantees, hidden odds or spend-based tuning. Gold cannot be cashed out or transferred; store payments are off in this build.')}</div></div>
    <button className="card row" style={{ width: '100%', minHeight: 48, textAlign: 'left' }} onClick={() => useStore.getState().go('stock')}><span className="sp"><b>{L('Kart deposu', 'Card storage')}</b>: {s.players.length} / {CARD_STORE_MAX}</span><b className="gold">{L('Fazlaları sat', 'Sell extras')}</b></button>
    <div className="seg scroll">{([['shop', L('Mağaza', 'Shop')], ['inv', `${L('Envanter', 'Inventory')} (${rec.inv.length})`], ['hist', L('Geçmiş', 'History')], ['album', L('Albüm', 'Album')]] as const).map(([k, n]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k as any)}>{n}</button>)}</div>
    {tab === 'shop' && <><div className="seg scroll">{PACK_TYPES.map((t) => <button key={t} className={sel === t ? 'on' : ''} onClick={() => setSel(t)}>{L(...NAME[t])}</button>)}</div>
      <div className="card"><b>{L(...NAME[sel])} • {d.cost} {L('altın', 'gold')} • 1 {L('futbolcu', 'player')}</b><div className="sm mut">{L('Olasılık tablosu', 'Odds table')} (v{P.info(sel).version}) • GEN {d.ovr[0]}–{d.ovr[1]}{d.positions ? ` • ${d.positions.join('/')}` : ''}{d.age ? ` • ${L('yaş', 'age')} ${d.age[0]}–${d.age[1]}` : ''}</div>
        {P.info(sel).tableTxt.map((x) => <div key={x} className="sm">{x}</div>)}<div className="sm mut">{L('Aralık içinde GEN eşit olasılıkla seçilir.', 'Within a range, OVR is chosen uniformly.')}</div>
        <div className="row sm" style={{ gap: 8, marginTop: 6 }}><button className="btn" onClick={() => { const r = mut((x: G.Save) => P.buy(x, sel, 'store', d.cost)); notify(r.ok ? L('Envantere eklendi', 'Added to inventory') : L(...(ERR[r.err || ''] || ['Başarısız', 'Failed']))); }}>{L('Satın al', 'Buy')}</button><button className="btn sec" onClick={() => { const r = mut((x: G.Save) => P.buy(x, sel, 'store', d.cost)); if (r.ok) open(r.pack!.id); else notify(L(...(ERR[r.err || ''] || ['Başarısız', 'Failed']))); }}>{L('Al ve aç', 'Buy & open')}</button></div></div></>}
    {tab === 'inv' && (rec.inv.length ? rec.inv.map((pk) => <div key={pk.id} className="card row sm" style={{ gap: 8 }}><span className="sp"><b>{L(...NAME[pk.type])}</b> • {L('kaynak', 'source')}: {pk.source}{pk.test ? ' • TEST' : ''}</span><button className="btn sm" onClick={() => open(pk.id)}>{L('Aç', 'Open')}</button></div>) : <div className="card sm mut">{L('Envanter boş.', 'Inventory empty.')}</div>)}
    {tab === 'hist' && (rec.hist.length ? rec.hist.slice(0, 50).map((h) => <div key={h.txId} className="card sm"><b>{h.name}</b> • {h.ovr0} {L(...RN[h.rarity])} • {h.position} • {L(...NAME[h.type])} • {h.cost} {L('altın', 'gold')} • {h.source} <span className="mut">{(() => { const p = s.players.find((x) => x.id === h.playerId); return p ? `${L('şimdi', 'now')} ${p.ovr}` : L('kadroda değil', 'not in squad'); })()}</span></div>) : <div className="card sm mut">{L('Henüz paket açılmadı.', 'No packs opened yet.')}</div>)}
    {tab === 'album' && (() => { const a = P.album(s); return <div className="card sm"><b>{L('Kart albümü', 'Card album')}: {a.total}</b>{(['legendary', 'elite', 'rare', 'gold', 'silver', 'bronze'] as const).map((r) => <div key={r}>{L(...RN[r])}: {a.byR[r] || 0}</div>)}<div>{L('Ülke', 'Nations')}: {a.nations}</div><div className="mut">{L('Satılan futbolcu kartı albümde kalır; fiziksel sahiplik ayrıdır.', 'Sold players stay in the album; physical ownership is separate.')}</div></div>; })()}
    {res && <Modal onClose={() => { setRes(null); setAnim(false); }}>
      {anim ? <div style={{ textAlign: 'center', padding: 28 }}><div style={{ width: 120, height: 160, margin: '0 auto', borderRadius: 14, background: `linear-gradient(135deg, ${RC[res.rec.rarity]}, #223)`, boxShadow: `0 0 ${20 + (SECS[res.rec.rarity] || 2) * 8}px ${RC[res.rec.rarity]}`, animation: `pulse ${Math.max(0.6, 2 / (SECS[res.rec.rarity] || 2))}s infinite alternate` }} /><p className="sm mut">{L('Açılıyor…', 'Opening…')}</p><button className="btn sm sec" onClick={() => setAnim(false)}>{L('Atla', 'Skip')}</button></div>
      : <div><h3 style={{ color: RC[res.rec.rarity] }}>{res.rec.rarity === 'legendary' ? `${L(...RN.legendary)} ${L('FUTBOLCU', 'PLAYER')}` : L(...RN[res.rec.rarity])}</h3>{res.player && <PlayerCard p={res.player} variant="medium" warnPos={false} hideStatus />}
        {pc && <div className="sm mut">{L('Mevcut aynı mevki', 'Current same group')}: {pc.name} • {pc.ovr} GEN • {L('kondisyon', 'fitness')} {Math.round(pc.fitness)} • {pc.age}</div>}
        <div className="row sm" style={{ gap: 6, marginTop: 8, flexWrap: 'wrap' }}><button className="btn sm" onClick={() => { const ok = mut((x: G.Save) => P.addToXI(x, res.rec.playerId)) as unknown as boolean; notify(ok ? L('İlk 11\'e eklendi', 'Added to XI') : L('Mevkide daha iyi oyuncu var; rezervde', 'A better player exists; kept in reserve')); }}>{L('Kadroya ekle', 'Add to XI')}</button><button className="btn sm sec" onClick={() => { setRes(null); }}>{L('Rezerv', 'Reserve')}</button><button className="btn sm sec" onClick={() => { setRes(null); setTab('album'); }}>{L('Koleksiyon', 'Collection')}</button></div></div>}
    </Modal>}
  </Page>;
}

/** 08/15: Mağaza — altın/elmas açıklaması, futbolcu paketleri bağlantısı, sabit içerikli antrenman kutuları. */
export function GoldShop({ only }: { only?: 'gold' | 'cards' }) {
  const s = useStore((x) => x.save)!, mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify), go = useStore((x) => x.go); const tr = getLang() === 'tr';
  const ERR: Record<string, [string, string]> = { no_gold: ['Yeterli altın yok', 'Not enough gold'], limit: ['Günlük sınıra ulaştın', 'Daily limit reached'], price_changed: ['Fiyat değişti', 'Price changed'], unknown: ['Ürün yok', 'Unknown item'] };
  const nm = (t: string) => ({ shot: 'Şut', pass: 'Pas', speed: 'Hız', dribble: 'Top sürme', defense: 'Savunma', physical: 'Fizik', stamina: 'Dayanıklılık', keeper: 'Kalecilik', vision: 'Oyun görüşü', finishing: 'Bitiricilik', freekick: 'Frikik', penalty: 'Penaltı', xp: 'XP' } as Record<string, string>)[t] || t;
  return <>
    {only !== 'cards' && <div className="card"><b>{L('Altın', 'Gold')}: {P.goldOf(s)}</b> • {L('Elmas', 'Diamonds')}: {s.diamonds}
      <p className="sm mut">{L('İki ayrı premium birim: ALTIN futbolcu paketleri ve antrenman kutuları içindir; ELMAS eski mağaza ürünleri içindir. Aralarında dönüşüm yok, ikisi de gerçek paraya çevrilemez ve oyuncular arasında aktarılamaz. Altın görev, sezon başarısı ve şampiyonlukla ücretsiz kazanılır.', 'Two separate premium units: GOLD is for player packs and training boxes; DIAMONDS are for the legacy store. No conversion between them; neither converts to real money or can be transferred. Gold is earned free from goals, season success and titles.')}</p>
      <button className="btn full" style={{ minHeight: 48 }} onClick={() => go('packs')}>{L('Futbolcu paketleri', 'Player packs')}</button></div>}
    {only !== 'gold' && BUNDLES.map((b) => <div className="card" key={b.id}><div className="row"><b className="sp">{b.name[tr ? 0 : 1]}</b><span>{b.cost} {L('altın', 'gold')}</span></div>
      <div className="sm mut">{b.items.map((i) => `${i.n}× ${nm(i.t)} (${i.q})`).join(' • ')} • {L('günlük sınır', 'daily limit')} {b.dayLimit}</div>
      <button className="btn sm" style={{ minHeight: 44, marginTop: 6 }} onClick={() => { const r = mut((x: G.Save) => Shop.buy(x, b.id, b.cost)) as any; void r; const res = Shop.lastBuy; notify(res?.ok ? L('Satın alındı', 'Purchased') : (ERR[res?.err || 'unknown'][tr ? 0 : 1])); }}>{L('Satın al', 'Buy')}</button></div>)}
  </>;
}
