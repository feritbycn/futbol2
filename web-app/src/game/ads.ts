// 47/64 Ödüllü reklam akışı. Ödül YALNIZ sunucu (AdMob SSV) doğrulamasıyla verilir: başlat (rezervasyon+nonce) → reklam → SSV bekle → ödülü uygula.
// Native AdMob eklentisi ve üretim anahtarları yoksa reklam KAPALI (ads_unavailable). 5 sn sayaç yalnız açıkça işaretli TEST modundadır (üretim derlemesinde yok).
import type { Save } from './state';
import * as D from './discipline';
import * as J from './jobs';
import { adPaused, adModeOf, loadAdPause, type AdF } from './adPause';

export type AdReq = { cat: 'penalty' | 'health' | 'fitness' | 'morale' | 'training' | 'stadium' | 'scout' | 'analysis' | 'time' | 'rental' | 'daily' | 'lowpack' | 'gold' | 'diamond'; pid: string; pen?: string; kind?: any };
export type AdOutcome = { ok: true; mode: 'native' | 'test' | 'free'; verified: boolean } | { ok: false; err: string };
export type AdUi = { kind: 'test' | 'verify'; left?: number } | null;
let ui: AdUi = null; const subs = new Set<() => void>(); const setUi = (v: AdUi) => { ui = v; subs.forEach((f) => f()); };
export const adUiStore = { get: () => ui, sub: (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; } };
const on = () => import('./online');
let reg: any; // V4.3.153: Capacitor.Plugins.AdMob her cihazda hazır olmayabilir → native platformda eklenti açıkça kaydedilir
export const nativePlugin = (): any => { if (typeof window === 'undefined') return undefined; const C = (window as any).Capacitor; const p = C?.Plugins?.AdMob; if (p) return p; try { if (C?.isNativePlatform?.() && typeof C.registerPlugin === 'function') return (reg ??= C.registerPlugin('AdMob')); } catch { /* */ } return undefined; };
/** Üretimde yalnız native eklenti varsa 'native'. Test sayacı yalnız geliştirme derlemesi veya VITE_ADS_TEST=1 ile. */
const env = (): any => (globalThis as any).__fiEnv || (import.meta as any).env || {}; // testlerde üretim ortamı simüle edilebilsin
/** AdMob kimlikleri gizli değildir. Üretim birimi aşağıdadır; VITE_ADMOB_REWARDED_UNIT ile değiştirilebilir. Test/geliştirmede Google'ın resmi TEST birimi kullanılır (kendi reklamına tıklama riski yok). */
export const ADMOB_APP_ID = 'ca-app-pub-4446596500153010~1337591105';
const PROD_UNIT = 'ca-app-pub-4446596500153010/1309670944'; const TEST_UNIT = 'ca-app-pub-3940256099942544/5224354917';
export const isTest = () => { const e = env(); return e.DEV === true || e.DEV === 'true' || e.VITE_ADS_TEST === '1'; };
export const adUnitId = (): string => (isTest() ? TEST_UNIT : (String(env().VITE_ADMOB_REWARDED_UNIT || '') || PROD_UNIT));
let inited: Promise<void> | undefined; export const initAds = (p: any) => (inited ??= (async () => { try { if (typeof p.initialize === 'function') await p.initialize({}); } catch { /* başlatma hatası reklamı tek başına engellemez */ } })());
/** Ödüllü reklamı gösterir. Eklenti, ödül olmadan kapatılırsa söz vermez; bu yüzden ödül/kapanış olayları da dinlenir. Ödül yoksa false → hak tüketilmez. */
async function showNative(p: any): Promise<boolean> {
  const hs: any[] = []; let got = false; let timer: any;
  try {
    return await new Promise<boolean>((res) => {
      let fin = false; const end = (v: boolean) => { if (!fin) { fin = true; clearTimeout(timer); res(v); } };
      const sub = async (ev: string, f: () => void) => { try { if (typeof p.addListener === 'function') hs.push(await p.addListener(ev, f)); } catch { /* */ } };
      (async () => {
        await sub('onRewardedVideoAdReward', () => { got = true; }); await sub('onRewardedVideoAdDismissed', () => { setTimeout(() => end(got), 400); }); await sub('onRewardedVideoAdFailedToShow', () => end(false));
        timer = setTimeout(() => end(got), 180_000);
        p.showRewardVideoAd().then((r: any) => { if (r && (r.rewarded ?? r.amount ?? true)) got = true; if (!hs.length) end(got); }, () => end(false));
      })().catch(() => end(false));
    });
  } finally { for (const h of hs) { try { h?.remove?.(); } catch { /* */ } } }
}
/** k: özellik. 'free' = reklamsız ücretsiz mod (reklam eklentisi aranmaz, reklam istenmez). */
export const adMode = (k?: AdF): 'native' | 'test' | 'free' | 'off' => ((k ? adPaused(k) : adPaused()) ? 'off' : k && adModeOf(k) === 'free' ? 'free' : nativePlugin() ? 'native' : (env().DEV === true || env().DEV === 'true' || env().VITE_ADS_TEST === '1') ? 'test' : 'off');
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Ücretsiz mod: reklam gösterilmez; günlük hak sunucuda düşer. Misafir/çevrimdışı ödül almaz. */
export async function freeUse(f: AdF, body: Record<string, unknown>): Promise<AdOutcome & { data?: any }> {
  const { api, getSess } = await on(); if (!getSess()) return { ok: false, err: 'guest_no_reward' }; const r = await api('POST', '/api/ads/free', { f, ...body }); if (r.ok) return { ok: true, mode: 'free', verified: true, data: r.data };
  const e = r.data?.error || 'offline'; if (e === 'mode_changed' || e === 'ads_paused') await loadAdPause(true); return { ok: false, err: e === 'limit' || e === 'daily_limit' ? 'limit' : e };
}

export async function playAd(o: AdReq, opt: { verifyMs?: number; testMs?: number } = {}): Promise<AdOutcome> {
  const fk = o.cat as AdF; const mode = adMode(fk); if (mode === 'off') return { ok: false, err: adPaused(fk) ? 'ads_paused' : 'ads_unavailable' }; if (mode === 'free') return freeUse(fk, { pid: o.pid, pen: o.pen, kind: o.kind });
  const { api, getSess } = await on(); const sess = getSess();
  if (!sess) { if (mode === 'native') return { ok: false, err: 'guest_no_reward' }; // misafire cihaz saatiyle gerçek ödül verilmez
    for (let n = Math.round((opt.testMs ?? 5000) / 1000); n > 0; n--) { setUi({ kind: 'test', left: n }); await sleep(1000); } setUi(null); return { ok: true, mode: 'test', verified: false }; } // yalnız TEST: açıkça işaretli, doğrulanmamış
  const st = await api('POST', '/api/disc/ad/start', o); if (!st.ok) return { ok: false, err: st.data?.error || 'offline' }; const nonce: string = st.data.nonce;
  const release = async () => { try { await api('POST', '/api/disc/ad/cancel', { nonce }); } catch { /* süresi dolunca bırakılır */ } };
  if (mode === 'native') {
    let shown = false; try { const p = nativePlugin(); await initAds(p); await p.prepareRewardVideoAd({ adId: adUnitId(), isTesting: isTest(), ssv: { userId: String((sess as any).id ?? (sess as any).user?.id ?? (sess as any).userId ?? ''), customData: nonce } }); shown = await showNative(p); } catch { shown = false; }
    if (!shown) { await release(); return { ok: false, err: 'no_fill' }; } // no-fill / kapatma / hata: hak tüketilmez
  } else { for (let n = Math.round((opt.testMs ?? 5000) / 1000); n > 0; n--) { setUi({ kind: 'test', left: n }); await sleep(1000); } const c = await api('POST', '/api/disc/ad/commit', { nonce }); setUi(null); if (!c.ok) { await release(); return { ok: false, err: c.data?.error || 'ssv_required' }; } return { ok: true, mode: 'test', verified: true }; }
  setUi({ kind: 'verify' }); const until = Date.now() + (opt.verifyMs ?? 30_000); // doğrulama bekleniyor: SSV sunucudan sunucuya gelir
  while (Date.now() < until) { const s = await api('GET', `/api/disc/ad/status?nonce=${nonce}`); if (s.ok && s.data.state === 'done') { setUi(null); return { ok: true, mode: 'native', verified: true }; } if (s.ok && s.data.state === 'unknown') break; await sleep(1500); }
  setUi(null); if (o.cat !== 'rental') /* kiralama jetonu sunucuda bekler; rentFlow kullanır */ try { const q = JSON.parse(localStorage.getItem('fi.pendingAds') || '[]'); q.push({ nonce, o, t: Date.now() }); localStorage.setItem('fi.pendingAds', JSON.stringify(q.slice(-10))); } catch { /* */ } return { ok: false, err: 'verification_pending' };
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

/** V4.3.167: Klan Bağış Merkezi için ödüllü reklam: nonce sunucudan alınır; ödül YALNIZ SSV doğrulamasıyla (sunucu→sunucu) yazılır. Native eklenti yoksa 'unavailable'. */
export async function showForNonce(nonce: string): Promise<'shown' | 'no_fill' | 'unavailable'> {
  if (nativePlugin() === undefined) return 'unavailable'; const { getSess } = await on(); const sess: any = getSess(); if (!sess) return 'unavailable';
  try { const p = nativePlugin(); await initAds(p); await p.prepareRewardVideoAd({ adId: adUnitId(), isTesting: isTest(), ssv: { userId: String(sess.id ?? sess.user?.id ?? sess.userId ?? ''), customData: nonce } }); return (await showNative(p)) ? 'shown' : 'no_fill'; } catch { return 'no_fill'; }
}
