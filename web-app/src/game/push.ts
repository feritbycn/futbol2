// 48/64 İstemci bildirim katmanı. Native FCM (Capacitor PushNotifications) ve Android izin/kanal yalnız eklenti ve Firebase yapılandırması
// (google-services.json, FCM anahtarı) varsa çalışır; yoksa durum 'unavailable' raporlanır ve uygulama içi kutu kullanılır. Gerçek cihazda test gerektirir.
import { useStore } from './store';

export type PushCat = 'match' | 'tournament' | 'transfer' | 'health' | 'develop' | 'sponsor' | 'message' | 'system';
export const PUSH_CATS: PushCat[] = ['match', 'tournament', 'transfer', 'health', 'develop', 'sponsor', 'message', 'system'];
export type PushState = 'unavailable' | 'denied' | 'registered' | 'pending';
const on = () => import('./online');
const plugin = (): any => (typeof window !== 'undefined' ? (window as any).Capacitor?.Plugins?.PushNotifications : undefined);
const fcmEnabled = (): boolean => { try { return (import.meta as any).env?.VITE_FCM_ENABLED === '1' || (globalThis as any).__fiFcm === true; } catch { return false; } };
let state: PushState = 'unavailable'; export const pushState = () => state;
const CHANNELS = [{ id: 'match', name: 'Match', importance: 4 }, { id: 'general', name: 'General', importance: 3 }];
/** Giriş sonrası çağrılır: izin iste, kanalı oluştur, jetonu sunucuya kaydet, bildirime dokununca ilgili ekranı aç. */
export async function setupPush(lang: string): Promise<PushState> {
  /* Firebase (google-services.json) yoksa register() yerel tarafta yakalanamayan bir hata verip uygulamayı çökertir; yalnız derlemede FCM açıkça etkinse (VITE_FCM_ENABLED=1) dene. */
  if (!fcmEnabled()) return (state = 'unavailable');
  const p = plugin(); if (!p) return (state = 'unavailable'); const { api, getSess } = await on(); if (!getSess()) return state;
  try {
    const perm = await p.requestPermissions(); if (perm?.receive !== 'granted') return (state = 'denied');
    for (const c of CHANNELS) { try { await p.createChannel?.({ ...c, visibility: 1 }); } catch { /* kanal zaten var */ } }
    await p.addListener('registration', async (t: { value: string }) => { const r = await api('POST', '/api/push/device', { token: t.value, platform: 'android', lang: lang === 'en' ? 'en' : 'tr' }); (await on()).pushTokenRef.token = t.value; state = r.ok ? 'registered' : 'pending'; });
    await p.addListener('registrationError', () => { state = 'pending'; });
    await p.addListener('pushNotificationActionPerformed', (a: any) => { const go = String(a?.notification?.data?.go || '').split('/')[0]; const dt = a?.notification?.data; if (go === 'vdDeal' && dt?.deal) { useStore.getState().go('vdDeal', { id: String(dt.deal).slice(0, 80), p: String(dt.p || '').slice(0, 80), e: String(dt.e || '').slice(0, 80) }); return; } /* bildirim → DOĞRUDAN o futbolcunun anlaşma ekranı */ if (go === 'clan' && String(a?.notification?.data?.go || '').endsWith('/wars')) { void import('../screens/clanv2').then((m) => m.openClanWars()).catch(() => undefined); } if (/^[A-Za-z]{2,30}$/.test(go)) useStore.getState().go(go); }); // dokununca doğru ekran
    await p.register(); state = 'pending';
  } catch { state = 'unavailable'; }
  return state;
}
/** Çıkışta jeton sunucudan silinir: bu cihaz artık eski hesabın bildirimlerini almaz. */
export async function teardownPush(token?: string) { if (!token) return; try { const { api } = await on(); await api('DELETE', '/api/push/device', { token }); } catch { /* */ } }
export async function loadPrefs() { const { api, getSess } = await on(); if (!getSess()) return null; const r = await api('GET', '/api/push/prefs'); return r.ok ? (r.data as { enabled: boolean; cats: Record<PushCat, boolean> }) : null; }
export async function savePrefs(o: { enabled?: boolean; cats?: Partial<Record<PushCat, boolean>> }) { const { api, getSess } = await on(); if (!getSess()) return null; const r = await api('PUT', '/api/push/prefs', o); return r.ok ? r.data : null; }
export async function loadInbox() { const { api, getSess } = await on(); if (!getSess()) return []; const r = await api('GET', '/api/push/inbox'); return r.ok ? (r.data as any[]) : []; }
export async function markRead(ids: string[] | 'all') { const { api, getSess } = await on(); if (!getSess()) return; await api('POST', '/api/push/inbox/read', { ids }); }
export async function pushStatus() { const { api, getSess } = await on(); if (!getSess()) return null; const r = await api('GET', '/api/push/status'); return r.ok ? (r.data as { fcm: string; devices: number; unread: number }) : null; }
/** Oyun içi (yerel) olaylar: ceza/sakatlık bitti, geliştirme tamamlandı. Haber kaydındaki benzersiz olay anahtarından türer → tekrar yok. */
export const LOCAL_EVENTS: Record<string, { cat: PushCat; tr: string; en: string; go: string }> = {
  'news.disc.ended': { cat: 'health', tr: 'Ceza sona erdi — Futbolcun kadroya hazır', en: 'Suspension served — your player is available', go: 'discipline' },
  'news.disc.healed': { cat: 'health', tr: 'Sakatlık geçti — futbolcun kadroya hazır', en: 'Injury recovered — your player is available', go: 'health' },
  'news.job.stadium': { cat: 'develop', tr: 'Stadyum geliştirme — Tamamlandı', en: 'Stadium upgrade — Completed', go: 'stadiumCatalog' },
  'news.job.stadiumEarly': { cat: 'develop', tr: 'Stadyum geliştirme — Erken tamamlandı', en: 'Stadium upgrade — Finished early', go: 'stadiumCatalog' },
  'news.job.scout': { cat: 'develop', tr: 'Gözlemci raporu hazır', en: 'Scout report is ready', go: 'jobs' },
};

/** Oyun olayını (sonuç/sakatlık/ceza/şampiyonluk) sunucuya ilet → FCM. Oturum yoksa sessizce atlanır; anahtar tek-kez garantisi sunucudadır. Uygulama kapalıyken teslim, sunucunun olayı alabilmesine bağlıdır. */
export async function relayEvent(kind: 'matchResult' | 'injury' | 'suspension' | 'champion' | 'stadiumLevel' | 'trainDone' | 'genUp' | 'injuryHealed' | 'clanApply', key: string, params: Record<string, string | number>) { try { const { api, getSess } = await on(); if (!getSess()) return; await api('POST', '/api/push/event', { kind, key: key.replace(/[^A-Za-z0-9_.:-]/g, '_').slice(0, 80), params }); } catch { /* çevrimdışı */ } }
