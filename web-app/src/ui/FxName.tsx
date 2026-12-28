// İlk üç isim efekti: 1 altın (taç + parlama + hafif parçacık), 2 gümüş, 3 bronz. Yalnız isim metnine uygulanır; 4. ve sonrası normal.
import React, { useEffect, useRef, useState } from 'react';
import { useRankFx, tierOf } from '../game/rankFx';
import { RoleTag } from './RoleTag';

const NAMES = ['', 'altın', 'gümüş', 'bronz'];
export const LASTWK = ['', "Geçen haftanın 1.'si", "Geçen haftanın 2.'si", "Geçen haftanın 3.'sü"]; /* V4.3.164 */
let io: IntersectionObserver | null = null; const cbs = new WeakMap<Element, (v: boolean) => void>();
export const observe = (el: Element, f: (v: boolean) => void) => { if (typeof IntersectionObserver === 'undefined') return () => undefined; io ||= new IntersectionObserver((es) => es.forEach((e) => cbs.get(e.target)?.(e.isIntersecting)), { rootMargin: '40px' }); cbs.set(el, f); io.observe(el); return () => { io?.unobserve(el); cbs.delete(el); }; };
const SPARKS: [number, number, number][] = [[18, 10, 0], [52, 4, 1.1], [82, 14, 2.1], [35, 18, 1.6], [68, 6, 0.6]]; // sol %, üst %, gecikme sn
const Crown = () => <svg className="fx-crown" viewBox="0 0 24 24" width="13" height="13" aria-hidden focusable="false"><path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 10H5L3 8Z" fill="#f5c542" stroke="#8a6a12" strokeWidth="1" strokeLinejoin="round" /></svg>;
const Cup = () => <svg className="fx-crown" viewBox="0 0 24 24" width="13" height="13" aria-hidden focusable="false"><path d="M7 4h10v6a5 5 0 0 1-10 0V4ZM7 6H4c0 3 1.2 4.6 3.4 5M17 6h3c0 3-1.2 4.6-3.4 5M12 15v3M8 20h8" fill="#f5c542" fillOpacity=".9" stroke="#f2c230" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>;
/** kind: 'user' → oyuncunun TAKIM adı; 'clan' → yalnız KLAN adı. id: hesap/klan kimliği. Tier sunucu görünümünden gelir; yoksa düz metin. */
export function FxName({ kind, id, children, className, badge = true, icon = true }: { icon?: boolean; kind: 'user' | 'clan'; id?: number | null; children: React.ReactNode; className?: string; badge?: boolean }) {
  const rb = kind === 'user' && badge && id ? <RoleTag uid={id} /> : null; // yetkili rozeti: sunucu doğrulamalı, takım adının SAĞINDA; derece efekti bağımsız (rozet efektten etkilenmez)
  const tier = useRankFx((s) => tierOf(s, kind, id)); const inten = useRankFx((s) => s.intensity); const ref = useRef<HTMLSpanElement>(null); const [on, setOn] = useState(true);
  useEffect(() => { if (!tier || !ref.current) return; return observe(ref.current, setOn); }, [tier]);
  if (!tier) return <span className={className}>{children}{rb}</span>;
  const n = tier === 1 && inten === 'high' ? 3 : 0; // küçük yazıda parçacıklar harf işareti gibi görünüyordu: yalnız yüksek yoğunlukta
  return <span ref={ref} className={`fxw${className ? ' ' + className : ''}`} data-i={inten} data-off={on ? undefined : '1'} data-tier={tier} data-kind={kind} title={`${NAMES[tier]} · ${LASTWK[tier]} (${kind === 'clan' ? 'klan' : 'bireysel'})`}>
    {tier === 1 && icon && (kind === 'clan' ? <Cup /> : <Crown />)}<span className={`fxt fx-${tier}`}>{children}</span>{rb}{badge && <em className="fx-lbl" data-tier={tier}>{LASTWK[tier]}</em>}
    {n > 0 && SPARKS.slice(0, n).map(([l, t, d], i) => <i key={i} className="fx-sp" aria-hidden style={{ left: `${l}%`, top: `${t}%`, animationDelay: `${d}s` }} />)}
  </span>;
}
/** Geçen haftanın derece rozeti tek başına (Genel Bakış kimlik kartında klan adının ALTINDA). Derece yoksa hiçbir şey çizilmez. */
export function LastWeekBadge({ kind, id }: { kind: 'user' | 'clan'; id?: number | null }) { const tier = useRankFx((s) => tierOf(s, kind, id)); return tier ? <em className="fx-lbl" data-tier={tier}>{LASTWK[tier]}</em> : null; }
/** Üst bar: uzun rozet yazısı yerine yalnız kupa; dokununca derece bilgisi açılır. */
export function RankCup({ id }: { id?: number | null }) {
  const tier = useRankFx((s) => tierOf(s, 'clan', id)); const [open, setOpen] = useState(false); useEffect(() => { if (!open) return; const t = setTimeout(() => setOpen(false), 4000); return () => clearTimeout(t); }, [open]);
  if (!tier) return null;
  return <span className="hc-cupw"><button type="button" className={`hc-cup t${tier}`} aria-expanded={open} aria-label={LASTWK[tier]} onClick={(e) => { e.stopPropagation(); setOpen((v) => !v); }}><Cup /></button>{open && <span className="hc-xpt" role="status">{LASTWK[tier]}</span>}</span>;
}
/** Klan TAG'i: efekt yalnız KLANIN haftalık sırasından gelir ve klanın bütün üyelerinde aynıdır. Takım adı efekti (bireysel sıra) ve yetkili rozeti bundan bağımsızdır.
 *  Uzun listelerde (sohbet) parıltı yalnız opaklıkla canlanır; metin sabit kalır, okunabilirlik bozulmaz. */
export function FxTag({ id, tag, onClick, className }: { id?: number | null; tag?: string | null; onClick?: () => void; className?: string }) {
  const tier = useRankFx((s) => tierOf(s, 'clan', id)); if (!tag) return null;
  const cls = `ctg${tier ? ` ctg-${tier}` : ''}${className ? ` ${className}` : ''}`; const title = tier ? `${NAMES[tier]} · ${LASTWK[tier]} (klan)` : undefined; const inner = <>{tier === 1 && <Cup />}<span className="ctg-t">[{tag}]</span></>;
  return onClick ? <button type="button" className={cls} data-tier={tier || undefined} title={title} onClick={onClick} aria-label={`Klan ${tag}`}>{inner}</button> : <span className={cls} data-tier={tier || undefined} title={title}>{inner}</span>;
}
