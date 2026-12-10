import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import * as MT from '../game/matchToasts';
import { VarIcon, VarReasonIcon } from './VarIcon';
import { VC } from '../game/varCfg';

const GLYPH: Record<MT.MKind, string> = { goal: '⚽', conceded: '⚽', yellow: '', red: '', offside: '⚑', varReview: 'VAR', varDecision: 'VAR', penalty: 'P', injury: '✚', sub: '⇄', halftime: 'II', fulltime: '■' };
/** Maç bildirim kapsülü: sabit konumlu, pointer-events:none, odak almaz, modal/karartma yok. Skor şeridinin hemen altında 36–44 px yüksekliğinde tek kapsül. */
export function MatchToast() {
  useSyncExternalStore(MT.subscribe, MT.version); const t = MT.current(), out = MT.isLeaving(); const [top, setTop] = useState(8); const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { if (!t) return; const h = document.querySelector('.hdr') as HTMLElement | null; if (h) setTop(Math.round(h.getBoundingClientRect().bottom) + 4); }, [t?.id]);
  if (!t) return null;
  if (t.vv) { const v = t.vv; return <div className="mt-layer" style={{ top }} aria-live="polite" role="status"><div key={t.id} className={`mt mt-var vt-${v.tone}${out ? ' mt-out' : ''}${VC.cfg.animations ? ' vt-anim' : ''}`} data-kind={t.kind} style={{ ['--vd' as any]: `${t.dur}ms` }}>
    <span className="mt-vic"><VarIcon size={20} /></span>
    <span className="mt-body"><b className="mt-label">{t.label}</b><span className="mt-x"><VarReasonIcon k={v.reasonIcon} size={13} /> {t.extra}{t.who ? ` · ${t.who}` : ''}</span>{v.phase === 'review' && <span className="vt-st">{v.decision}<i className="vt-dots" /></span>}</span>
    {v.phase === 'review' && <span className="vt-bar"><i /></span>}
  </div></div>; }
  return <div className="mt-layer" style={{ top }} aria-live="polite" role="status"><div ref={ref} key={t.id} className={`mt mt-${t.kind}${out ? ' mt-out' : ''}`} data-kind={t.kind}>
    <span className="mt-ic">{t.kind === 'yellow' || t.kind === 'red' ? <i className="mt-card" /> : GLYPH[t.kind]}</span>
    <span className="mt-body"><b className="mt-label">{t.label}</b>{t.who && <span className="mt-who">{t.who}</span>}{t.extra && <span className="mt-x">{t.extra}</span>}</span>
    <span className="mt-min">{t.min}</span>
    {t.score && <span className="mt-sc">{t.home} {t.score[0]}–{t.score[1]} {t.away}</span>}
  </div></div>;
}
