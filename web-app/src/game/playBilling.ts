/** V4.3.120 — Google Play Faturalandırma bağdaştırıcısı. Gerçek fiyatlar YALNIZ Play'den gelir; sabit ödeme fiyatı gösterilmez.
 *  Beklenen yerel Capacitor eklentisi: `PlayBilling` → queryProducts({ids}) → {products:[{id,priceText,priceMicros,currency}]}; purchase({id}) → {token,orderId}.
 *  Eklenti yoksa (web/önizleme/derleme hazır değil) `available()` false döner ve satın alma kapalı kalır. Elmas ASLA istemci onayıyla verilmez: sunucu doğrular. */
import { api } from './online';
export interface PlayPrice { id: string; text: string; micros: number; currency: string }
const plug = (): any => { try { return (globalThis as any).Capacitor?.Plugins?.PlayBilling; } catch { return undefined; } };
export const available = () => !!plug();
export async function prices(ids: string[]): Promise<Record<string, PlayPrice> | null> {
  const p = plug(); if (!p) return null;
  try { const r = await p.queryProducts({ ids }); const out: Record<string, PlayPrice> = {}; for (const x of r?.products || []) if (x?.id && Number(x.priceMicros) > 0 && x.priceText) out[x.id] = { id: x.id, text: String(x.priceText), micros: Number(x.priceMicros), currency: String(x.currency || '') }; return Object.keys(out).length ? out : null; } catch { return null; }
}
export type BuyResult = { ok: true; diamonds: number } | { ok: false; err: 'unavailable' | 'cancelled' | 'pending' | 'failed' | 'offline' };
/** Satın alma: Play ekranı → sunucu doğrulama (aynı token ikinci kez işlenmez) → hak talebi. Başarı yalnız sunucu yanıtından sonra bildirilir. */
export async function buy(sku: string): Promise<BuyResult> {
  const p = plug(); if (!p) return { ok: false, err: 'unavailable' };
  let t: any; try { t = await p.purchase({ id: sku }); } catch (e: any) { return { ok: false, err: /cancel/i.test(String(e?.message || e?.code || '')) ? 'cancelled' : 'failed' }; }
  if (!t?.token) return { ok: false, err: 'failed' };
  const v = await api<any>('POST', '/api/shop/iap/verify', { sku, token: String(t.token), orderId: String(t.orderId || '') }); if (!v.ok) return { ok: false, err: v.data?.error === 'pending' ? 'pending' : v.status === 0 ? 'offline' : 'failed' };
  const g = await api<any>('POST', '/api/shop/grants/claim', { id: v.data.grantId }); if (!g.ok) return { ok: false, err: 'failed' };
  return { ok: true, diamonds: Number(g.data?.diamonds ?? v.data.diamonds) };
}
