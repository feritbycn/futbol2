import { useEffect, useRef, useState } from 'react';
/** Gerçek içerik genişliğine göre geniş (yatay) yerleşim: masaüstü dikey sütunda daraltılmış kalır, yatay dokunmatik ekranda açılır. */
export function useWide(min: number) {
  const ref = useRef<HTMLDivElement>(null); const [w, setW] = useState(0);
  useEffect(() => { const el = ref.current; if (!el) return; const ro = new ResizeObserver(() => setW(el.clientWidth)); ro.observe(el); setW(el.clientWidth); return () => ro.disconnect(); }, []);
  return { ref, wide: w >= min, w };
}
