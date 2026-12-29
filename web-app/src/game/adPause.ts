// V4.3.244 — Reklam modları (istemci). Her reklamlı özelliğin modu SUNUCUDAN gelir: ads = reklam izlenir · free = reklamsız, günlük ücretsiz hak · off = kapalı.
// Asıl denetim sunucudadır; burası butonları doğru gösterir ve olmayan reklamı istemez. Plan tarihi gelince durum kendiliğinden yeniden sorulur (güncelleme gerekmez).
import { useSyncExternalStore } from 'react';
export type AdF = 'adpack' | 'rental' | 'gold' | 'diamond' | 'training' | 'scout' | 'clanDon' | 'penalty' | 'health' | 'fitness' | 'morale' | 'stadium' | 'analysis' | 'time' | 'vd' | 'club' | 'inter';
export type AdM = 'ads' | 'free' | 'off';
interface St { until: number; modes?: Partial<Record<AdF, AdM>>; free?: Partial<Record<AdF, number>>; earn?: Partial<Record<'gold' | 'diamond', { n: number; left: number }>>; sched?: AdF[]; back?: number }
const K = 'fi.adModes'; const subs = new Set<() => void>(); let st: St = { until: 0 }, ver = 0, tm: any, last = 0, probing = false;
try { const j = JSON.parse(localStorage.getItem(K) || 'null'); if (j && typeof j === 'object') st = { until: 0, ...j }; else { const o = Number(localStorage.getItem('fi.adPause')) || 0; if (o) st = { until: o }; } } catch { /* */ }
const emit = () => { ver++; subs.forEach((f) => f()); };
export const adModeOf = (k: AdF): AdM => st.modes?.[k] ?? (st.until > Date.now() ? 'off' : 'ads');
/** Özellik şu an kapalı mı. Özellik verilmezse: hiçbir ödüllü özellik açık değilse true. */
export const adPaused = (k?: AdF): boolean => (k ? adModeOf(k) === 'off' : st.modes ? Object.values(st.modes).every((m) => m === 'off') : st.until > Date.now());
export const adFree = (k: AdF) => adModeOf(k) === 'free';
export const adEarn = (k: 'gold' | 'diamond') => (adModeOf(k) === 'off' ? undefined : st.earn?.[k]);
export const adFreeLeft = (k: AdF) => st.free?.[k];
const back = (k?: AdF) => { const b = st.back || (st.modes ? 0 : st.until); return b > Date.now() && (!k || !st.sched || st.sched.includes(k)) ? b : 0; };
function apply(n: St) {
  st = n; try { localStorage.setItem(K, JSON.stringify(st)); localStorage.removeItem('fi.adPause'); } catch { /* */ }
  clearTimeout(tm); const b = back(); const left = b - Date.now(); if (left > 0 && left < 86_400_000) { tm = setTimeout(() => { emit(); void loadAdPause(true); }, left + 1500); (tm as any)?.unref?.(); } emit();
}
/** Testler ve V4.3.243 sunucusu için: yalnız tarihli genel kapama. */
export const setAdPause = (u: number) => apply({ until: Number.isFinite(u) && u > 0 ? u : 0 });
export const setAdModes = (d: Partial<St>) => apply({ until: 0, ...d });
export async function loadAdPause(force = false): Promise<void> {
  if (!force && Date.now() - last < 60_000) return; last = Date.now();
  try { const { api } = await import('./online'); const r = await api<any>('GET', '/api/ads/pause', undefined, undefined, { timeoutMs: 5000 }); const d = r.data; if (!r.ok || !d || typeof d.paused !== 'boolean') return; if (d.modes) { apply({ until: 0, modes: d.modes, free: d.free, earn: d.earn, sched: d.sched, back: d.back }); if (d.probe) void probe(); } else setAdPause(d.paused ? Number(d.until) : 0); } catch { /* ağ yok: son bilinen */ }
}
/** Plan zamanı geldiyse reklam hesabı açık mı diye arka planda bir reklam YÜKLENİR (gösterilmez, ödül yok); sonuç sunucuya bildirilir. Cihaz başına 12 saatte bir. */
async function probe() {
  if (probing) return; probing = true;
  try { const key = 'fi.adProbe'; if (Date.now() - (Number(localStorage.getItem(key)) || 0) < 12 * 3600_000) return; const A = await import('./ads'); const { api, getSess } = await import('./online'); const p = A.nativePlugin(); if (!p || A.isTest() || !getSess()) return; localStorage.setItem(key, String(Date.now())); await new Promise((r) => setTimeout(r, 20_000)); let ok = false; try { await A.initAds(p); await p.prepareRewardVideoAd({ adId: A.adUnitId(), isTesting: false }); ok = true; } catch { ok = false; } await api('POST', '/api/ads/probe', { ok }); } catch { /* sonraki sefere */ } finally { probing = false; }
}
let started = false;
export function startAdPause() { if (started) return; started = true; void loadAdPause(); if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (!document.hidden) void loadAdPause(); }); if (typeof window !== 'undefined') { const t = setInterval(() => { if (!document.hidden) void loadAdPause(); }, 10 * 60_000); (t as any)?.unref?.(); } }
export const useAdModes = (): number => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => ver);
/** "26 Ocak 2027" */
export const adPauseDate = (tr: boolean, k?: AdF) => { const b = back(k); return b ? new Date(b).toLocaleDateString(tr ? 'tr-TR' : 'en-GB', { timeZone: 'Europe/Istanbul', day: 'numeric', month: 'long', year: 'numeric' }) : ''; };
export const adPauseText = (tr: boolean, k?: AdF) => { const d = adPauseDate(tr, k); return tr ? `Bu ödül geçici olarak kapalı.${d ? ` Planlanan açılış: ${d}` : ''}` : `This reward is temporarily off.${d ? ` Planned return: ${d}` : ''}`; };
/** Buton yazısı: ücretsiz modda reklamdan söz edilmez. */
export const adLbl = (k: AdF, ads: string, free: string) => (adFree(k) ? free : ads);
