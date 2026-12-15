import { useEffect } from 'react';
import { useStaff, wantTags } from '../game/staffRoles';
import { asset } from './card';
import { getSess } from '../game/online';
const IMG: Record<string, string> = { founder: 'founder', manager: 'manager', admin: 'admin', mod: 'mod', support: 'support' };
const GLOW: Record<string, number> = { off: 0, low: 2, normal: 4, high: 7 };
/** Sunucu doğrulamalı yetkili rozeti (sağlanan özgün PNG varlıkları). Normal oyuncuda HİÇBİR şey çizilmez (boş alan yok).
 *  Rol yalnız sunucunun etiketinden gelir; kullanıcı adı/klan TAG'i/profil metni ile taklit edilemez. Renk tek anlam taşıyıcı değil: metin alt/title/aria. Takım armasının yerine geçmez. */
export function RoleTag({ uid, tag, size = 'sm' }: { uid?: number; tag?: { label: string; color: string; role?: string } | null; size?: 'sm' | 'lg' }) {
  const t = useStaff((s) => (uid ? s.tags[uid] : undefined)); useEffect(() => { if (uid) wantTags([uid]); }, [uid]); const me = useStaff((s) => s.me); const mine = uid && getSess()?.id === uid && me?.role ? { label: me.label || me.role.toUpperCase(), color: '#e8b923', role: me.role } : undefined; const x = (tag ?? mine ?? t) as { label: string; color: string; role?: string } | undefined; if (!x) return null;
  const bc = useStaff((s) => s.badge); if (x.role && bc.hidden.includes(x.role)) return null; const key = x.role && IMG[x.role]; if (!key) return <b className="rtag" style={{ color: x.color, borderColor: x.color }} title={x.label}>{x.label}</b>;
  return <img className={`rbadge rbadge-${size}`} src={asset(`roles/${key}${size === 'lg' ? '' : '-s'}.webp`)} alt={x.label} title={x.label} style={{ height: size === 'lg' ? bc.sizeLg : bc.sizeSm, filter: GLOW[bc.glow] ? `drop-shadow(0 0 ${GLOW[bc.glow]}px ${x.color})` : undefined }} loading="lazy" decoding="async" draggable={false} />;
}
export const roleMeta = (role?: string | null) => (role && IMG[role] ? IMG[role] : null);
