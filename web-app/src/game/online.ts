import { demoBlocked } from './devGate';
import { setBanned } from './banState';
// Çevrimiçi hesap oturumu ve sunucu istemcisi. Yerel (çevrimdışı) kayıt ile sunucu kayıtları AYRIDIR; sunucu verisi asla yerel kayda yazılmaz.
import { useStore } from './store';
const K = 'fi.online.session';
export interface Sess { url: string; token: string; username: string; id: number; pid?: string }
export const getSess = (): Sess | null => { try { return JSON.parse(localStorage.getItem(K) || 'null'); } catch { return null; } };
/** Çıkışta (oturum silinirken) bu cihazın bildirim jetonu sunucudan silinir. */
export const pushTokenRef: { token?: string } = {};
export const setSess = (s: Sess | null) => { void import('./liveBubble').then((m) => m.kickLive()).catch(() => undefined); if (!s && pushTokenRef.token) { const t = pushTokenRef.token; pushTokenRef.token = undefined; void import('./push').then((m) => m.teardownPush(t)); } try { s ? localStorage.setItem(K, JSON.stringify(s)) : localStorage.removeItem(K); } catch { /* depolama kapalı */ } };
/** Derleme anında gömülü varsayılan sunucu (VITE_SERVER_URL). Boşsa eski davranış: kullanıcı/ayar adresi. Gizli değer değildir (herkese açık API adresi). */
export const DEFAULT_SERVER: string = String((import.meta as any).env?.VITE_SERVER_URL || '').replace(/\/$/, '');
export const serverUrl = () => (useStore.getState().save?.settings.serverUrl || getSess()?.url || DEFAULT_SERVER || '').replace(/\/$/, '');
export interface ApiRes<T = any> { ok: boolean; status: number; data: T }
/** Demo/test hesabı klan, savaş, sohbet, başvuru vb. her işlemi yapabilir; yalnız gerçek ekonomiyi/bulutu etkileyen uçlar kapalıdır. */
const DEMO_DENY = /^\/api\/(gm\/buy|shop\/buy|cloud|me\/level)/;
const DEMO_OK = /^\/api\/(auth|login|register|logout|notif|push\/(register|unregister)|flags|oauth|me\/(ops|identities)|support|feedback|chat|social|cases|complaints|community|war|rankings|modapp|trainxfer|clan$|clan\/(sim|join|leave|approve|invite|kick|role|settings|tag|announce|chat|apply|applications|vote))/;
export async function api<T = any>(method: 'GET' | 'POST' | 'PUT' | 'DELETE', path: string, body?: any, urlOverride?: string): Promise<ApiRes<T>> {
  if (demoBlocked() && method !== 'GET' && DEMO_DENY.test(path) && !DEMO_OK.test(path)) return { ok: false, status: 403, data: { error: 'demo_blocked' } as any }; // demo/test kaydı resmi sisteme yazamaz
  const base = (urlOverride ?? serverUrl()); if (!base) return { ok: false, status: 0, data: { error: 'no_server' } as any };
  try {
    const sess = getSess(); const r = await fetch(base + path, { cache: 'no-store', method, headers: { 'content-type': 'application/json', ...(sess ? { authorization: `Bearer ${sess.token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
    let data: any = null; try { data = await r.json(); } catch { /* boş */ }
    if (r.status === 403 && data?.error === 'banned') setBanned(data); // yasaklı hesap: yasak ekranı
    if (r.status === 401 && sess) setSess(null); // süresi dolmuş/iptal oturum
    return { ok: r.ok, status: r.status, data };
  } catch { return { ok: false, status: 0, data: { error: 'offline' } as any }; }
}
export async function login(url: string, username: string, password: string, register: boolean, country?: string) {
  const base = url.replace(/\/$/, ''); const r = await api<any>('POST', register ? '/api/register' : '/api/login', register ? { ...(username ? { username } : {}), password, country } : { username, password }, base);
  if (r.status === 403 && r.data?.error === 'banned' && r.data.token) setSess({ url: base, token: r.data.token, username: r.data.user.username, id: r.data.user.id }); // yasaklı: jeton yalnız destek uçlarında geçerli
  if (r.ok) { setSess({ url: base, token: r.data.token, username: r.data.user.username, id: r.data.user.id }); void import('./adminSync').then((m) => m.start()).catch(() => undefined); } return r;
}
export const money = (n: number) => `${Math.round(n).toLocaleString('tr-TR')} Altın`;
