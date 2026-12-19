// V4.3.132: Merkezi işlem sonucu penceresi (kompakt, ortalı). Başarı=yeşil, bilgi=mavi, uyarı=turuncu, başarısızlık=kırmızı.
import { useEffect } from 'react';
import { useResult, type RSpec, type RTone } from '../game/resultMgr';
import { getLang } from '../i18n';
const T = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const COL: Record<RTone, string> = { success: '#3ddc84', info: '#4aa3ff', warning: '#ff9f43', error: '#ff5c5c', pending: '#f5c542' };
const sv = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.9, strokeLinecap: 'round', strokeLinejoin: 'round', viewBox: '0 0 24 24', width: 28, height: 28, 'aria-hidden': true } as const;
function Glyph({ k }: { k: NonNullable<RSpec['icon']> }) {
  switch (k) {
    case 'scales': return <svg {...sv}><path d="M12 3v17M7 20h10M5 6.5h14" /><path d="M5 6.5 2.5 13a3 3 0 0 0 5 0zM19 6.5 16.5 13a3 3 0 0 0 5 0z" /></svg>;
    case 'heal': return <svg {...sv}><rect x="3" y="7.5" width="18" height="12.5" rx="2.2" /><path d="M9 7.5V6a1.5 1.5 0 0 1 1.5-1.5h3A1.5 1.5 0 0 1 15 6v1.5M12 11v5M9.5 13.5h5" /></svg>;
    case 'shield': return <svg {...sv}><path d="M12 3 4.5 6v5.5c0 4.5 3 8 7.5 9.5 4.5-1.5 7.5-5 7.5-9.5V6z" /><path d="M12 8.5v4M12 15.5v.1" /></svg>;
    case 'gavel': return <svg {...sv}><path d="m14 5 5 5M9 10l5 5M3.5 20.5 12 12M12 4l3-1 6 6-1 3-8-8z" /></svg>;
    case 'bolt': return <svg {...sv}><path d="M13 2 4 14h7l-1 8 9-12h-7z" /></svg>;
    case 'coin': return <svg {...sv}><circle cx="12" cy="12" r="9" /><path d="M12 7v10M9.5 9.5h4a1.7 1.7 0 0 1 0 3.4h-3a1.7 1.7 0 0 0 0 3.4h4" /></svg>;
    case 'ad': return <svg {...sv}><rect x="3" y="5" width="18" height="14" rx="2.4" /><path d="m10 9.5 5 2.5-5 2.5z" /></svg>;
    case 'contract': return <svg {...sv}><path d="M6 3h9l4 4v14H6z" /><path d="M14 3v5h5M9 13h6M9 17h6" /></svg>;
    case 'check': return <svg {...sv}><circle cx="12" cy="12" r="9" /><path d="m7.8 12.4 3 3 5.6-6" /></svg>;
    case 'swap': return <svg {...sv}><path d="M4 8h14l-3-3M20 16H6l3 3" /></svg>;
    case 'cart': return <svg {...sv}><path d="M3 4h2.5l2 11h10l2-8H7" /><circle cx="9.5" cy="19" r="1.3" /><circle cx="17" cy="19" r="1.3" /></svg>;
    case 'refund': return <svg {...sv}><path d="M4 12a8 8 0 1 0 2.6-5.9L4 8.5M4 4v4.5h4.5" /><path d="M12 8v4l2.5 1.5" /></svg>;
    case 'cancel': return <svg {...sv}><circle cx="12" cy="12" r="9" /><path d="m8.5 8.5 7 7M15.5 8.5l-7 7" /></svg>;
    case 'offer': return <svg {...sv}><path d="M4 7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H11l-4 3.5V16H6a2 2 0 0 1-2-2z" /><path d="M9 10h6M9 13h3.5" /></svg>;
    case 'wallet': return <svg {...sv}><path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H18v3" /><rect x="3.5" y="8" width="17" height="11" rx="2.4" /><circle cx="16.5" cy="13.5" r="1.1" /></svg>;
    case 'tag': return <svg {...sv}><path d="M3.5 12.5V4.5h8l9 9-8 8z" /><circle cx="8" cy="9" r="1.3" /></svg>;
    default: return <svg {...sv}><circle cx="12" cy="12" r="9" /><path d="M12 11v5.5M12 7.6v.1" /></svg>;
  }
}
const Mark = ({ tone }: { tone: RTone }) => <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{tone === 'success' ? <path d="m5 12.5 4.5 4.5L19 7.5" /> : tone === 'error' ? <path d="m7 7 10 10M17 7 7 17" /> : tone === 'pending' ? <path d="M12 7v5l3 2M12 3.5a8.5 8.5 0 1 0 .01 0" /> : tone === 'warning' ? <path d="M12 7v6M12 17v.1" /> : <path d="M12 11v6M12 7.5v.1" />}</svg>;
const bx = (t?: 'bad' | 'good' | 'neu') => (t === 'bad' ? 'rd-bad' : t === 'good' ? 'rd-good' : 'rd-neu');
export function ResultDialog({ spec, onClose }: { spec: RSpec; onClose: () => void }) {
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onClose]);
  const c = COL[spec.tone];
  return <div className="rd-ov" role="dialog" aria-modal="true" onClick={onClose}>
    <div className={`rd rd-${spec.tone}`} style={{ ['--ac' as any]: c }} onClick={(e) => e.stopPropagation()}>
      <div className="rd-hd"><span className="rd-ic"><Glyph k={spec.icon || (spec.tone === 'success' ? 'check' : spec.tone === 'info' ? 'info' : 'shield')} /></span><b className="rd-tt">{spec.title}</b><button type="button" className="rd-x" aria-label={T('Kapat', 'Close')} onClick={onClose}>×</button></div>
      <div className="rd-body">
        {spec.card && <div className="rd-card">{spec.card}</div>}
        {spec.chips && <div className="rd-chips">{spec.chips.map((c, i) => <span key={i}>{c}</span>)}</div>}
        {spec.player && <div className="rd-nm" title={spec.player}><span>{spec.player}</span></div>}
        {spec.action && <div className="rd-act">{spec.action}</div>}
        {(spec.before || spec.after) && <div className="rd-cmp"><div className={`rd-box ${bx(spec.before?.tone)}`}><small>{spec.before?.label}</small><b>{spec.before?.value}</b></div><span className="rd-arr" aria-hidden>→</span><div className={`rd-box ${bx(spec.after?.tone)}`}><small>{spec.after?.label}</small><b>{spec.after?.value}</b></div></div>}
        {spec.status && <div className="rd-st" style={{ ['--sc' as any]: COL[spec.status.tone] }}><i><Mark tone={spec.status.tone} /></i>{spec.status.text}</div>}
        {spec.rows && <div className="rd-rows">{spec.rows.map((r, i) => <div key={i} className="rd-row"><span>{r.k}</span><b className={r.tone ? bx(r.tone) + 't' : ''}>{r.v}</b></div>)}</div>}
        {spec.reason && <div className="rd-rs">{spec.reason.title && <b>{spec.reason.title}</b>}<span>{spec.reason.text}</span></div>}
        {spec.list && <div className="rd-ls"><b>{spec.list.title}</b>{spec.list.items.map((it, i) => <div key={i} className="rd-li" style={{ ['--sc' as any]: COL[it.tone] }}><i><Mark tone={it.tone} /></i><span>{it.text}</span></div>)}</div>}
        {spec.factors && <div className="rd-fl">{spec.factors.map((f, i) => <div key={i} className="rd-fr"><span>{f.k}</span><b className={f.v > 0 ? 'rd-p' : f.v < 0 ? 'rd-n' : 'rd-z'}>{f.v > 0 ? '+' : f.v < 0 ? '−' : ''}{Math.abs(f.v)}</b></div>)}</div>}
        {spec.spent && <div className="rd-sp" style={{ ['--sc' as any]: COL[spec.spent.tone] }}><i><Mark tone={spec.spent.tone} /></i>{spec.spent.text}</div>}
        {spec.next && <div className="rd-nx"><b>{T('Sonraki adım', 'Next step')}</b><span>{spec.next}</span></div>}
      </div>
      <div className="rd-ft">{(spec.actions || []).map((a, i) => <button key={i} type="button" className="rd-ok rd-sec" onClick={() => { onClose(); a.run(); }}>{a.label}</button>)}<button type="button" className="rd-ok" onClick={onClose}>{T('Tamam', 'OK')}</button></div>
    </div></div>;
}
export function ResultHost() { const cur = useResult((s) => s.cur), close = useResult((s) => s.close); return cur ? <ResultDialog key={cur.id} spec={cur} onClose={close} /> : null; }
