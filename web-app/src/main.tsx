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
const tickAuto = () => { const st = useStore.getState(); if (!st.save) return; if ((st.save as G.Save).seasonStarted === true) st.mutate((x: G.Save) => { C.ensureSales(x); C.tickCombine(x); TD.clampVisible(x); }); const due = (st.save as G.Save).nextMatchAt; if (due && Date.now() >= due) { const f0 = G.myFixture(st.save as G.Save); const opp = f0 ? G.clubDef(st.save as G.Save, f0.home === G.MY_ID ? f0.away : f0.home)?.name : ''; const auto = TD.fastMode(st.save as G.Save); if (auto && opp) st.notify?.(`⚽ Maç başladı: ${opp}`); st.mutate((x: G.Save) => { const n = G.autoPlayDue(x); if (n) setTimeout(() => { const t = TD.tdRead(useStore.getState().save as G.Save).last; useStore.getState().notify?.(auto && t ? `⚽ Maç bitti: ${opp} ${t.home ? `${t.hg}-${t.ag}` : `${t.ag}-${t.hg}`}` : `⚽ ${n}`); }, auto ? 1500 : 0); }); } };
setInterval(tickAuto, 10_000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') tickAuto(); });
setTimeout(tickAuto, 1500);
