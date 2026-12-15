import { useEffect } from 'react';
import { useStaff, wantTags } from '../game/staffRoles';
/** Sunucu üretimli yetkili etiketi: renk + METİN (renk tek anlam taşıyıcı değil). Kullanıcı adı/klan TAG'i ile taklit edilemez. */
export function RoleTag({ uid, tag }: { uid?: number; tag?: { label: string; color: string } | null }) {
  const t = useStaff((s) => (uid ? s.tags[uid] : undefined)); useEffect(() => { if (uid) wantTags([uid]); }, [uid]); const x = tag ?? t; if (!x) return null;
  return <b className="rtag" style={{ color: x.color, borderColor: x.color }} title={x.label}>{x.label}</b>;
}
