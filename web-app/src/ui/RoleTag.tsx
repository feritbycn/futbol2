import { getLang } from '../i18n';
import { useEffect } from 'react';
import { useStaff, wantTags } from '../game/staffRoles';
import { getSess } from '../game/online';
export const ROLE_COL: Record<string, string> = { founder: '#FFD15C', manager: '#FF7272', admin: '#C595FF', mod: '#60BFFF', support: '#5DDC92', none: '#DFE6F0' };
const GLOW: Record<string, number> = { off: 0, low: 3, normal: 6, high: 10 };
const ICON: Record<string, string> = {
  crown: 'M3 8l4.5 4L12 5l4.5 7L21 8l-2 10H5L3 8Z', shield: 'M12 3l7 3v5.5c0 4.3-2.9 7.8-7 9.5-4.1-1.7-7-5.2-7-9.5V6l7-3Z', star: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9L12 3Z', bolt: 'M13 2L5 13h5l-1 9 8-12h-5l1-8Z', heart: 'M12 20.5s-7.5-4.6-7.5-10A4.2 4.2 0 0 1 12 8a4.2 4.2 0 0 1 7.5 2.5c0 5.4-7.5 10-7.5 10Z',
};
type T = { label: string; color: string; role?: string; icon?: string; chatColor?: string };
/** Sunucu doğrulamalı yetki rozeti: küçük, yatay, yuvarlak köşeli, role uygun hafif neon kenarlıklı hap. Normal oyuncuda HİÇBİR şey çizilmez.
 *  Rol yalnız sunucunun etiketinden gelir; kullanıcı adı/klan TAG'i/profil metni ile taklit edilemez. Haftalık derece efektinden bağımsızdır. */
export function RoleTag({ uid, tag, size = 'sm' }: { uid?: number; tag?: T | null; size?: 'sm' | 'lg' }) {
  const t = useStaff((s) => (uid ? s.tags[uid] : undefined)); useEffect(() => { if (uid) wantTags([uid]); }, [uid]); const me = useStaff((s) => s.me);
  const mine = uid && getSess()?.id === uid && me?.role ? { label: me.label || me.role.toUpperCase(), color: me.color || ROLE_COL[me.role], role: me.role, icon: me.icon || undefined } : undefined; const x = (tag ?? mine ?? t) as T | undefined; const bc = useStaff((s) => s.badge);
  if (!x) return null; if (x.role && bc.hidden.includes(x.role)) return null;
  const lab = x.role === 'mod' ? 'MOD' : x.label; /* moderatör rozeti kısa: MOD */
  const col = x.color || ROLE_COL[x.role || ''] || '#DFE6F0'; const ic = x.icon || (x.role === 'founder' ? 'crown' : 'shield'); const g = bc.glowOn === false ? 0 : GLOW[bc.glow] ?? 0; const founder = x.role === 'founder';
  return <span className={`rtp rtp-${size}${founder ? ' rtp-f' : ''}`} style={{ color: col, borderColor: `${col}99`, boxShadow: g ? `0 0 ${g}px ${col}${founder ? '99' : '55'}` : undefined }} title={x.role === 'mod' ? (getLang() === 'tr' ? 'Moderatör' : 'Moderator') : x.label} aria-label={x.role === 'mod' ? (getLang() === 'tr' ? 'Moderatör' : 'Moderator') : x.label}>
    <svg viewBox="0 0 24 24" width={size === 'lg' ? 14 : 11} height={size === 'lg' ? 14 : 11} aria-hidden focusable="false"><path d={ICON[ic] || ICON.shield} fill={col} fillOpacity=".25" stroke={col} strokeWidth="1.6" strokeLinejoin="round" /></svg>{lab}</span>;
}
export const roleMeta = (role?: string | null) => (role && ROLE_COL[role] ? role : null);
