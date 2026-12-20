/** V4.3.120 — Google Play Faturalandırma bağdaştırıcısı. Gerçek fiyatlar YALNIZ Play'den gelir; sabit ödeme fiyatı gösterilmez.
 *  Beklenen yerel Capacitor eklentisi: `PlayBilling` → queryProducts({ids}) → {products:[{id,priceText,priceMicros,currency}]}; purchase({id}) → {token,orderId}.
 *  Eklenti yoksa (web/önizleme/derleme hazır değil) `available()` false döner ve satın alma kapalı kalır. Elmas ASLA istemci onayıyla verilmez: sunucu doğrular. */
import { api } from './online';
export interface PlayPrice { id: string; text: string; micros: number; currency: string }
let reg: any; // V4.3.154: Capacitor.Plugins.PlayBilling her cihazda hazır olmayabilir → native platformda eklenti açıkça kaydedilir
const plug = (): any => { try { const C = (globalThis as any).Capacitor; const p = C?.Plugins?.PlayBilling; if (p) return p; if (C?.isNativePlatform?.() && typeof C.registerPlugin === 'function') return (reg ??= C.registerPlugin('PlayBilling')); } catch { /* */ } return undefined; };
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

export type RawBuy = { ok: true; token: string; orderId: string; sku: string } | { ok: false; err: 'unavailable' | 'cancelled' | 'pending' | 'owned' | 'failed' };
/** Yalnız Play ekranı: hak/ödül VERMEZ (sunucu doğrulaması çağıran tarafından yapılır). */
export async function purchaseRaw(sku: string): Promise<RawBuy> {
  const p = plug(); if (!p) return { ok: false, err: 'unavailable' };
  try { const t = await p.purchase({ id: sku }); if (!t?.token) return { ok: false, err: 'failed' }; return { ok: true, token: String(t.token), orderId: String(t.orderId || ''), sku: String(t.sku || sku) }; }
  catch (e: any) { const m = String(e?.message || e?.code || e || ''); return { ok: false, err: /cancel/i.test(m) ? 'cancelled' : /pending/i.test(m) ? 'pending' : /owned/i.test(m) ? 'owned' : 'failed' }; }
}
/** Geri yükleme: Play'in bu hesap için hâlâ tuttuğu (tüketilmemiş/onaylanmamış) alımlar. */
export async function owned(): Promise<{ sku: string; token: string; orderId: string }[] | null> {
  const p = plug(); if (!p || typeof p.queryOwned !== 'function') return null;
  try { const r = await p.queryOwned(); return (r?.purchases || []).filter((x: any) => x?.sku && x?.token).map((x: any) => ({ sku: String(x.sku), token: String(x.token), orderId: String(x.orderId || '') })); } catch { return null; }
}
