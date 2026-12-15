import { useEffect } from 'react';
import { useStaff, wantTags } from '../game/staffRoles';
import { asset } from './card';
const IMG: Record<string, string> = { founder: 'founder', manager: 'manager', admin: 'admin', mod: 'mod', support: 'support' };
/** Sunucu doğrulamalı yetkili rozeti (sağlanan özgün PNG varlıkları). Normal oyuncuda HİÇBİR şey çizilmez (boş alan yok).
 *  Rol yalnız sunucunun etiketinden gelir; kullanıcı adı/klan TAG'i/profil metni ile taklit edilemez. Renk tek anlam taşıyıcı değil: metin alt/title/aria. Takım armasının yerine geçmez. */
export function RoleTag({ uid, tag, size = 'sm' }: { uid?: number; tag?: { label: string; color: string; role?: string } | null; size?: 'sm' | 'lg' }) {
  const t = useStaff((s) => (uid ? s.tags[uid] : undefined)); useEffect(() => { if (uid) wantTags([uid]); }, [uid]); const x = (tag ?? t) as { label: string; color: string; role?: string } | undefined; if (!x) return null;
  const key = x.role && IMG[x.role]; if (!key) return <b className="rtag" style={{ color: x.color, borderColor: x.color }} title={x.label}>{x.label}</b>;
  return <img className={`rbadge rbadge-${size}`} src={asset(`roles/${key}${size === 'lg' ? '' : '-s'}.webp`)} alt={x.label} title={x.label} loading="lazy" decoding="async" draggable={false} />;
}
export const roleMeta = (role?: string | null) => (role && IMG[role] ? IMG[role] : null);
