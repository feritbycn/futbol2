/** V4.3.217: otomatik kariyer nabzı (main.tsx'ten ayrıldı; davranış testleri aynı kodu çalıştırır). Canlı maçın tek kaynağı matchservice'tir. */
import { useStore } from './store';
import * as G from './state';
import * as C from './club';
import * as TD from './autoTd';
import * as CK from './clockAcct';
import * as AB from './autoBanner';
import * as MS from './matchservice';
import * as RP from './replay';
import * as MA from './matchAlert';
import * as MD from './matchday';
/** Otomatik kariyer: takvim bir maça geldiyse maç GERÇEK canlı akışta başlar (otomatik yönetimde); başka maç sürüyorsa ikinci maç başlamaz. */
function startLiveReq() { const st = useStore.getState(); const sv = st.save as G.Save | null; const id = (sv as any)?.liveReq as string | undefined; if (!sv || !id) return; if (MS.isActive()) { if (MS.get()!.fixtureId === id) st.mutate((x: G.Save) => { delete (x as any).liveReq; }); return; } if (MS.get()?.finished) MS.dismiss();
  const r = MS.start(id); if (r.ok) { MS.handoff(); AB.hide(); CK.dev({ at: Date.now(), src: 'live-start', realMs: 0, fgMs: 0, note: id }); } st.mutate((x: G.Save) => { delete (x as any).liveReq; }); }
export const tickAuto = () => { const st = useStore.getState(); if (!st.save) return; if (!CK.isLeader()) return; /* çoklu sekme: yalnız lider sekme zamanı ilerletir */ if (!MS.get() && MS.hasPersisted()) MS.recover(); /* yarım kalan maç ÖNCE kurulur; yoksa takvim aynı maçı anında sonuçlandırır */ if (MD.on(st.save as G.Save)) st.mutate((x: G.Save) => { MD.tick(x, Date.now()); }); { const mp = MD.on(st.save as G.Save) && !MD.view(st.save as G.Save).ready ? null : MA.pending(st.save as G.Save, Date.now()); if (mp) { st.mutate((x: G.Save) => { MA.announce(x, Date.now()); }); if (mp.fresh && (st.save as any).settings?.nOff?.match !== true) st.notify('⏰ Maç saati geldi! Maça Hazırlık ekranından girebilirsin.'); } } if ((st.save as G.Save).seasonStarted === true) st.mutate((x: G.Save) => { C.ensureSales(x); C.tickCombine(x); }); const sv = st.save as G.Save; const auto = TD.fastMode(sv); if (!auto && sv.seasonStarted === true && TD.isVisible()) st.mutate((x: G.Save) => { G.autoCalendarTick(x, Date.now(), 8, false); }); const due = sv.nextMatchAt; if (auto) { { const v = MS.get(); if (v?.finished && st.screen !== 'live') { const r = RP.recOf(sv, RP.keyOf(sv, v.fixtureId)); MS.dismiss(); if (r) AB.showFinal(r); } } const t0 = Date.now(); st.mutate((x: G.Save) => { const n = G.autoPlayDue(x); if (n) setTimeout(() => { /* uygulama kapalıyken bitmiş maç: canlı gibi oynatılmaz, yalnız sonucu gösterilir; o anda maç sürüyorsa hiç gösterilmez */ const r = RP.list(useStore.getState().save as G.Save, { limit: 1 }).rows[0]; if (r && r.playedAt >= t0 && !MS.get()) AB.showFinal(r); }, 0); }); } startLiveReq(); };
