import { usePresent } from '../game/present';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import * as MT from '../game/matchToasts';
import * as WB from '../game/warBg';
import { useStore } from '../game/store';
import { VarIcon, VarReasonIcon } from './VarIcon';
import { Whistle, type WhistleTone } from './Whistle';
import { playEvent, setSfxEnabled, setCrowdEnabled, setVolumes } from './sfx';
import { VC } from '../game/varCfg';
import { SubCard } from './SubBanner';
import { useScoreAnchor } from './toastAnchor';

const TONE: Partial<Record<MT.MKind, WhistleTone>> = { start: 'green', secondHalf: 'green', halftime: 'gold', fulltime: 'metal' };
const SND: Partial<Record<MT.MKind, string>> = { start: 'kickoff', secondHalf: 'kickoff', halftime: 'halftime', fulltime: 'fulltime' };
/** V4.3.88: maç arka planda (başka ekrandayken) oynanırken gol/kart/penaltı/sakatlık sesleri de çalar; canlı maç ekranı bunları kendisi çalar (çift ses olmasın). */
const EVSND = new Set(['goal', 'penaltyScored', 'penaltyAwarded', 'penaltySaved', 'penaltyMissed', 'yellow', 'secondYellow', 'red', 'offside', 'injury', 'goalDisallowed']);
function Count({ until }: { until: number }) { const [, f] = useState(0); useEffect(() => { const i = setInterval(() => f((n) => n + 1), 250); return () => clearInterval(i); }, []); const sec = Math.max(0, Math.ceil((until - Date.now()) / 1000)); return <b className="mt-cd">{String(Math.floor(sec / 60)).padStart(2, '0')}:{String(sec % 60).padStart(2, '0')}</b>; }
const GLYPH: Record<MT.MKind, string> = { goal: '⚽', conceded: '⚽', yellow: '', red: '', offside: '⚑', varReview: 'VAR', varDecision: 'VAR', penalty: 'P', injury: '✚', sub: '⇄', halftime: 'II', fulltime: '■', start: '', secondHalf: '', phase: '▶' };
/** Maç bildirim kapsülü: sabit konumlu, pointer-events:none, odak almaz, modal/karartma yok. Skor şeridinin hemen altında 36–44 px yüksekliğinde tek kapsül. */
export function MatchToast() {
  useSyncExternalStore(MT.subscribe, MT.version); const t = MT.current(), out = MT.isLeaving(); const [top0, setTop] = useState(8); const anc = useScoreAnchor(t?.id, 540); const top = anc ? anc.top : top0; const lay: any = anc ? { top, left: anc.left, width: anc.width } : { top }; const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { if (!t) return; const h = document.querySelector('.hdr, .lv-top') as HTMLElement | null; if (h) setTop(Math.round(h.getBoundingClientRect().bottom) + 4); }, [t?.id]);
  const screenNow = useStore((x) => x.screen);
  useEffect(() => { if (!t || document.hidden) return; const k = SND[t.kind] ?? (screenNow !== 'live' && t.snd && EVSND.has(t.snd) ? t.snd : undefined); if (!k) return; const st = useStore.getState().save?.settings as any; if (st) { setSfxEnabled(!!st.sound); setCrowdEnabled(st.crowd !== false); if (st.vol) setVolumes(st.vol); } playEvent(k, 'notif'); }, [t?.id]);
  const sv = useStore((x) => x.save); const mineP = t?.pid && sv ? (sv as any).players?.some((q: any) => q.id === t.pid) : false; const canOpen = !!mineP || !!t?.clan; const go = useStore((x) => x.go);
  const openP = () => { if (t?.clan) { const wb = WB.getAny(); MT.dismissCurrent(); if (wb) go('warLive', WB.openParams(wb)); return; } if (t?.pid) { MT.dismissCurrent(); go('roster', { pid: t.pid }); } };
  const busy = usePresent((x) => !!x.cur); if (!t || busy) return null; // pencere/kutlama açıkken üstüne binmez
  if (t.sub) return <div className="mt-layer" style={lay} aria-live="polite" role="status"><SubCard key={t.id} t={t} out={out} /></div>;
  if (t.vv) { const v = t.vv; return <div className="mt-layer" style={lay} aria-live="polite" role="status"><div key={t.id} className={`mt mt-var vt-${v.tone}${out ? ' mt-out' : ''}${VC.cfg.animations ? ' vt-anim' : ''}`} data-kind={t.kind} style={{ ['--vd' as any]: `${t.dur}ms` }}>
    <span className="mt-vic"><VarIcon size={20} /></span>
    <span className="mt-body"><b className="mt-label">{t.label}</b><span className="mt-x"><VarReasonIcon k={v.reasonIcon} size={13} /> {t.extra}{t.who ? ` · ${t.who}` : ''}</span>{v.phase === 'review' && <span className="vt-st">{v.decision}<i className="vt-dots" /></span>}</span>
    {v.phase === 'review' && <span className="vt-bar"><i /></span>}
  </div></div>; }
  return <div className="mt-layer" style={lay} aria-live="polite" role="status"><div ref={ref} key={t.id} className={`mt mt-${t.kind}${out ? ' mt-out' : ''}${canOpen ? ' mt-click' : ''}`} data-kind={t.kind} style={{ ['--mtd' as any]: `${t.dur || 3000}ms` }} role={canOpen ? 'button' : undefined} onClick={canOpen ? openP : undefined}>
    {t.clan && <img className="mt-clan" src="./assets/klan-mac/logo.webp" alt="Klan maçı" width={22} height={22} draggable={false} />}
    <span className="mt-ic">{TONE[t.kind] ? <Whistle tone={TONE[t.kind]!} size={26} /> : t.kind === 'yellow' || t.kind === 'red' ? <i className="mt-card" /> : GLYPH[t.kind]}</span>
    <span className="mt-body"><b className="mt-label">{t.label}</b>{t.who && <span className="mt-who">{t.who}</span>}{t.extra && <span className="mt-x">{t.extra}{t.kind === 'halftime' && t.until ? <> <Count until={t.until} /></> : null}</span>}</span>
    <span className="mt-min">{t.min}</span>
    {t.score && <span className="mt-sc">{t.home} {t.score[0]}–{t.score[1]} {t.away}</span>}
  </div></div>;
}
