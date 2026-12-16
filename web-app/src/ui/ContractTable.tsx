import React from 'react';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import * as G from '../game/state';
import * as K from '../game/contracts';
import * as B from '../game/bulkRenew';
import { SC } from '../game/seasonCfg';
import * as F from '../game/contractFlow';
import { PlayerCard } from './card';
import { Modal } from './common';
import { Select } from './Select';
const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const nf = (n: number) => Math.round(n).toLocaleString(getLang() === 'tr' ? 'tr-TR' : 'en-GB');
const STC: Record<F.CSt, string> = { pending: '#f59e0b', sent: '#38bdf8', counter: '#f59e0b', accepted: '#22c55e', refused: '#ef4444', leaving: '#9ca3af', renewed: '#22c55e' };
const OUT: Record<B.Outcome, [string, string, string]> = { renewed: ['Yenilendi', 'Renewed', 'var(--green)'], counter: ['Karşı teklif: talep arttı', 'Counter-offer: demand rose', '#f59e0b'], noMoney: ['Yetersiz bakiye', 'Insufficient funds', 'var(--red)'], notEligible: ['Yenilenmesi gerekmiyor', 'No renewal needed', '#9ca3af'], refused: ['Reddetti', 'Refused', 'var(--red)'] };
/** Kompakt sözleşme listesi + toplu yenileme. Dokunma hedefleri ≥44 px; seçim kutusu, detay oku (Sözleşme merkezi). */
export function ContractTable() {
  const s = useStore((x) => x.save as G.Save), mut = useStore((x) => x.mutate);
  const [flt, setFlt] = React.useState<'all' | 'ending' | 'renewed' | 'pending' | 'refused' | 'leaving'>('all'); const [sort, setSort] = React.useState<'ovr' | 'wage' | 'pct' | 'age' | 'pos'>('ovr'); const [det, setDet] = React.useState<string | null>(null);
  const elig = B.eligible(s); const cs = F.cstat(s); const extra = s.players.filter((p) => !elig.includes(p) && cs[p.id]?.season === s.season && (cs[p.id].st === 'accepted' || cs[p.id].st === 'renewed' || cs[p.id].st === 'leaving') && F.stateOf(s, p.id) !== 'pending');
  const stOf = (id: string) => F.stateOf(s, id);
  const POSO = ['GK', 'CB', 'LB', 'RB', 'LWB', 'RWB', 'CDM', 'CM', 'CAM', 'LM', 'RM', 'LW', 'RW', 'CF', 'ST'];
  const all = [...elig, ...extra];
  const match = (p: G.Save['players'][number]) => { const st = stOf(p.id); const d = K.daysLeft(s, p); return flt === 'all' ? true : flt === 'ending' ? p.contract.seasonsLeft <= 1 && d <= 10 : flt === 'renewed' ? st === 'renewed' : flt === 'pending' ? st === 'pending' || st === 'sent' || st === 'counter' : flt === 'refused' ? st === 'refused' : st === 'leaving'; };
  const key = (p: G.Save['players'][number]) => { const q = B.quote(s, p.id); return sort === 'ovr' ? -p.ovr : sort === 'wage' ? -(q?.req || 0) : sort === 'pct' ? -(q?.pct || 0) : sort === 'age' ? p.age : POSO.indexOf(p.position); };
  const list = all.filter(match).sort((a, b) => key(a) - key(b) || (a.id < b.id ? -1 : 1));
  const canSel = (id: string) => elig.some((p) => p.id === id) && !['renewed', 'leaving'].includes(stOf(id));
  const [sel, setSel] = React.useState<Set<string>>(new Set()); const [conf, setConf] = React.useState(false); const [res, setRes] = React.useState<B.BulkResult[] | null>(null); const batch = React.useRef<string>('');
  const ids = list.filter((p) => canSel(p.id)).map((p) => p.id); const chosen = ids.filter((i) => sel.has(i)); const pv = B.preview(s, chosen);
  const toggle = (id: string) => setSel((o) => { const n = new Set(o); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const run = () => { if (!batch.current) batch.current = `b${s.season}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`; const r = mut((x: G.Save) => B.applyBulk(x, chosen, batch.current)) as { ran: boolean; results: B.BulkResult[] }; setConf(false); if (r.ran) { mut((x: G.Save) => { for (const q of r.results) { if (q.outcome === 'renewed') F.setState(x, q.id, 'accepted', { salary: q.salary }); else if (q.outcome === 'counter') F.setState(x, q.id, 'counter', { salary: q.salary }); else if (q.outcome === 'refused' || q.outcome === 'noMoney') F.setState(x, q.id, 'refused'); } }); setRes(r.results); setSel(new Set()); batch.current = ''; } };
  if (!all.length && !res) return <div className="card sm mut">{L('Yenilenmesi gereken sözleşme yok.', 'No contracts need renewal.')}</div>;
  return <div className="ctbl">
    <div className="ctbl-bar"><button className="btn sec sm" onClick={() => setSel(chosen.length === ids.length ? new Set() : new Set(ids))}>{chosen.length === ids.length && ids.length ? L('Seçimi kaldır', 'Clear selection') : L('Tümünü seç', 'Select all')}</button><span className="sm">{L(`${chosen.length}/${ids.length} seçili`, `${chosen.length}/${ids.length} selected`)}</span></div>
    <div className="ctbl-flt">{(['all', 'ending', 'renewed', 'pending', 'refused', 'leaving'] as const).map((k) => <button key={k} className={`chip${flt === k ? ' on' : ''}`} onClick={() => setFlt(k)}>{L(({ all: 'Tümü', ending: 'Bitenler', renewed: 'Yenilenen', pending: 'Bekleyen', refused: 'Ret', leaving: 'Ayrılacak' } as any)[k], ({ all: 'All', ending: 'Ending', renewed: 'Renewed', pending: 'Pending', refused: 'Refused', leaving: 'Leaving' } as any)[k])}</button>)}<Select value={sort} onChange={(e) => setSort(e.target.value as any)} aria-label={L('Sırala', 'Sort')} style={{ minHeight: 36 }}>{(['ovr', 'wage', 'pct', 'age', 'pos'] as const).map((k) => <option key={k} value={k}>{L(({ ovr: 'GEN', wage: 'Maaş', pct: 'Zam', age: 'Yaş', pos: 'Mevki' } as any)[k], ({ ovr: 'OVR', wage: 'Wage', pct: 'Raise', age: 'Age', pos: 'Position' } as any)[k])}</option>)}</Select></div>
    {list.length === 0 && <div className="card sm mut">{L('Bu filtrede oyuncu yok.', 'No players in this filter.')}</div>}
    <div className="ctbl-list">{list.map((p) => { const q = B.quote(s, p.id)!; const st = F.stateOf(s, p.id); const on = sel.has(p.id); const dis = !canSel(p.id);
      return <div key={p.id} className={`ctbl-row${on ? ' on' : ''}`}>
        <label className="ctbl-chk"><input type="checkbox" checked={on} disabled={dis} onChange={() => toggle(p.id)} aria-label={p.name} /></label>
        <PlayerCard p={p} small width={34} hideStatus />
        <div className="ctbl-n"><b>{p.name}</b><small>{p.age} • {p.position} • {L('GEN', 'OVR')} {p.ovr}</small></div>
        <div className="ctbl-w"><small>{L('Mevcut', 'Current')}</small><b>{nf(q.cur)} Altın/{L('hf.', 'wk')}</b></div>
        <div className="ctbl-w"><small>{L('Talep', 'Request')}</small><b>{nf(q.req)} Altın/{L('hf.', 'wk')}</b></div>
        <div className="ctbl-p" style={{ color: q.pct > 0 ? 'var(--red)' : q.pct < 0 ? 'var(--green)' : undefined }}>{q.pct > 0 ? '+' : ''}%{q.pct}</div>
        <div className="ctbl-w"><small>{L('Süre', 'Term')}</small><b>{q.seasons} {L('sezon', 'seasons')}</b></div>
        <span className="ctbl-st" style={{ borderColor: STC[st], color: STC[st] }}>{L(F.STATE_TXT[st][0], F.STATE_TXT[st][1])}</span>
        <button className="ctbl-go" aria-label={L('Detay', 'Details')} onClick={() => setDet(p.id)}>›</button>
      </div>; })}</div>
    <div className="ctbl-sum card sm"><span>{L('Mevcut toplam', 'Current total')}: <b>{nf(pv.curTotal)}</b></span><span>{L('Yeni toplam', 'New total')}: <b>{nf(pv.newTotal)}</b> $/{L('hf.', 'wk')}</span><span>{L('Fark', 'Diff')}: <b style={{ color: pv.diff > 0 ? 'var(--red)' : 'var(--green)' }}>{pv.diff > 0 ? '+' : ''}{nf(pv.diff)}</b></span><span>{L('İmza parası', 'Signing fee')}: <b>{nf(pv.signTotal)} Altın</b></span><span>{L('Süre', 'Term')}: <b>{SC.bulkSeasons} {L('sezon', 'seasons')}</b></span><span>{L('Tahmini yıllık yük farkı', 'Est. yearly cost change')}: <b>{nf(pv.yearly)} Altın</b></span></div>
    <button className="btn full" disabled={!chosen.length} onClick={() => setConf(true)}>{L('Seçilen Sözleşmeleri Yenile', 'Renew selected contracts')}</button>
    {det && <ContractDetail id={det} onClose={() => setDet(null)} />}
    {conf && <Modal onClose={() => setConf(false)}><b>{L('Toplu yenileme onayı', 'Confirm bulk renewal')}</b>
      <div className="sm" style={{ margin: '6px 0' }}>{L(`${pv.n} oyuncu, ${SC.bulkSeasons} sezon. Haftalık toplam ${nf(pv.curTotal)} → ${nf(pv.newTotal)} Altın (${pv.diff > 0 ? '+' : ''}${nf(pv.diff)}). Şimdi tahsil edilecek imza parası: ${nf(pv.signTotal)} Altın. Gelecek haftaların maaşı peşin alınmaz.`, `${pv.n} players, ${SC.bulkSeasons} seasons. Weekly total ${nf(pv.curTotal)} → ${nf(pv.newTotal)} (${pv.diff > 0 ? '+' : ''}${nf(pv.diff)}). Signing fee charged now: ${nf(pv.signTotal)}. Future wages are not prepaid.`)}</div>
      {!pv.afford && <div className="sm" style={{ color: 'var(--red)' }}>{L('Bakiye tümüne yetmiyor: yetmeyen oyuncular yenilenmez, tek tek sonuç gösterilir.', 'Balance does not cover all: players that do not fit are skipped; results shown per player.')}</div>}
      <div className="row2" style={{ gap: 6, marginTop: 8 }}><button className="btn sec" style={{ minHeight: 44 }} onClick={() => setConf(false)}>{L('Vazgeç', 'Cancel')}</button><button className="btn" style={{ minHeight: 44 }} onClick={run}>{L('Onayla ve Yenile', 'Confirm & renew')}</button></div></Modal>}
    {res && <Modal onClose={() => setRes(null)}><b>{L('Yenileme sonucu', 'Renewal result')}</b>
      <div className="sm" style={{ margin: '6px 0' }}>{res.filter((r) => r.outcome === 'renewed').length}/{res.length} {L('oyuncu yenilendi', 'players renewed')}</div>
      {res.map((r) => <div key={r.id} className="row2 sm" style={{ margin: '3px 0' }}><span>{r.name}</span><b style={{ color: OUT[r.outcome][2] }}>{L(OUT[r.outcome][0], OUT[r.outcome][1])}{r.salary && r.outcome === 'counter' ? ` (${nf(r.salary)} Altın/${L('hf.', 'wk')})` : ''}</b></div>)}
      <button className="btn full" style={{ minHeight: 44, marginTop: 8 }} onClick={() => setRes(null)}>{L('Kapat', 'Close')}</button></Modal>}
  </div>;
}

/** Tekli sözleşme detayı: kart, yaş/GEN/potansiyel/performans/moral, maaşlar, 1/2/3 (4) sezon teklifi, kabul/ret/karşı teklif, yenilemeyeceğim. */
export function ContractDetail({ id, onClose }: { id: string; onClose: () => void }) {
  const s = useStore((x) => x.save as G.Save), mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify);
  const p = s.players.find((x) => x.id === id); const [yrs, setYrs] = React.useState(2); const [sal, setSal] = React.useState(() => (p ? K.demand(s, p, 2) : 0)); const [msg, setMsg] = React.useState('');
  if (!p) return null; const st = F.stateOf(s, id); const elig = p.contract.seasonsLeft <= 1; const avg = p.stats && p.stats.apps ? (p.stats.ratingSum / p.stats.apps).toFixed(2) : '—'; const need = K.demand(s, p, yrs);
  const pick = (y: number) => { setYrs(y); setSal(K.demand(s, p, y)); setMsg(''); };
  const send = () => { const r = mut((x: G.Save) => F.offerOne(x, id, sal, yrs)) as any; if (r.status === 'accepted') { notify(L('Sözleşme yenilendi', 'Contract renewed')); onClose(); } else if (r.status === 'counter') { setSal(r.salary); setMsg(L(`Karşı teklif: ${nf(r.salary)} Altın/hf.`, `Counter-offer: ${nf(r.salary)}/wk`)); } else setMsg(r.err === 'transfer.noMoney' ? L('Yetersiz bakiye', 'Insufficient funds') : L('Reddetti', 'Refused')); };
  return <Modal onClose={onClose}>
    <div className="row" style={{ gap: 10, alignItems: 'center' }}><PlayerCard p={p} small width={64} hideStatus /><div><b>{p.name}</b><div className="sm mut">{p.age} • {p.position} • {L('GEN', 'OVR')} {p.ovr} • {L('Potansiyel', 'Pot.')} {p.potential}</div><div className="sm">{L('Durum', 'Status')}: <b>{L(F.STATE_TXT[st][0], F.STATE_TXT[st][1])}</b></div></div></div>
    <div className="sm" style={{ margin: '6px 0' }}>{L('Ort. reyting', 'Avg rating')} {avg} • {L('Moral', 'Morale')} {Math.round(p.morale)} • {L('Mevcut maaş', 'Current wage')} {nf(p.contract.salary)} Altın/{L('hf.', 'wk')} • {L('Kalan', 'Left')} {K.daysLeft(s, p)} {L('gün', 'days')}</div>
    {elig ? <>
      <div className="row2" style={{ gap: 6 }}>{[1, 2, 3].map((y) => <button key={y} className={`btn sm ${yrs === y ? '' : 'sec'}`} style={{ minHeight: 44 }} onClick={() => pick(y)}>{y} {L('sezon', 'season')}<br /><small>{nf(K.demand(s, p, y))} Altın/{L('hf.', 'wk')}</small></button>)}</div>
      <div className="sm" style={{ margin: '6px 0' }}>{L('Talep', 'Request')}: <b>{nf(need)}</b> • {L('İmza parası', 'Signing fee')}: <b>{nf(Math.round(sal * 2))} Altın</b> (+%{p.contract.salary ? Math.round((need / p.contract.salary - 1) * 100) : 0})</div>
      <input className="inp" type="number" style={{ minHeight: 44, width: '100%' }} value={sal} onChange={(e) => setSal(Number(e.target.value))} aria-label={L('Haftalık maaş teklifi', 'Weekly wage offer')} />
      <button className="btn full" style={{ minHeight: 44, marginTop: 6 }} disabled={st === 'renewed'} onClick={send}>{L('Sözleşme Teklif Et', 'Offer contract')}</button>
      {msg && <div className="sm gold" style={{ marginTop: 6 }}>{msg}</div>}
      <button className="btn sec full" style={{ minHeight: 44, marginTop: 6 }} onClick={() => { mut((x: G.Save) => { F.setLeaving(x, id, st !== 'leaving'); }); }}>{st === 'leaving' ? L('Kararı geri al', 'Undo decision') : L('Yenilemeyeceğim', 'Do not renew')}</button></> : <div className="sm mut">{L('Sözleşmesi sürüyor; yenileme gerekmiyor.', 'Contract is running; no renewal needed.')}</div>}
    <button className="btn sec full" style={{ minHeight: 44, marginTop: 6 }} onClick={onClose}>{L('Kapat', 'Close')}</button>
  </Modal>;
}
