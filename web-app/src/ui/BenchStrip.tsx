// V4.0.5 — Takımım "Yedek Kulübesi (n)": sahanın altında yatay kaydırılabilir fotoğraflı kartlar. Gerçek benchIds'ten gelir (rezerv/kadro dışı oyuncular yedek sayılmaz).
import React, { useRef, useState } from 'react';
import { getLang } from '../i18n';
import type { Player, Position } from '@fi/shared';
import { fatLevel, effFatigue, FAT_COLOR, canPlayAt } from '@fi/shared';
import { PlayerCard, keeperMsg } from './card';

type Drag = { id: string; x: number; y: number; sx: number; sy: number; moved: boolean; over: string | null } | null;
const THRESH = 8;

/** Sürükleme: pointer capture + eşik (tık/sürükle ayrımı); hedef = altındaki `.pslot[data-pid]`. Geçersiz bırakma geri döner; Esc iptal eder. */
/** V4.3.126: yedek kartları, sahadaki ilk 11 kartıyla AYNI genişlikte olsun (saha hesapladığı genişliği yayınlar). */
let pitchCw = 0; const subs = new Set<() => void>();
export const setPitchCw = (n: number) => { const v = Math.round(n); if (v !== pitchCw) { pitchCw = v; try { document.documentElement.style.setProperty('--pit-cw', `${v}px`); } catch { /* */ } subs.forEach((f) => f()); } };
function useBenchW() { const [w, setW] = useState(pitchCw); React.useEffect(() => { const f = () => setW(pitchCw); subs.add(f); f(); return () => { subs.delete(f); }; }, []); return w >= 36 ? Math.min(w, 96) : 72; }
export function BenchStrip({ slot, bench, selected, onPick, onDropOn, locked }: { slot?: Position; /** Sahada seçili mevki: kartlar o mevkideki etkin GEN'i gösterir */ bench: Player[]; selected: string | null; onPick: (id: string) => void; onDropOn: (benchId: string, pitchId: string) => void; locked?: boolean }) {
  const bw = useBenchW(); const tr = getLang() === 'tr'; const [drag, setDrag] = useState<Drag>(null); const ref = useRef<Drag>(null); const set = (d: Drag) => { ref.current = d; setDrag(d); };
  const hit = (x: number, y: number) => { const el = document.elementFromPoint(x, y)?.closest?.('.pslot') as HTMLElement | null; return el?.dataset.pid || null; };
  const clearHl = () => document.querySelectorAll('.pslot.dt').forEach((e) => e.classList.remove('dt'));
  const down = (e: React.PointerEvent, id: string) => { if (e.button > 0) return; try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* */ } set({ id, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, moved: false, over: null }); };
  const move = (e: React.PointerEvent) => { const d = ref.current; if (!d) return; const moved = d.moved || Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > THRESH; const over = moved ? hit(e.clientX, e.clientY) : null; clearHl(); if (over) document.querySelector(`.pslot[data-pid="${over}"]`)?.classList.add('dt'); set({ ...d, x: e.clientX, y: e.clientY, moved, over }); };
  const up = (e: React.PointerEvent) => { const d = ref.current; set(null); clearHl(); if (!d) return; if (!d.moved) { onPick(d.id); return; } const t = hit(e.clientX, e.clientY); if (t) onDropOn(d.id, t); };
  const key = (e: React.KeyboardEvent, id: string) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(id); } if (e.key === 'Escape') { set(null); clearHl(); } };
  const dp = drag?.moved ? bench.find((p) => p.id === drag.id) : null;
  React.useEffect(() => { const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && ref.current) { set(null); clearHl(); } }; window.addEventListener('keydown', esc); return () => window.removeEventListener('keydown', esc); }, []);
  return <div className="bench" aria-label={tr ? 'Yedek kulübesi' : 'Substitutes bench'}>
    <div className="bench-h"><b>{tr ? `Yedek Kulübesi (${bench.length})` : `Bench (${bench.length})`}</b><span className="sm mut">{locked ? (tr ? '🔒 Kadro kilitli' : '🔒 Squad locked') : (tr ? 'Karta dokun: büyük kart · sürükle: değişiklik' : 'Tap a card to view · drag to swap')}</span></div>
    <div className="bench-row">{bench.length === 0 ? <span className="sm mut">{tr ? 'Yedek oyuncu yok. Kadro ekranından yedek ekleyebilirsin.' : 'No substitutes. Add some from the squad screen.'}</span> : bench.map((p) => { const fl = fatLevel(effFatigue(p)); const no = !!slot && !canPlayAt(p, slot), out = !!p.injury || p.suspension > 0 || no;
      return <div key={p.id} className={`bench-i${selected === p.id ? ' sel' : ''}${drag?.id === p.id && drag.moved ? ' dragging' : ''}`} role="button" tabIndex={0} aria-pressed={selected === p.id} aria-label={`${p.name} ${p.ovr}`} data-bid={p.id} title={no ? keeperMsg(slot!) : undefined}
        onPointerDown={(e) => down(e, p.id)} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { set(null); clearHl(); }} onKeyDown={(e) => key(e, p.id)}>
        <PlayerCard p={p} variant="mini" width={bw} selected={selected === p.id} bad={out} pos={no ? undefined : slot} />
        <div className="bench-fit" title={`${Math.round(p.fitness)}%`}><i style={{ width: `${Math.max(4, Math.min(100, p.fitness))}%`, background: FAT_COLOR[fl] }} /></div>
      </div>; })}</div>
    {dp && drag && <div className="bench-ghost" style={{ left: drag.x, top: drag.y }}><PlayerCard p={dp} variant="mini" width={bw} /></div>}
  </div>;
}
