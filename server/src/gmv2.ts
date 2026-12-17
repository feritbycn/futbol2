// V4.3.47 — Global Pazar V2: saf yardımcılar (filtre/sıralama/doğrulama, yayın slotu, açık artırma kuralları, sistem ilan üretimi, Hemen Sat değeri).
// Yan etkisiz ve test edilebilir: GlobalMarket bunları çağırır; para/sahiplik işlemleri gmarket.ts'te atomik kalır.
import * as S from '@fi/shared';

export type SaleKind = 'fixed' | 'auction';
export const SYSTEM_SELLER = 'SYSTEM';
/** Aynı futbolcunun (kimlik) farklı kartları aynı kimliği paylaşır: ad + uyruk + cinsiyet + boy + ayak; GEN/seviye/ID değişse de aynıdır. */
export const identityOf = (c: any): string => { if (c?.pid) return String(c.pid); const k = `${c?.name || ''}|${c?.nationality || ''}|${c?.gender || ''}|${c?.heightCm ?? ''}|${c?.foot || ''}`; let h = 2166136261; for (let i = 0; i < k.length; i++) { h ^= k.charCodeAt(i); h = Math.imul(h, 16777619); } return 'P' + (h >>> 0).toString(36); };

/** Bir sonraki yayın slotu (epoch'a hizalı, sunucu saati). Aynı ana denk gelen ilan bir sonraki slota kalır (anında görünmez). */
export const nextSlot = (now: number, minutes: number): number => { const ms = Math.max(1, minutes) * 60_000; return (Math.floor(now / ms) + 1) * ms; };

export interface BrowseQ { name?: string; minOvr?: number; maxOvr?: number; minPrice?: number; maxPrice?: number; minAge?: number; maxAge?: number; minPot?: number; maxPot?: number; pos?: string; country?: string; gender?: string; minLevel?: number; maxLevel?: number; stars?: number; skill?: string; kind?: string; maxLeftH?: number; sort?: string; tab?: string }
const PAIRS: [keyof BrowseQ, keyof BrowseQ, string][] = [['minOvr', 'maxOvr', 'GEN'], ['minPrice', 'maxPrice', 'Fiyat'], ['minAge', 'maxAge', 'Yaş'], ['minPot', 'maxPot', 'Potansiyel'], ['minLevel', 'maxLevel', 'Gelişim seviyesi']];
/** Geçersiz aralık → Türkçe anlaşılır hata. Boş filtre kısıtlama oluşturmaz; sınırlar dahildir. */
export function validateQuery(q: BrowseQ): { ok: true } | { ok: false; field: string; msg: string } {
  for (const [a, b, label] of PAIRS) { const lo = q[a] as number | undefined, hi = q[b] as number | undefined; for (const [k, v] of [[a, lo], [b, hi]] as [string, number | undefined][]) if (v !== undefined && (!Number.isFinite(v) || v < 0)) return { ok: false, field: k, msg: `${label} değeri geçersiz.` }; if (lo !== undefined && hi !== undefined && lo > hi) return { ok: false, field: String(a), msg: `${label}: en az değer en çok değerden büyük olamaz.` }; }
  return { ok: true };
}
const lc = (s: unknown) => String(s ?? '').toLocaleLowerCase('tr');
/** Filtreler birlikte uygulanır (VE). Yalnız mevcut kart verisine bakar. */
export function matches(l: { price: number; snap: any; card?: any; kind?: SaleKind; expiresAt: number; top?: { amount: number } }, q: BrowseQ, now: number): boolean {
  const s = l.snap, c = l.card || {}; const price = l.top?.amount ?? l.price;
  if (q.name && !lc(s.name).includes(lc(q.name).trim())) return false;
  if (q.minOvr != null && s.ovr < q.minOvr) return false; if (q.maxOvr != null && s.ovr > q.maxOvr) return false;
  if (q.minPrice != null && price < q.minPrice) return false; if (q.maxPrice != null && price > q.maxPrice) return false;
  if (q.minAge != null && s.age < q.minAge) return false; if (q.maxAge != null && s.age > q.maxAge) return false;
  if (q.minPot != null && s.potential < q.minPot) return false; if (q.maxPot != null && s.potential > q.maxPot) return false;
  if (q.pos && s.position !== q.pos) return false; if (q.country && s.nationality !== q.country) return false; if (q.gender && s.gender !== q.gender) return false;
  const lv = Number(c.level ?? 1); if (q.minLevel != null && lv < q.minLevel) return false; if (q.maxLevel != null && lv > q.maxLevel) return false;
  if (q.stars != null && Number(c.stars ?? s.stars ?? 1) !== q.stars) return false;
  if (q.skill) { const sk = (c.skills || []) as any[]; if (!sk.some((x) => lc(x?.id ?? x?.name ?? x) === lc(q.skill))) return false; }
  if (q.kind && (l.kind || 'fixed') !== q.kind) return false;
  if (q.maxLeftH != null && l.expiresAt - now > q.maxLeftH * 3600_000) return false;
  return true;
}
export const SORTS = ['new', 'cheap', 'pricey', 'ovr', 'young', 'pot', 'dev', 'value', 'ending'] as const;
type Row = { price: number; snap: any; card?: any; publishAt: number; expiresAt: number; top?: { amount: number } };
const cur = (l: Row) => l.top?.amount ?? l.price;
/** Sıralama filtreden bağımsızdır. Eşit fiyatta yüksek GEN önce gelir. */
export function sortRows<T extends Row>(rows: T[], sort: string | undefined): T[] {
  const tie = (a: T, b: T) => cur(a) - cur(b) || b.snap.ovr - a.snap.ovr;
  const f: Record<string, (a: T, b: T) => number> = {
    new: (a, b) => b.publishAt - a.publishAt || tie(a, b), cheap: tie, pricey: (a, b) => cur(b) - cur(a) || b.snap.ovr - a.snap.ovr, ovr: (a, b) => b.snap.ovr - a.snap.ovr || cur(a) - cur(b),
    young: (a, b) => a.snap.age - b.snap.age || tie(a, b), pot: (a, b) => b.snap.potential - a.snap.potential || tie(a, b), dev: (a, b) => Number(b.card?.level ?? 1) - Number(a.card?.level ?? 1) || tie(a, b),
    value: (a, b) => b.snap.ovr / cur(b) - a.snap.ovr / cur(a) || tie(a, b), ending: (a, b) => a.expiresAt - b.expiresAt || tie(a, b),
  };
  return [...rows].sort(f[sort || 'new'] || f.new);
}
export const defaultSort = (tab: string | undefined, hasFilter: boolean) => (tab === 'auction' ? 'ending' : tab === 'mine' ? 'new' : tab === 'bids' ? 'ending' : hasFilter ? 'cheap' : 'new');

// ---------------------------------------------------------------- açık artırma
/** Bir sonraki geçerli en düşük teklif: ilk teklif başlangıç fiyatına eşit olabilir; sonrakiler en az `inc` fazla. */
export const minNextBid = (start: number, top: number | undefined, inc: number): number => (top === undefined ? start : top + inc);
export function bidCheck(o: { start: number; top?: number; inc: number; amount: number; selfTop: boolean }): { ok: true } | { ok: false; err: 'bad_input' | 'bid_too_low'; min: number } {
  const min = minNextBid(o.start, o.top, o.inc); if (!Number.isSafeInteger(o.amount) || o.amount <= 0) return { ok: false, err: 'bad_input', min }; if (o.amount < min) return { ok: false, err: 'bid_too_low', min }; return { ok: true };
}

// ---------------------------------------------------------------- sistem ilanları
export interface SysCfg { sysTarget: number; sysEquiv: number; sysDist: { lo: number; hi: number; w: number }[] }
export const SYS_DIST_DEFAULT = [{ lo: 40, hi: 59, w: 30 }, { lo: 60, hi: 69, w: 30 }, { lo: 70, hi: 79, w: 22 }, { lo: 80, hi: 89, w: 14 }, { lo: 90, hi: 94, w: 3.5 }, { lo: 95, hi: 99, w: 0.5 }];
export function validDist(d: unknown): boolean { return Array.isArray(d) && d.length > 0 && d.length <= 12 && d.every((x: any) => x && Number.isFinite(x.lo) && Number.isFinite(x.hi) && x.lo >= 1 && x.hi <= 99 && x.lo <= x.hi && Number.isFinite(x.w) && x.w >= 0) && d.some((x: any) => x.w > 0); }
export function pickOvr(dist: SysCfg['sysDist'], u1: number, u2: number): number { const tot = dist.reduce((t, x) => t + x.w, 0); let a = u1 * tot; for (const b of dist) { if (a < b.w) return b.lo + Math.min(b.hi - b.lo, Math.floor(u2 * (b.hi - b.lo + 1))); a -= b.w; } const z = dist[dist.length - 1]; return z.hi; }
/** Aynı futbolcunun eşdeğer kartları için küçük (±%3) fiyat farkları; geçerli fiyat basamağına oturtulur. */
export function sysPrice(ref: number, jitter: number): number { const raw = Math.max(1000, Math.round(ref * (0.98 + jitter * 0.12))); const n = S.nearestValid(raw); return Math.abs(n.down - raw) <= Math.abs(n.up - raw) ? n.down : n.up; }

// ---------------------------------------------------------------- Hemen Sat
export interface InstantCfg { instantPct: number; rarityBonusPct: number; levelBonusPctPerLevel: number; skillBonusPct: number; dailyCap: number; minValue: number }
export const INSTANT_DEFAULT: InstantCfg = { instantPct: 40, rarityBonusPct: 4, levelBonusPctPerLevel: 0.5, skillBonusPct: 2, dailyCap: 200_000, minValue: 500 };
/** Sisteme anında satış değeri: referans değerin %instantPct'i (piyasa fiyatının altında → paket+Hemen Sat ile sonsuz Altın döngüsü yok);
 *  yaş/potansiyel/GEN referansta, nadirlik, gelişim seviyesi ve özel yetenekler küçük bonus, doğrulanmış piyasa medyanı varsa onunla harmanlanır. */
export function instantValue(snap: any, card: any, marketMedian: number | null, c: InstantCfg = INSTANT_DEFAULT): { value: number; ref: number } {
  const ref = S.refValue(snap); const base = marketMedian && marketMedian > 0 ? Math.round((ref + marketMedian) / 2) : ref;
  const stars = Number(card?.stars ?? snap?.stars ?? 1), lv = Math.max(1, Number(card?.level ?? 1)), sk = Array.isArray(card?.skills) ? card.skills.length : 0;
  const pct = c.instantPct + Math.max(0, stars - 1) * c.rarityBonusPct + (lv - 1) * c.levelBonusPctPerLevel + sk * c.skillBonusPct; const capped = Math.min(pct, 60); // hiçbir kart piyasa değerinin %60'ından fazlasına sistem tarafından alınmaz
  return { value: Math.max(c.minValue, Math.floor((base * capped) / 100)), ref };
}
export function validInstantCfg(c: Partial<InstantCfg>): string[] { const e: string[] = []; const n = (k: keyof InstantCfg, lo: number, hi: number) => { const v = c[k]; if (v !== undefined && !(typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi)) e.push(String(k)); }; n('instantPct', 1, 60); n('rarityBonusPct', 0, 10); n('levelBonusPctPerLevel', 0, 2); n('skillBonusPct', 0, 10); n('dailyCap', 1000, 50_000_000); n('minValue', 1, 1_000_000); return e; }

/** Kart tutarlılığı: GEN, özelliklerden yeniden hesaplanan değerle uyuşmalı (istemcinin uydurma/şişirilmiş kartı reddedilir). Sahiplik kaydı yoksa son savunma hattıdır; günlük sistem alım sınırı ek sigortadır. */
export function cardPlausible(c: any): boolean {
  try { if (!c || !c.attrs || !c.position || !Number.isFinite(c.ovr) || c.ovr < 30 || c.ovr > 99 || !Number.isFinite(c.age) || c.age < 15 || c.age > 45 || !(c.potential >= c.ovr - 1) || c.potential > 99) return false; return Math.abs(S.computeOvr(c.attrs, c.position) - c.ovr) <= 1; } catch { return false; }
}
