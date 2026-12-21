// V4.0.6 Aşama 5 — Arkadaşlarım: ön plan sinyali (heartbeat) + rozet. Arka plan yoklaması çevrimiçi durumu etkilemez:
// çevrimiçi yalnız /social/ping ile (sayfa görünürken, 50 sn) güncellenir; rozet yoklaması ayrı ve yalnız görünürken çalışır.
import { create } from 'zustand';
import { api, getSess } from './online';
import { useStore } from './store';
export const badgeText = (n: number) => (n > 99 ? '99+' : String(n));
export const useFriendsBadge = create<{ n: number; set: (n: number) => void }>((set) => ({ n: 0, set: (n) => set({ n }) }));
let started = false; let seq = 0;
const visible = () => typeof document === 'undefined' || document.visibilityState === 'visible';
export async function refreshBadge() {
  const sv: any = useStore.getState().save; if (!sv || (sv.guest && !getSess())) return useFriendsBadge.getState().set(0); const my = ++seq;
  const r = await api<any>('GET', '/api/social/friends'); if (my !== seq || !r.ok) return; // bayat yanıt yok sayılır
  const d: any = r.data; useFriendsBadge.getState().set((d.requests?.length || 0) + (d.friends || []).reduce((a: number, f: any) => a + (f.unread || 0), 0));
}
export function startFriendsLive() {
  if (started || typeof window === 'undefined') return; started = true;
  const ping = () => { const sv: any = useStore.getState().save; if (!sv || (sv.guest && !getSess()) || !visible()) return; void api('POST', '/api/social/ping'); };
  setInterval(ping, 50_000); setInterval(() => { if (visible()) void refreshBadge(); }, 60_000);
  document.addEventListener('visibilitychange', () => { if (visible()) { ping(); void refreshBadge(); } });
  setTimeout(() => { ping(); void refreshBadge(); }, 4000);
}
