import { useEffect, useState } from 'react';
/** Sabitlenmiş skor öğesinin (ana sayfa .hlive / canlı maç .lv-score) hemen altında, yatayda ortalanmış konum. Öğe yoksa null (varsayılan üst orta). */
export function scoreAnchor(maxW: number): { top: number; left: number; width: number } | null {
  if (typeof document === 'undefined') return null;
  const els = Array.from(document.querySelectorAll('.hlive, .lv-score')) as HTMLElement[];
  const el = els.find((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.bottom > 0; });
  if (!el) return null;
  const r = el.getBoundingClientRect(), vw = window.innerWidth, w = Math.min(maxW, vw - 16);
  const left = Math.max(w / 2 + 8, Math.min(vw - w / 2 - 8, r.left + r.width / 2));
  return { top: Math.round(r.bottom) + 6, left: Math.round(left), width: w };
}
export function useScoreAnchor(key: unknown, maxW: number, on = true) {
  const [a, setA] = useState<ReturnType<typeof scoreAnchor>>(null);
  useEffect(() => { if (!on) { setA(null); return; } const f = () => setA(scoreAnchor(maxW)); f(); window.addEventListener('resize', f); return () => window.removeEventListener('resize', f); }, [key, maxW, on]);
  return a;
}
