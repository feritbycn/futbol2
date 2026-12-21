import React, { useEffect, useRef, useState } from 'react';
import { useStore } from '../game/store';
import { getLang } from '../i18n';
import { loadAnn, useAnn, forHome, AnnItem } from '../game/announce';
import { AnnIcon } from './AnnIcon';
import { CommunityVoteHome } from './CommunityVote';

/** Ana sayfada maç kartının hemen altında kompakt duyuru kartı (aktif duyuru yoksa hiçbir şey çizilmez; birden çoksa kaydırılabilir karusel). */
export function HomeAnnounce() {
  const go = useStore((s) => s.go); const l = forHome(useAnn()); const ref = useRef<HTMLDivElement>(null); const [i, setI] = useState(0); const tr = getLang() !== 'en';
  useEffect(() => { void loadAnn(); }, []);
  if (!l.length) return <div className="ann-home"><CommunityVoteHome /></div>;
  const open = (a: AnnItem) => go(a.route);
  return <div className="ann-home" role="region" aria-label={tr ? 'Duyurular' : 'Announcements'}>
    <div className="ann-track" ref={ref} onScroll={(e) => { const el = e.currentTarget; setI(Math.round(el.scrollLeft / Math.max(1, el.clientWidth))); }}>
      {l.map((a) => <div key={a.id} className="ann-card" role="link" tabIndex={0} onClick={() => open(a)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(a); } }}>
        <AnnIcon icon={a.icon} image={a.image} size={44} /><span className="ann-sep" aria-hidden="true" />
        <span className="ann-tx"><b>{a.title}</b><small>{a.short}</small></span>
        <button className="ann-btn" onClick={(e) => { e.stopPropagation(); open(a); }}>{a.label} <span aria-hidden="true">›</span></button></div>)}
    </div>
    <CommunityVoteHome />
    {l.length > 1 && <div className="ann-dots" aria-hidden="true">{l.map((a, k) => <i key={a.id} className={k === i ? 'on' : ''} />)}</div>}
  </div>;
}
