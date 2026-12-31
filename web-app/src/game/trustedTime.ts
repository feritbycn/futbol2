/** GÜVENİLİR SAAT: oyun zamanı telefonun saatinden değil SUNUCUDAN gelir.
 *  - Açılışta, 60 sn'de bir ve arka plandan dönünce GET /api/time ile sunucu saati alınır (gidiş-dönüş süresinin yarısı eklenir).
 *  - İki eşitleme arasında zaman tek yönlü (monotonik) performance.now() ile ilerler; telefon saatini değiştirmek oyun saatini ETKİLEMEZ.
 *  - Sunucuya hiç ulaşılamıyorsa (çevrimdışı) son bilinen sunucu saati + geçen süre kullanılır, zaman asla geri gitmez.
 *  - Telefon saati sunucudan çok farklıysa (skewMs) ya da oyun açıkken ani saat değişimi olursa (jumps) yöneticiye "saat oynama" olarak bildirilir.
 *  Date.now ve parametresiz new Date() bu saate yönlendirilir (installTrustedClock). */
const RD: DateConstructor = Date;
const KEY = 'fi.tt';
const perf = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : RD.now());
let anchor: { srv: number; perf: number } | null = null;
let lastOut = 0; let jumps = 0; let wasHidden = false; let lastWall = 0; let lastPerf = 0; let synced = false;
const ls = (): Storage | null => { try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch { return null; } };
const saved = (): { srv: number; wall: number } | null => { try { return JSON.parse(ls()?.getItem(KEY) || 'null'); } catch { return null; } };

export function trustedNow(): number {
  let t: number;
  if (anchor) t = anchor.srv + (perf() - anchor.perf);
  else { const sv = saved(); t = sv && Number.isFinite(sv.srv) ? sv.srv + Math.max(0, RD.now() - sv.wall) : RD.now(); }
  t = Math.floor(t); /* V4.3.261: gerçek Date.now gibi tam sayı; kesirli ms işlem kimliklerine nokta karıştırıp istekleri geçersiz kılıyordu */
  if (t < lastOut) t = lastOut; lastOut = t; return t;
}
/** Telefon saati − güvenilir saat (ms). Pozitif = telefon ileri. Hiç eşitleme yoksa 0. */
export const skewMs = (): number => (anchor ? Math.round(RD.now() - trustedNow()) : 0);
export const clockJumps = (): number => jumps;
export const isSynced = (): boolean => synced;
export function takeJumps(): number { const j = jumps; jumps = 0; return j; }

/** Test/yönetim: sunucu saatini elle bağla. */
export function setServerTime(srv: number, perfAt = perf()) { anchor = { srv, perf: perfAt }; synced = true; try { ls()?.setItem(KEY, JSON.stringify({ srv, wall: RD.now() })); } catch { /* */ } }
export function resetTrusted() { anchor = null; lastOut = 0; jumps = 0; synced = false; }

export async function syncTime(base: string, f: typeof fetch = (globalThis as any).fetch): Promise<boolean> {
  if (!base || !f) return false;
  try {
    const p0 = perf(); const r = await f(base.replace(/\/$/, '') + '/api/time', { cache: 'no-store' } as RequestInit); if (!r.ok) return false;
    const j = (await r.json()) as { now?: number }; const p1 = perf(); if (!Number.isFinite(j?.now)) return false;
    setServerTime((j.now as number) + (p1 - p0) / 2, p1); return true;
  } catch { return false; }
}
function tick() {
  const w = RD.now(), p = perf();
  if (lastWall && !wasHidden && typeof document !== 'undefined' && document.visibilityState !== 'hidden') { const dw = w - lastWall, dp = p - lastPerf; if (Math.abs(dw - dp) > 60_000) jumps++; }
  lastWall = w; lastPerf = p; wasHidden = false;
}
let installed = false;
export function installTrustedClock(base: () => string) {
  if (installed) return; installed = true;
  const P = new Proxy(RD, {
    construct(t, a, nt) { return a.length ? Reflect.construct(t, a, nt) : Reflect.construct(t, [trustedNow()], nt); },
    get(t, k, r) { return k === 'now' ? trustedNow : Reflect.get(t, k, r); },
  });
  (globalThis as any).Date = P;
  tick();
  const sync = () => { void syncTime(base()); };
  sync();
  if (typeof setInterval !== 'undefined') { setInterval(sync, 60_000); setInterval(tick, 5_000); }
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { wasHidden = true; if (document.visibilityState === 'visible') { sync(); setTimeout(tick, 0); } });
  if (typeof window !== 'undefined') window.addEventListener('online', sync);
}
