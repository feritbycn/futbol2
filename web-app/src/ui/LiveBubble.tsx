// V4.0.4.1 — global yüzen canlı skor kapsülü (gerçek maç). Tam ekran katman YOK; yalnız kapsül tıklamaları alır. Büyük profil altı panel iptal edildi.
import React, { useEffect, useRef, useState } from 'react';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import { useAlerts } from '../game/alerts';
import { useLive, startLive, minuteText, groupGoals, setLivePref, hideThisMatch } from '../game/liveBubble';
import { Icon } from './common';

const W = 132, H = 54; const orient = () => (window.innerWidth >= window.innerHeight ? 'l' : 'p'); const PK = () => `fi.lf.pos:${orient()}`;
const clamp = (x: number, y: number) => { const m = 6; const sw = window.innerWidth, sh = window.innerHeight; return { x: Math.min(Math.max(m, x), Math.max(m, sw - W - m)), y: Math.min(Math.max(m + 44, y), Math.max(m + 44, sh - H - m - 56)) }; };
const loadPos = () => { try { const v = JSON.parse(localStorage.getItem(PK()) || 'null'); if (v && typeof v.x === 'number') return clamp(v.x, v.y); } catch { /* */ } return clamp(8, 56); };
const Crest = ({ s }: { s: { short: string; crest: string | null; neutral?: boolean } }) => (s.crest ? <img src={s.crest} alt="" width={22} height={22} style={{ objectFit: 'contain' }} /> : <span className="lfb-crest" aria-hidden>{s.neutral ? <Icon name="shield" size={14} /> : (s.short || '?').slice(0, 1)}</span>);

export function LiveBubble() {
  const tr = getLang() === 'tr'; const live = useLive(); const screen = useStore((s) => s.screen); const save = useStore((s) => s.save); const modalOpen = useAlerts((s) => s.pending.some((a) => !a.snoozed)); const [pos, setPos] = useState(loadPos); const [open, setOpen] = useState(false); const [menu, setMenu] = useState(false);
  const drag = useRef<{ sx: number; sy: number; ox: number; oy: number; moved: boolean; t: any } | null>(null); const reduce = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  useEffect(() => startLive(), []); useEffect(() => { const f = () => setPos(loadPos()); window.addEventListener('resize', f); window.addEventListener('orientationchange', f); return () => { window.removeEventListener('resize', f); window.removeEventListener('orientationchange', f); }; }, []);
  useEffect(() => { if (live.flash && live.pref?.vibrate) try { navigator.vibrate?.(60); } catch { /* */ } }, [live.flash]);
  const m = live.match; if (!save || !live.visible || !m || ['splash', 'lang'].includes(screen) || modalOpen) return null;
  const save2 = (p: { x: number; y: number }) => { try { localStorage.setItem(PK(), JSON.stringify(p)); } catch { /* */ } };
  const down = (e: React.PointerEvent) => { (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId); drag.current = { sx: e.clientX, sy: e.clientY, ox: pos.x, oy: pos.y, moved: false, t: setTimeout(() => { if (drag.current && !drag.current.moved) { drag.current.moved = true; setMenu(true); } }, 550) }; };
  const move = (e: React.PointerEvent) => { const d = drag.current; if (!d) return; const dx = e.clientX - d.sx, dy = e.clientY - d.sy; if (!d.moved && Math.hypot(dx, dy) > 8) { d.moved = true; clearTimeout(d.t); } if (d.moved && !menu) setPos(clamp(d.ox + dx, d.oy + dy)); };
  const up = (e: React.PointerEvent) => { const d = drag.current; drag.current = null; if (!d) return; clearTimeout(d.t); if (menu) return; if (!d.moved) { setOpen((o) => !o); return; } const p = clamp(d.ox + e.clientX - d.sx, d.oy + e.clientY - d.sy); const snapX = p.x + W / 2 < window.innerWidth / 2 ? 6 : window.innerWidth - W - 6; const q = clamp(snapX, p.y); setPos(q); save2(q); }; // kenara yapış
  const key = (e: React.KeyboardEvent) => { const st = 16; if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setOpen((o) => !o); } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); const q = clamp(pos.x + (e.key === 'ArrowLeft' ? -st : e.key === 'ArrowRight' ? st : 0), pos.y + (e.key === 'ArrowUp' ? -st : e.key === 'ArrowDown' ? st : 0)); setPos(q); save2(q); } else if (e.key === 'Escape') { setOpen(false); setMenu(false); } };
  const mt = minuteText(m, tr); const dot = m.status === 'live'; const cls = `lfb${live.flash === 'goal' ? ' goal' : live.flash === 'conceded' ? ' conc' : ''}${reduce ? ' rm' : ''}${m.stale ? ' old' : ''}`;
  const startTxt = m.startUtc ? new Date(m.startUtc).toLocaleTimeString(tr ? 'tr-TR' : 'en-GB', { hour: '2-digit', minute: '2-digit' }) : '';
  const cardX = Math.min(Math.max(6, pos.x), Math.max(6, window.innerWidth - 360 - 6)); const cardY = pos.y + H + 6 + 300 > window.innerHeight ? Math.max(6, pos.y - 306) : pos.y + H + 6;
  const hg = m.goals ? groupGoals(m.goals, 'home') : []; const ag = m.goals ? groupGoals(m.goals, 'away') : []; const when = (t: number) => new Date(t).toLocaleTimeString(tr ? 'tr-TR' : 'en-GB');
  const Goals = ({ rows }: { rows: ReturnType<typeof groupGoals> }) => <div>{rows.length === 0 ? <span className="mut">—</span> : rows.map((g) => <div key={g.key} className="sm">{g.player ? `${g.player} ` : ''}⚽{g.n > 1 ? `×${g.n}` : ''} · {g.minutes.join(', ')}{g.pen ? ' (P)' : ''}{g.own ? ` (${tr ? 'kk' : 'og'})` : ''}</div>)}</div>;
  return <>
    <div className={cls} role="button" tabIndex={0} aria-label={`${tr ? 'Canlı skor' : 'Live score'} ${m.home.name} ${m.score[0]} - ${m.score[1]} ${m.away.name} ${mt}`} style={{ left: pos.x, top: pos.y, width: W, height: H }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { drag.current = null; }} onKeyDown={key} onContextMenu={(e) => { e.preventDefault(); setMenu(true); }}>
      <div className="lfb-r"><Crest s={m.home} /><b className="lfb-s">{m.status === 'planned' ? (startTxt || '—') : `${m.score[0]} – ${m.score[1]}`}</b><Crest s={m.away} /></div>
      <div className="lfb-m">{m.status === 'planned' ? <span>{tr ? 'Maç öncesi' : 'Pre-match'}</span> : <>{dot && <i className="lfb-dot" />}<span>{mt}</span></>}{m.stale && <em title={tr ? 'Eski veri' : 'Stale data'}> ⏱</em>}{m.test && <em> TEST</em>}</div>
      {live.flash === 'goal' && <div className="lfb-fx">GOL!</div>}
    </div>
    {menu && <div className="lfb-menu" role="menu" style={{ left: Math.min(pos.x, window.innerWidth - 220), top: Math.min(pos.y + H + 4, window.innerHeight - 150) }}>
      <button role="menuitem" onClick={() => { void hideThisMatch(m.id); setMenu(false); }}>{tr ? 'Bu maç için gizle' : 'Hide for this match'}</button>
      <button role="menuitem" onClick={() => { void setLivePref({ pin: false }); setMenu(false); }}>{tr ? 'Otomatik sabitlemeyi kapat' : 'Turn off auto-pin'}</button>
      <button role="menuitem" onClick={() => { try { localStorage.removeItem(PK()); } catch { /* */ } setPos(loadPos()); setMenu(false); }}>{tr ? 'Konumu sıfırla' : 'Reset position'}</button>
      <button role="menuitem" onClick={() => setMenu(false)}>{tr ? 'Kapat' : 'Close'}</button></div>}
    {open && <div className="lfb-card" role="dialog" aria-label={tr ? 'Maç detayı' : 'Match details'} style={{ left: cardX, top: cardY }}>
      <div className="row"><span className="lfb-tag">{m.test ? 'TEST VERİSİ' : tr ? 'GERÇEK MAÇ' : 'REAL MATCH'}</span><span className="sp" /><button className="btn sec sm" aria-label={tr ? 'Küçült' : 'Minimize'} onClick={() => setOpen(false)}>×</button></div>
      <div className="lfb-cn"><div className="lfb-t"><Crest s={m.home} /><span>{m.home.name}</span></div><b className="lfb-big">{m.status === 'planned' ? startTxt : `${m.score[0]} – ${m.score[1]}`}</b><div className="lfb-t"><Crest s={m.away} /><span>{m.away.name}</span></div></div>
      <div className="sm mut" style={{ textAlign: 'center' }}>{mt || (tr ? 'Planlı' : 'Scheduled')}{m.league ? ` • ${m.league}` : ''}</div>
      {m.goals === null ? <div className="sm mut" style={{ marginTop: 6 }}>{tr ? 'Gol detayları kaynakta mevcut değil' : 'Goal details are not available from the source'}</div> : <div className="lfb-g"><Goals rows={hg} /><Goals rows={ag} /></div>}
      <div className="sm mut" style={{ marginTop: 6 }}>{tr ? 'Son doğrulama' : 'Last verified'}: {when(m.verifiedAt)}{m.stale ? ` — ${tr ? 'eski veri' : 'stale'}` : ''}</div>
      <div className="sm mut">{tr ? 'GERÇEK MAÇ • Temsili takım isimleri' : 'REAL MATCH • Representative team names'}</div>
    </div>}
  </>;
}
