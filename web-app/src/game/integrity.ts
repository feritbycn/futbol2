/** V4.3.248 — Google Play Integrity (yalnız Android). Belirteç cihazda ÇÖZÜLMEZ; sunucu Google üzerinden doğrular. Günde bir kez, arka planda; hata oyunu etkilemez. */
import { api, getSess } from './online';
const K = 'fi.integ.at'; let mem = 0; let reg: any;
const plug = (): any => { try { const C = (globalThis as any).Capacitor; if (!C?.isNativePlatform?.()) return undefined; return C.Plugins?.PlayIntegrity || (typeof C.registerPlugin === 'function' ? (reg ??= C.registerPlugin('PlayIntegrity')) : undefined); } catch { return undefined; } };
export async function attest(): Promise<boolean> {
  const p = plug(); if (!p || !getSess()) return false; let at = mem; try { at = Math.max(at, Number(localStorage.getItem(K)) || 0); } catch { /* */ } if (Date.now() - at < 86_400_000 && at <= Date.now()) return false; mem = Date.now(); try { localStorage.setItem(K, String(mem)); } catch { /* */ }
  const n = await api<any>('GET', '/api/integrity/nonce'); if (!n.ok || !n.data?.enabled || !n.data.nonce) return false; const t = await p.request({ nonce: n.data.nonce, ...(n.data.project ? { project: String(n.data.project) } : {}) }); if (!t?.token) return false; const r = await api<any>('POST', '/api/integrity/check', { token: String(t.token) }); return !!r.data?.ok;
}
