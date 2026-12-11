import React, { useEffect, useRef, useState } from 'react';
import { useStore } from '../game/store';
import { asset } from './common';
export type TrophyKind = 'league' | 'national' | 'continents' | 'europe' | 'champions' | 'world';
export const TROPHY_KINDS: TrophyKind[] = ['league', 'national', 'continents', 'europe', 'champions', 'world'];
const GRAND = new Set(['champions', 'world']);
/** Şeffaf kupa görseli (6 özgün PNG→WebP 96/192/512). Alfa korunur; arka plan resme eklenmez, ışıma ayrı UI katmanıdır.
 *  Efektler: girişte 250ms fade, tek sefer ışık geçişi, altın/gümüş vurgu, büyük kupalarda kontrollü parçacık. Düşük grafik/azaltılmış hareket → statik; ekran dışında durur. */
export function TrophyImg({ kind, size = 96, tier = 'gold', dim = false, fx = true, className = '' }: { kind: string; size?: number; tier?: string; dim?: boolean; fx?: boolean; className?: string }) {
  const q = useStore((s) => s.save?.settings.quality || 'high'), reduce = useStore((s) => s.save?.settings.reduceMotion);
  const still = !!reduce || q === 'low' || !fx || dim || (typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const ref = useRef<HTMLSpanElement>(null); const [vis, setVis] = useState(true);
  useEffect(() => { const el = ref.current; if (!el || still || typeof IntersectionObserver === 'undefined') return; const io = new IntersectionObserver(([e]) => setVis(e.isIntersecting)); io.observe(el); return () => io.disconnect(); }, [still]);
  const k: TrophyKind = (TROPHY_KINDS as string[]).includes(kind) ? (kind as TrophyKind) : 'national'; const px = size <= 110 ? 192 : 512; const sm = size <= 60 ? 96 : px;
  const grand = GRAND.has(k) && !still;
  return <span ref={ref} className={`tro ${tier} ${still ? 'still' : ''} ${vis ? '' : 'paused'} ${dim ? 'dim' : ''} ${className}`} style={{ width: size, height: size }} aria-hidden={dim ? true : undefined}>
    <span className="tro-glow" />
    <img src={asset(`kupalar/${k}_${sm}.webp`)} srcSet={`${asset(`kupalar/${k}_96.webp`)} 96w, ${asset(`kupalar/${k}_192.webp`)} 192w, ${asset(`kupalar/${k}_512.webp`)} 512w`} sizes={`${size}px`} width={size} height={size} loading="lazy" decoding="async" alt={dim ? '' : k} draggable={false} />
    {!still && <span className="tro-shine" />}
    {grand && [0, 1, 2, 3, 4].map((i) => <i key={i} className="tro-sp" style={{ left: `${14 + i * 17}%`, top: `${10 + ((i * 29) % 60)}%`, animationDelay: `${i * 0.45}s` }} />)}
  </span>;
}
