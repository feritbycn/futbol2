import React, { useRef, useState } from 'react';
import { getLang } from '../i18n';
import { Icon } from './common';
const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
/** 3D çevirme: rotateY 180°, ~560 ms. Çift dokunuş yalnız kart alanında; kaydırma/sürüklemede tetiklenmez; animasyon sürerken tekrar tetiklenmez. İkonla da çevrilir. */
export function FlipBox({ front, back, single }: { front: React.ReactNode; back: React.ReactNode; single?: boolean }) {
  const [flipped, setFlipped] = useState(false); const busy = useRef(false); const last = useRef({ t: 0, x: 0, y: 0 }); const down = useRef({ x: 0, y: 0 });
  const flip = () => { if (busy.current) return; busy.current = true; setFlipped((f) => !f); setTimeout(() => { busy.current = false; }, 580); };
  return <div className="flip-wrap">
    <div className="flip" onPointerDown={(e) => { down.current = { x: e.clientX, y: e.clientY }; }}
      onPointerUp={(e) => { if (Math.hypot(e.clientX - down.current.x, e.clientY - down.current.y) > 10) return; if (single) { flip(); return; } const now = performance.now(); const l = last.current; if (now - l.t < 330 && Math.hypot(e.clientX - l.x, e.clientY - l.y) < 30) { last.current = { t: 0, x: 0, y: 0 }; flip(); } else last.current = { t: now, x: e.clientX, y: e.clientY }; }}>
      <div className={`flip-in${flipped ? ' on' : ''}`}><div className="flip-face" aria-hidden={flipped}>{front}</div><div className="flip-face back" aria-hidden={!flipped}>{back}</div></div>
      <button type="button" className="flip-btn" aria-label={L('Kartı çevir', 'Flip card')} onPointerUp={(e) => e.stopPropagation()} onPointerDown={(e) => e.stopPropagation()} onClick={flip}><Icon name="swap" size={16} />{single ? <span className="flip-lbl"> {L('Kartı Çevir', 'Flip')}</span> : null}</button>
    </div>
    <div className="flip-hint"><Icon name="swap" size={12} /> {single ? L('Kartı çevirmek için dokun', 'Tap to flip the card') : L('Kartı çevirmek için çift dokun', 'Double-tap to flip the card')}</div>
  </div>;
}
