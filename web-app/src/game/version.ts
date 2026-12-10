// Sürüm bilgisi destek kayıtlarına eklenir. Sürüm derleme anında VITE_APP_VERSION ile verilir; yoksa 'dev' (geliştirme/test) görünür, uydurma sürüm yazılmaz.
export const APP_VERSION: string = ((import.meta as any).env?.VITE_APP_VERSION as string) || 'dev';
export const PLATFORM = (): 'android' | 'ios' | 'web' => { try { const c = (globalThis as any).Capacitor; const p = c?.getPlatform?.(); return p === 'android' || p === 'ios' ? p : 'web'; } catch { return 'web'; } };
