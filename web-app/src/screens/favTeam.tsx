import { useState } from 'react';
import * as S from '@fi/shared';
import { useStore } from '../game/store';
import * as G from '../game/state';
import * as F from '../game/favTeam';
import { getLang } from '../i18n';
import { Page } from './main';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const Shield = () => <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden><path d="M12 2 4 5v6c0 5 3.5 9 8 11 4.5-2 8-6 8-11V5z" fill="none" stroke="currentColor" strokeWidth="1.8" /><circle cx="12" cy="12" r="3.5" fill="currentColor" /></svg>; // nötr ortak ikon: gerçek arma YOK
export function FavTeamScreen() {
  const s = useStore((x) => x.save as G.Save), mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify); const [q, setQ] = useState(''); const cur = F.teamOf(s); const fav = F.get(s); const disabled: string[] = (s as any).favDisabled || [];
  const VIS: [S.FavVisibility, string, string][] = [['everyone', 'Herkes', 'Everyone'], ['friends', 'Arkadaşlar', 'Friends'], ['hidden', 'Gizli', 'Hidden']];
  return <Page title={L('Tuttuğum Takım', 'My Team')} back>
    <div className="card"><div className="sm mut">{S.FAV_DISCLAIMER}</div><div className="sm" style={{ marginTop: 6 }}>{L('İsteğe bağlı: seçmeden geçebilirsin. Tercih sanal takımını, gücünü, klanını veya finansını etkilemez.', 'Optional: you may skip. It does not affect your virtual team, strength, clan or finances.')}</div></div>
    {cur && fav && <div className="card"><div className="row"><Shield /><b className="sp">{cur.name}</b><span className="sm mut">{cur.league}</span></div>
      <label>{L('Profil görünürlüğü', 'Profile visibility')}</label><div className="seg">{VIS.map(([v, a, b]) => <button key={v} className={fav.visibility === v ? 'on' : ''} onClick={() => mut((x: G.Save) => F.setVisibility(x, v))}>{L(a, b)}</button>)}</div>
      <button className="btn sec full" style={{ marginTop: 6 }} onClick={() => { mut((x: G.Save) => F.clear(x)); notify(L('Kaldırıldı', 'Removed')); }}>{L('Tercihi kaldır', 'Remove')}</button></div>}
    <input className="inp" value={q} onChange={(e) => setQ(e.target.value)} placeholder={L('Ülke / lig / takım ara', 'Search country / league / team')} style={{ minHeight: 44 }} />
    {S.searchTeams(q, disabled).map((t) => <button key={t.id} className="card row" style={{ width: '100%', textAlign: 'start', gap: 8 }} onClick={() => { const r = mut((x: G.Save) => F.set(x, t.id, disabled)) as any; notify(r.ok ? L('Kaydedildi', 'Saved') : L('Seçilemedi', 'Unavailable')); }}><Shield /><b className="sp">{t.name}</b><span className="sm mut">{t.country} · {t.league}</span>{cur?.id === t.id && <span>✓</span>}</button>)}
  </Page>;
}
