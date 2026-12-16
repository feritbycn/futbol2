// Aşama 85/89: sohbet istemci durumu. Ayarlar ve okunmamış sayıları SUNUCUDAN gelir; istemci hiçbir sınırı kendisi belirlemez.
import { create } from 'zustand';
import { api, getSess } from './online';
import { useStore } from './store';
export interface ChatCfgC { enabled: boolean; readOnly: boolean; channels: { global: boolean; clan: boolean; dm: boolean }; minLevel: Record<string, number>; maxLen: Record<string, number>; cooldownSec: Record<string, number> }
export type ChatTab = 'global' | 'clan' | 'dm';
interface S { cfg: ChatCfgC | null; unread: number; by: Record<ChatTab, number>; tab: ChatTab }
export const useChat = create<S>(() => ({ cfg: null, unread: 0, by: { global: 0, clan: 0, dm: 0 }, tab: 'global' }));
/** Sohbet artık oyunun kendi navigasyonu içinde tam sayfadır (panel/pencere yok). */
export const openChat = (tab?: ChatTab) => { if (tab) useChat.setState({ tab }); useStore.getState().go('chat'); };
let busy = false;
export async function pollChat() {
  if (busy || !getSess() || (typeof document !== 'undefined' && document.hidden)) return; busy = true;
  try { const c = await api<any>('GET', '/api/chat/config'); if (c.ok) { const cfg = c.data as ChatCfgC; useChat.setState({ cfg }); if (!cfg.enabled) { useChat.setState({ unread: 0, by: { global: 0, clan: 0, dm: 0 } }); return; } }
    const u = await api<any>('GET', '/api/chat/unread'); if (u.ok) useChat.setState({ unread: Number(u.data?.total) || 0, by: { global: Number(u.data?.global) || 0, clan: Number(u.data?.clan) || 0, dm: Number(u.data?.dm) || 0 } }); } finally { busy = false; }
}
export const unreadLabel = (n: number) => (n > 99 ? '99+' : String(n));
