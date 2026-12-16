// Sohbet balonu: çift ışık efekti (çerçevede dolaşan ışık + içte çapraz geçen yansıma). Renk önceliği: yetki > bireysel sıra > klan sırası > normal.
// Sınıf sunucudan gelen CANLI veriden türetilir (rol etiketi, haftalık sıralama); CSS tabanlıdır, ekran dışında duraklar.
import React, { useEffect, useRef, useState } from 'react';
import { useRankFx, tierOf } from '../game/rankFx';
import { useStaff } from '../game/staffRoles';
import { getSess } from '../game/online';
import { observe } from './FxName';

const ROLE_CLS: Record<string, string> = { founder: 'founder', manager: 'manager', admin: 'admin', mod: 'moderator', support: 'support' };
export interface RT { role?: string; label?: string; color?: string; chatColor?: string }
/** Güncel rol: mağazadaki canlı etiket varsa o, yoksa mesajla gelen. Yetki kalkmışsa (etiket null) efekt de kalkar. */
export function useLiveRole(uid: number | undefined, fallback?: RT | null): RT | null {
  const st = useStaff((s) => (uid && uid > 0 ? (uid in s.tags ? s.tags[uid] : undefined) : undefined)); const me = useStaff((s) => s.me);
  if (uid && getSess()?.id === uid) return me?.role ? { role: me.role, label: me.label || me.role.toUpperCase() } : null;
  return (st !== undefined ? st : fallback) as RT | null ?? null;
}
export function bubbleClass(role: string | undefined | null, userTier: number, clanTier: number): { cls: string; staff: boolean } {
  const r = role ? ROLE_CLS[role] : undefined; if (r) return { cls: `fxb staff ${r}`, staff: true };
  const t = userTier || clanTier; return t ? { cls: `fxb rank-${t}`, staff: false } : { cls: '', staff: false };
}
export function useBubble(uid: number | undefined, clanId: number | null | undefined, rt?: RT | null) {
  const role = useLiveRole(uid, rt); const ut = useRankFx((s) => tierOf(s, 'user', uid ?? null)); const ct = useRankFx((s) => tierOf(s, 'clan', clanId ?? null));
  return { role, ...bubbleClass(role?.role, ut, ct) };
}
/** cls boşsa düz kutu (normal oyuncu); doluysa efektli balon. */
export function BubbleBox({ cls, base, children }: { cls: string; base: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null); const [on, setOn] = useState(true);
  useEffect(() => { if (!cls || !ref.current) return; return observe(ref.current, setOn); }, [cls]);
  if (!cls) return <div className={base}><div className="ch-bi">{children}</div></div>;
  return <div ref={ref} className={`${base} ${cls}${on ? '' : ' offscreen'}`}><div className="ch-bi">{children}</div></div>;
}
