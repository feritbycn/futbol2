import React, { useEffect, useRef, useState } from 'react';
import { useStore } from '../game/store';
import { asset } from './common';
export type TrophyKind = 'league' | 'national' | 'continents' | 'europe' | 'champions' | 'world';
export const TROPHY_KINDS: TrophyKind[] = ['league', 'national', 'continents', 'europe', 'champions', 'world'];
const GRAND = new Set(['champions', 'world']);
/** V3.10: kupa alfa maskesinden (512 px WebP, alfa>230 görünür piksel kenarı) çıkarılmış parıltı noktaları — yalnız GERÇEK kupa pikselleri üzerinde (şeffaf boşlukta değil). */
export const TROPHY_SPARK: Record<TrophyKind, [number, number][]> = {league:  [[35.5, 37.7], [49.6, 10.4], [79.7, 28.5], [66.8, 91.4], [31.4, 96.3]], national:  [[19.9, 27.3], [49.8, 2.1], [77.7, 28.5], [59.6, 73.6], [38.7, 76.5]], continents:  [[25.6, 22.5], [49, 2.5], [77.5, 19.3], [63.7, 93.8], [35.7, 93.4]], europe:  [[35, 27.5], [53.3, 6.8], [75, 24.8], [53.5, 59.6], [38.3, 82.4]], champions:  [[25, 24], [48.6, 15.8], [75.8, 19.9], [64.8, 85.9], [35.7, 87.3]], world:  [[16.6, 28.9], [53.3, 6.1], [77.9, 32.6], [64.8, 69.9], [27.5, 81.6]]};
/** Şeffaf kupa görseli (6 özgün PNG→WebP 96/192/512). Alfa korunur; arka plan resme eklenmez, ışıma ayrı UI katmanıdır.
 *  Efektler: girişte 250ms fade, tek sefer ışık geçişi, altın/gümüş vurgu, büyük kupalarda kontrollü parçacık. Düşük grafik/azaltılmış hareket → statik; ekran dışında durur. */
export function TrophyImg({ kind, size = 96, tier = 'gold', dim = false, fx = true, className = '' }: { kind: string; size?: number; tier?: string; dim?: boolean; fx?: boolean; className?: string }) {
  const q = useStore((s) => s.save?.settings.quality || 'high'), reduce = useStore((s) => s.save?.settings.reduceMotion);
  const still = !!reduce || q === 'low' || !fx || dim || (typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const ref = useRef<HTMLSpanElement>(null); const [vis, setVis] = useState(true);
  useEffect(() => { const el = ref.current; if (!el || still || typeof IntersectionObserver === 'undefined') return; const io = new IntersectionObserver(([e]) => setVis(e.isIntersecting)); io.observe(el); return () => io.disconnect(); }, [still]);
  const k: TrophyKind = (TROPHY_KINDS as string[]).includes(kind) ? (kind as TrophyKind) : 'national'; const px = size <= 110 ? 192 : 512; const sm = size <= 60 ? 96 : px;
  const grand = GRAND.has(k) && !still;
  const src = asset(`kupalar/${k}_${sm}.webp`);
  return <span ref={ref} className={`tro ${tier} ${still ? 'still' : ''} ${vis ? '' : 'paused'} ${dim ? 'dim' : ''} ${className}`} style={{ width: size, height: size, ['--tm' as any]: `url(${src})` }} aria-hidden={dim ? true : undefined}>
    <img src={src} srcSet={`${asset(`kupalar/${k}_96.webp`)} 96w, ${asset(`kupalar/${k}_192.webp`)} 192w, ${asset(`kupalar/${k}_512.webp`)} 512w`} sizes={`${size}px`} width={size} height={size} loading="lazy" decoding="async" alt={dim ? '' : k} draggable={false} />
    {!still && <span className="tro-shine" />}
    {grand && TROPHY_SPARK[k].map((pt, i) => <i key={i} className="tro-sp" style={{ left: `${pt[0]}%`, top: `${pt[1]}%`, animationDelay: `${i * 0.45}s` }} />)}
  </span>;
}
