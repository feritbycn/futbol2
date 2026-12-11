import * as NL from './notifLog';
import * as TR from './train';
import { create } from 'zustand';
import { Save, load, persist, wipe, notifications, unseenNotifs } from './state';
import { setLang, getLang } from '../i18n';
import * as Guide from './guide';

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
export const useStore = create<Store>((set, get) => ({
  save: load(), notifCount: 0, fx: null, celebrate: (f) => set({ fx: f }), clearFx: () => set({ fx: null }), screen: 'splash', stack: [], params: null, toast: null, seasonFx: null, setSeasonFx: (v) => set({ seasonFx: v }), marketOpen: false, openMarket: () => set({ marketOpen: true }), closeMarket: () => set({ marketOpen: false }),
  setSave: (s) => { if (s) { try { TR.tick(s); NL.sync(s); } catch { /* */ } persist(s); setLang(s.lang); } set({ save: s, notifCount: s ? NL.unreadTotal(s) : 0 }); },
  mutate: (f) => {
    const cur = get().save; if (!cur) return;
    const s = structuredClone(cur); const r = f(s); try { TR.tick(s); NL.sync(s); } catch { /* */ } const w = persist(s, s.round !== cur.round); if (!w.ok && !failShown) { failShown = true; setTimeout(() => { failShown = false; }, 20000); set({ toast: getLang() === 'tr' ? (w.error === 'quota' ? 'Kayıt başarısız: depolama dolu. Ayarlar > Kayıt Güvenliği\'nden dışa aktar.' : 'Kayıt başarısız! Kayıt Güvenliği ekranından yeniden dene veya dışa aktar.') : (w.error === 'quota' ? 'Save failed: storage full. Export from Settings > Save Safety.' : 'Save failed! Retry or export from Save Safety.') }); }
      set({ save: s, notifCount: NL.unreadTotal(s) });
      if (s.managerLevel > cur.managerLevel) set({ fx: { kind: 'levelUp', title: 'fx.levelUp', sub: String(s.managerLevel) } });
      return r;
  },
  go: (screen, params) => set((st) => { if (st.save) try { Guide.visit(st.save, screen as string); } catch { /* */ } return { stack: [...st.stack, st.screen], screen, params }; }),
  back: () => set((st) => { const p = st.stack[st.stack.length - 1]; return p ? { screen: p, stack: st.stack.slice(0, -1), params: null } : st; }),
  root: (screen) => set({ screen, stack: [], params: null }),
  notify: (m) => { set({ toast: m }); setTimeout(() => { if (get().toast === m) set({ toast: null }); }, 2600); },
  reset: () => { wipe(); set({ save: null, screen: 'lang', stack: [] }); },
}));
