// İlk üç isim efekti: 1 altın (taç + parlama + hafif parçacık), 2 gümüş, 3 bronz. Yalnız isim metnine uygulanır; 4. ve sonrası normal.
import React, { useEffect, useRef, useState } from 'react';
import { useRankFx, tierOf } from '../game/rankFx';
import { RoleTag } from './RoleTag';

const NAMES = ['', 'altın', 'gümüş', 'bronz'];
let io: IntersectionObserver | null = null; const cbs = new WeakMap<Element, (v: boolean) => void>();
const observe = (el: Element, f: (v: boolean) => void) => { if (typeof IntersectionObserver === 'undefined') return () => undefined; io ||= new IntersectionObserver((es) => es.forEach((e) => cbs.get(e.target)?.(e.isIntersecting)), { rootMargin: '40px' }); cbs.set(el, f); io.observe(el); return () => { io?.unobserve(el); cbs.delete(el); }; };
const SPARKS: [number, number, number][] = [[18, 10, 0], [52, 4, 1.1], [82, 14, 2.1], [35, 18, 1.6], [68, 6, 0.6]]; // sol %, üst %, gecikme sn
const Crown = () => <svg className="fx-crown" viewBox="0 0 24 24" width="13" height="13" aria-hidden focusable="false"><path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 10H5L3 8Z" fill="#f5c542" stroke="#8a6a12" strokeWidth="1" strokeLinejoin="round" /></svg>;
/** kind: 'user' → oyuncunun TAKIM adı; 'clan' → yalnız KLAN adı. id: hesap/klan kimliği. Tier sunucu görünümünden gelir; yoksa düz metin. */
export function FxName({ kind, id, children, className, badge = true }: { kind: 'user' | 'clan'; id?: number | null; children: React.ReactNode; className?: string; badge?: boolean }) {
  const rb = kind === 'user' && badge && id ? <RoleTag uid={id} /> : null; // yetkili rozeti: sunucu doğrulamalı, takım adının SOLUNDA; derece efekti bağımsız (rozet efektten etkilenmez)
  const tier = useRankFx((s) => tierOf(s, kind, id)); const inten = useRankFx((s) => s.intensity); const ref = useRef<HTMLSpanElement>(null); const [on, setOn] = useState(true);
  useEffect(() => { if (!tier || !ref.current) return; return observe(ref.current, setOn); }, [tier]);
  if (!tier) return <span className={className}>{rb}{children}</span>;
  const n = tier === 1 ? (inten === 'low' ? 2 : inten === 'normal' ? 3 : 5) : 0;
  return <span ref={ref} className={`fxw${className ? ' ' + className : ''}`} data-i={inten} data-off={on ? undefined : '1'} data-tier={tier} title={`${NAMES[tier]} · global sıralama ${tier}.`}>
    {rb}{tier === 1 && <Crown />}<span className={`fx fx-${tier}`}>{children}</span>
    {n > 0 && SPARKS.slice(0, n).map(([l, t, d], i) => <i key={i} className="fx-sp" aria-hidden style={{ left: `${l}%`, top: `${t}%`, animationDelay: `${d}s` }} />)}
  </span>;
}
