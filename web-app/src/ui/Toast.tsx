// V4.3.127: Tek ortak toast görünümü (üst orta). Kategoriye göre ikon + vurgu rengi; alt geri sayım çubuğu gerçek kapanma süresiyle eşzamanlı.
import { useEffect } from 'react';
import { useToasts, ACCENT, type TCat } from '../game/toastMgr';
import { useStore } from '../game/store';
import { GIcon } from './GIcon';
import { useScoreAnchor } from './toastAnchor';

const S = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
export function ToastIcon({ cat, size = 22 }: { cat: TCat; size?: number }) {
  const p = { width: size, height: size, viewBox: '0 0 24 24', 'aria-hidden': true } as const;
  switch (cat) {
    case 'success': return <svg {...p} {...S}><circle cx="12" cy="12" r="9" /><path d="m8 12.5 2.8 2.8L16.5 9.5" /></svg>;
    case 'warning': return <svg {...p} {...S}><path d="M12 3.5 2.8 19.5h18.4z" /><path d="M12 10v4.5M12 17.2v.1" /></svg>;
    case 'error': return <svg {...p} {...S}><circle cx="12" cy="12" r="9" /><path d="m9 9 6 6M15 9l-6 6" /></svg>;
    case 'info': return <svg {...p} {...S}><circle cx="12" cy="12" r="9" /><path d="M12 11v5.5M12 7.6v.1" /></svg>;
    case 'tactic': return <svg {...p} {...S}><rect x="2.5" y="5" width="19" height="14" rx="2" /><path d="M12 5v14" /><circle cx="12" cy="12" r="2.6" /><path d="m6 9 3 2M18 15l-3-2" /></svg>;
    case 'medical': return <svg {...p} {...S}><rect x="3" y="7.5" width="18" height="12.5" rx="2.2" /><path d="M9 7.5V6a1.5 1.5 0 0 1 1.5-1.5h3A1.5 1.5 0 0 1 15 6v1.5M12 11v5M9.5 13.5h5" /></svg>;
    case 'reward': return <svg {...p} {...S}><rect x="3.5" y="9" width="17" height="11" rx="1.6" /><path d="M2.5 9h19v-2.6h-19zM12 6.4V20M12 6.4c-1.2-3-5-3-5-.8 0 1.4 2.4 1 5 .8zm0 0c1.2-3 5-3 5-.8 0 1.4-2.4 1-5 .8z" /></svg>;
    case 'transfer': return <svg {...p} {...S}><path d="M4 8h14m0 0-3.5-3.5M18 8l-3.5 3.5M20 16H6m0 0 3.5-3.5M6 16l3.5 3.5" /></svg>;
    case 'training': return <svg {...p} {...S}><path d="M3 9.5v5M6 7v10M18 7v10M21 9.5v5M6 12h12" /></svg>;
    case 'discipline': return <svg {...p} {...S}><rect x="6.5" y="3.5" width="11" height="17" rx="2" transform="rotate(8 12 12)" /></svg>;
    case 'diamond': return <svg {...p} {...S}><path d="M6.5 4h11l4 5.5L12 20.5 2.5 9.5zM2.5 9.5h19M9.5 4 8 9.5l4 11 4-11L14.5 4" /></svg>;
    case 'cup': return <svg {...p} {...S}><path d="M7 4h10v5a5 5 0 0 1-10 0zM7 6H4v1.5A3.5 3.5 0 0 0 7.5 11M17 6h3v1.5a3.5 3.5 0 0 1-3.5 3.5M12 14v3.5M8.5 20.5h7M9.5 20.5l.7-3h3.6l.7 3" /></svg>;
    case 'gold': return <GIcon n="coin" size={size} />;
  }
}
export function ToastView({ t, onClose }: { t: { id: number; at: number; cat: TCat; title: string; msg: string; value?: string; dur: number; closable: boolean; onOpen?: () => void; logo?: string }; onClose?: () => void }) {
  const c = ACCENT[t.cat];
  const open = t.onOpen ? () => { onClose?.(); t.onOpen!(); } : undefined;
  return <div className={`tst tst-${t.cat}${open ? ' tst-go' : ''}`} onClick={open} style={{ ['--tc' as any]: c }} role={t.cat === 'error' || t.cat === 'warning' ? 'alert' : 'status'} aria-live={t.cat === 'error' ? 'assertive' : 'polite'}>
    <span className="tst-ic" aria-hidden>{t.logo ? <img src={t.logo} alt="" width={22} height={22} /> : <ToastIcon cat={t.cat} />}</span>
    <span className="tst-body"><b className="tst-t">{t.title}</b><span className="tst-m">{t.msg}</span></span>
    {t.value && <span className="tst-v">{t.value}</span>}
    {t.closable && onClose && <button type="button" className="tst-x" aria-label="Kapat" onClick={(e) => { e.stopPropagation(); onClose(); }}><svg width="14" height="14" viewBox="0 0 24 24" {...S}><path d="m6 6 12 12M18 6 6 18" /></svg></button>}
    <i key={`${t.id}:${t.at}`} className="tst-bar" style={{ animationDuration: `${t.dur}ms` }} />
  </div>;
}
/** Ekran değişince ekrana bağlı toast'ları siler; tek yerden gösterir. */
export function ToastHost() {
  const cur = useToasts((s) => s.cur), dismiss = useToasts((s) => s.dismiss), screen = useStore((s) => s.screen);
  useEffect(() => { useToasts.getState().clearScreen(screen as string); }, [screen]);
  const anc = useScoreAnchor(cur?.id, 420, !!cur);
  if (!cur) return null;
  return <div className="tst-layer" style={anc ? { top: anc.top, left: anc.left, width: 'auto', maxWidth: anc.width } : undefined}><div key={cur.id} className="tst-in"><ToastView t={cur} onClose={() => dismiss(cur.id)} /></div></div>;
}
