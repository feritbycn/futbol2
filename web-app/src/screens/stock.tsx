import React, { useMemo, useState } from 'react';
import * as S from '@fi/shared';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import * as G from '../game/state';
import * as K from '../game/stock';
import { Page } from './main';
import { Select } from '../ui/Select';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const RN: Record<string, [string, string]> = { bronze: ['Bronz', 'Bronze'], silver: ['Gümüş', 'Silver'], gold: ['Altın', 'Gold'], rare: ['Nadir (Platin)', 'Rare (Platinum)'], elite: ['Elit', 'Elite'], legendary: ['Efsanevi', 'Legendary'] };
const POS = ['all', 'GK', 'CB', 'LB', 'RB', 'CDM', 'CM', 'CAM', 'LW', 'RW', 'ST'];
/** Kart deposu (400): rarity/mevki/arama filtresi, tekli seç, filtredekileri toplu sat, koru. */
export function StockScreen() {
  const s = useStore((x) => x.save as G.Save), mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify); const [f, setF] = useState<K.Filter>({ rarity: 'all', pos: 'all', q: '', sort: 'rarity' }); const [sel, setSel] = useState<Set<string>>(new Set()); const [ask, setAsk] = useState<string[] | null>(null);
  const rows = useMemo(() => K.list(s, f), [s.players, s.lineupIds, s.benchIds, f]); const total = (ids: string[]) => s.players.filter((p) => ids.includes(p.id)).reduce((t, p) => t + K.quickPrice(p), 0);
  const toggle = (id: string) => setSel((x) => { const n = new Set(x); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const doSell = (ids: string[]) => { const r = mut((x: G.Save) => K.sellMany(x, ids)) as any; setSel(new Set()); setAsk(null); notify(r.ok ? `${r.sold} ${L('kart satıldı', 'cards sold')}: +${r.total.toLocaleString()} Altın` : r.err === 'min_keep' ? L(`En az ${K.MIN_KEEP} oyuncu kalmalı`, `Keep at least ${K.MIN_KEEP} players`) : L('Satılacak uygun kart yok', 'Nothing eligible to sell')); };
  return <Page title={L('Kart Deposu', 'Card Storage')} back>
    <div className="card"><b>{K.used(s)} / {S.CARD_STORE_MAX}</b> {L('kart', 'cards')} <div className="sm mut">{L('İlk 11, yedekler, kiralık ve "korunan" kartlar satılmaz. Hızlı satış piyasa değerinin %40\'ıdır; transfer penceresine bağlı değildir. En az 18 oyuncu kalır.', 'XI, bench, loaned and "kept" cards are never sold. Quick sale pays 40% of market value; no transfer window needed. At least 18 players stay.')}</div></div>
    <div className="row" style={{ gap: 6, overflowX: 'auto', paddingBottom: 6 }}>{(['all', 'legendary', 'elite', 'rare', 'gold', 'silver', 'bronze'] as const).map((r) => <button key={r} className={`btn sm ${f.rarity === r ? '' : 'sec'}`} style={{ minHeight: 44, whiteSpace: 'nowrap' }} onClick={() => setF({ ...f, rarity: r })}>{r === 'all' ? L('Tümü', 'All') : L(...RN[r])}</button>)}</div>
    <div className="row" style={{ gap: 6, overflowX: 'auto', paddingBottom: 6 }}>{POS.map((p) => <button key={p} className={`btn sm ${f.pos === p ? '' : 'sec'}`} style={{ minHeight: 44 }} onClick={() => setF({ ...f, pos: p })}>{p === 'all' ? L('Tüm mevki', 'All pos') : p}</button>)}</div>
    <div className="row" style={{ gap: 6 }}><input className="inp" style={{ flex: 1, minHeight: 44 }} placeholder={L('İsim ara', 'Search name')} value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} /><Select style={{ minHeight: 44 }} value={f.sort} onChange={(e) => setF({ ...f, sort: e.target.value as K.Filter['sort'] })}><option value="rarity">{L('Nadirlik', 'Rarity')}</option><option value="ovr">GEN</option><option value="value">{L('Değer', 'Value')}</option><option value="age">{L('Yaş', 'Age')}</option></Select></div>
    <div className="row" style={{ gap: 6, margin: '8px 0', flexWrap: 'wrap' }}><button className="btn sm sec" style={{ minHeight: 44 }} onClick={() => setSel(new Set(rows.map((p) => p.id)))}>{L('Filtredekilerin hepsini seç', 'Select all filtered')} ({rows.length})</button><button className="btn sm sec" style={{ minHeight: 44 }} onClick={() => setSel(new Set())}>{L('Seçimi temizle', 'Clear')}</button>
      <button className="btn sm" style={{ minHeight: 44 }} disabled={!sel.size} onClick={() => setAsk([...sel])}>{L('Seçilenleri sat', 'Sell selected')} ({sel.size}) +{total([...sel]).toLocaleString()} Altın</button></div>
    {rows.length === 0 && <div className="card center mut">{L('Bu filtrede satılabilir kart yok.', 'No sellable cards for this filter.')}</div>}
    {rows.slice(0, 200).map((p) => <div className="card row" key={p.id} style={{ gap: 8, alignItems: 'center' }}><input type="checkbox" style={{ width: 28, height: 28 }} checked={sel.has(p.id)} onChange={() => toggle(p.id)} /><div className="sp"><b>{p.name}</b> <span className="sm mut">{p.position} • GEN {p.ovr} • {L(...RN[S.rarityOf(p.ovr)])} • {p.age}</span><div className="sm">{K.quickPrice(p).toLocaleString()} Altın</div></div><button className="btn sm sec" style={{ minHeight: 44 }} onClick={() => mut((x: G.Save) => K.keep(x, p.id, true))}>{L('Koru', 'Keep')}</button><button className="btn sm" style={{ minHeight: 44 }} onClick={() => setAsk([p.id])}>{L('Sat', 'Sell')}</button></div>)}
    {rows.length > 200 && <div className="card sm mut">{L(`İlk 200 gösteriliyor (${rows.length}). Filtreyi daralt.`, `Showing first 200 of ${rows.length}. Narrow the filter.`)}</div>}
    {ask && <div className="card" style={{ position: 'sticky', bottom: 70, borderColor: '#f59e0b' }}><b>{L('Satışı onayla', 'Confirm sale')}</b><div className="sm">{ask.length} {L('kart', 'cards')} → +{total(ask).toLocaleString()} Altın</div><div className="row" style={{ gap: 6, marginTop: 6 }}><button className="btn" style={{ minHeight: 48 }} onClick={() => doSell(ask)}>{L('Evet, sat', 'Yes, sell')}</button><button className="btn sec" style={{ minHeight: 48 }} onClick={() => setAsk(null)}>{L('Vazgeç', 'Cancel')}</button></div></div>}
  </Page>;
}
