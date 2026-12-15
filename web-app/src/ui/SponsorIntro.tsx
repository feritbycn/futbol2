import { useEffect, useRef, useState } from 'react';
import { getLang } from '../i18n';
import * as SP from '../game/sponsors';
import { useStore } from '../game/store';
import { protIndex } from '../game/newPlayer';
const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
/** Aşama 49: animasyon başı sponsor sunumu. İlk anda atlanabilir; 1–3 sn; günlük sınır sunucuda; ilk 10 maç koruması varsa gösterilmez; sonuç/oyun akışı değişmez. */
export function SponsorIntro({ onDone }: { onDone: () => void }) {
  const save = useStore((x) => x.save); const prot = save ? protIndex(save as any) != null : false; const it = useRef(SP.pick('animIntro')); const t0 = useRef(Date.now()); const done = useRef(false); const [go, setGo] = useState<boolean | null>(null); const [bad, setBad] = useState(false);
  const fin = (kind: 'skip' | 'complete') => { if (done.current) return; done.current = true; if (it.current) void SP.record(it.current, 'animIntro', kind, Date.now() - t0.current); onDone(); };
  useEffect(() => { if (!it.current || prot) { done.current = true; onDone(); return; } void SP.record(it.current, 'animIntro', 'show').then((r) => { if (!r.allowed) { done.current = true; onDone(); } else { setGo(true); t0.current = Date.now(); } }); }, []); // eslint-disable-line
  useEffect(() => { if (go !== true || !it.current) return; const t = setTimeout(() => fin('complete'), Math.min(3, Math.max(1, it.current.presentSec || 2)) * 1000); return () => clearTimeout(t); }, [go]); // eslint-disable-line
  if (go !== true || !it.current || done.current) return null; const x = it.current;
  return <div className="sp-intro" role="dialog" aria-label={L('Sponsor sunumu', 'Sponsor presentation')} style={{ position: 'fixed', inset: 0, zIndex: 80, background: 'rgba(8,14,28,.94)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 10, color: '#F1F5FF' }}>
    {!bad && (x.adImg || x.logo) ? <img src={SP.imgUrl(x.adImg || x.logo)} alt={x.sponsor} onError={() => setBad(true)} style={{ maxWidth: '70%', maxHeight: '40%', objectFit: 'contain' }} /> : null}
    <b style={{ fontSize: 20, color: '#EAC34E', textAlign: 'center', padding: '0 16px' }}>{x.presentText || L(`${x.sponsor} Sunar`, `Presented by ${x.sponsor}`)}</b>{x.slogan && <span className="sm" style={{ color: '#A9B9D0' }}>{x.slogan}</span>}
    <button className="btn sec" style={{ position: 'absolute', right: 12, top: 12, minHeight: 44 }} onClick={() => fin('skip')}>{L('Atla', 'Skip')}</button></div>;
}
