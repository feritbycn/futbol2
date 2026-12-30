// V4.3.256: açılışta Play penceresi KENDİLİĞİNDEN açılmaz; önce oyunun kendi güncelleme ekranı çıkar, Play akışı yalnız "Güncelle"ye basınca başlar.
// V4.3.233: oyuna girerken ZORUNLU güncelleme. Android'de Google Play'in tam ekran (IMMEDIATE) akışı: indirir, kurar, oyunu yeniden açar.
// Vazgeçilirse 'required' durumunda kapatılamayan pencere kalır. Play bu türü sunmuyorsa arka planda indirilir ve hazır olunca kendiliğinden kurulur.
// Güncelleme bilgisi alınamazsa (çevrimdışı, Play dışından kurulum, hata) oyun normal açılır. Yalnız açılışta bakılır; oyun ortasında kimse durdurulmaz.
// Web/hosting: yayındaki version.json farklıysa sayfa bir kez yeni sürümle yeniden yüklenir.
import { useSyncExternalStore } from 'react';
import { APP_VERSION } from './version';
export type UpState = { state: 'idle' | 'required' | 'downloading' | 'ready' | 'failed'; done: number; total: number };
let st: UpState = { state: 'idle', done: 0, total: 0 }; const subs = new Set<() => void>(); const set = (n: UpState) => { st = n; subs.forEach((f) => f()); };
export const updState = () => st;
export const useUpdate = (): UpState => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => st, () => st);
const plug = (): any => { try { const C = (globalThis as any).Capacitor; if (!C?.isNativePlatform?.() || C.getPlatform?.() !== 'android') return undefined; return C.Plugins?.AppUpdate || C.registerPlugin?.('AppUpdate'); } catch { return undefined; } };
export const fmtMb = (b: number) => { const mb = b / 1048576; return mb >= 100 ? String(Math.round(mb)) : mb.toFixed(1).replace('.0', ''); };
let started = false, wired = false, busy = false;
const isNative = () => { try { return !!(globalThis as any).Capacitor?.isNativePlatform?.(); } catch { return false; } };
const need = () => set({ state: 'required', done: 0, total: 0 });
/** Güncelleme durumunu sorar; varsa zorunlu akışı başlatır. `launch=false`: yalnız durumu tazeler (Play penceresinden dönüş). */
async function runCheck(launch: boolean): Promise<void> {
  const p = plug(); if (!p) return; const r = await p.check();
  if (r?.status === 'downloaded') { set({ state: 'ready', done: 1, total: 1 }); await p.complete(); return; }
  if (!r?.available && !r?.resume) { if (r?.status !== 'error' && st.state !== 'downloading') set({ state: 'idle', done: 0, total: 0 }); return; }
  if (st.state === 'downloading') return; need(); if (launch) await go(p, r);
}
async function go(p: any, r: any): Promise<void> {
  if (r?.immediate || r?.resume) { await p.immediate(); return; }
  if (!r?.flexible) return; // yalnız mağaza düğmesi
  set({ state: 'downloading', done: 0, total: 0 }); await p.start(); setTimeout(() => { if (st.state === 'downloading' && st.total === 0) need(); }, 25_000); /* Play penceresi reddedildiyse ilerleme olayı gelmez */
}
async function wire(p: any): Promise<void> {
  if (wired) return; wired = true;
  await p.addListener('progress', (e: any) => { const status = String(e?.status || ''); const done = Number(e?.done) || 0, total = Number(e?.total) || 0; if (status === 'downloaded') { set({ state: 'ready', done: total || done, total }); void finishUpdate(); } else if (status === 'failed' || status === 'canceled') need(); else if (status === 'downloading' || status === 'pending') set({ state: 'downloading', done, total }); });
  await p.addListener('resumed', () => { if (st.state === 'required' && !busy) void runCheck(false).catch(() => undefined); });
}
export async function startUpdateCheck(): Promise<void> {
  if (started) return; started = true; if (!isNative()) { void webUpdate(); return; } const p = plug(); if (!p) return;
  try { await wire(p); await runCheck(false); } catch { /* bilgi alınamadıysa durum 'idle' kalır */ }
}
/** "Güncelle" düğmesi. */
export async function retryUpdate(): Promise<void> { if (busy) return; busy = true; try { await runCheck(true); } catch { need(); } finally { busy = false; } }
export async function openStore(): Promise<void> { await openStorePage(); }
/** Android'de Play sayfası açıldıysa true; web'de veya açılamadıysa false. */
export async function openStorePage(): Promise<boolean> { const p = plug(); if (!p) return false; try { await p.store(); return true; } catch { return false; } }
export async function finishUpdate(): Promise<void> { try { await plug()?.complete(); } catch { /* */ } }
/** Web: aynı sürüm için oturumda en çok bir yenileme (önbellek inatçıysa döngüye girmez). */
export const needReload = (live: unknown, cur: string, tried: string | null): live is string => typeof live === 'string' && /^[\w.-]{2,80}$/.test(live) && cur !== 'dev' && live !== cur && tried !== live;
async function webUpdate(): Promise<void> {
  try {
    const r = await fetch(`./version.json?t=${Date.now()}`, { cache: 'no-store' }); if (!r.ok) return; const v = (await r.json())?.v; const K = 'fi.upd.try'; if (!needReload(v, APP_VERSION, sessionStorage.getItem(K))) return;
    sessionStorage.setItem(K, v); const u = new URL(location.href); u.searchParams.set('v', v); location.replace(u.toString());
  } catch { /* çevrimdışı: eldeki sürümle devam */ }
}
