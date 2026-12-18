import React, { useEffect, useState } from 'react';
import * as CTm from '../game/careerTime';
import * as MD from '../game/matchday';
import { useStore } from '../game/store';
import * as G from '../game/state';
import * as Cal from '../game/calendar';
import { nextUserMatch, kindName, oppName, isDue } from '../game/fixtureHub';
import { getLang } from '../i18n';
import { Icon } from './common';
const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);

const cupMsg = (e?: string) => ({ in_progress: L('Devam eden maç bitmeden kullanılamaz.', 'Not available during a live match.'), no_jumps_left: L('Ücretsiz hakkın kalmadı (0 hak).', 'No free jumps left (0).'), not_authorized: L('Test yetkin yok veya süresi doldu.', 'No active test access.'), offline: L('Sunucuya ulaşılamadı.', 'Server unreachable.'), already: L('Kupa maçı günü zaten geldi.', 'Cup day already reached.') } as Record<string, string>)[e || ''] || L('Şu an atlanamıyor; tekrar dene.', 'Cannot skip right now; try again.');
/** Kupa gününe atla: ücretsiz günlük hak (lig atlamasıyla aynı havuz) veya yetkili test erişimi. Aradaki günler tek tek işlenir; devam eden maçta kapalıdır. */
function CupJump({ day, fid }: { day: number; fid: string }) {
  const s = useStore((x) => x.save as G.Save), notify = useStore((x) => x.notify); const [js, setJs] = useState<CTm.JumpState | null>(null), [ta, setTa] = useState(false), [busy, setBusy] = useState(false);
  const refresh = () => { void CTm.jumpState(s).then(setJs); void import('../game/online').then(async ({ api, getSess }) => { if (!getSess()) return setTa(false); const r = await api<any>('GET', '/api/me/test-access'); setTa(!!(r.ok && r.data?.active)); }).catch(() => setTa(false)); };
  useEffect(() => { refresh(); }, []); // eslint-disable-line
  const go = async () => { if (busy) return; setBusy(true); try {
    const st = useStore.getState(); const cur = st.save as G.Save; if (MD.view(cur).status === 'IN_PROGRESS') { notify(cupMsg('in_progress')); return; } if (Cal.calRead(cur).day >= day) { notify(cupMsg('already')); return; }
    let release: (() => Promise<void>) | null = null;
    if (ta) { const { api } = await import('../game/online'); const r = await api<any>('POST', '/api/me/test-access/use', { key: `cup:${cur.season}:${fid}`.replace(/[^\w:.-]/g, '_').slice(0, 80) }); if (!r.ok) { notify(cupMsg(r.status === 0 ? 'offline' : 'not_authorized')); return; } }
    else { const c = await CTm.claimJump(cur); if (!c.ok) { notify(cupMsg(c.err)); return; } release = c.release; }
    const r = st.mutate((x: G.Save) => { const res = Cal.goToDay(x, day); if (res.days > 0) (x as any).calTick = { at: Date.now() }; return res; }) as any;
    if (!r || !r.days) { if (release) await release(); notify(cupMsg()); return; } notify(L('Kupa gününe gelindi.', 'Cup day reached.'));
  } finally { setBusy(false); refresh(); } };
  const lbl = ta ? L('Kupa Gününe Git (TEST)', 'Go to Cup Day (TEST)') : js?.unlimited ? L('Kupa Gününe Git', 'Go to Cup Day') : `${L('Kupa Gününe Git', 'Go to Cup Day')} — ${js ? `${js.left}/${js.max}` : '…'} ${L('Hak', 'left')}`;
  return <button className="btn sec full" style={{ marginTop: 6, ...(ta ? { borderColor: '#34d399' } : {}) }} disabled={busy || (!ta && (!js || (!js.unlimited && js.left <= 0)))} onClick={go}>{lbl}</button>;
}
/** V3/11: En yakın kullanıcı maçı kupa maçıysa gösterilir; lig maçı sırayı atlayamaz. Hedef: Kupalar. */
export function NextCupBar() {
  const s = useStore((x) => x.save as G.Save), go = useStore((x) => x.go); const nu = nextUserMatch(s);
  if (!nu || nu.comp !== 'cup' || G.seasonOver(s) && false) return null; const due = isDue(s, nu);
  return <div className="card" style={{ borderColor: 'var(--gold)' }} role="status"><div className="row"><Icon name="trophy" size={18} /><b className="sp">{kindName(nu.kind)} · {nu.stage}</b><span className="sm">{Cal.dateStr(s, nu.day, getLang() === 'tr' ? 'tr' : 'en')}</span></div>
    <div className="sm" style={{ margin: '4px 0 8px' }}>{nu.isHome ? s.club.short : oppName(s, nu)} – {nu.isHome ? oppName(s, nu) : s.club.short} · {due ? L('Kupa maçı günü geldi; lig maçından önce oynanır.', 'Cup match day; it is played before the league match.') : L('En yakın maç bu kupa maçı.', 'Your nearest match is this cup match.')}</div>
    <button className="btn full" onClick={() => due ? go('prematch', { fixtureId: nu.fixtureId }) : go('cups')}>{due ? L('Kupa maçına git', 'Go to cup match') : L('Kupaları aç', 'Open cups')} ›</button>{!due && <CupJump day={nu.day} fid={String(nu.fixtureId)} />}</div>;
}
export const nextIsCup = (s: G.Save) => nextUserMatch(s)?.comp === 'cup';
