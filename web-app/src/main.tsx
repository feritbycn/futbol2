import './game/trustedBoot'; // Date.now/new Date() → sunucu saati (telefon saatine güvenme)
import React from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import '@fontsource-variable/inter';
import './styles.css';
import { useStore } from './game/store';
import './game/stadium';
import * as G from './game/state';
import * as C from './game/club';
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
import * as AB from './game/autoBanner';
import * as MS from './game/matchservice';
import * as TR from './game/train';
G.LIVE_HOOK.enabled = true;
/** Otomatik kariyer: takvim bir maça geldiyse maç GERÇEK canlı akışta başlar (otomatik yönetimde); başka maç sürüyorsa ikinci maç başlamaz. */
function startLiveReq() { const st = useStore.getState(); const sv = st.save as G.Save | null; const id = (sv as any)?.liveReq as string | undefined; if (!sv || !id) return; if (MS.isActive()) { if (MS.get()!.fixtureId === id) st.mutate((x: G.Save) => { delete (x as any).liveReq; }); return; } if (MS.get()?.finished) MS.dismiss();
  const r = MS.start(id); if (r.ok) { MS.handoff(); AB.hide(); CK.dev({ at: Date.now(), src: 'live-start', realMs: 0, fgMs: 0, note: id }); } st.mutate((x: G.Save) => { delete (x as any).liveReq; }); }
import * as MA from './game/matchAlert';
import * as MD from './game/matchday';
import * as ELg from './game/errlog';
ELg.install();
const tickAuto = () => { const st = useStore.getState(); if (!st.save) return; if (!CK.isLeader()) return; /* çoklu sekme: yalnız lider sekme zamanı ilerletir */ if (MD.on(st.save as G.Save)) st.mutate((x: G.Save) => { MD.tick(x, Date.now()); }); { const mp = MD.on(st.save as G.Save) && !MD.view(st.save as G.Save).ready ? null : MA.pending(st.save as G.Save, Date.now()); if (mp) { st.mutate((x: G.Save) => { MA.announce(x, Date.now()); }); if (mp.fresh && (st.save as any).settings?.nOff?.match !== true) st.notify('⏰ Maç saati geldi! Maça Hazırlık ekranından girebilirsin.'); } } if ((st.save as G.Save).seasonStarted === true) st.mutate((x: G.Save) => { C.ensureSales(x); C.tickCombine(x); }); const sv = st.save as G.Save; const auto = TD.fastMode(sv); if (!auto && sv.seasonStarted === true && TD.isVisible()) st.mutate((x: G.Save) => { G.autoCalendarTick(x, Date.now(), 8, false); }); const due = sv.nextMatchAt; if (auto) { const r0 = sv.round; const name = (x: G.Save, rr: number) => { const f = x.fixtures.find((q) => q.round === rr && (q.home === G.MY_ID || q.away === G.MY_ID)); return f ? G.clubDef(x, f.home === G.MY_ID ? f.away : f.home)?.name : ''; }; const opp = name(sv, r0); if (MS.get()?.finished) MS.dismiss(); st.mutate((x: G.Save) => { const n = G.autoPlayDue(x); if (n) setTimeout(() => { /* telafi edilen (çevrimdışı) maçlar için özet şeridi */ AB.play(useStore.getState().save as G.Save, { liveMs: 60_000 }); const cur = useStore.getState().save as G.Save; const t = TD.tdRead(cur).last; void t; void opp; /* skor şeridi (AB.play) başlangıç ve sonucu zaten gösterir */ }, 0); }); } startLiveReq(); };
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
