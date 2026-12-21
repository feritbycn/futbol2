// V4.3.193: Otomatik Savaş istemci yardımcıları. Kişisel elmas düşümü sunucunun açtığı "bekleyen düşüm" kaydıyla bir kez uygulanır.
import { api } from './online';
import { useStore } from './store';

export interface AwPack { id: string; wars: number; diamonds: number }
export interface AwView {
  enabled: boolean; globalEnabled: boolean; adminStopped: boolean; renewEnabled: boolean; maxRenewCap: number; packs: AwPack[]; canManage: boolean; balance: number; balanceKnown: boolean; now: number;
  state: null | { on: boolean; paused: boolean; left: number; total: number; completed: number; inflight: number; spent: number; renewals: number; pack: AwPack | null; packNow: AwPack | null; buyer: number; stopped: any;
    renew: null | { on: boolean; max: number; count: number; status: 'ok' | 'insufficient' | 'confirm' | 'ended'; by: number; pack: AwPack; changed: boolean } };
}
export const newOpId = () => `op${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
/** Bekleyen elmas düşümlerini yerel bakiyeye bir kez uygular ve sunucuya onaylar (aynı kayıt ikinci kez uygulanmaz). */
export async function applyDebits(): Promise<number> {
  try {
    const r = await api<any>('GET', '/api/autowar/debits'); if (!r.ok || !Array.isArray(r.data?.items) || !r.data.items.length) return 0; const done: string[] = [];
    for (const d of r.data.items as { id: string; amount: number }[]) {
      useStore.getState().mutate((s: any) => { const ap: Record<string, number> = (s.awDeb ||= {}); if (ap[d.id]) return; ap[d.id] = 1; s.diamonds = Math.max(0, (s.diamonds ?? 0) - Math.max(0, Math.floor(d.amount))); }); done.push(d.id);
    }
    if (done.length) await api('POST', '/api/autowar/debits/ack', { ids: done }); return done.length;
  } catch { return 0; }
}
