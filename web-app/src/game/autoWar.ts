// V4.3.193: Otomatik Savaş istemci yardımcıları. Kişisel elmas düşümü sunucunun açtığı "bekleyen düşüm" kaydıyla bir kez uygulanır.
import { noteSpend } from './earnLog';
import { api } from './online';
import { useStore } from './store';

export interface AwPack { id: string; wars: number; diamonds: number }
export interface AwView {
  enabled: boolean; globalEnabled: boolean; adminStopped: boolean; renewEnabled: boolean; maxRenewCap: number; packs: AwPack[]; canManage: boolean; balance: number; balanceKnown: boolean; now: number; build?: string; why?: { code: string; text: string; extra?: Record<string, number> } | null;
  state: null | { on: boolean; paused: boolean; left: number; total: number; completed: number; inflight: number; spent: number; renewals: number; pack: AwPack | null; packNow: AwPack | null; buyer: number; stopped: any;
    renew: null | { on: boolean; max: number; count: number; status: 'ok' | 'insufficient' | 'confirm' | 'ended'; by: number; pack: AwPack; changed: boolean } };
}
const OP_RE = /^[A-Za-z0-9_-]{8,64}$/;
/** Güvenli rastgele işlem kimliği (crypto varsa); yalnız harf/rakam, 8–64 karakter (sunucu kuralı). */
export const newOpId = (): string => { try { const c: any = (globalThis as any).crypto; if (c?.randomUUID) return `op${String(c.randomUUID()).replace(/-/g, '')}`; if (c?.getRandomValues) { const a = new Uint8Array(16); c.getRandomValues(a); return `op${Array.from(a, (b) => b.toString(16).padStart(2, '0')).join('')}`; } } catch { /* yedek */ } return `op${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`; };
const PK = 'awPendingBuy'; const PEND_MS = 15 * 60_000;
/** Aynı satın alma (paket+yenileme+üst sınır) bağlantı hatasıyla tekrarlanırsa AYNI işlem kimliği kullanılır; sunucu ikinci kez elmas düşmez. */
export function opIdFor(sig: string): string {
  try { const j = JSON.parse(localStorage.getItem(PK) || 'null'); if (j && j.sig === sig && typeof j.id === 'string' && OP_RE.test(j.id) && Date.now() - Number(j.at) < PEND_MS) return j.id; } catch { /* bozuk kayıt yok sayılır */ }
  const id = newOpId(); try { localStorage.setItem(PK, JSON.stringify({ sig, id, at: Date.now() })); } catch { /* depolama kapalı */ } return id;
}
/** Kesin sonuç (başarı veya sunucunun net reddi) alınınca bekleyen kimlik silinir; bağlantı/5xx hatasında saklı kalır. */
export const clearOpId = (): void => { try { localStorage.removeItem(PK); } catch { /* */ } };
/** Cevap alınamadı (ağ yok, zaman aşımı, 5xx, JSON olmayan gövde) → aynı kimlikle tekrar denenebilir. */
export const isRetryable = (r: { status?: number; data?: any }): boolean => !r || !r.status || r.status >= 500 || !r.data || typeof r.data !== 'object';
/** Bekleyen elmas düşümlerini yerel bakiyeye bir kez uygular ve sunucuya onaylar (aynı kayıt ikinci kez uygulanmaz). */
export async function applyDebits(): Promise<number> {
  let n = 0;
  try {
    for (let i = 0; i < 40; i++) { // uzun süre çevrimdışı kalan hesapta 50'den fazla düşüm bekleyebilir: sırayla işlenir
      const r = await api<any>('GET', '/api/autowar/debits'); if (!r.ok || !Array.isArray(r.data?.items) || !r.data.items.length) break; const done: string[] = [];
      for (const d of (r.data.items as { id: string; amount: number }[]).slice(0, 50)) {
        useStore.getState().mutate((s: any) => { const ap: Record<string, number> = (s.awDeb ||= {}); if (ap[d.id]) return; ap[d.id] = 1; s.diamonds = Math.max(0, (s.diamonds ?? 0) - Math.max(0, Math.floor(d.amount))); noteSpend('d_autowar', Math.floor(d.amount)); }); done.push(d.id);
      }
      const a = await api<any>('POST', '/api/autowar/debits/ack', { ids: done }); if (!a.ok) break; n += done.length;
    }
    if (n) void import('./adminSync').then((m) => m.syncNow()).catch(() => undefined); // sunucu güncel bakiyeyi görsün; düşüm ikinci kez sayılmasın
  } catch { /* sonraki yüklemede sürer */ }
  return n;
}
