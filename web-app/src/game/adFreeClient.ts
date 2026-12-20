// V4.3.154 — Reklam kaldırma satın alma / geri yükleme (istemci). Hak YALNIZ sunucu yanıtından sonra gösterilir; ödüllü reklamlar etkilenmez.
import { api, getSess } from './online';
import * as PB from './playBilling';
import { writeEnt } from './adxCount';
import type { AdxEnt } from './adInter';

export const ADFREE_PRODUCTS = [
  { sku: 'adfree_30d', days: 30, permanent: false },
  { sku: 'adfree_90d', days: 90, permanent: false },
  { sku: 'adfree_permanent', days: 0, permanent: true },
] as const;
export type AdFreeErr = 'unavailable' | 'cancelled' | 'pending' | 'offline' | 'login' | 'already_permanent' | 'not_for_sale' | 'retry' | 'failed';
export type AdFreeRes = { ok: true; ent: AdxEnt; serverNow: number } | { ok: false; err: AdFreeErr };
const cache = (e: AdxEnt, now: number) => writeEnt({ perm: !!e.permanent, until: Number(e.until) || 0, off: now - Date.now() });
export async function myEnt(): Promise<{ ent: AdxEnt; serverNow: number } | null> {
  if (!getSess()) return null; const r = await api<any>('GET', '/api/adfree/me', undefined, undefined, { timeoutMs: 6000 }); if (!r.ok || !r.data?.ent) return null; cache(r.data.ent, r.data.serverNow); return { ent: r.data.ent, serverNow: Number(r.data.serverNow) };
}
const errOf = (r: { status: number; data?: any }): AdFreeErr => { const e = r.data?.error; return r.status === 0 ? 'offline' : e === 'pending' ? 'pending' : e === 'already_permanent' ? 'already_permanent' : e === 'billing_retry' || e === 'billing_not_configured' ? 'retry' : 'failed'; };
/** Play ekranı → sunucu doğrulama → hak. Ödeme alınıp sunucuya ulaşılamazsa 'retry/offline': alım Play'de durur, "Satın alımları geri yükle" ile tamamlanır. */
export async function buyAdFree(sku: string): Promise<AdFreeRes> {
  if (!getSess()) return { ok: false, err: 'login' };
  const cur = await myEnt(); if (cur?.ent.permanent) return { ok: false, err: 'already_permanent' }; // kalıcı sahibine tekrar satılmaz
  const b = await PB.purchaseRaw(sku); if (!b.ok) return b.err === 'owned' ? restoreAdFree() : { ok: false, err: b.err === 'unavailable' ? 'unavailable' : b.err === 'cancelled' ? 'cancelled' : b.err === 'pending' ? 'pending' : 'failed' };
  const v = await api<any>('POST', '/api/adfree/verify', { sku, token: b.token, orderId: b.orderId }, undefined, { timeoutMs: 20000 });
  if (!v.ok) return { ok: false, err: errOf(v) }; cache(v.data.ent, Date.now()); const m = await myEnt(); return { ok: true, ent: m?.ent || v.data.ent, serverNow: m?.serverNow || Date.now() };
}
/** Geri yükleme: Play'deki alımlar sunucuya gönderilir (aynı alım ikinci kez uygulanmaz); hesaptaki hak her durumda döner. */
export async function restoreAdFree(): Promise<AdFreeRes> {
  if (!getSess()) return { ok: false, err: 'login' }; const items = (await PB.owned()) || [];
  const r = await api<any>('POST', '/api/adfree/restore', { items: items.filter((x) => ADFREE_PRODUCTS.some((p) => p.sku === x.sku)).slice(0, 10) }, undefined, { timeoutMs: 25000 });
  if (!r.ok) return { ok: false, err: errOf(r) }; const m = await myEnt(); return { ok: true, ent: m?.ent || r.data.ent, serverNow: m?.serverNow || Date.now() };
}
export const fmtLeft = (ms: number): string => { const d = Math.floor(ms / 86_400_000), h = Math.floor((ms % 86_400_000) / 3_600_000); return d > 0 ? `${d} gün ${h} sa` : `${h} sa ${Math.max(0, Math.floor((ms % 3_600_000) / 60_000))} dk`; };
