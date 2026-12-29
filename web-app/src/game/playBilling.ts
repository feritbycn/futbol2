/** V4.3.120 — Google Play Faturalandırma bağdaştırıcısı. Gerçek fiyatlar YALNIZ Play'den gelir; sabit ödeme fiyatı gösterilmez.
 *  Beklenen yerel Capacitor eklentisi: `PlayBilling` → queryProducts({ids}) → {products:[{id,priceText,priceMicros,currency}]}; purchase({id}) → {token,orderId}.
 *  Eklenti yoksa (web/önizleme/derleme hazır değil) `available()` false döner ve satın alma kapalı kalır. Elmas ASLA istemci onayıyla verilmez: sunucu doğrular. */
import { DIAMOND_IAP } from '@fi/shared';
import { api, getSess } from './online';
export interface PlayPrice { id: string; text: string; micros: number; currency: string }
let reg: any; // V4.3.154: Capacitor.Plugins.PlayBilling her cihazda hazır olmayabilir → native platformda eklenti açıkça kaydedilir
const plug = (): any => { try { const C = (globalThis as any).Capacitor; const p = C?.Plugins?.PlayBilling; if (p) return p; if (C?.isNativePlatform?.() && typeof C.registerPlugin === 'function') return (reg ??= C.registerPlugin('PlayBilling')); } catch { /* */ } return undefined; };
export const available = () => !!plug();
export async function prices(ids: string[]): Promise<Record<string, PlayPrice> | null> {
  const p = plug(); if (!p) return null;
  try { const r = await p.queryProducts({ ids }); const out: Record<string, PlayPrice> = {}; for (const x of r?.products || []) if (x?.id && Number(x.priceMicros) > 0 && x.priceText) out[x.id] = { id: x.id, text: String(x.priceText), micros: Number(x.priceMicros), currency: String(x.currency || '') }; return Object.keys(out).length ? out : null; } catch { return null; }
}
export type BuyResult = { ok: true; diamonds: number } | { ok: false; err: 'unavailable' | 'cancelled' | 'pending' | 'failed' | 'offline' | 'retry' };
const errOf = (v: { status: number; data?: any }): 'pending' | 'offline' | 'retry' | 'failed' => (v.data?.error === 'pending' ? 'pending' : v.status === 0 ? 'offline' : v.status >= 500 || v.status === 429 ? 'retry' : 'failed');
/** Play'e verilen hesap özeti: satın alma yalnız bu oyun hesabında geçerli olur. */
let acct = '', acctFor = 0; async function account(): Promise<string | undefined> { const u = Number(getSess()?.id) || 0; if (!u) return undefined; if (acct && acctFor === u) return acct; const r = await api<any>('GET', '/api/shop/me'); if (r.ok && typeof r.data?.acct === 'string') { acct = r.data.acct; acctFor = u; return acct; } return undefined; }
/** Teslim: sunucunun yazdığı hak önce kayda BİR KEZ işlenir (kimlik kayıtta kalır), sonra sunucuda kapatılır. Araya kapanma/kopma girerse açılışta kaldığı yerden sürer; ikinci kez eklenmez. */
export async function deliver(g: { id: string; diamonds: number }): Promise<number> {
  const { useStore } = await import('./store'); const G = await import('./state'); const { hintGain } = await import('./earnLog'); if (!useStore.getState().save || typeof g?.id !== 'string' || !Number.isSafeInteger(g.diamonds)) return 0; let added = 0;
  useStore.getState().mutate((x: any) => { const ap: Record<string, number> = (x.iapApplied ||= {}); if (ap[g.id]) return; ap[g.id] = Date.now(); const b = x.diamonds ?? 0; x.diamonds = Math.max(0, b + g.diamonds); added = x.diamonds - b; if (added > 0) hintGain('buy', 0, added); }); G.persist(useStore.getState().save as any, true);
  await api<any>('POST', '/api/shop/grants/claim', { id: g.id }); return added; /* yanıt gelmezse hak "bekliyor" kalır; recover() yalnız kapatır */
}
/** Doğrula → teslim et. Aynı makbuz tekrar gelirse ve hak kapanmışsa hiçbir şey eklenmez. */
async function settle(sku: string, token: string, orderId: string): Promise<BuyResult> {
  const v = await api<any>('POST', '/api/shop/iap/verify', { sku, token, orderId }, undefined, { timeoutMs: 20000 }); if (!v.ok) return { ok: false, err: errOf(v) }; if (v.data?.claimed) return { ok: true, diamonds: 0 };
  return { ok: true, diamonds: await deliver({ id: String(v.data.grantId), diamonds: Number(v.data.diamonds) }) };
}
let recBusy = false, recAt = 0;
/** Ödenmiş ama teslim edilmemiş elmaslar: sunucudaki bekleyen haklar + Play'in hâlâ tuttuğu satın almalar. 10 dakikada bir, oturum açıkken. */
export async function recover(force = false): Promise<number> {
  const u = getSess()?.id; if (!u || recBusy || (!force && Date.now() - recAt < 600_000)) return 0; recBusy = true; recAt = Date.now(); let n = 0;
  try { const r = await api<any>('GET', '/api/shop/iap/restore'); if (r.ok) for (const g of r.data?.pending || []) { if (getSess()?.id !== u) return n; n += await deliver(g); } const own = (await owned()) || []; for (const p of own.filter((x) => DIAMOND_IAP.some((d) => d.id === x.sku))) { if (getSess()?.id !== u) return n; const s = await settle(p.sku, p.token, p.orderId); if (s.ok) n += s.diamonds; } } finally { recBusy = false; } return n;
}
/** Satın alma: Play ekranı → sunucu doğrulama → tek seferlik teslim. Başarı yalnız sunucu yanıtından sonra bildirilir. */
export async function buy(sku: string): Promise<BuyResult> {
  if (!plug()) return { ok: false, err: 'unavailable' }; const t = await purchaseRaw(sku);
  if (!t.ok) { if (t.err === 'owned') { const n = await recover(true); return n > 0 ? { ok: true, diamonds: n } : { ok: false, err: 'retry' }; } return { ok: false, err: t.err }; }
  return settle(sku, t.token, t.orderId);
}

export type RawBuy = { ok: true; token: string; orderId: string; sku: string } | { ok: false; err: 'unavailable' | 'cancelled' | 'pending' | 'owned' | 'failed' };
/** Yalnız Play ekranı: hak/ödül VERMEZ (sunucu doğrulaması çağıran tarafından yapılır). */
export async function purchaseRaw(sku: string): Promise<RawBuy> {
  const p = plug(); if (!p) return { ok: false, err: 'unavailable' };
  try { const account_ = await account().catch(() => undefined); const t = await p.purchase({ id: sku, ...(account_ ? { account: account_ } : {}) }); if (!t?.token) return { ok: false, err: 'failed' }; return { ok: true, token: String(t.token), orderId: String(t.orderId || ''), sku: String(t.sku || sku) }; }
  catch (e: any) { const m = String(e?.message || e?.code || e || ''); return { ok: false, err: /cancel/i.test(m) ? 'cancelled' : /pending/i.test(m) ? 'pending' : /owned/i.test(m) ? 'owned' : 'failed' }; }
}
/** Geri yükleme: Play'in bu hesap için hâlâ tuttuğu (tüketilmemiş/onaylanmamış) alımlar. */
export async function owned(): Promise<{ sku: string; token: string; orderId: string }[] | null> {
  const p = plug(); if (!p || typeof p.queryOwned !== 'function') return null;
  try { const r = await p.queryOwned(); return (r?.purchases || []).filter((x: any) => x?.sku && x?.token).map((x: any) => ({ sku: String(x.sku), token: String(x.token), orderId: String(x.orderId || '') })); } catch { return null; }
}
