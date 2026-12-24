import { useTurn } from '../game/present';
import React, { useEffect, useRef, useState } from 'react';
import { useStore } from '../game/store';
import * as NL from '../game/notifLog';
import type * as G from '../game/state';
import { getLang } from '../i18n';
import { api, getSess } from '../game/online';
import { Icon } from './icons';
import { openClanWars } from '../screens/clanv2';
import { warTab } from '../screens/clanWars';

/** "Tekrar Hoş Geldin": uygulama kapalıyken/arka plandayken oluşan gerçek kayıtların özeti. Aynı yokluk bir kez gösterilir; yalnız raporlar, işlem üretmez. */
export function AwayDigest() {
  const has = useStore((s) => !!s.save), mut = useStore((s) => s.mutate), go = useStore((s) => s.go), live = useStore((s) => s.screen === 'live'); const [rows, setRows] = useState<NL.DRow[] | null>(null); const tr = getLang() !== 'en'; const busy = useRef(false); const [wait, setWait] = useState(() => NL.awayGap(useStore.getState().save as any) >= NL.AWAY_MIN); /* özet hazırlanırken sıra tutulur: kutlama/ödül özetten önce açılmaz */ const turn = useTurn('digest', (wait || !!rows) && !live);
  useEffect(() => {
    if (!has) return; let t: any = 0;
    const run = async () => {
      const s = useStore.getState().save as G.Save | null; if (busy.current) return; if (!s || NL.awayGap(s) < NL.AWAY_MIN) { setWait(false); return; } busy.current = true;
      try {
        const last = (s as any).lastSeen as number, from = Math.min(last, Number((s as any).awayWarFrom) || last); let wars: NL.WarSum | undefined, seen = 0, ok = false;
        if (getSess()) { try { const r = await api<any>('GET', `/api/me/welcome?since=${from}`, undefined, undefined, { timeoutMs: 5000 }); if (r.ok && r.data?.wars) { wars = r.data.wars; seen = Number(r.data.seen) || 0; ok = true; } } catch { /* bağlantı yok: yerel kayıtlar yeter */ } }
        const r = mut((x: G.Save) => { const q = NL.takeAwayDigest(x, Date.now(), NL.AWAY_MIN, { wars, seen }); if (ok || !getSess()) delete (x as any).awayWarFrom; else (x as any).awayWarFrom = from; /* sunucuya ulaşılamadıysa savaş sonuçları bir sonraki özete kalır */ return q; }) as ReturnType<typeof NL.takeAwayDigest>;
        if (ok) void api('POST', '/api/me/welcome/seen', { to: Date.now() }).catch(() => undefined);
        if (r?.rows.length) setRows(r.rows);
      } finally { busy.current = false; setWait(false); }
    };
    const later = (ms: number) => { if (NL.awayGap(useStore.getState().save as any) >= NL.AWAY_MIN) setWait(true); clearTimeout(t); t = setTimeout(() => void run(), ms); };
    /* nabız: uzun bir boşluk varsa önce özet çıkarılır, sonra nabız yenilenir (yoksa olaylar kaybolurdu) */
    const beat = () => { if (NL.awayGap(useStore.getState().save as any) >= NL.AWAY_MIN) { later(3000); return; } mut((x: G.Save) => { NL.touchSeen(x); }); };
    const s0 = useStore.getState().save as any; if (s0 && !s0.lastSeen) mut((x: G.Save) => { NL.touchSeen(x); });
    later(1500); const iv = setInterval(beat, 60_000); const vis = () => { if (document.visibilityState === 'hidden') { if (NL.awayGap(useStore.getState().save as any) < NL.AWAY_MIN) beat(); } else if (NL.awayGap(useStore.getState().save as any) >= NL.AWAY_MIN) later(3000); };
    document.addEventListener('visibilitychange', vis); return () => { clearTimeout(t); clearInterval(iv); document.removeEventListener('visibilitychange', vis); };
  }, [has]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!rows || !turn) return null; const close = () => setRows(null);
  const open = (r: NL.DRow) => { close(); if (r.go === 'wars') { warTab.next = 'hist'; openClanWars(); go('clan'); } else if (r.go === 'offers') go(getSess() ? 'gmarket' : 'transferWindow'); else go(r.go as any); };
  return <div className="awd" role="dialog" aria-modal="true" aria-label={tr ? 'Tekrar hoş geldin' : 'Welcome back'}><div className="awd-c">
    <div className="awd-h"><Icon name="clock" size={28} /><span><b>{tr ? 'Tekrar Hoş Geldin!' : 'Welcome Back!'}</b><small>{tr ? 'Sen yokken kulübünde yaşananlar' : 'What happened at your club while you were away'}</small></span></div>
    <div className="awd-l">{rows.map((r) => <button key={r.k} className={`awd-r ${r.tone}`} onClick={() => open(r)}><i><Icon name={r.icon as any} size={18} /></i><span>{r.label}{r.sub && <small>{r.sub}</small>}</span><strong>{r.val}</strong><em>›</em></button>)}</div>
    <div className="awd-f"><button className="btn sec" onClick={close}>{tr ? 'Kapat' : 'Close'}</button><button className="btn sec" onClick={() => { close(); go('notifications'); }}><Icon name="bell" size={15} /> {tr ? 'Bildirim Merkezi' : 'Notification Center'}</button><button className="btn" onClick={() => { close(); go('away'); }}>{tr ? 'Ayrıntılı Rapor' : 'Full Report'}</button></div>
    <div className="awd-n">{tr ? 'Bu özet Bildirim Merkezi › Sistem altında saklanır.' : 'This summary stays in Notification Center › System.'}</div></div></div>;
}
