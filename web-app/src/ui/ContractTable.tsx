import React from 'react';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import * as G from '../game/state';
import * as K from '../game/contracts';
import * as B from '../game/bulkRenew';
import { PlayerCard } from './card';
import { Modal } from './common';
const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const nf = (n: number) => Math.round(n).toLocaleString(getLang() === 'tr' ? 'tr-TR' : 'en-GB');
const ST: Record<K.CStatus, [string, string, string]> = { ok: ['Sağlam', 'OK', '#22c55e'], warn: ['Bekliyor', 'Pending', '#f59e0b'], urgent: ['Acil', 'Urgent', '#ef4444'], expired: ['Bitti', 'Expired', '#9ca3af'] };
const OUT: Record<B.Outcome, [string, string, string]> = { renewed: ['Yenilendi', 'Renewed', 'var(--green)'], counter: ['Karşı teklif: talep arttı', 'Counter-offer: demand rose', '#f59e0b'], noMoney: ['Yetersiz bakiye', 'Insufficient funds', 'var(--red)'], notEligible: ['Yenilenmesi gerekmiyor', 'No renewal needed', '#9ca3af'], refused: ['Reddetti', 'Refused', 'var(--red)'] };
/** Kompakt sözleşme listesi + toplu yenileme. Dokunma hedefleri ≥44 px; seçim kutusu, detay oku (Sözleşme merkezi). */
export function ContractTable() {
  const s = useStore((x) => x.save as G.Save), mut = useStore((x) => x.mutate), go = useStore((x) => x.go);
  const list = B.eligible(s); const [sel, setSel] = React.useState<Set<string>>(new Set()); const [conf, setConf] = React.useState(false); const [res, setRes] = React.useState<B.BulkResult[] | null>(null); const batch = React.useRef<string>('');
  const ids = list.map((p) => p.id); const chosen = ids.filter((i) => sel.has(i)); const pv = B.preview(s, chosen);
  const toggle = (id: string) => setSel((o) => { const n = new Set(o); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const run = () => { if (!batch.current) batch.current = `b${s.season}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`; const r = mut((x: G.Save) => B.applyBulk(x, chosen, batch.current)) as { ran: boolean; results: B.BulkResult[] }; setConf(false); if (r.ran) { setRes(r.results); setSel(new Set()); batch.current = ''; } };
  if (!list.length && !res) return <div className="card sm mut">{L('Yenilenmesi gereken sözleşme yok.', 'No contracts need renewal.')}</div>;
  return <div className="ctbl">
    <div className="ctbl-bar"><button className="btn sec sm" onClick={() => setSel(chosen.length === ids.length ? new Set() : new Set(ids))}>{chosen.length === ids.length && ids.length ? L('Seçimi kaldır', 'Clear selection') : L('Tümünü seç', 'Select all')}</button><span className="sm">{L(`${chosen.length}/${ids.length} seçili`, `${chosen.length}/${ids.length} selected`)}</span></div>
    <div className="ctbl-list">{list.map((p) => { const q = B.quote(s, p.id)!; const st = K.statusOf(s, p); const on = sel.has(p.id);
      return <div key={p.id} className={`ctbl-row${on ? ' on' : ''}`}>
        <label className="ctbl-chk"><input type="checkbox" checked={on} onChange={() => toggle(p.id)} aria-label={p.name} /></label>
        <PlayerCard p={p} small width={34} hideStatus />
        <div className="ctbl-n"><b>{p.name}</b><small>{p.age} • {p.position} • {L('GEN', 'OVR')} {p.ovr}</small></div>
        <div className="ctbl-w"><small>{L('Mevcut', 'Current')}</small><b>{nf(q.cur)} TL/{L('hf.', 'wk')}</b></div>
        <div className="ctbl-w"><small>{L('Talep', 'Request')}</small><b>{nf(q.req)} TL/{L('hf.', 'wk')}</b></div>
        <div className="ctbl-p" style={{ color: q.pct > 0 ? 'var(--red)' : q.pct < 0 ? 'var(--green)' : undefined }}>{q.pct > 0 ? '+' : ''}%{q.pct}</div>
        <div className="ctbl-w"><small>{L('Süre', 'Term')}</small><b>{q.seasons} {L('sezon', 'seasons')}</b></div>
        <span className="ctbl-st" style={{ borderColor: ST[st][2], color: ST[st][2] }}>{L(ST[st][0], ST[st][1])}</span>
        <button className="ctbl-go" aria-label={L('Detay', 'Details')} onClick={() => go('contracts')}>›</button>
      </div>; })}</div>
    <div className="ctbl-sum card sm"><span>{L('Mevcut toplam', 'Current total')}: <b>{nf(pv.curTotal)}</b></span><span>{L('Yeni toplam', 'New total')}: <b>{nf(pv.newTotal)}</b> TL/{L('hf.', 'wk')}</span><span>{L('Fark', 'Diff')}: <b style={{ color: pv.diff > 0 ? 'var(--red)' : 'var(--green)' }}>{pv.diff > 0 ? '+' : ''}{nf(pv.diff)}</b></span><span>{L('İmza parası', 'Signing fee')}: <b>{nf(pv.signTotal)} TL</b></span><span>{L('Süre', 'Term')}: <b>{B.BULK_SEASONS} {L('sezon', 'seasons')}</b></span><span>{L('Tahmini yıllık yük farkı', 'Est. yearly cost change')}: <b>{nf(pv.yearly)} TL</b></span></div>
    <button className="btn full" disabled={!chosen.length} onClick={() => setConf(true)}>{L('Seçilen Sözleşmeleri Yenile', 'Renew selected contracts')}</button>
    {conf && <Modal onClose={() => setConf(false)}><b>{L('Toplu yenileme onayı', 'Confirm bulk renewal')}</b>
      <div className="sm" style={{ margin: '6px 0' }}>{L(`${pv.n} oyuncu, ${B.BULK_SEASONS} sezon. Haftalık toplam ${nf(pv.curTotal)} → ${nf(pv.newTotal)} TL (${pv.diff > 0 ? '+' : ''}${nf(pv.diff)}). Şimdi tahsil edilecek imza parası: ${nf(pv.signTotal)} TL. Gelecek haftaların maaşı peşin alınmaz.`, `${pv.n} players, ${B.BULK_SEASONS} seasons. Weekly total ${nf(pv.curTotal)} → ${nf(pv.newTotal)} (${pv.diff > 0 ? '+' : ''}${nf(pv.diff)}). Signing fee charged now: ${nf(pv.signTotal)}. Future wages are not prepaid.`)}</div>
      {!pv.afford && <div className="sm" style={{ color: 'var(--red)' }}>{L('Bakiye tümüne yetmiyor: yetmeyen oyuncular yenilenmez, tek tek sonuç gösterilir.', 'Balance does not cover all: players that do not fit are skipped; results shown per player.')}</div>}
      <div className="row2" style={{ gap: 6, marginTop: 8 }}><button className="btn sec" style={{ minHeight: 44 }} onClick={() => setConf(false)}>{L('Vazgeç', 'Cancel')}</button><button className="btn" style={{ minHeight: 44 }} onClick={run}>{L('Onayla ve Yenile', 'Confirm & renew')}</button></div></Modal>}
    {res && <Modal onClose={() => setRes(null)}><b>{L('Yenileme sonucu', 'Renewal result')}</b>
      <div className="sm" style={{ margin: '6px 0' }}>{res.filter((r) => r.outcome === 'renewed').length}/{res.length} {L('oyuncu yenilendi', 'players renewed')}</div>
      {res.map((r) => <div key={r.id} className="row2 sm" style={{ margin: '3px 0' }}><span>{r.name}</span><b style={{ color: OUT[r.outcome][2] }}>{L(OUT[r.outcome][0], OUT[r.outcome][1])}{r.salary && r.outcome === 'counter' ? ` (${nf(r.salary)} TL/${L('hf.', 'wk')})` : ''}</b></div>)}
      <button className="btn full" style={{ minHeight: 44, marginTop: 8 }} onClick={() => setRes(null)}>{L('Kapat', 'Close')}</button></Modal>}
  </div>;
}
