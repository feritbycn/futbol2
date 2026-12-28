// Aşama 88: Hata & Öneri istemci durumu. Ayarlar, sayaçlar ve ÖDÜLLER sunucudan gelir; istemci tutar/üst sınır belirlemez.
// Ödül iki aşamalı uygulanır: sunucu "verildi" kaydı tutar → istemci yerel bakiyeye ekler ve save.fbApplied[id] yazar → sunucuya onaylar (ack).
// Ekleme sonrası ack gitmezse bir sonraki yoklamada fbApplied sayesinde tekrar EKLENMEZ, yalnız onay yeniden gönderilir.
import { create } from 'zustand';
import { api, getSess } from './online';
import { useStore } from './store';
import { noteEarn, hintGain } from './earnLog';
import type { Save } from './state';

export interface FbCfgC { manualClaim?: boolean; bugOn: boolean; ideaOn: boolean; rewardOn: boolean; dailyLimit: number; weeklyLimit: number; caps: { bug: number; idea: number; amounts: Record<string, number> } | null; bugSubs: string[]; ideaSubs: string[] }
export interface Popup { gold: number; dia: number; title: string; cat: string }
interface S { cfg: FbCfgC | null; unread: number; unclaimed: number; popup: Popup | null; queue: Popup[] }
export const useFb = create<S>(() => ({ cfg: null, unread: 0, unclaimed: 0, popup: null, queue: [] }));
export const closePopup = () => useFb.setState((s) => ({ popup: s.queue[0] || null, queue: s.queue.slice(1) }));
const showPopup = (p: Popup) => useFb.setState((s) => (s.popup ? { queue: [...s.queue, p] } : { popup: p }));
let busy = false;
/** Ödülü yerel bakiyeye yalnız BİR kez ekler (save.fbApplied[id]); true = bu çağrıda eklendi. */
function applyOnce(p: { id: string; gold: number; dia: number }): boolean {
  const st = useStore.getState(); if (!st.save) return false; let added = false;
  st.mutate((y: Save) => { const a = y as any; const ap: Record<string, number> = (a.fbApplied ||= {}); if (ap[p.id]) return; if (p.gold > 0) { y.money += p.gold; noteEarn('feedback', p.gold); } if (p.dia > 0) { y.diamonds = (y.diamonds ?? 0) + p.dia; noteEarn('elmas_feedback', p.dia); } hintGain('shown', p.gold, p.dia); /* ödül penceresi kendi kutlamasını gösterir */ ap[p.id] = Date.now(); added = true; });
  return added;
}
export type ClaimRes = { ok: true; gold: number; dia: number; title: string; cat: string } | { ok: false; error: string };
/** Manuel "Ödülü Al": tek sunucu işlemi başarılıysa bakiye eklenir ve onaylanır. Bağlantı hatasında sahte başarı gösterilmez. */
export async function claimReward(id: string): Promise<ClaimRes> {
  const r = await api<any>('POST', `/api/feedback/claim/${encodeURIComponent(id)}`, {});
  if (!r.ok) return { ok: false, error: String(r.data?.error || (r.status ? r.status : 'network')) };
  const w = r.data.reward; applyOnce({ id: w.id, gold: w.gold, dia: w.dia }); void api('POST', '/api/feedback/ack', { ids: [w.id] }).then(() => pollFb(false, true));
  return { ok: true, gold: w.gold, dia: w.dia, title: w.title, cat: w.cat };
}
/** Sunucuda alınmış ama bu cihazda uygulanmamış ödüller (animasyon sırasında uygulama kapanmış / ikinci cihaz) + eski otomatik uygulanmış ödüllerin onayı. */
async function settle(): Promise<void> {
  const r = await api<any>('GET', '/api/feedback/rewards'); if (!r.ok) return; const st = useStore.getState(); if (!st.save) return; const ap: Record<string, number> = (st.save as any).fbApplied || {}; const ack: string[] = [];
  for (const p of r.data?.toApply || []) { if (!ap[p.id]) { if (applyOnce(p)) showPopup({ gold: p.gold, dia: p.dia, title: p.title, cat: p.cat }); } ack.push(p.id); }
  for (const p of r.data?.pending || []) { if (ap[p.id]) ack.push(p.id); else if (useFb.getState().cfg?.manualClaim === false) { const x = await claimReward(p.id); if (x.ok) showPopup({ gold: x.gold, dia: x.dia, title: x.title, cat: x.cat }); } }
  if (ack.length) await api('POST', '/api/feedback/ack', { ids: ack });
}
export async function pollFb(withCfg = true, force = false) {
  if ((busy && !force) || !getSess() || (typeof document !== 'undefined' && document.hidden && !force)) return; busy = true;
  try {
    if (withCfg) { const c = await api<FbCfgC>('GET', '/api/feedback/config'); if (c.ok) useFb.setState({ cfg: c.data }); }
    const u = await api<any>('GET', '/api/feedback/summary'); if (u.ok) { useFb.setState({ unread: Number(u.data?.unread) || 0, unclaimed: Number(u.data?.unclaimed) || 0 }); await settle(); }
  } catch { /* sessiz: bir sonraki yoklamada yeniden */ } finally { busy = false; }
}
export const badge = (n: number) => (n > 99 ? '99+' : String(n));
