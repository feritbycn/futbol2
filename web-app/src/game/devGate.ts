// V3/3: test modu YALNIZ geliştirme derlemesinde vardır. Üretim derlemesinde (VITE_ENABLE_DEV=1 olmadan `vite build`) bayrak ne kayıtta açık olsa da etkisizdir; gizleme değil çekirdekte kapalı.
import type { Save } from './state';
export const computeDev = (env: any): boolean => env?.DEV === true || env?.VITE_ENABLE_DEV === '1';
export const DEV_BUILD: boolean = computeDev((import.meta as any).env);
export const isTest = (s: Save | null | undefined) => DEV_BUILD && !!(s?.settings as any)?.testMode;
/** Demo kaydı: test modu bir kez açıldıysa kalıcı işaret; çevrimiçi pazar/klan/mağaza/ödül/sıralama yazma uçlarına geçemez. */
export const isDemo = (s: Save | null | undefined) => !!(s as any)?.demo;
export const markDemo = (s: Save) => { (s as any).demo = true; };
let demoActive = false; export const setDemoActive = (v: boolean) => { demoActive = v; }; export const demoBlocked = () => demoActive;
