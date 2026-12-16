// Global sıralama isim efektleri (istemci). Veri YALNIZ sunucudan (/api/rankfx); istemci efekt veremez, satın alınamaz.
// Efekt bu haftanın canlı sıralamasına göre belirlenir (sıralama ve giriş ekranıyla aynı tablo); sıra değişince en geç ~30 sn içinde kendiliğinden güncellenir.
import { create } from 'zustand';
import { serverUrl } from './online';
export type Tier = 0 | 1 | 2 | 3; export type Inten = 'low' | 'normal' | 'high';
interface St { enabled: boolean; intensity: Inten; user: Record<number, Tier>; clan: Record<number, Tier>; at: number }
export const useRankFx = create<St>(() => ({ enabled: false, intensity: 'normal', user: {}, clan: {}, at: 0 }));
export const tierOf = (s: Pick<St, 'enabled' | 'user' | 'clan'>, kind: 'user' | 'clan', id?: number | null): Tier => (!s.enabled || id == null ? 0 : ((s[kind] as Record<number, Tier>)[id] || 0));
let seq = 0, started = false;
const vis = () => typeof document === 'undefined' || document.visibilityState === 'visible';
export async function refreshRankFx() {
  const base = serverUrl(); if (!base) return; const my = ++seq;
  try { const r = await fetch(`${base}/api/rankfx`, { cache: 'no-store' }); if (!r.ok || my !== seq) return; const d = await r.json(); if (my !== seq) return; useRankFx.setState({ enabled: !!d.enabled, intensity: ['low', 'normal', 'high'].includes(d.intensity) ? d.intensity : 'normal', user: d.user || {}, clan: d.clan || {}, at: Date.now() }); } catch { /* çevrimdışı: son bilinen görünüm kalır */ }
}
export function startRankFx() {
  if (started || typeof window === 'undefined') return; started = true; setTimeout(() => void refreshRankFx(), 1500);
  setInterval(() => { if (vis()) void refreshRankFx(); }, 30_000); document.addEventListener('visibilitychange', () => { if (vis()) void refreshRankFx(); });
}
