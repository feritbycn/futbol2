import './game/trustedBoot'; // Date.now/new Date() → sunucu saati (telefon saatine güvenme)
import React from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import '@fontsource-variable/inter';
import './styles.css';
import { useStore } from './game/store';
import './game/stadium';
import * as G from './game/state';
createRoot(document.getElementById('root') as HTMLElement).render(<App />);

// Uygulama arka plandan dönünce WebView yerleşimi bozulabiliyor: kaydırmayı sıfırla, yeniden ölçtür.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  for (const el of [document.documentElement, document.body, document.getElementById('root')!]) if (el) { el.scrollLeft = 0; el.scrollTop = 0; }
  window.scrollTo(0, 0);
  for (const d of [50, 600, 1500, 3000]) setTimeout(() => window.dispatchEvent(new Event('resize')), d);
});

// Otomatik maç ilerlemesi: açıkken 30 sn'de bir, arka plandan dönünce hemen kontrol edilir.
import * as TD from './game/autoTd';
import * as CK from './game/clockAcct';
CK.markCold(); /* açılış: ilk takvim hesabında kapalı süre kapalı hızda */
import * as TR from './game/train';
import { tickAuto } from './game/autoTick';
G.LIVE_HOOK.enabled = true;
import * as ELg from './game/errlog';
ELg.install();
setInterval(tickAuto, 10_000);
/* V3.4: gözlemci/kamp süreleri (yalnız süre dolduysa yazar; ekran sayacı değil) */
import * as V34 from './game/v34';
import * as LNf from './game/localNotif';
/* V3.4/12: cihaz bildirimleri — kayıttan planlanır (tek kaynak), 4 sn debounce, imza değişmezse hiçbir şey yapılmaz */
void LNf.ensureChannels(); void LNf.wireTaps(); let lnT: any; useStore.subscribe((st) => { if (!st.save) return; clearTimeout(lnT); lnT = setTimeout(() => { const sv = useStore.getState().save as G.Save | null; if (sv) void LNf.sync(sv); }, 4000); });
setInterval(() => { const st = useStore.getState(); const sv = st.save as G.Save | null; if (!sv) return; const v = V34.v34(sv); const at = V34.now(sv); if ((v.scout && v.scout.state === 'active' && at >= v.scout.endAt) || v.camps.some((c) => c.state === 'active' && at >= c.endAt)) st.mutate((x: G.Save) => { V34.tick(x); }); }, 2000);
/* süreli antrenman: süresi dolan işler (uygulama açıkken) saniyeler içinde tamamlanır; otomatik TD yetkisi varsa dinlendirir/antrenman verir */
setInterval(() => { const st = useStore.getState(); const sv = st.save as G.Save | null; if (!sv) return; const now = Date.now(); const L = ((sv as any).tj || []) as { endAt: number }[]; if (L.some((j) => j.endAt <= Math.max(now, (sv as any).tClock || 0))) st.mutate((x: G.Save) => { TR.tick(x, now); }); }, 2000);
setInterval(() => { const st = useStore.getState(); const sv = st.save as G.Save | null; if (sv && sv.seasonStarted === true && TD.fastMode(sv)) st.mutate((x: G.Save) => { TR.autoManage(x, Date.now()); }); }, 60_000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') tickAuto(); });
setTimeout(tickAuto, 1500);
