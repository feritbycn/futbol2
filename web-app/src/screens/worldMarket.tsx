// 33/64 kalıcı dünya pazarı ekranı: futbolcu ara (10.000 kalıcı kimlik), kulüp kadroları, serbest oyuncular, pazarlık/teklif, takas, oyuncu geçmişi.
import React, { useMemo, useState } from 'react';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import { Page } from './main';
import * as G from '../game/state';
import * as WM from '../game/worldmkt';
import * as TW from '../game/transferWindow';
import { Modal } from '../ui/common';
import { PlayerCard } from '../ui/card';
import { CoachBrowse } from './coachHub';
import { Flag } from '../ui/common';
import { Select } from '../ui/Select';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const fmt = (n: number) => n.toLocaleString('tr-TR');
/** Oyuncu zaten benim kulübümdeyse: satın alınmışsa "Satın alındı", yoksa "Kadronda" (satın alma ya da teklif gösterilmez). */
const ownTag = (s: G.Save, id: string) => ((s.purchases as any)?.[id] ? L('Satın alındı', 'Purchased') : L('Kadronda', 'In squad'));
const KIND_TR: Record<string, [string, string]> = { buy: ['Satın alındı', 'Purchased'], free: ['Serbest imza', 'Free signing'], release: ['Serbest bırakıldı', 'Released'], sell: ['Satıldı', 'Sold'], swap: ['Takas', 'Swap'], bot: ['Bot transferi', 'Bot move'], loan: ['Kiralık', 'Loan'] };
export function WorldMarket() {
  const s = useStore((x) => x.save as G.Save), mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify); const [tab, setTab] = useState<'search' | 'clubs' | 'free' | 'coach'>('search'); const [q, setQ] = useState(''); const [pos, setPos] = useState(''); const [minOvr, setMinOvr] = useState(0);
  const [club, setClub] = useState(''); const [sel, setSel] = useState<string | null>(null); const [bid, setBid] = useState(0); const [msg, setMsg] = useState(''); const [swapWith, setSwapWith] = useState('');
  const clubs = useMemo(() => G.world().clubs.filter((c) => c.gender === s.club.gender && c.leagueId === s.leagueId), [s.leagueId, s.club.gender]);
  const rows = useMemo(() => WM.search(s, { q, pos: pos || undefined, minOvr: minOvr || undefined, club: tab === 'clubs' ? club || clubs[0]?.id : undefined, free: tab === 'free', limit: 40 }), [s, q, pos, minOvr, tab, club]);
  const p = sel ? WM.playerOf(s, sel) : null; const own = sel ? WM.ownerOf(s, sel) : undefined; const hist = sel ? WM.historyOf(s, sel) : [];
  const value = p ? Math.round(p.marketValue) : 0;
  const doNeg = () => { const r = WM.negotiate(s, sel!, bid); if (r.status === 'accepted') { const x = mut((z) => WM.signFrom(z as G.Save, sel!, bid, own === null ? 'free' : 'buy')); setMsg(x.ok ? L('Anlaşma sağlandı!', 'Deal done!') : L(`Olmadı: ${x.err}`, `Failed: ${x.err}`)); if (x.ok) { const pl = p; setSel(null); if (pl) useStore.getState().celebrate({ kind: pl.ovr >= 90 ? 'legend' : 'buy', title: pl.ovr >= 90 ? 'fx.legend' : 'fx.buy', player: pl } as any); } } else if (r.status === 'counter') { mut((z) => { TW.registerCounter(z as G.Save, sel!, bid, r.price!); }); setMsg(L(`Karşı teklif: ${fmt(r.price!)} Altın`, `Counter offer: ${fmt(r.price!)}`)); } else setMsg(L('Müsait değil', 'Unavailable')); };
  const doSwap = () => { const x = mut((z) => WM.swap(z as G.Save, swapWith, sel!, 0)); setMsg(x.ok ? L('Takas tamam', 'Swap done') : L(`Reddedildi: ${x.err}`, `Refused: ${x.err}`)); if (x.ok) setSel(null); };
  return <Page title={L('Futbolcu ara', 'Find players')} back>
    <div className="row2" style={{ gap: 6, flexWrap: 'wrap' }}>{([['search', L('Ara', 'Search')], ['clubs', L('Kulüp kadroları', 'Club squads')], ['free', L('Serbest', 'Free agents')], ['coach', L('Teknik direktör', 'Coaches')]] as const).map(([k, l]) => <button key={k} className={`btn sm ${tab === k ? '' : 'sec'}`} style={{ minHeight: 44 }} onClick={() => setTab(k)}>{l}</button>)}</div>
    {tab === 'coach' && <CoachBrowse mode="market" />}
    {tab !== 'coach' && <>
    {tab === 'clubs' && <Select value={club || clubs[0]?.id} onChange={(e) => setClub(e.target.value)} style={{ width: '100%', minHeight: 44, margin: '6px 0' }}>{clubs.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select>}
    <div className="row2" style={{ gap: 6, margin: '6px 0' }}><input className="inp" style={{ flex: 1, minHeight: 44 }} placeholder={L('İsim veya ID', 'Name or ID')} value={q} onChange={(e) => setQ(e.target.value)} /><Select value={pos} onChange={(e) => setPos(e.target.value)} style={{ minHeight: 44 }}>{['', 'GK', 'DEF', 'MID', 'ATT'].map((g) => <option key={g} value={g}>{g || L('Hepsi', 'All')}</option>)}</Select><Select value={minOvr} onChange={(e) => setMinOvr(Number(e.target.value))} style={{ minHeight: 44 }}>{[0, 60, 70, 80].map((v) => <option key={v} value={v}>≥{v}</option>)}</Select></div>
    {rows.length === 0 && <div className="card sm mut">{L('Sonuç yok', 'No results')}</div>}
    <div className="wm-list">{rows.map(({ p: pl, club: c }) => <button key={pl.id} className="wm-row" onClick={() => { setSel(pl.id); setBid(Math.round(pl.marketValue)); setMsg(''); setSwapWith(''); }}>
      <PlayerCard p={pl} variant="medium" /><span className="wm-info"><b><Flag cc={pl.nationality} /> {pl.name}</b><small>{pl.position} · {pl.age} {L('yaş', 'y')} · {pl.ovr}/{pl.potential}</small><small className="mut">{WM.clubName(s, c)}</small>{c === G.MY_ID ? <span className="wm-own">✓ {ownTag(s, pl.id)}</span> : <span className="gold">{fmt(Math.round(pl.marketValue))} Altın</span>}</span></button>)}</div>
    </>}
    {p && <Modal onClose={() => setSel(null)}><div className="row2"><PlayerCard p={p} variant="medium" /><div className="sm" style={{ marginLeft: 8 }}><b>{p.name}</b>{own === G.MY_ID && <span className="wm-own" style={{ marginLeft: 6 }}>✓ {ownTag(s, p.id)}</span>}<br />ID: {p.id} • {p.position} • {p.age} • {p.ovr}/{p.potential}<br />{L('Kulüp', 'Club')}: {WM.clubName(s, own ?? null)}<br />{L('Sözleşme', 'Contract')}: {WM.contractOf(s, p.id)?.seasonsLeft} {L('sezon', 'seasons')} • ${fmt(WM.contractOf(s, p.id)?.salary || 0)}/{L('hf', 'wk')}<br />{L('Değer', 'Value')}: ${fmt(value)}</div></div>
      <div className="sm" style={{ margin: '6px 0' }}><b>{L('Geçmiş', 'History')}</b>{hist.length === 0 ? <div className="mut">{L('Kayıtlı transfer yok', 'No recorded moves')}</div> : hist.slice().reverse().map((h, i) => <div key={i}>{L('Sezon', 'Season')} {h.season} · {L('Hafta', 'Wk')} {h.round}: {WM.clubName(s, h.from)} → {WM.clubName(s, h.to)} • {(KIND_TR[h.kind] || [h.kind, h.kind])[getLang() === 'tr' ? 0 : 1]}{h.fee ? ` • ${fmt(h.fee)} Altın` : ''}</div>)}</div>
      {own !== G.MY_ID && own !== undefined && <><div className="row2" style={{ gap: 6 }}><input className="inp" type="number" style={{ flex: 1, minHeight: 44 }} value={bid} onChange={(e) => setBid(Number(e.target.value))} /><button className="btn" style={{ minHeight: 44 }} onClick={doNeg}>{own === null ? L('Serbest imza teklifi', 'Free-agent offer') : L('Teklif et', 'Make offer')}</button></div>
        {own !== null && <div className="row2" style={{ gap: 6, marginTop: 6 }}><Select value={swapWith} onChange={(e) => setSwapWith(e.target.value)} style={{ flex: 1, minHeight: 44 }}><option value="">{L('Takas için oyuncum…', 'My player for swap…')}</option>{s.players.map((x) => <option key={x.id} value={x.id}>{x.name} ({x.ovr})</option>)}</Select><button className="btn sec" style={{ minHeight: 44 }} disabled={!swapWith} onClick={doSwap}>{L('Takas', 'Swap')}</button></div>}</>}
      {msg && <div className="sm gold" style={{ marginTop: 6 }}>{msg}</div>}<button className="btn sec full" style={{ minHeight: 44, marginTop: 8 }} onClick={() => setSel(null)}>{L('Kapat', 'Close')}</button></Modal>}
  </Page>;
}
