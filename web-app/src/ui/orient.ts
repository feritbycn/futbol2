// Yön yönetimi: telefonda yatay zorunlu. Android'de manifest (sensorLandscape) kilitler; web'de Screen Orientation API + tam ekran denenir,
// desteklenmezse dönüş ekranı gösterilir. Masaüstü (fare/geniş ekran) etkilenmez: dikey sütun düzeni korunur.
export interface Env { touch: boolean; w: number; h: number; native?: boolean }
/** Dokunmatik küçük ekran (telefon/küçük tablet) mi? */
export const isTouchPhone = (e: Env) => e.touch && Math.min(e.w, e.h) < 700;
/** Dikeydeyken dönüş ekranı gerekir mi? */
export const needsRotate = (e: Env) => isTouchPhone(e) && e.h > e.w;
export const readEnv = (): Env => ({ touch: typeof matchMedia !== 'undefined' && matchMedia('(pointer:coarse)').matches, w: typeof window === 'undefined' ? 1000 : window.innerWidth, h: typeof window === 'undefined' ? 800 : window.innerHeight, native: !!(window as any).Capacitor?.isNativePlatform?.() });
/** Kullanıcı hareketi içinde çağrılmalı. Başarılıysa true. */
export async function lockLandscape(): Promise<boolean> {
  try { const el: any = document.documentElement; if (!document.fullscreenElement && el.requestFullscreen) await el.requestFullscreen({ navigationUI: 'hide' }).catch(() => undefined); const so: any = (screen as any).orientation; if (so?.lock) { await so.lock('landscape'); return true; } } catch { /* desteklenmiyor */ }
  return false;
}
export const supportsLock = () => !!(screen as any)?.orientation?.lock;
