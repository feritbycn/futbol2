import { demoBlocked } from './devGate';
import { setBanned } from './banState';
// Çevrimiçi hesap oturumu ve sunucu istemcisi. Yerel (çevrimdışı) kayıt ile sunucu kayıtları AYRIDIR; sunucu verisi asla yerel kayda yazılmaz.
import { useMemo, useSyncExternalStore } from 'react';
import { useStore } from './store';
const K = 'fi.online.session';
export interface Sess { url: string; token: string; username: string; id: number; pid?: string }
const rawSess = (): string => { try { return localStorage.getItem(K) || ''; } catch { return ''; } };
const parseSess = (raw: string): Sess | null => { try { return JSON.parse(raw || 'null'); } catch { return null; } };
export const getSess = (): Sess | null => parseSess(rawSess());
const sessionSubs = new Set<() => void>();
export const subscribeSession = (f: () => void) => { sessionSubs.add(f); return () => { sessionSubs.delete(f); }; };
/** Oturum arka planda açıldığında açık ekranlar da anında güncellenir. */
export function useOnlineSession(): Sess | null { const raw = useSyncExternalStore(subscribeSession, rawSess, () => ''); return useMemo(() => parseSess(raw), [raw]); }
const SIGNED_OUT = 'fi.online.signedOut';
export const isSignedOut = () => { try { return localStorage.getItem(SIGNED_OUT) === '1'; } catch { return false; } };
export const markSignedOut = () => { try { localStorage.setItem(SIGNED_OUT, '1'); } catch { /* */ } };
export const clearSignedOut = () => { try { localStorage.removeItem(SIGNED_OUT); } catch { /* */ } };
/** Çıkışta (oturum silinirken) bu cihazın bildirim jetonu sunucudan silinir. */
export const pushTokenRef: { token?: string } = {};
export const setSess = (s: Sess | null) => { void import('./liveBubble').then((m) => m.kickLive()).catch(() => undefined); if (!s && pushTokenRef.token) { const t = pushTokenRef.token; pushTokenRef.token = undefined; void import('./push').then((m) => m.teardownPush(t)); } try { if (s) { localStorage.setItem(K, JSON.stringify(s)); clearSignedOut(); } else localStorage.removeItem(K); } catch { /* depolama kapalı */ } sessionSubs.forEach((f) => f()); };
/** Derleme anında gömülü varsayılan sunucu (VITE_SERVER_URL). Boşsa eski davranış: kullanıcı/ayar adresi. Gizli değer değildir (herkese açık API adresi). */
export const DEFAULT_SERVER: string = String((import.meta as any).env?.VITE_SERVER_URL || '').replace(/\/$/, '');
export const serverUrl = () => (useStore.getState().save?.settings.serverUrl || getSess()?.url || DEFAULT_SERVER || '').replace(/\/$/, '');
export interface ApiRes<T = any> { ok: boolean; status: number; data: T }
/** Demo/test hesabı klan, savaş, sohbet, başvuru vb. her işlemi yapabilir; yalnız gerçek ekonomiyi/bulutu etkileyen uçlar kapalıdır. */
const DEMO_DENY = /^\/api\/(gm\/buy|shop\/buy|cloud|me\/level)/;
const DEMO_OK = /^\/api\/(auth|login|register|logout|notif|push\/(register|unregister)|flags|oauth|me\/(ops|identities)|support|feedback|chat|social|cases|complaints|community|war|rankings|modapp|trainxfer|clan$|clan\/(sim|join|leave|approve|invite|kick|role|settings|tag|announce|chat|apply|applications|vote))/;
export async function api<T = any>(method: 'GET' | 'POST' | 'PUT' | 'DELETE', path: string, body?: any, urlOverride?: string, opts?: { gzipOver?: number; timeoutMs?: number }): Promise<ApiRes<T>> {
  /* V4.3.69: demo kaydı da normal işlem yapabilir (eski demo_blocked engeli kaldırıldı); yetki ve doğrulama sunucudadır. */ void demoBlocked;
  const base = (urlOverride ?? serverUrl()); if (!base) return { ok: false, status: 0, data: { error: 'no_server' } as any };
  const controller = opts?.timeoutMs ? new AbortController() : undefined;
  const timer = controller ? setTimeout(() => controller.abort(), opts!.timeoutMs) : undefined;
  try {
    const sess = getSess(); let payload: string | Uint8Array | undefined = body ? JSON.stringify(body) : undefined; const hd: Record<string, string> = { 'content-type': 'application/json', ...(sess ? { authorization: `Bearer ${sess.token}` } : {}) };
    /* V4.3.144: büyük kayıt (bulut yedeği) sunucu önündeki vekilin gövde sınırına (nginx varsayılanı 1 MB) takılmasın: sıkıştırılarak gönderilir; sunucu express.json ile açar. */
    if (typeof payload === 'string' && opts?.gzipOver && payload.length > opts.gzipOver && typeof CompressionStream !== 'undefined') { try { payload = new Uint8Array(await new Response(new Blob([payload]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()); hd['content-encoding'] = 'gzip'; } catch { /* sıkıştırılamazsa düz gönderilir */ } }
    const r = await fetch(base + path, { cache: 'no-store', method, headers: hd, body: payload as any, ...(controller ? { signal: controller.signal } : {}) });
    let data: any = null; try { data = await r.json(); } catch { /* boş */ }
    if (r.status === 403 && data?.error === 'banned') setBanned(data); // yasaklı hesap: yasak ekranı
    if (r.status === 401 && sess && getSess()?.token === sess.token && path !== '/api/login' && path !== '/api/register') setSess(null); // süresi dolmuş/iptal oturum
    return { ok: r.ok, status: r.status, data };
  } catch { return { ok: false, status: 0, data: { error: controller?.signal.aborted ? 'timeout' : 'offline' } as any }; } finally { if (timer) clearTimeout(timer); }
}
export async function login(url: string, username: string, password: string, register: boolean, country?: string) {
  const base = url.replace(/\/$/, ''); const r = await api<any>('POST', register ? '/api/register' : '/api/login', register ? { ...(username ? { username } : {}), password, country } : { username, password }, base);
  if (r.status === 403 && r.data?.error === 'banned' && r.data.token) setSess({ url: base, token: r.data.token, username: r.data.user.username, id: r.data.user.id }); // yasaklı: jeton yalnız destek uçlarında geçerli
  if (r.ok) { setSess({ url: base, token: r.data.token, username: r.data.user.username, id: r.data.user.id }); void import('./adminSync').then((m) => m.start()).catch(() => undefined); } return r;
}
export const money = (n: number) => `${Math.round(n).toLocaleString('tr-TR')} Altın`;
