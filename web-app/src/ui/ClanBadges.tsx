// V4.3.167: klan rol rozetleri + savaş kadrosu simgesi. Rozet görseli yalnızca GÖSTERİMdir: yetki sunucudaki üyelik kaydından okunur.
// Tek rozet gösterilir; bilinmeyen rol güvenli şekilde "Üye" görünür ve yetki vermez. Savaş kadrosu simgesi rolden bağımsız ayrı bir durumdur.
import React, { useEffect, useState } from 'react';
import * as S from '@fi/shared';
import { getLang } from '../i18n';
import { api, getSess } from '../game/online';
import { PortalTip } from './PortalTip';
import { toastPush } from '../game/toastMgr';

const T = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
export const ROLE_DESC: Record<string, [string, string]> = {
  leader: ['Klanın tek yöneticisi; rolleri ve yetkileri belirler.', 'The single head of the clan; sets roles and permissions.'],
  deputy: ['Klanı başkanla birlikte yönetir; savaş, başvuru ve duyuruları yürütür.', 'Helps run the clan: wars, applications and announcements.'],
  war: ['Savaş başlatır, savaş kadrosunu ve turnuva başvurularını yönetir.', 'Starts wars and manages the war squad and tournament entries.'],
  finance: ['Klan kasasını, tesis yükseltmelerini ve yapay zekâ takımlarını yönetir.', 'Manages the treasury, facility upgrades and AI teams.'],
  mod: ['Başvuruları, davetleri, duyuruları ve klan sohbetini denetler.', 'Handles applications, invites, announcements and clan chat.'],
  member: ['Klan üyesi; bağış yapabilir, savaşlara katılabilir.', 'Clan member; can donate and take part in wars.'],
};
export const roleKey = (r: unknown): S.Role => { const k = S.normRole(r); return k === 'officer' ? 'mod' : k; };
export const roleTitle = (r: unknown) => (getLang() === 'tr' ? S.ROLE_NAME_TR : S.ROLE_NAME_EN)[S.normRole(r)];
export const badgeSrc = (r: unknown) => `./assets/klan-rol/${S.ROLE_BADGE[S.normRole(r)]}.webp`;

/** Küçük rozet; dokununca rol adı + kısa açıklama. Tek rozet: yalnızca verilen rol. */
export function RoleBadge({ role, size = 22, tip = true }: { role: unknown; size?: number; tip?: boolean }) {
  const [open, setOpen] = useState(false); const btn = React.useRef<HTMLButtonElement>(null); const k = roleKey(role); const d = ROLE_DESC[k] || ROLE_DESC.member;
  return <span className="rb-wrap" style={{ position: 'relative', display: 'inline-flex' }}>
    <button ref={btn} type="button" className="rb-btn" aria-label={roleTitle(role)} onClick={(e) => { e.stopPropagation(); if (tip) setOpen((o) => !o); }}>
      <img className="rb-img" src={badgeSrc(role)} width={size} height={size} alt={roleTitle(role)} draggable={false} loading="lazy" />
    </button>
    {open && <PortalTip anchor={btn.current} onClose={() => setOpen(false)}><b>{roleTitle(role)}</b><small>{T(d[0], d[1])}</small></PortalTip>}
  </span>;
}

/** Savaş kadrosu simgesi (rozetten ayrı). */
export function SquadIcon({ size = 20 }: { size?: number }) {
  const [open, setOpen] = useState(false); const btn = React.useRef<HTMLButtonElement>(null);
  return <span className="rb-wrap" style={{ position: 'relative', display: 'inline-flex' }}>
    <button ref={btn} type="button" className="rb-btn" aria-label={T('Savaş kadrosunda', 'In war squad')} onClick={(e) => { e.stopPropagation(); setOpen((o) => !o); }}>
      <img className="rb-img rb-squad" src="./assets/klan-rol/kadro.webp" width={size} height={size} alt={T('Savaş kadrosunda', 'In war squad')} draggable={false} loading="lazy" />
    </button>
    {open && <PortalTip anchor={btn.current} onClose={() => setOpen(false)}><b>{T('Savaş kadrosunda', 'In war squad')}</b><small>{T('Bu oyuncu klanın resmî savaş kadrosunda yer alıyor.', 'This player is in the clan official war squad.')}</small></PortalTip>}
  </span>;
}

/** Sunucudan doğrulanmış kadro üyeleri (aktif/yaklaşan savaş veya aramadaki ekip). Savaş bitince/iptalde kendiliğinden düşer (periyodik tazelenir). */
export function useSquad(): Set<number> {
  const [ids, setIds] = useState<number[]>([]);
  useEffect(() => { let live = true; const run = async () => { if (!getSess() || document.hidden) return; const r = await api<any>('GET', '/api/war/in-war'); if (live && r.ok && Array.isArray(r.data?.ids)) setIds((o) => (o.length === r.data.ids.length && o.every((x, i) => x === r.data.ids[i]) ? o : r.data.ids)); }; void run(); const t = setInterval(run, 20_000); return () => { live = false; clearInterval(t); }; }, []);
  return React.useMemo(() => new Set(ids), [ids]);
}

/** V4.3.200: elle atanan öncelikli savaş kadrosu simgesi (savaş kadrosu görseliyle uyumlu, altın yıldızlı). */
export function PrioIcon({ size = 20 }: { size?: number }) {
  const [open, setOpen] = useState(false); const btn = React.useRef<HTMLButtonElement>(null);
  const tip = T('Klan savaşlarında öncelikli olarak seçilir', 'Picked first for clan wars');
  return <span className="rb-wrap" style={{ position: 'relative', display: 'inline-flex' }}>
    <button ref={btn} type="button" className="rb-btn rb-prio" aria-label={tip} onClick={(e) => { e.stopPropagation(); setOpen((o) => !o); }}>
      <img className="rb-img rb-squad" src="./assets/klan-rol/kadro.webp" width={size} height={size} alt={T('Öncelikli savaş kadrosu', 'Priority war squad')} draggable={false} loading="lazy" /><i aria-hidden="true">★</i>
    </button>
    {open && <PortalTip anchor={btn.current} onClose={() => setOpen(false)}><b>{T('Öncelikli savaş kadrosu', 'Priority war squad')}</b><small>{tip}</small></PortalTip>}
  </span>;
}

/** Sunucudaki öncelik listesi. `toggle` gerçek atamayı sunucuda yapar; sayfa değişmez, liste yeniden yüklenmez (kaydırma konumu korunur). */
export function usePriority() {
  const [ids, setIds] = useState<number[]>([]); const busy = React.useRef(false);
  useEffect(() => { let live = true; if (getSess()) void api<any>('GET', '/api/war/priority').then((r) => { if (live && r.ok && Array.isArray(r.data?.ids)) setIds(r.data.ids); }); return () => { live = false; }; }, []);
  const set = React.useMemo(() => new Set(ids), [ids]);
  const toggle = async (userId: number) => {
    if (busy.current) return; busy.current = true;
    try {
      const on = !set.has(userId); const r = await api<any>('POST', '/api/war/priority', { userId, on });
      if (r.ok && Array.isArray(r.data?.ids)) { setIds(r.data.ids); toastPush({ msg: on ? T('Savaş kadrosuna atandı', 'Added to the war squad') : T('Savaş kadrosundan çıkarıldı', 'Removed from the war squad'), cat: 'success' }); }
      else toastPush({ msg: r.data?.error === 'forbidden' ? T('Kadro atama yetkin yok.', 'You cannot manage the war squad.') : r.data?.error === 'not_member' ? T('Bu kişi klan üyesi değil.', 'Not a clan member.') : T('Kadro ataması yapılamadı.', 'Could not update the war squad.') + ` (${r.data?.error || 'HTTP ' + r.status})`, cat: 'error' });
    } finally { busy.current = false; }
  };
  return { ids: set, toggle, label: (userId: number) => (set.has(userId) ? T('Savaş kadrosundan çıkar', 'Remove from war squad') : T('Savaş kadrosuna ata', 'Add to war squad')) };
}
