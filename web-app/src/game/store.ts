import { markSaveLoad, isGainToast } from './gainWatch';
import * as NL from './notifLog';
import * as MD from './matchday';
import * as TR from './train';
import { create } from 'zustand';
import * as SG from './saveguard';
import { Save, load, persist, wipe, notifications, unseenNotifs } from './state';
import { setLang, getLang } from '../i18n';
import * as Guide from './guide';
import * as MG from './memguard';
import { routeNotify } from './alerts';
import { toastPush } from './toastMgr';

export type Screen = string;
export interface Fx { kind: string; title: string; sub?: string; player?: any; trophy?: string; }
interface Store {
  save: Save | null; notifCount: number; fx: Fx | null; celebrate: (f: Fx) => void; clearFx: () => void; screen: Screen; stack: Screen[]; params: any; toast: string | null;
  setSave: (s: Save | null) => void;
  mutate: (f: (s: Save) => any) => any;
  seasonFx: { season: number; club: string } | null; setSeasonFx: (v: { season: number; club: string } | null) => void;
  marketOpen: boolean; openMarket: () => void; closeMarket: () => void;
  go: (s: Screen, params?: any) => void; back: () => void; root: (s: Screen) => void; notify: (m: string) => void; reset: () => void;
}
let failShown = false;
let pend: { s: Save; force: boolean } | null = null; let tmr: any = 0;
function reportFail(w: { ok: boolean; error?: string }) { if (w.ok || failShown) return; failShown = true; setTimeout(() => { failShown = false; }, 20000); { const m = getLang() === 'tr' ? (w.error === 'quota' ? 'Kayıt başarısız: depolama dolu. Ayarlar > Kayıt Güvenliği\'nden dışa aktar.' : 'Kayıt başarısız! Kayıt Güvenliği ekranından yeniden dene veya dışa aktar.') : (w.error === 'quota' ? 'Save failed: storage full. Export from Settings > Save Safety.' : 'Save failed! Retry or export from Save Safety.'); if (routeNotify(m, getLang() === 'tr' ? 'tr' : 'en') === 'toast') useStore.setState({ toast: m }); } }
/** Gecikme: serileştirme+yazma işlem anında değil, en geç 350 ms sonra (ve gizlenme/kapanışta hemen) yapılır; tur değişimi gibi kritik anlar anında yazılır. */
export function flushSave() { if (tmr) { clearTimeout(tmr); tmr = 0; } if (!pend) return; const p = pend; pend = null; reportFail(persist(p.s, p.force)); }
function queueSave(s: Save, force: boolean) { pend = { s, force: force || !!pend?.force }; if (force) { flushSave(); return; } if (!tmr) tmr = setTimeout(flushSave, 350); }
const discardSave = () => { if (tmr) { clearTimeout(tmr); tmr = 0; } pend = null; };
SG.setFlushHook(flushSave, discardSave);
if (typeof window !== 'undefined' && typeof window.addEventListener === 'function' && typeof document !== 'undefined' && typeof document.addEventListener === 'function') { window.addEventListener('pagehide', flushSave); window.addEventListener('beforeunload', flushSave); document.addEventListener('visibilitychange', () => { if (document.visibilityState !== 'visible') flushSave(); }); }
/** Oyun tamamen açılana kadar (açılış/dil/giriş ekranları) seviye atlama efekti gösterilmez; ana ekrana geçince bir kez gösterilir. */
const OPENING = new Set<string>(['splash', 'lang', 'login', 'onboarding']);
let pendingFx: any = null;
/** Geri dönüşte hangi maçın açık olduğu unutulmaz (aksi halde özet son maça, canlı ekran boşa düşerdi). */
const KEEP_PARAMS = new Set(['live', 'matchsummary']); const kept: Record<string, any> = {};
export const useStore = create<Store>((set, get) => ({
  save: load(), notifCount: 0, fx: null, celebrate: (f) => set({ fx: f }), clearFx: () => set({ fx: null }), screen: 'splash', stack: [], params: null, toast: null, seasonFx: null, setSeasonFx: (v) => set({ seasonFx: v }), marketOpen: false, openMarket: () => set({ marketOpen: true }), closeMarket: () => set({ marketOpen: false }),
  setSave: (s) => { markSaveLoad(); discardSave(); if (s) { try { TR.tick(s); NL.sync(s); } catch { /* */ } persist(s); setLang(s.lang); } MG.update(s); set({ save: s, notifCount: s ? NL.unreadTotal(s) : 0 }); },
  mutate: (f) => {
    const cur = get().save; if (!cur) return;
    const s = structuredClone(cur); const tp = MG.verify(cur); if (tp) { Object.assign(s, tp.fix); } /* dışarıdan yazılan değer geri alınır; bayrak sunucuya bildirilir */ const r = f(s); let lockedMsg = false; try { lockedMsg = MD.enforce(cur, s); } catch { /* */ } try { TR.tick(s); NL.sync(s); } catch { /* */ } queueSave(s, s.round !== cur.round);
      MG.update(s); set({ save: s, notifCount: NL.unreadTotal(s) });
      if (lockedMsg) { toastPush({ cat: 'warning', title: 'KADRO KİLİTLENDİ', msg: MD.LOCK_MSG, key: 'lock:squad' }); }
      if (s.managerLevel > cur.managerLevel) { const f = { kind: 'levelUp', title: 'fx.levelUp', sub: String(s.managerLevel) } as any; if (OPENING.has(get().screen as string)) pendingFx = f; else set({ fx: f }); } // açılış ekranındayken efekt bekletilir
      return r;
  },
  go: (screen, params) => set((st) => { if (KEEP_PARAMS.has(screen as string)) kept[screen as string] = params; if (st.save) try { Guide.visit(st.save, screen as string); } catch { /* */ } return { stack: [...st.stack, st.screen], screen, params }; }),
  back: () => set((st) => { const p = st.stack[st.stack.length - 1]; return p ? { screen: p, stack: st.stack.slice(0, -1), params: (KEEP_PARAMS.has(p as string) && kept[p as string]) || null } : st; }),
  root: (screen) => set({ screen, stack: [], params: null }),
  notify: (m) => { if (isGainToast(m)) return; /* V4.3.164: altın/elmas artışı efektle gösterilir */ if (routeNotify(m, getLang() === 'tr' ? 'tr' : 'en') === 'alert') return; toastPush({ msg: m }); },
  reset: () => { wipe(); set({ save: null, screen: 'lang', stack: [] }); },
}));

// Açılış bitince (ana ekrana geçilince) bekleyen seviye atlama efekti gösterilir.
useStore.subscribe((st, prev) => { if (pendingFx && OPENING.has(prev.screen as string) && !OPENING.has(st.screen as string)) { const f = pendingFx; pendingFx = null; setTimeout(() => { if (!OPENING.has(useStore.getState().screen as string)) useStore.setState({ fx: f }); }, 1500); } });
