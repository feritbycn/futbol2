import React, { useState } from 'react';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import { Page } from './main';
import type { Save } from '../game/state';
import { STAFF_ROLES, crewOf } from '../game/state';
import { marketFor, hire, release, severance, SEVERANCE_ROUNDS } from '../game/staff';
import { Modal } from '../ui/common';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const ROLE_TR: Record<string, string> = { assistant: 'Yardımcı teknik direktör', attack: 'Hücum antrenörü', defense: 'Savunma antrenörü', keeper: 'Kaleci antrenörü', fitness: 'Kondisyon', youth: 'Akademi', scout: 'Gözlemci', doctor: 'Doktor', physio: 'Fizyoterapist', psych: 'Psikolog', analyst: 'Analist', director: 'Spor direktörü' };
const EFFECT_TR: Record<string, string> = { fitness: 'Antrenman kalitesi', doctor: 'Sağlık / iyileşme', physio: 'Sağlık / iyileşme', scout: 'Gözlemci raporu kalitesi', analyst: 'Rapor doğruluğu', assistant: 'Genel takım bonusu', attack: 'Genel takım bonusu', defense: 'Genel takım bonusu', keeper: 'Genel takım bonusu', youth: 'Genel takım bonusu', psych: 'Genel takım bonusu', director: 'Genel takım bonusu' };
export const Portrait = ({ n, w = 44 }: { n: number; w?: number }) => <svg viewBox="0 0 40 40" width={w} height={w} role="img" aria-label="portre"><circle cx="20" cy="20" r="20" fill={`hsl(${(n * 47) % 360} 40% 30%)`} /><circle cx="20" cy="15" r="7" fill={`hsl(${20 + (n * 13) % 30} 45% ${55 + (n % 4) * 5}%)`} /><path d="M6 38c1-9 7-13 14-13s13 4 14 13z" fill={`hsl(${(n * 47 + 180) % 360} 35% 45%)`} /></svg>;
export function StaffMarket() {
  const s = useStore((x) => x.save as Save), mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify); const [role, setRole] = useState<string | null>(null); const crew = crewOf(s);
  const wages = crew.reduce((a, m) => a + m.salary, 0); const msg = (r: any) => notify(r?.ok ? L('Tamam', 'Done') : r?.err === 'transfer.noMoney' ? L('Yetersiz bakiye', 'Insufficient funds') : r?.err === 'role_filled' ? L('Bu rol dolu; önce ayrılık yapın', 'Role filled; release first') : L('Yapılamadı', 'Failed'));
  return <Page title={L('Teknik ekip ve personel', 'Staff')} back>
    <div className="card sm mut">{L(`Haftalık maaş toplamı: ${wages.toLocaleString('tr-TR')} Altın (maaş günü her tur tek ödeme). İşe alım bedeli ${SEVERANCE_ROUNDS} haftalık maaş; ayrılış tazminatı ${SEVERANCE_ROUNDS} haftalık maaş; sözleşme 2 sezon.`, `Weekly wages ${wages}.`)}</div>
    {STAFF_ROLES.map((r) => { const m = crew.find((x) => x.role === r); return <div className="card" key={r} style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
      {m ? <Portrait n={m.portrait} /> : <div style={{ width: 44, height: 44, borderRadius: 22, background: '#222' }} />}
      <div className="sp"><b>{ROLE_TR[r]}</b>{m ? <><div className="sm">{m.name || L('Mevcut personel', 'Existing')} • {m.age} {L('yaş', 'y')} • {L('deneyim', 'exp')} {m.exp} • {'★'.repeat(m.stars)}{'☆'.repeat(5 - m.stars)}</div><div className="sm mut">{m.salary.toLocaleString('tr-TR')} Altın/{L('hafta', 'wk')} • {m.seasonsLeft} {L('sezon', 'season')}</div></> : <div className="sm mut">{L('Boş', 'Vacant')} • {EFFECT_TR[r]}</div>}</div>
      {m ? <button className="btn sm sec" style={{ minHeight: 44 }} onClick={() => msg(mut((x: Save) => release(x, m.id)))}>{L('Ayrıl', 'Release')} −{severance(m).toLocaleString('tr-TR')}</button> : <button className="btn sm" style={{ minHeight: 44 }} onClick={() => setRole(r)}>{L('Personel pazarı', 'Market')}</button>}</div>; })}
    {role && <Modal onClose={() => setRole(null)}><h3>{ROLE_TR[role]}</h3>{marketFor(s, role).map((c) => <div key={c.id} className="row2" style={{ gap: 8, margin: '8px 0' }}><Portrait n={c.portrait} /><div className="sp sm"><b>{c.name}</b><div className="mut">{c.age} {L('yaş', 'y')} • {L('deneyim', 'exp')} {c.exp} • {'★'.repeat(c.stars)}{'☆'.repeat(5 - c.stars)}</div><div>{c.salary.toLocaleString('tr-TR')} Altın/{L('hafta', 'wk')} • {L('bedel', 'fee')} {c.fee.toLocaleString('tr-TR')}</div></div><button className="btn sm" style={{ minHeight: 44 }} disabled={s.money < c.fee} onClick={() => { msg(mut((x: Save) => hire(x, role, c.id))); setRole(null); }}>{L('İşe al', 'Hire')}</button></div>)}</Modal>}
  </Page>;
}
