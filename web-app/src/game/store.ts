import { create } from 'zustand';
import { Save, load, persist, wipe, notifications } from './state';
import { setLang } from '../i18n';

export type Screen = string;
export interface Fx { kind: string; title: string; sub?: string; player?: any; }
interface Store {
  save: Save | null; notifCount: number; fx: Fx | null; celebrate: (f: Fx) => void; clearFx: () => void; screen: Screen; stack: Screen[]; params: any; toast: string | null;
  setSave: (s: Save | null) => void;
  mutate: (f: (s: Save) => any) => any;
  go: (s: Screen, params?: any) => void; back: () => void; root: (s: Screen) => void; notify: (m: string) => void; reset: () => void;
}
export const useStore = create<Store>((set, get) => ({
  save: load(), notifCount: 0, fx: null, celebrate: (f) => set({ fx: f }), clearFx: () => set({ fx: null }), screen: 'splash', stack: [], params: null, toast: null,
  setSave: (s) => { if (s) { persist(s); setLang(s.lang); } set({ save: s, notifCount: s ? notifications(s).length : 0 }); },
  mutate: (f) => {
    const cur = get().save; if (!cur) return;
    const s = structuredClone(cur); const r = f(s); persist(s);
      set({ save: s, notifCount: notifications(s).length });
      if (s.managerLevel > cur.managerLevel) set({ fx: { kind: 'levelUp', title: 'fx.levelUp', sub: String(s.managerLevel) } });
      return r;
  },
  go: (screen, params) => set((st) => ({ stack: [...st.stack, st.screen], screen, params })),
  back: () => set((st) => { const p = st.stack[st.stack.length - 1]; return p ? { screen: p, stack: st.stack.slice(0, -1), params: null } : st; }),
  root: (screen) => set({ screen, stack: [], params: null }),
  notify: (m) => { set({ toast: m }); setTimeout(() => { if (get().toast === m) set({ toast: null }); }, 2600); },
  reset: () => { wipe(); set({ save: null, screen: 'lang', stack: [] }); },
}));
