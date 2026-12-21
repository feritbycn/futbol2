import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
/** V4.3.180: Bilgi kutusu ana katmana (document.body) taşınır; satır/kart overflow'u kırpmaz. Altta yer yoksa ikonun üstünde açılır,
 *  ekran dışına taşmaz; dışarı dokunma, kaydırma veya yeniden boyutlandırma ile kapanır. Rozet tasarımına dokunmaz. */
export function PortalTip({ anchor, onClose, children }: { anchor: HTMLElement | null; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null); const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  useLayoutEffect(() => {
    if (!anchor || !ref.current) return; const r = anchor.getBoundingClientRect(); const b = ref.current.getBoundingClientRect(); const vw = window.innerWidth, vh = window.innerHeight, m = 8;
    let top = r.bottom + 6; if (top + b.height > vh - m && r.top - 6 - b.height >= m) top = r.top - 6 - b.height; top = Math.max(m, Math.min(top, vh - b.height - m));
    const left = Math.max(m, Math.min(r.left + r.width / 2 - b.width / 2, vw - b.width - m)); setPos({ left, top });
  }, [anchor, children]);
  useEffect(() => {
    const down = (e: Event) => { const t = e.target as Node; if (ref.current?.contains(t) || anchor?.contains(t)) return; onClose(); };
    const close = () => onClose(); const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('pointerdown', down, true); window.addEventListener('scroll', close, true); window.addEventListener('resize', close); document.addEventListener('keydown', key);
    return () => { document.removeEventListener('pointerdown', down, true); window.removeEventListener('scroll', close, true); window.removeEventListener('resize', close); document.removeEventListener('keydown', key); };
  }, [anchor, onClose]);
  return createPortal(<div ref={ref} className="ptip" role="tooltip" style={{ left: pos?.left ?? 0, top: pos?.top ?? 0, visibility: pos ? 'visible' : 'hidden' }}>{children}</div>, document.body);
}
