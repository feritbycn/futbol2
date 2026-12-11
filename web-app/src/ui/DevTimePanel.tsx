import React from 'react';
import * as CK from '../game/clockAcct';
import { phaseOf } from '../game/matchPhase';
import * as MS from '../game/matchservice';
import type { Save } from '../game/state';
/** Geliştirici zaman günlüğü (yalnız test modunda): yaşam döngüsü, tek yürütücü, geçiş sayısı, son ilerletme kararları, tekrar engelleri. */
export function DevTimePanel({ s }: { s: Save }) {
  const [, f] = React.useReducer((x: number) => x + 1, 0); React.useEffect(() => { const i = setInterval(f, 1000); return () => clearInterval(i); }, []);
  const p = phaseOf(s); const L = CK.devLog.slice(-12).reverse(); const dup = CK.devLog.filter((x) => x.src === 'dup-blocked').length;
  const row = (k: string, v: React.ReactNode) => <div className="row" style={{ justifyContent: 'space-between', fontSize: 11 }}><span className="mut">{k}</span><b>{v}</b></div>;
  return <div className="card" style={{ marginTop: 6 }}>
    {row('lifecycle', p.phase)}{row('matchId', p.matchId || '—')}{row('dk', p.minute ?? '—')}{row('leader', CK.isLeader() ? 'evet (' + CK.tabId() + ')' : 'hayır')}
    {row('görünürlük geçişi', CK.transitions())}{row('aktif maç zamanlayıcısı', MS.get() && !MS.get()!.finished ? 1 : 0)}{row('son işlenen zaman', (s as any).calTick?.seen ? new Date((s as any).calTick.seen).toLocaleTimeString() : '—')}
    {row('gün ilerlemesi (ön-plan-eşdeğeri ms)', Math.round((s as any).calTick?.prog || 0))}{row('tekrar engeli', dup)}
    <div style={{ maxHeight: 120, overflow: 'auto', fontSize: 10, marginTop: 4 }}>{L.map((x, i) => <div key={i} className="mut">{new Date(x.at).toLocaleTimeString()} {x.src} gerçek {Math.round(x.realMs / 1000)} sn → hesap {Math.round(x.fgMs / 1000)} sn {x.note || ''}</div>)}</div>
  </div>;
}
