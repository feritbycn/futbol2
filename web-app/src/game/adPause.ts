// V4.3.243 — Reklam arası (istemci): sunucunun bildirdiği tarihe kadar reklam butonları pasiftir; tarih gelince kendiliğinden açılır. Asıl engel sunucudadır.
import { useSyncExternalStore } from 'react';
const K = 'fi.adPause'; const subs = new Set<() => void>(); let until = 0, tm: any, last = 0;
try { until = Number(localStorage.getItem(K)) || 0; } catch { /* */ }
/** Date.now, trustedBoot ile sunucu saatine bağlıdır (telefon saati değiştirilerek açılamaz; açılsa da sunucu reddeder). */
export const adPaused = (now = Date.now()): boolean => until > now;
export const adPauseUntil = () => until;
const emit = () => subs.forEach((f) => f());
export function setAdPause(u: number) {
  until = Number.isFinite(u) && u > 0 ? u : 0; try { if (until) localStorage.setItem(K, String(until)); else localStorage.removeItem(K); } catch { /* */ }
  clearTimeout(tm); const left = until - Date.now(); if (left > 0 && left < 86_400_000) { tm = setTimeout(emit, left + 500); (tm as any)?.unref?.(); } emit();
}
export async function loadAdPause(): Promise<void> {
  if (Date.now() - last < 60_000) return; last = Date.now();
  try { const { api } = await import('./online'); const r = await api<any>('GET', '/api/ads/pause', undefined, undefined, { timeoutMs: 5000 }); if (r.ok && r.data && typeof r.data.paused === 'boolean') setAdPause(r.data.paused ? Number(r.data.until) : 0); } catch { /* ağ yok: son bilinen */ }
}
let started = false;
export function startAdPause() { if (started) return; started = true; void loadAdPause(); if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (!document.hidden) void loadAdPause(); }); }
export const useAdPaused = (): boolean => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => adPaused());
/** "28 Ocak 2027" */
export const adPauseDate = (tr: boolean) => new Date(until).toLocaleDateString(tr ? 'tr-TR' : 'en-GB', { timeZone: 'Europe/Istanbul', day: 'numeric', month: 'long', year: 'numeric' });
export const adPauseText = (tr: boolean) => (tr ? `Reklam ödülleri geçici olarak kapalı. Açılış: ${adPauseDate(true)}` : `Ad rewards are temporarily off. Back on ${adPauseDate(false)}`);
