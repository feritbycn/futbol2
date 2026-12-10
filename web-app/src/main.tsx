import React from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles.css';
import { useStore } from './game/store';
import './game/stadium';
import * as G from './game/state';
import * as C from './game/club';
createRoot(document.getElementById('root') as HTMLElement).render(<App />);

// Uygulama arka plandan dönünce WebView yerleşimi bozulabiliyor: kaydırmayı sıfırla, yeniden ölçtür.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  for (const el of [document.documentElement, document.body]) { el.scrollLeft = 0; el.scrollTop = 0; }
  setTimeout(() => window.dispatchEvent(new Event('resize')), 50);
});

// Otomatik maç ilerlemesi: açıkken 30 sn'de bir, arka plandan dönünce hemen kontrol edilir.
import * as TD from './game/autoTd';
const tickAuto = () => { const st = useStore.getState(); if (!st.save) return; if ((st.save as G.Save).seasonStarted === true) st.mutate((x: G.Save) => { C.ensureSales(x); C.tickCombine(x); }); const sv = st.save as G.Save; const auto = TD.fastMode(sv); if (!auto && sv.seasonStarted === true && TD.isVisible()) st.mutate((x: G.Save) => { G.autoCalendarTick(x, Date.now(), 8, false); }); const due = sv.nextMatchAt; if (auto || (due && Date.now() >= due)) { const r0 = sv.round; const name = (x: G.Save, rr: number) => { const f = x.fixtures.find((q) => q.round === rr && (q.home === G.MY_ID || q.away === G.MY_ID)); return f ? G.clubDef(x, f.home === G.MY_ID ? f.away : f.home)?.name : ''; }; const opp = name(sv, r0); st.mutate((x: G.Save) => { const n = G.autoPlayDue(x); if (n) setTimeout(() => { const cur = useStore.getState().save as G.Save; const t = TD.tdRead(cur).last; if (auto && t) { useStore.getState().notify?.(`⚽ Maç başladı: ${opp}`); setTimeout(() => useStore.getState().notify?.(`⚽ Maç bitti: ${opp} ${t.home ? `${t.hg}-${t.ag}` : `${t.ag}-${t.hg}`}`), 1500); } else useStore.getState().notify?.(`⚽ ${n}`); }, 0); }); } };
setInterval(tickAuto, 10_000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') tickAuto(); });
setTimeout(tickAuto, 1500);
