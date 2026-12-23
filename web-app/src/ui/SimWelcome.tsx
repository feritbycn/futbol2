// Aşama 91: AI klan başvurusu kabul edildiğinde "Klanımıza Hoş Geldin!" penceresi. Veri sunucudan gelir (/api/clan/sim/welcome); ack ile bir kez gösterilir.
import { useTurn } from '../game/present';
import React, { useEffect, useState } from 'react';
import { getLang } from '../i18n';
import { api, getSess } from '../game/online';
import { useStore } from '../game/store';
import * as C from '../game/club';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
export function SimWelcome() {
  const [w, setW] = useState<any>(null), go = useStore((x) => x.go), mutate = useStore((x) => x.mutate);
  useEffect(() => {
    let live = true; const poll = async () => { if (!getSess() || document.hidden) return; const r = await api<any>('GET', '/api/clan/sim/welcome'); if (live && r.ok && r.data?.items?.length) setW((cur: any) => cur || { ...r.data, it: r.data.items[0] }); };
    void poll(); const i = setInterval(() => void poll(), 45_000); const v = () => { if (!document.hidden) void poll(); }; document.addEventListener('visibilitychange', v); return () => { live = false; clearInterval(i); document.removeEventListener('visibilitychange', v); };
  }, []);
  const live = useStore((x) => x.screen === 'live'); const turn = useTurn('simWelcome', !!w && !live);
  if (!w || !turn) return null; const it = w.it;
  const close = async (to: boolean) => { setW(null); await api('POST', '/api/clan/sim/welcome/ack', { id: it.id }); const me = await api<any>('GET', '/api/clan/me'); if (me.ok && me.data?.clan) mutate((x: any) => C.syncClan(x, { id: me.data.clan.id, name: me.data.clan.name, tag: me.data.clan.tag, crest: me.data.clan.crest, memberCount: me.data.clan.memberCount, leaderId: me.data.clan.leaderId })); if (to) go('clan'); };
  return <div className="modal swl-wrap" role="dialog" aria-modal="true"><div className="swl">
    {w.anim !== false && <div className="swl-fx" aria-hidden>{Array.from({ length: 18 }, (_, i) => <i key={i} style={{ ['--a' as any]: `${i * 20}deg`, animationDelay: `${(i % 6) * 0.1}s` }} />)}</div>}
    <img className="swl-logo" src={`./assets/ai-crests/${it.logo}.webp`} alt="" width={96} height={96} />
    <h3>{w.title}</h3><div className="swl-nm">[{it.tag}] {it.name}</div><div className="swl-ok">{L('Başvurun Kabul Edildi', 'Application Accepted')}</div>
    <p>{it.text}</p>
    <div className="row" style={{ gap: 8, justifyContent: 'center' }}><button className="btn" onClick={() => void close(true)}>{L('Klanıma Git', 'Go to my clan')}</button><button className="btn sec" onClick={() => void close(false)}>{L('Kapat', 'Close')}</button></div></div></div>;
}
