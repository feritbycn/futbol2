// V4.0.4.1 — global yüzen canlı skor kapsülü (gerçek maç). Tam ekran katman YOK; yalnız kapsül tıklamaları alır. Büyük profil altı panel iptal edildi.
import React, { useEffect, useRef, useState } from 'react';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import { useAlerts, nextAlert } from '../game/alerts';
import { useLive, startLive, minuteText, groupGoals, setLivePref, hideThisMatch, crestUrl, safeColor, dims, useLiveSize } from '../game/liveBubble';
import { Icon } from './common';

const orient = () => (window.innerWidth >= window.innerHeight ? 'l' : 'p'); const PK = () => `fi.lf.pos:${orient()}`;
/** Güvenli alan: üst başlık, sol/alt ana navigasyon ve sistem güvenli alanları örtülmez. */
const safe = () => { const vw = window.innerWidth, vh = window.innerHeight; const m = 6; let minX = m, minY = m, maxX = vw - dims().w - m, maxY = vh - dims().h - m; const h = document.querySelector('.hdr')?.getBoundingClientRect(); if (h && h.height > 0) minY = Math.max(minY, Math.round(h.bottom) + 4); const n = document.querySelector('nav.nav')?.getBoundingClientRect(); if (n && n.width > 0) { if (n.right <= vw / 2 + 2 && n.height > n.width) minX = Math.max(minX, Math.round(n.right) + 4); else if (n.top >= vh / 2) maxY = Math.min(maxY, Math.round(n.top) - dims().h - 4); } return { minX, minY, maxX: Math.max(minX, maxX), maxY: Math.max(minY, maxY) }; };
const clamp = (x: number, y: number) => { const z = safe(); return { x: Math.min(Math.max(z.minX, x), z.maxX), y: Math.min(Math.max(z.minY, y), z.maxY) }; };
/** Konum cihaz+yön bazında NORMALİZE (0-1) saklanır; ekran/yazı boyutu değişince güvenli alana göre yeniden hesaplanır. */
const toPx = (f: { fx: number; fy: number }) => { const z = safe(); return clamp(z.minX + f.fx * (z.maxX - z.minX), z.minY + f.fy * (z.maxY - z.minY)); };
const toFrac = (p: { x: number; y: number }) => { const z = safe(); return { fx: z.maxX > z.minX ? (p.x - z.minX) / (z.maxX - z.minX) : 0, fy: z.maxY > z.minY ? (p.y - z.minY) / (z.maxY - z.minY) : 0 }; };
const loadPos = () => { try { const v = JSON.parse(localStorage.getItem(PK()) || 'null'); if (v && typeof v.fx === 'number') return toPx(v); } catch { /* */ } return toPx({ fx: 0, fy: 0 }); };
const Crest = ({ s, size }: { s: { short: string; crest: string | null; neutral?: boolean; primaryColor?: string | null; secondaryColor?: string | null }; size?: number }) => { const z = size ?? 22; const p = safeColor(s.primaryColor, '#e6c35c'), q = safeColor(s.secondaryColor, '#16306b'); const u = crestUrl(s.crest); const [bad, setBad] = useState(false);
  return <span className="lfb-cw" style={{ width: z, height: z, boxShadow: `0 0 0 2px ${p}, 0 2px 0 2px ${q}` }}>{u && !bad ? <img src={u} alt="" width={z} height={z} style={{ objectFit: 'contain', borderRadius: '50%' }} onError={() => setBad(true)} /> : <span className="lfb-crest" aria-hidden style={{ width: z, height: z, fontSize: Math.max(8, Math.round(z / 2)), background: q, color: p, borderColor: p }}>{s.neutral ? <Icon name="shield" size={Math.round(z * 0.6)} /> : s.short.slice(0, 1)}</span>}</span>; };


/** Detay içeriği: balon kartında ve "Gerçek Maç" ekranında ortak kullanılır. Kaynakta olmayan alan (oyuncu/dakika) uydurulmaz. */
export function LiveDetail({ m, onClose }: { m: ReturnType<typeof useLive.getState>['match'] & {}; onClose?: () => void }) {
  const tr = getLang() === 'tr'; const mt = minuteText(m, tr); const startTxt = m.startUtc ? new Date(m.startUtc).toLocaleTimeString(tr ? 'tr-TR' : 'en-GB', { hour: '2-digit', minute: '2-digit' }) : '';
  const hg = m.goals ? groupGoals(m.goals, 'home') : []; const ag = m.goals ? groupGoals(m.goals, 'away') : []; const when = (t: number) => new Date(t).toLocaleTimeString(tr ? 'tr-TR' : 'en-GB');
  const Goals = ({ rows }: { rows: ReturnType<typeof groupGoals> }) => <div>{rows.length === 0 ? <span className="mut">—</span> : rows.map((g) => <div key={g.key} className="sm">{g.player ? `${g.player} ` : ''}⚽{g.n > 1 ? `×${g.n}` : ''} · {g.minutes.join(', ')}{g.pen ? ' (P)' : ''}{g.own ? ` (${tr ? 'kk' : 'og'})` : ''}</div>)}</div>;
  return <>
      <div className="row"><span className="lfb-tag">{m.test ? 'TEST VERİSİ' : tr ? 'GERÇEK MAÇ' : 'REAL MATCH'}</span><span className="sp" /><button className="btn sec sm" aria-label={tr ? 'Küçült' : 'Minimize'} onClick={onClose}>×</button></div>
      <div className="lfb-cn"><div className="lfb-t"><Crest s={m.home} /><span>{m.home.name}</span></div><b className="lfb-big">{m.status === 'planned' ? startTxt : `${m.score[0]} – ${m.score[1]}`}</b><div className="lfb-t"><Crest s={m.away} /><span>{m.away.name}</span></div></div>
      <div className="sm mut" style={{ textAlign: 'center' }}>{mt || (tr ? 'Planlı' : 'Scheduled')}{m.league ? ` • ${m.league}` : ''}</div>
      {m.goals === null ? <div className="sm mut" style={{ marginTop: 6 }}>{tr ? 'Gol detayları kaynakta mevcut değil' : 'Goal details are not available from the source'}</div> : <div className="lfb-g"><Goals rows={hg} /><Goals rows={ag} /></div>}
      <div className="sm mut" style={{ marginTop: 6 }}>{tr ? 'Son doğrulama' : 'Last verified'}: {when(m.verifiedAt)}{m.stale ? ` — ${tr ? 'eski veri' : 'stale'}` : ''}</div>
      <div className="sm mut">{tr ? 'GERÇEK MAÇ • Temsili takım isimleri' : 'REAL MATCH • Representative team names'}</div>
    </>;
}

export function LiveBubble() {
  const sizeKey = useLiveSize((x) => x.size); const D = dims(); void sizeKey;
  const tr = getLang() === 'tr'; const live = useLive(); const screen = useStore((s) => s.screen); const save = useStore((s) => s.save); useAlerts((s) => s.pending); const modalOpen = !!nextAlert({ live: screen === 'live' }); const [pos, setPos] = useState(loadPos); const [open, setOpen] = useState(false); const [menu, setMenu] = useState(false);
  const drag = useRef<{ sx: number; sy: number; ox: number; oy: number; moved: boolean; t: any } | null>(null); const reduce = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  useEffect(() => { setPos(loadPos()); }, [sizeKey]); useEffect(() => () => { clearTimeout(drag.current?.t); }, []);
  useEffect(() => startLive(), []); useEffect(() => { const f = () => setPos(loadPos()); window.addEventListener('resize', f); window.addEventListener('orientationchange', f); return () => { window.removeEventListener('resize', f); window.removeEventListener('orientationchange', f); }; }, []);
  useEffect(() => { if (live.flash && live.pref?.vibrate) try { navigator.vibrate?.(60); } catch { /* */ } }, [live.flash]);
  const m = live.match; if (!save || !live.visible || !m || ['splash', 'lang'].includes(screen) || modalOpen) return null;
  const save2 = (p: { x: number; y: number }) => { try { localStorage.setItem(PK(), JSON.stringify(toFrac(p))); } catch { /* */ } };
  const down = (e: React.PointerEvent) => { (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId); drag.current = { sx: e.clientX, sy: e.clientY, ox: pos.x, oy: pos.y, moved: false, t: setTimeout(() => { if (drag.current && !drag.current.moved) { drag.current.moved = true; setMenu(true); } }, 550) }; };
  const move = (e: React.PointerEvent) => { const d = drag.current; if (!d) return; const dx = e.clientX - d.sx, dy = e.clientY - d.sy; if (!d.moved && Math.hypot(dx, dy) > 8) { d.moved = true; clearTimeout(d.t); } if (d.moved && !menu) setPos(clamp(d.ox + dx, d.oy + dy)); };
  const up = (e: React.PointerEvent) => { const d = drag.current; drag.current = null; if (!d) return; clearTimeout(d.t); if (menu) return; if (!d.moved) { setOpen((o) => !o); return; } const p = clamp(d.ox + e.clientX - d.sx, d.oy + e.clientY - d.sy); const z = safe(); const snapX = p.x + dims().w / 2 < (z.minX + z.maxX + dims().w) / 2 ? z.minX : z.maxX; const q = clamp(snapX, p.y); setPos(q); save2(q); }; // kenara yapış
  const key = (e: React.KeyboardEvent) => { const st = 16; if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setOpen((o) => !o); } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); const q = clamp(pos.x + (e.key === 'ArrowLeft' ? -st : e.key === 'ArrowRight' ? st : 0), pos.y + (e.key === 'ArrowUp' ? -st : e.key === 'ArrowDown' ? st : 0)); setPos(q); save2(q); } else if (e.key === 'Escape') { setOpen(false); setMenu(false); } };
  const mt = minuteText(m, tr); const dot = m.status === 'live'; const cls = `lfb${live.flash === 'goal' ? ' goal' : live.flash === 'conceded' ? ' conc' : ''}${reduce ? ' rm' : ''}${m.stale ? ' old' : ''}`;
  const startTxt = m.startUtc ? new Date(m.startUtc).toLocaleTimeString(tr ? 'tr-TR' : 'en-GB', { hour: '2-digit', minute: '2-digit' }) : '';
  const cardX = Math.min(Math.max(6, pos.x), Math.max(6, window.innerWidth - 360 - 6)); const cardY = pos.y + dims().h + 6 + 300 > window.innerHeight ? Math.max(6, pos.y - 306) : pos.y + dims().h + 6;
  return <>
    <div className={cls} role="button" tabIndex={0} aria-label={`${tr ? 'Canlı skor' : 'Live score'} ${m.home.name} ${m.score[0]} - ${m.score[1]} ${m.away.name} ${mt}`} style={{ left: pos.x, top: pos.y, width: dims().w, height: dims().h }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { clearTimeout(drag.current?.t); drag.current = null; }} onKeyDown={key} onContextMenu={(e) => { e.preventDefault(); setMenu(true); }}>
      <div className="lfb-r"><Crest s={m.home} size={D.crest} /><b className="lfb-s" style={{ fontSize: D.score }}>{m.status === 'planned' ? (startTxt || '—') : `${m.score[0]} – ${m.score[1]}`}</b><Crest s={m.away} size={D.crest} /></div>
      <div className="lfb-m" style={{ fontSize: D.minute }}>{m.status === 'planned' ? <span>{tr ? 'Maç öncesi' : 'Pre-match'}</span> : <>{dot && <i className="lfb-dot" />}<span>{mt}</span></>}{m.stale && <em title={tr ? 'Eski veri' : 'Stale data'}> ⏱</em>}{m.test && <em> TEST</em>}</div>
      {live.flash === 'goal' && <div className="lfb-fx">GOL!</div>}
    </div>
    {menu && <div className="lfb-menu" role="menu" style={{ left: Math.min(pos.x, window.innerWidth - 220), top: Math.min(pos.y + dims().h + 4, window.innerHeight - 150) }}>
      <button role="menuitem" onClick={() => { void hideThisMatch(m.id); setMenu(false); }}>{tr ? 'Bu maç için gizle' : 'Hide for this match'}</button>
      <button role="menuitem" onClick={() => { void setLivePref({ pin: false }); setMenu(false); }}>{tr ? 'Otomatik sabitlemeyi kapat' : 'Turn off auto-pin'}</button>
      <button role="menuitem" onClick={() => { try { localStorage.removeItem(PK()); } catch { /* */ } setPos(loadPos()); setMenu(false); }}>{tr ? 'Konumu sıfırla' : 'Reset position'}</button>
      <button role="menuitem" onClick={() => setMenu(false)}>{tr ? 'Kapat' : 'Close'}</button></div>}
    {open && <div className="lfb-card" role="dialog" aria-label={tr ? 'Maç detayı' : 'Match details'} style={{ left: cardX, top: cardY }}><LiveDetail m={m} onClose={() => setOpen(false)} /></div>}
  </>;
}
