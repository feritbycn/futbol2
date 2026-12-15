// 47/64 Ödüllü reklam akışı. Ödül YALNIZ sunucu (AdMob SSV) doğrulamasıyla verilir: başlat (rezervasyon+nonce) → reklam → SSV bekle → ödülü uygula.
// Native AdMob eklentisi ve üretim anahtarları yoksa reklam KAPALI (ads_unavailable). 5 sn sayaç yalnız açıkça işaretli TEST modundadır (üretim derlemesinde yok).
import type { Save } from './state';
import * as D from './discipline';
import * as J from './jobs';

export type AdReq = { cat: 'penalty' | 'health' | 'fitness' | 'morale' | 'training' | 'stadium' | 'scout' | 'analysis' | 'time' | 'rental' | 'daily' | 'lowpack'; pid: string; pen?: string; kind?: any };
export type AdOutcome = { ok: true; mode: 'native' | 'test'; verified: boolean } | { ok: false; err: string };
export type AdUi = { kind: 'test' | 'verify'; left?: number } | null;
let ui: AdUi = null; const subs = new Set<() => void>(); const setUi = (v: AdUi) => { ui = v; subs.forEach((f) => f()); };
export const adUiStore = { get: () => ui, sub: (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; } };
const on = () => import('./online');
const nativePlugin = (): any => (typeof window !== 'undefined' ? (window as any).Capacitor?.Plugins?.AdMob : undefined);
/** Üretimde yalnız native eklenti varsa 'native'. Test sayacı yalnız geliştirme derlemesi veya VITE_ADS_TEST=1 ile. */
const env = (): any => (globalThis as any).__fiEnv || (import.meta as any).env || {}; // testlerde üretim ortamı simüle edilebilsin
export const adMode = (): 'native' | 'test' | 'off' => (nativePlugin() ? 'native' : (env().DEV === true || env().DEV === 'true' || env().VITE_ADS_TEST === '1') ? 'test' : 'off');
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function playAd(o: AdReq, opt: { verifyMs?: number; testMs?: number } = {}): Promise<AdOutcome> {
  const mode = adMode(); if (mode === 'off') return { ok: false, err: 'ads_unavailable' };
  const { api, getSess } = await on(); const sess = getSess();
  if (!sess) { if (mode === 'native') return { ok: false, err: 'guest_no_reward' }; // misafire cihaz saatiyle gerçek ödül verilmez
    for (let n = Math.round((opt.testMs ?? 5000) / 1000); n > 0; n--) { setUi({ kind: 'test', left: n }); await sleep(1000); } setUi(null); return { ok: true, mode: 'test', verified: false }; } // yalnız TEST: açıkça işaretli, doğrulanmamış
  const st = await api('POST', '/api/disc/ad/start', o); if (!st.ok) return { ok: false, err: st.data?.error || 'offline' }; const nonce: string = st.data.nonce;
  const release = async () => { try { await api('POST', '/api/disc/ad/cancel', { nonce }); } catch { /* süresi dolunca bırakılır */ } };
  if (mode === 'native') {
    let shown = false; try { const p = nativePlugin(); await p.prepareRewardVideoAd({ adId: undefined, ssv: { userId: String((sess as any).id ?? (sess as any).user?.id ?? (sess as any).userId ?? ''), customData: nonce } }); const r = await p.showRewardVideoAd(); shown = !!(r && (r.rewarded ?? r.amount ?? true)); } catch { shown = false; }
    if (!shown) { await release(); return { ok: false, err: 'no_fill' }; } // no-fill / kapatma / hata: hak tüketilmez
  } else { for (let n = Math.round((opt.testMs ?? 5000) / 1000); n > 0; n--) { setUi({ kind: 'test', left: n }); await sleep(1000); } const c = await api('POST', '/api/disc/ad/commit', { nonce }); setUi(null); if (!c.ok) { await release(); return { ok: false, err: c.data?.error || 'ssv_required' }; } return { ok: true, mode: 'test', verified: true }; }
  setUi({ kind: 'verify' }); const until = Date.now() + (opt.verifyMs ?? 30_000); // doğrulama bekleniyor: SSV sunucudan sunucuya gelir
  while (Date.now() < until) { const s = await api('GET', `/api/disc/ad/status?nonce=${nonce}`); if (s.ok && s.data.state === 'done') { setUi(null); return { ok: true, mode: 'native', verified: true }; } if (s.ok && s.data.state === 'unknown') break; await sleep(1500); }
  setUi(null); try { const q = JSON.parse(localStorage.getItem('fi.pendingAds') || '[]'); q.push({ nonce, o, t: Date.now() }); localStorage.setItem('fi.pendingAds', JSON.stringify(q.slice(-10))); } catch { /* */ } return { ok: false, err: 'verification_pending' };
}
/** Ödülü yerel oyun durumuna uygular (sunucu hakkı doğruladıktan sonra). */
export function applyReward(s: Save, o: AdReq): D.R {
  if (o.cat === 'penalty') return D.adWatched(s, o.pid); if (o.cat === 'health' || o.cat === 'fitness' || o.cat === 'morale') return D.rewardAd(s, o.cat, o.pid);
  return J.speedAd(s, o.pid);
}
/** Önceki oturumda "doğrulama bekleniyor" kalan reklamların sonucu sunucudan sorulur; onaylananlar uygulanır. */
export async function resumePending(apply: (o: AdReq) => void): Promise<number> {
  let q: any[] = []; try { q = JSON.parse(localStorage.getItem('fi.pendingAds') || '[]'); } catch { return 0; } if (!q.length) return 0; const { api, getSess } = await on(); if (!getSess()) return 0; const keep: any[] = []; let n = 0;
  for (const it of q) { const s = await api('GET', `/api/disc/ad/status?nonce=${it.nonce}`); if (s.ok && s.data.state === 'done') { apply(it.o); n++; } else if (s.ok && s.data.state === 'pending' && Date.now() - it.t < 600_000) keep.push(it); }
  try { localStorage.setItem('fi.pendingAds', JSON.stringify(keep)); } catch { /* */ } return n;
}
