// V4.0.6 Aşama 5 — Arkadaşlarım: ön plan sinyali (heartbeat) + rozet. Arka plan yoklaması çevrimiçi durumu etkilemez:
// çevrimiçi yalnız /social/ping ile (sayfa görünürken, 50 sn) güncellenir; rozet yoklaması ayrı ve yalnız görünürken çalışır.
import { useEffect } from 'react';
import { create } from 'zustand';
import { api, getSess } from './online';
import { useStore } from './store';
import { APP_VERSION } from './version';
export const badgeText = (n: number) => (n > 99 ? '99+' : String(n));
export const useFriendsBadge = create<{ n: number; set: (n: number) => void }>((set) => ({ n: 0, set: (n) => set({ n }) }));
let started = false; let seq = 0;
const visible = () => typeof document === 'undefined' || document.visibilityState === 'visible';
export async function refreshBadge() {
  const sv: any = useStore.getState().save; if (!sv || (sv.guest && !getSess())) return useFriendsBadge.getState().set(0); const my = ++seq;
  const r = await api<any>('GET', '/api/social/friends'); if (my !== seq || !r.ok) return; // bayat yanıt yok sayılır
  const d: any = r.data; useFriendsBadge.getState().set((d.requests?.length || 0) + (d.friends || []).reduce((a: number, f: any) => a + (f.unread || 0), 0));
}
/** V4.3.264: bulunulan ekran + alt menü (ör. "clan/wars", "arena/training/tac"). Alt menüsü olan her ekran seçili sekmesini useSubPage ile bildirir; ekrandan çıkınca silinir. */
let sub: Record<string, string> = {}; let poke = () => { /* henüz başlamadı */ };
export const setSubPage = (key: string, v?: string) => { if (v) sub[key] = v; else delete sub[key]; poke(); };
export function useSubPage(key: string, v: string | null | undefined): void { useEffect(() => { setSubPage(key, v || ''); return () => setSubPage(key); }, [key, v]); }
export const page = (): string => { const { screen, params } = useStore.getState() as any; const k = screen === 'arena' ? params?.tab : sub[screen]; let p = `${screen}${typeof k === 'string' && k ? `/${k}` : ''}`; if (sub[p] && p !== screen) p += `/${sub[p]}`; return p; };
export function startFriendsLive() {
  if (started || typeof window === 'undefined') return; started = true;
  const ping = () => { const sv: any = useStore.getState().save; if (!sv || (sv.guest && !getSess()) || !visible()) return; last = Date.now(); void api('POST', '/api/social/ping', { s: page(), v: APP_VERSION }); };
  /* V4.3.262: ekran değişince (yarım saniye sonra; art arda geçişte en sık 3 sn'de bir) yönetim canlı takibi için ekran adı da gider; başka bilgi gönderilmez */ let seen = page(), tm: any = null, last = 0; poke = () => { const p = page(); if (p === seen) return; seen = p; clearTimeout(tm); tm = setTimeout(ping, Math.max(500, 3000 - (Date.now() - last))); }; useStore.subscribe(() => poke());
  setInterval(ping, 50_000); setInterval(() => { if (visible()) void refreshBadge(); }, 60_000);
  document.addEventListener('visibilitychange', () => { if (visible()) { ping(); void refreshBadge(); } });
  setTimeout(() => { ping(); void refreshBadge(); }, 4000);
}
