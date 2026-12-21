// V4.3.167: Google Play uygulama içi güncelleme (yalnız Android native). Yeni sürüm varsa oyun açılırken arka planda indirilir; ilerleme bayt cinsinden gösterilir.
// Native eklenti yoksa (web/hosting, yan yükleme, iOS) hiçbir şey yapmaz; oyun akışı etkilenmez. Güncelleme tamamlanınca kullanıcı "Yeniden başlat"a basar.
import { useSyncExternalStore } from 'react';
export type UpState = { state: 'idle' | 'downloading' | 'ready' | 'failed'; done: number; total: number };
let st: UpState = { state: 'idle', done: 0, total: 0 }; const subs = new Set<() => void>(); const set = (n: UpState) => { st = n; subs.forEach((f) => f()); };
export const useUpdate = (): UpState => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => st, () => st);
const plug = (): any => { try { const C = (globalThis as any).Capacitor; if (!C?.isNativePlatform?.() || C.getPlatform?.() !== 'android') return undefined; return C.Plugins?.AppUpdate || C.registerPlugin?.('AppUpdate'); } catch { return undefined; } };
export const fmtMb = (b: number) => { const mb = b / 1048576; return mb >= 100 ? String(Math.round(mb)) : mb.toFixed(1).replace('.0', ''); };
let started = false;
export async function startUpdateCheck(): Promise<void> {
  if (started) return; const p = plug(); if (!p) return; started = true;
  try {
    const r = await p.check(); if (r?.status === 'downloaded') { set({ state: 'ready', done: 1, total: 1 }); return; } if (!r?.available || !r?.flexible) return;
    await p.addListener('progress', (e: any) => { const status = String(e?.status || ''); const done = Number(e?.done) || 0, total = Number(e?.total) || 0; if (status === 'downloaded' || status === 'installed') set({ state: 'ready', done: total || done, total }); else if (status === 'failed' || status === 'canceled') set({ state: 'failed', done, total }); else set({ state: 'downloading', done, total }); });
    set({ state: 'downloading', done: 0, total: 0 }); await p.start(); setTimeout(() => { if (st.state === 'downloading' && st.total === 0) set({ state: 'idle', done: 0, total: 0 }); }, 25_000); /* Play penceresi reddedildiyse ilerleme olayı gelmez */
  } catch { set({ state: 'failed', done: 0, total: 0 }); }
}
export async function finishUpdate(): Promise<void> { try { await plug()?.complete(); } catch { /* */ } }
