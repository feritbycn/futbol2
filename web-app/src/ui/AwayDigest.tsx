import React, { useEffect, useState } from 'react';
import { useStore } from '../game/store';
import * as NL from '../game/notifLog';
import type * as G from '../game/state';
import { getLang } from '../i18n';
import { Icon } from './icons';

/** "SEN YOKKEN KULÜBÜNDE": uygulama kapalıyken oluşan gerçek kayıtların kompakt özeti (aynı yokluk için bir kez). */
export function AwayDigest() {
  const has = useStore((s) => !!s.save), mut = useStore((s) => s.mutate), go = useStore((s) => s.go); const [lines, setLines] = useState<string[] | null>(null); const tr = getLang() !== 'en';
  useEffect(() => { if (!has) return; const id = setTimeout(() => { const r = mut((x: G.Save) => NL.takeAwayDigest(x)); if (r) setLines(r.lines); }, 4500); return () => clearTimeout(id); }, [has]);
  useEffect(() => { if (!has) return; const beat = () => mut((x: G.Save) => { NL.touchSeen(x); }); const iv = setInterval(beat, 60_000); const vis = () => { if (document.visibilityState === 'hidden') beat(); }; document.addEventListener('visibilitychange', vis); return () => { clearInterval(iv); document.removeEventListener('visibilitychange', vis); }; }, [has]);
  if (!lines) return null;
  return <div className="awd" role="dialog"><div className="awd-c"><div className="awd-h"><Icon name="clock" size={16} /> {tr ? 'SEN YOKKEN KULÜBÜNDE' : 'WHILE YOU WERE AWAY'}</div>
    <ul>{lines.map((l) => <li key={l}>{l}</li>)}</ul>
    <div className="row" style={{ gap: 8 }}><button className="btn sm sec" onClick={() => setLines(null)}>{tr ? 'Kapat' : 'Close'}</button><button className="btn sm" onClick={() => { setLines(null); go('notifications'); }}>{tr ? 'Bildirim Merkezi' : 'Notification Center'}</button></div>
    <small className="mut">{tr ? 'Bu özet Bildirim Merkezi › Sistem altında saklanır.' : 'This summary stays in Notification Center › System.'}</small></div></div>;
}
