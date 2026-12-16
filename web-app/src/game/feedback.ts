// Aşama 88: Hata & Öneri istemci durumu. Ayarlar, sayaçlar ve ÖDÜLLER sunucudan gelir; istemci tutar/üst sınır belirlemez.
// Ödül iki aşamalı uygulanır: sunucu "verildi" kaydı tutar → istemci yerel bakiyeye ekler ve save.fbApplied[id] yazar → sunucuya onaylar (ack).
// Ekleme sonrası ack gitmezse bir sonraki yoklamada fbApplied sayesinde tekrar EKLENMEZ, yalnız onay yeniden gönderilir.
import { create } from 'zustand';
import { api, getSess } from './online';
import { demoBlocked } from './devGate';
import { useStore } from './store';
import { noteEarn } from './earnLog';
import type { Save } from './state';

export interface FbCfgC { bugOn: boolean; ideaOn: boolean; rewardOn: boolean; dailyLimit: number; weeklyLimit: number; caps: { bug: number; idea: number; amounts: Record<string, number> } | null; bugSubs: string[]; ideaSubs: string[] }
export interface Popup { gold: number; dia: number; title: string; cat: string }
interface S { cfg: FbCfgC | null; unread: number; unclaimed: number; popup: Popup | null; queue: Popup[] }
export const useFb = create<S>(() => ({ cfg: null, unread: 0, unclaimed: 0, popup: null, queue: [] }));
export const closePopup = () => useFb.setState((s) => ({ popup: s.queue[0] || null, queue: s.queue.slice(1) }));
const showPopup = (p: Popup) => useFb.setState((s) => (s.popup ? { queue: [...s.queue, p] } : { popup: p }));
let busy = false;
/** Bekleyen ödülleri yerel bakiyeye ekler (her ödül kimliği yalnız bir kez) ve sunucuya onaylar. */
export async function claimRewards(): Promise<number> {
  if (demoBlocked()) return 0; const r = await api<any>('GET', '/api/feedback/rewards'); if (!r.ok) return 0; const pend: any[] = r.data?.pending || []; if (!pend.length) return 0;
  const added: any[] = []; const st = useStore.getState(); if (!st.save) return 0;
  st.mutate((y: Save) => { const a = y as any; const ap: Record<string, number> = (a.fbApplied ||= {}); for (const p of pend) { if (ap[p.id]) continue; if (p.gold > 0) { y.money += p.gold; noteEarn('feedback', p.gold); } if (p.dia > 0) y.diamonds = (y.diamonds ?? 0) + p.dia; ap[p.id] = Date.now(); added.push(p); } });
  for (const p of added) showPopup({ gold: p.gold, dia: p.dia, title: p.title, cat: p.cat });
  await api('POST', '/api/feedback/ack', { ids: pend.map((p) => p.id) }); return added.length;
}
export async function pollFb(withCfg = true) {
  if (busy || !getSess() || (typeof document !== 'undefined' && document.hidden)) return; busy = true;
  try {
    if (withCfg) { const c = await api<FbCfgC>('GET', '/api/feedback/config'); if (c.ok) useFb.setState({ cfg: c.data }); }
    const u = await api<any>('GET', '/api/feedback/summary'); if (u.ok) { useFb.setState({ unread: Number(u.data?.unread) || 0, unclaimed: Number(u.data?.unclaimed) || 0 }); if (Number(u.data?.unclaimed) > 0) { const n = await claimRewards(); if (n > 0) useFb.setState({ unclaimed: 0 }); } }
  } catch { /* sessiz: bir sonraki yoklamada yeniden */ } finally { busy = false; }
}
export const badge = (n: number) => (n > 99 ? '99+' : String(n));
