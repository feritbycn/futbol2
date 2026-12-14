// V3.9.1: davet bağlantısı (https://<alan>/davet/<belirteç>) çözümleme. Bağlantı tıklaması üyelik/başvuru/ücret OLUŞTURMAZ; yalnız klan sayfasını açar.
// Belirteç katı biçimle doğrulanır (açık yönlendirme/script enjeksiyonu yok); giriş yapılmamışsa beklemeye alınır, girişten sonra geri yüklenir.
const KEY = 'fi.pendingInvite'; const TOKEN = /^[A-Za-z0-9_-]{20,64}$/; const CODE = /^[A-Za-z0-9]{6}$/;
export const parseInviteUrl = (raw: string): string | null => { try { const u = new URL(raw, 'https://x.invalid'); const m = /^\/davet\/([^/?#]+)\/?$/.exec(u.pathname); return m && TOKEN.test(m[1]) ? m[1] : null; } catch { return null; } };
export const validToken = (t: string) => TOKEN.test(t); export const validCode = (c: string) => CODE.test(c);
export const setPending = (token: string) => { try { localStorage.setItem(KEY, JSON.stringify({ token, at: Date.now() })); } catch { /* */ } };
export const takePending = (): string | null => { try { const v = JSON.parse(localStorage.getItem(KEY) || 'null'); localStorage.removeItem(KEY); return v && validToken(v.token) && Date.now() - v.at < 7 * 86_400_000 ? v.token : null; } catch { return null; } };
export const hasPending = () => { try { return !!localStorage.getItem(KEY); } catch { return false; } };
/** Uygulama içi (web) yol ya da Capacitor appUrlOpen: bekleyen davet olarak kaydeder, adres çubuğunu temizler. */
export function ingest(raw: string): boolean { const w = parseWidgetUrl(raw); if (w) { try { sessionStorage.setItem('fi.widgetGo', JSON.stringify({ ...w, at: Date.now() })); window.dispatchEvent(new Event('fi-widget')); } catch { /* */ } return true; } const t = parseInviteUrl(raw); if (!t) return false; setPending(t); try { if (typeof history !== 'undefined' && /^\/davet\//.test(location.pathname)) history.replaceState(null, '', '/'); } catch { /* */ } window.dispatchEvent(new Event('fi-invite')); return true; }
export async function installDeepLinks() {
  try { ingest(location.href); } catch { /* */ }
  try { const { Capacitor } = await import('@capacitor/core'); if (!Capacitor.isNativePlatform()) return; const { App } = await import('@capacitor/app'); await App.addListener('appUrlOpen', (e: { url: string }) => { ingest(e.url); }); const l = await App.getLaunchUrl(); if (l?.url) ingest(l.url); } catch { /* web */ }
}

export type WidgetTarget = 'prep' | 'lineups' | 'start' | 'live' | 'training' | 'matches';
/** futbolimp://match?fixture=<id>&to=<hedef>. Yalnız bilinen hedefler ve güvenli kimlik biçimi kabul edilir (başka şema/ana makine reddedilir). */
export function parseWidgetUrl(raw: string): { to: WidgetTarget; fixture: string } | null {
  try { const u = new URL(raw); if (u.protocol !== 'futbolimp:' || u.hostname !== 'match') return null; const to = (u.searchParams.get('to') || 'matches') as WidgetTarget; const fx = u.searchParams.get('fixture') || ''; if (!['prep', 'lineups', 'start', 'live', 'training', 'matches'].includes(to) || (fx && !/^[A-Za-z0-9_.:-]{1,64}$/.test(fx))) return null; return { to, fixture: fx }; } catch { return null; }
}
/** Widget tıklaması bekliyorsa (30 sn içinde) bir kez tüketir. */
export const takeWidgetGo = (): { to: WidgetTarget; fixture: string } | null => { try { const v = JSON.parse(sessionStorage.getItem('fi.widgetGo') || 'null'); sessionStorage.removeItem('fi.widgetGo'); return v && Date.now() - v.at < 30_000 ? { to: v.to, fixture: v.fixture } : null; } catch { return null; } };
