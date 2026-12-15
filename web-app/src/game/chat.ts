// Aşama 85: sohbet istemci durumu. Ayarlar ve okunmamış sayısı SUNUCUDAN gelir; istemci hiçbir sınırı kendisi belirlemez.
import { create } from 'zustand';
import { api, getSess } from './online';
export interface ChatCfgC { enabled: boolean; readOnly: boolean; channels: { global: boolean; clan: boolean; dm: boolean }; minLevel: Record<string, number>; maxLen: Record<string, number>; cooldownSec: Record<string, number> }
interface S { cfg: ChatCfgC | null; unread: number; open: boolean; tab: 'global' | 'clan' | 'dm' }
export const useChat = create<S>(() => ({ cfg: null, unread: 0, open: false, tab: 'global' }));
export const openChat = (tab?: S['tab']) => useChat.setState((s) => ({ open: true, tab: tab || s.tab }));
export const closeChat = () => useChat.setState({ open: false });
let busy = false;
export async function pollChat() {
  if (busy || !getSess() || (typeof document !== 'undefined' && document.hidden)) return; busy = true;
  try { const c = await api<any>('GET', '/api/chat/config'); if (c.ok) { const cfg = c.data as ChatCfgC; useChat.setState({ cfg }); if (!cfg.enabled) { useChat.setState({ open: false, unread: 0 }); return; } }
    const u = await api<any>('GET', '/api/chat/unread'); if (u.ok) useChat.setState({ unread: Number(u.data?.total) || 0 }); } finally { busy = false; }
}
export const unreadLabel = (n: number) => (n > 99 ? '99+' : String(n));
