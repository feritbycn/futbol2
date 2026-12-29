/** V4.3.121 — Reklamlı Futbolcu Paketi istemcisi. Ödül YALNIZ sunucu doğrulamasından sonra (SSV) gelir; istemci "tamamlandı" demesi hiçbir şey vermez.
 *  Üretimde native AdMob eklentisi yoksa özellik kapalıdır; 5 sn sayaç yalnız açıkça işaretli TEST derlemesinde (sunucu da ADPACK_TEST=1 ise) çalışır. */
import type { Save } from './state';
import * as P from './packs';
import { api, getSess } from './online';
import { adMode, showForNonce, freeUse } from './ads';

export interface AdState { enabled: boolean; daily: number; used: number; left: number; pending: number; resetAt: number; odds: { label: string; pct: number }[]; cfgv: number; grants: { id: string; gen: number; seed: string; gender: 'M' | 'F' }[] }
export const adPackState = async (): Promise<AdState | null> => { if (!getSess()) return null; const r = await api<AdState>('GET', '/api/adpack/state'); return r.ok ? r.data : null; };
const nativePlugin = (): any => (typeof window !== 'undefined' ? (window as any).Capacitor?.Plugins?.AdMob : undefined);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
export type WatchResult = { ok: true; packId: string } | { ok: false; err: 'guest' | 'ads_unavailable' | 'limit' | 'disabled' | 'no_fill' | 'verification_pending' | 'offline' | 'failed' };
/** Sunucudan gelen (henüz alınmamış) ödülleri envantere yazar ve sunucuya "alındı" bildirir. Animasyon/uygulama kapansa bile ödül kaybolmaz. */
export async function applyGrants(mut: (f: (s: Save) => any) => any, grants: AdState['grants']): Promise<string[]> {
  const ids: string[] = [];
  for (const g of grants) { const r = mut((s: Save) => P.grantAdPack(s, g)); if (r) ids.push((r as P.Pack).id); await api('POST', '/api/adpack/claim', { id: g.id }); }
  return ids;
}
export async function watch(mut: (f: (s: Save) => any) => any, gender: 'M' | 'F', setBusy?: (m: string | null) => void): Promise<WatchResult> {
  if (!getSess()) return { ok: false, err: 'guest' }; const mode = adMode('adpack'); if (mode === 'off') return { ok: false, err: 'ads_unavailable' };
  if (mode === 'free') { const f = await freeUse('adpack', { gender }); if (!f.ok) return { ok: false, err: f.err === 'limit' ? 'limit' : f.err === 'offline' ? 'offline' : f.err === 'ads_paused' || f.err === 'disabled' ? 'disabled' : 'failed' }; const ids = f.data?.grant ? await applyGrants(mut, [f.data.grant]) : []; return ids[0] ? { ok: true, packId: ids[0] } : { ok: false, err: 'failed' }; }
  const st = await api<any>('POST', '/api/adpack/start', { gender }); if (!st.ok) return { ok: false, err: st.status === 0 ? 'offline' : st.data?.error === 'limit' ? 'limit' : st.data?.error === 'disabled' ? 'disabled' : 'failed' }; const nonce: string = st.data.nonce;
  const release = async () => { try { await api('POST', '/api/adpack/cancel', { nonce }); } catch { /* süresi dolunca bırakılır */ } };
  setBusy?.('ad');
  try {
    if (mode === 'native') {
      /* V4.3.169: önceden adId verilmeden hazırlanıyordu → eklenti varsayılan (Google test) birimini kullanıyor, SSV'de ad_unit uyuşmayıp ödül hiç yazılmıyordu ('Doğrulanıyor' takılması). Diğer reklam akışlarıyla aynı yol: doğru birim + olay dinleme. */
      const shown = (await showForNonce(nonce)) === 'shown';
      if (!shown) { await release(); return { ok: false, err: 'no_fill' }; } // yüklenemedi / kapatıldı / yarım: hak tüketilmez
    } else { await sleep(5000); const c = await api('POST', '/api/adpack/commit', { nonce, tx: nonce.slice(1, 17) }); if (!c.ok) { await release(); return { ok: false, err: 'ads_unavailable' }; } }
    setBusy?.('verify'); const until = Date.now() + 60_000; // V4.3.161: SSV gecikmesine karşı 60 sn bekle; sonrası kart ekranı 4 sn'de bir yoklar
    while (Date.now() < until) { const s = await api<any>('GET', `/api/adpack/status?nonce=${nonce}`); if (s.ok && s.data.state === 'done' && s.data.grant) { const ids = await applyGrants(mut, [s.data.grant]); return ids[0] ? { ok: true, packId: ids[0] } : { ok: false, err: 'failed' }; } if (s.ok && s.data.state === 'unknown') break; await sleep(1500); }
    return { ok: false, err: 'verification_pending' }; // SSV gecikti: ödül sunucuda kalıcı; sonraki açılışta/yenilemede envantere eklenir
  } finally { setBusy?.(null); }
}
