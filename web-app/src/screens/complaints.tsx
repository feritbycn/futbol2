// V4.0.9 Aşama 55 — Ayarlar > Şikayetlerim. Yalnız kullanıcının KENDİ şikayetleri; sunucudaki gerçek kayıttan.
import { useEffect, useState } from 'react';
import { api } from '../game/online';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import { Page } from './main';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const FILTERS = [['all', 'Tümü', 'All'], ['pending', 'Bekleyen', 'Pending'], ['reviewing', 'İncelenen', 'Reviewing'], ['done', 'Sonuçlanan', 'Resolved']] as const;
const COL: Record<string, string> = { pending: '#EAC34E', reviewing: '#58a6ff', done: '#46d17a' };
const fd = (t: number) => new Date(t).toLocaleString(getLang() === 'tr' ? 'tr-TR' : undefined, { dateStyle: 'short', timeStyle: 'short' });
interface Rep { id: number; ticket: string; kind: string; categoryTr: string; against: string; reason: string; state: string; stateTr: string; group: 'pending' | 'reviewing' | 'done'; at: number; updatedAt: number; userMsg?: string }

export function ComplaintsScreen() {
  const [list, setList] = useState<Rep[] | null>(null); const [err, setErr] = useState(''); const [f, setF] = useState<string>('all'); const [open, setOpen] = useState<Rep | null>(null); const go = useStore((s) => s.go);
  const load = async () => { setErr(''); try { const r = await api<any>('GET', '/api/complaints/mine'); if (r.ok) setList(r.data.reports || []); else setErr(r.status === 401 ? L('Şikayetlerini görmek için çevrimiçi hesapla giriş yapmalısın.', 'Sign in to see your reports.') : L('Şikayetler yüklenemedi.', 'Could not load reports.')); } catch { setErr(L('Sunucuya bağlanılamadı.', 'Cannot reach server.')); } };
  useEffect(() => { void load(); }, []);
  const view = (list || []).filter((x) => f === 'all' || x.group === f);
  const show = async (r: Rep) => { setOpen(r); if (r.group === 'done') void api('POST', '/api/complaints/seen', { id: r.id }); };
  return <Page title={L('Şikayetlerim', 'My Reports')} back>
    <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>{FILTERS.map(([k, a, b]) => <button key={k} className={`btn sm ${f === k ? '' : 'sec'}`} style={{ minHeight: 40 }} onClick={() => setF(k)}>{L(a, b)}</button>)}</div>
    {err && <div className="card"><p className="sm" style={{ color: '#ff8b84' }}>{err}</p><button className="btn sm" onClick={() => void load()}>{L('Tekrar dene', 'Retry')}</button></div>}
    {!err && list === null && <p className="mut">…</p>}
    {!err && list && !view.length && <div className="card"><p className="mut">{L('Henüz şikayetin yok.', 'No reports yet.')}</p></div>}
    {view.map((r) => <div className="card" key={r.id} style={{ minWidth: 0 }}>
      <div className="row" style={{ justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}><b>{r.ticket}</b><span className="sm" style={{ color: COL[r.group], fontWeight: 700 }}>{r.stateTr}</span></div>
      <div className="sm" style={{ overflowWrap: 'anywhere' }}>{r.categoryTr} • {r.kind === 'clan' ? L('Klan', 'Clan') : L('Oyuncu', 'Player')}: <b>{r.against}</b></div>
      <div className="sm mut" style={{ overflowWrap: 'anywhere' }}>{r.reason}</div>
      <div className="sm mut">{L('Tarih', 'Date')}: {fd(r.at)} • {L('Son güncelleme', 'Updated')}: {fd(r.updatedAt)}</div>
      <button className="btn sec sm" style={{ minHeight: 40, marginTop: 6 }} onClick={() => void show(r)}>{L('Detayları Görüntüle', 'View details')}</button></div>)}
    {open && <div className="modal" role="dialog" aria-modal="true" onClick={() => setOpen(null)} style={{ alignItems: 'center', justifyContent: 'center', padding: 12 }}><div className="sheet" onClick={(e) => e.stopPropagation()} style={{ width: 'min(440px,100%)', maxHeight: '92dvh', overflowY: 'auto', color: '#F1F5FF', borderRadius: 18 }}>
      <b style={{ fontSize: 17 }}>{open.ticket}</b><p className="sm" style={{ color: COL[open.group], fontWeight: 700 }}>{open.stateTr}</p>
      <p className="sm" style={{ overflowWrap: 'anywhere' }}>{open.categoryTr} • {open.against}<br />{open.reason}</p>
      {open.userMsg ? <div className="card"><b className="sm gold">{L('SONUÇ', 'RESULT')}</b><p className="sm">{open.userMsg}</p></div> : <p className="sm mut">{L('İnceleme sürüyor; sonuç burada ve bildirim olarak görünecek.', 'Under review; the result will appear here.')}</p>}
      <button className="btn" style={{ minHeight: 44, width: '100%' }} onClick={() => { setOpen(null); void load(); }}>{L('Tamam', 'OK')}</button></div></div>}
    <button className="btn sec sm" onClick={() => go('settings')}>{L('Ayarlara dön', 'Back to settings')}</button>
  </Page>;
}
