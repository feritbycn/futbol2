import React from 'react';
import { getFormation } from '@fi/shared';
import { Icon } from './icons';

/** Dizilişe uygun oyuncu noktalarıyla küçük saha çizimi (hücum yukarı). */
export function FormationMini({ id, w = 54, active = false }: { id: string; w?: number; active?: boolean }) {
  const f = getFormation(id); const h = Math.round(w * 1.35);
  return <svg className="fmini" width={w} height={h} viewBox="0 0 54 73" aria-label={id}>
    <rect x="1" y="1" width="52" height="71" rx="4" fill="#0e5a34" stroke={active ? '#e6b84a' : '#2f7d55'} strokeWidth="1.2" />
    <rect x="1" y="1" width="52" height="71" rx="4" fill="url(#fm-g)" opacity="0" />
    <line x1="1" y1="36.5" x2="53" y2="36.5" stroke="#ffffff55" strokeWidth=".8" /><circle cx="27" cy="36.5" r="7" fill="none" stroke="#ffffff55" strokeWidth=".8" />
    <rect x="15" y="1" width="24" height="10" fill="none" stroke="#ffffff55" strokeWidth=".8" /><rect x="15" y="62" width="24" height="10" fill="none" stroke="#ffffff55" strokeWidth=".8" />
    {f.slots.map((s, i) => <circle key={i} cx={5 + s.x * 44} cy={68 - s.y * 62} r="2.9" fill={s.pos === 'GK' ? '#f3d98b' : '#fff'} stroke="#0a2a45" strokeWidth=".6" />)}
  </svg>;
}
/** Teknik direktör kartındaki tıklanabilir aktif diziliş göstergesi: lacivert zemin, ince altın çerçeve, mini saha, altın numara, ok. */
export function FormationBadge({ id, onClick }: { id: string; onClick: () => void }) {
  return <button className="fbadge" onClick={(e) => { e.stopPropagation(); onClick(); }} aria-label={`Formation ${id}`}><FormationMini id={id} w={34} active /><b>{id}</b><Icon name="chev" size={13} /></button>;
}
