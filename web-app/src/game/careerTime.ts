/** Kariyer zamanı (istemci): yönetim panelinden gelen süre ayarları, günlük ücretsiz tarih atlama hakkı (sunucu saati esas) ve reklamla süre azaltma.
 *  Takvim gerçek telefon tarihinden bağımsızdır; haklar yalnız sunucu gününe bağlıdır. Sunucu yoksa (yerel demo) cihaz saati + geri alınamaz "en son görülen zaman" kullanılır ve kaynak 'local' olarak işaretlenir. */
import type { Save } from './state';
import * as Club from './club';
/** waitOpenMin/waitClosedMin: İKİ MAÇ ARASI gerçek bekleme (dk, açık/kapalı). Bir maç haftası = 7 oyun günü → gün süresi = bekleme / 7 (takvim ve gerçek süre tek kaynaktan). */
export interface CTCfg { waitOpenMin: number; waitClosedMin: number; dayOpenMin: number; dayClosedMin: number; matchOpenMin: number; matchClosedMin: number; freeJumps: number; adReducePct: number; unlimitedUntil: number; midUntil: number; midJumps: number }
export const CT: CTCfg = { waitOpenMin: 15, waitClosedMin: 30, dayOpenMin: 15 / 7, dayClosedMin: 30 / 7, matchOpenMin: 5, matchClosedMin: 10, freeJumps: 3, adReducePct: 50, unlimitedUntil: 4, midUntil: 7, midJumps: 5 };
const on = () => import('./online');
let offset = 0, seen = 0; const IST = 3 * 3600_000, DAY = 86_400_000;
/** Yönetici ayarı uygula. Geçersiz değerler yok sayılır; kullanıcı ilerlemesi/hakları dokunulmaz. */
export function applyCfg(o: Partial<CTCfg> | undefined | null) { if (!o) return; for (const k of (Object.keys(CT) as (keyof CTCfg)[]).filter((x) => x !== 'dayOpenMin' && x !== 'dayClosedMin')) { const v = Number((o as any)[k]); if (isFinite(v) && v > 0 || ((k === 'freeJumps' || k === 'unlimitedUntil') && v === 0)) (CT as any)[k] = Math.floor(v); } CT.dayOpenMin = CT.waitOpenMin / 7; CT.dayClosedMin = CT.waitClosedMin / 7; Club.setMatchInterval(7 * CT.dayClosedMin * 60_000); }
/** Güvenilir zaman: sunucu ofseti + cihaz saati geri alınsa bile geriye gitmeyen sayaç. */
export const trustedNow = () => { const t = Date.now() + offset; if (t > seen) seen = t; return seen; };
export const istDayKey = (ts: number) => new Date(ts + IST).toISOString().slice(0, 10);
export const resetInMs = (ts: number) => DAY - ((ts + IST) % DAY);
export async function syncConfig() { const { api } = await on(); const r = await api('GET', '/api/career/config'); if (r.ok && r.data?.cfg) { applyCfg(r.data.cfg); offset = r.data.now - Date.now(); return true; } return false; }
export interface JumpState { left: number; max: number; resetMs: number; source: 'server' | 'local'; unlimited?: boolean }
/** Seviye bazlı günlük hak (yerel yedek; çevrimiçi hesapta sunucu belirler). */
export const capOf = (s: Save) => { const lv = Math.max(1, Math.floor((s as any).managerLevel || 1)); return lv <= CT.unlimitedUntil ? { unlimited: true, max: 999999 } : { unlimited: false, max: lv <= CT.midUntil ? CT.midJumps : CT.freeJumps }; };
/** Yerel yedek hak durumu (sunucu yokken): gün anahtarı güvenilir zamandan türer. */
const loc = (s: Save) => { const a = s as any; const d = istDayKey(trustedNow()); if (!a.cj || a.cj.day !== d) a.cj = { day: d, used: 0 }; return a.cj as { day: string; used: number }; };
let exhaustedDay = ''; /* sunucu 'hak yok' dediyse yerel yedek de 0 gösterir */
const localLeft = (s: Save) => { if (exhaustedDay === istDayKey(trustedNow())) return 0; const c = (s as any).cj; const d = istDayKey(trustedNow()); return Math.max(0, capOf(s).max - (c && c.day === d ? c.used : 0)); };
export async function jumpState(s: Save): Promise<JumpState> {
  const { api, getSess } = await on(); if (getSess()) { const r = await api('GET', '/api/career/state'); if (r.ok) { applyCfg(r.data.cfg); offset = r.data.now - Date.now(); return { left: r.data.jumps.left, max: r.data.jumps.max, resetMs: r.data.resetInMs, source: 'server', unlimited: !!r.data.jumps.unlimited }; } }
  const cp = capOf(s); return { left: cp.unlimited ? cp.max : localLeft(s), max: cp.max, resetMs: resetInMs(trustedNow()), source: 'local', unlimited: cp.unlimited };
}
let seq = 0; const newKey = () => `j${trustedNow().toString(36)}${(++seq).toString(36)}${Math.random().toString(36).slice(2, 8)}`;
/** Bir hak alır (sunucuda tek-kez anahtarlı). Dönen release() atlama başarısız olursa hakkı iade eder. */
export async function claimJump(s: Save): Promise<{ ok: true; left: number; release: () => Promise<void> } | { ok: false; err: string; resetMs: number }> {
  const { api, getSess } = await on(); const key = newKey();
  if (getSess()) { const r = await api('POST', '/api/career/jump', { key }); if (r.ok) return { ok: true, left: r.data.left, release: async () => { await api('POST', '/api/career/jump/release', { key }); } }; if (r.status === 409) { /* sunucu hak kalmadı derse durumu yeniden doğrula: hak görünüyorsa bir kez yeni anahtarla dene */ const st = await api('GET', '/api/career/state'); if (st.ok && (st.data as any)?.jumps?.left > 0) { const k2 = newKey(); const r2 = await api('POST', '/api/career/jump', { key: k2 }); if (r2.ok) return { ok: true, left: (r2.data as any).left, release: async () => { await api('POST', '/api/career/jump/release', { key: k2 }); } }; } exhaustedDay = istDayKey(trustedNow()); return { ok: false, err: 'no_jumps_left', resetMs: r.data?.resetInMs ?? resetInMs(trustedNow()) }; } /* sunucuya ulaşılamadı → yerel yedek */ }
  const cp = capOf(s); if (cp.unlimited) return { ok: true, left: cp.max, release: async () => {} }; const c = loc(s); if (exhaustedDay === istDayKey(trustedNow()) || c.used >= cp.max) return { ok: false, err: 'no_jumps_left', resetMs: resetInMs(trustedNow()) }; c.used++; return { ok: true, left: cp.max - c.used, release: async () => { c.used = Math.max(0, c.used - 1); } };
}
/** Reklamla süre azaltma: maça kalan GERÇEK süre mevcut değerin (100-pct)% 'ine iner. Sonuç yeni kalan ms. */
export function reduceRemaining(s: Save, now: number, pct = CT.adReducePct): { before: number; after: number } {
  const t = (s.nextMatchAt as number) || 0; const before = Math.max(0, t - now); const after = Math.round(before * (1 - pct / 100)); if (before > 0) s.nextMatchAt = now + after; return { before, after };
}

export interface AdState { left: number; max: number; source: 'server' | 'local' }
const locAd = (s: Save) => { const a = s as any; const d = istDayKey(trustedNow()); if (!a.cad || a.cad.day !== d) a.cad = { day: d, used: 0 }; return a.cad as { day: string; used: number }; };
/** Günlük zaman-hızlandırma reklam hakkı. Sunucuda hesap başına (toplam günlük ödüllü reklam sınırına dahil); yerel yedekte günlük 2. */
export async function adState(s: Save): Promise<AdState> {
  const { api, getSess } = await on(); if (getSess()) { const r = await api('GET', '/api/career/state'); if (r.ok && r.data.ads) { const a = r.data.ads; const left = Math.max(0, Math.min(a.max - a.used, (a.totalMax ?? 99) - (a.total ?? 0))); return { left, max: a.max, source: 'server' }; } }
  const c = locAd(s); return { left: Math.max(0, 2 - c.used), max: 2, source: 'local' };
}
/** Yerel yedek sayacı: yalnız reklam GERÇEKTEN tamamlanınca çağrılır (sunucu modunda hak sunucuda düşer). */
export function noteLocalAd(s: Save) { locAd(s).used++; }
